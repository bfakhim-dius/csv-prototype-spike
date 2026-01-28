// Copyright 2025 Amazon.com, Inc. or its affiliates. All
// Rights Reserved.
//
// Licensed under the Apache License, Version 2.0 (the
// "License"); you may not use this file except in compliance
// with the License. You may obtain a copy of the License at
//
//    http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on
// an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.
//
// SPDX-License-Identifier: Apache-2.0

import { RuntimeConfig } from ':wwpse-anz-coronator/common-constructs';
import {
  GenerationStatus,
  type IRuntimeBackendConfig,
  RuntimeBackendConfigKey,
} from ':wwpse-anz-coronator/common-types';
import { Duration, type RemovalPolicy, Stack } from 'aws-cdk-lib';
import type { Table } from 'aws-cdk-lib/aws-dynamodb';
import type { IVpc, SubnetSelection } from 'aws-cdk-lib/aws-ec2';
import type { Function as LambdaFunction } from 'aws-cdk-lib/aws-lambda';
import { LogGroup } from 'aws-cdk-lib/aws-logs';
import type { Bucket, IBucket } from 'aws-cdk-lib/aws-s3';
import {
  Chain,
  DefinitionBody,
  JitterType,
  LogLevel,
  Pass,
  StateMachine,
  TaskInput,
} from 'aws-cdk-lib/aws-stepfunctions';
import { LambdaInvoke } from 'aws-cdk-lib/aws-stepfunctions-tasks';
import { Construct } from 'constructs';
import type { EnvironmentConfiguration } from '../../../environment-configuration.js';
import { Prompts } from '../../generation/prompts.js';
import { ConverseLambda } from './lambdas/converse.lambda.js';
import { GenerationPersistenceLambda } from './lambdas/generation-persistence.lambda.js';
import { GenerationPersistenceStep } from './steps/generation-persistence.step.js';

interface GenerationWorkflowProps extends EnvironmentConfiguration {
  stage: string;
  appName: string;
  dataTable: Table;
  documentsBucket: Bucket;
  vpc?: IVpc;
  vpcSubnets?: SubnetSelection;
  isDevelopmentEnv: boolean;
  removalPolicy: RemovalPolicy;
  routerFunction: LambdaFunction;
  centralDocumentsBucket: IBucket;
  generationWorkflowName: string;
  generationWorkflowArn: string;
}

export class GenerationWorkflow extends Construct {
  constructor(scope: Construct, id: string, props: GenerationWorkflowProps) {
    super(scope, id);

    const workflowLogs = new LogGroup(this, 'LogGroups', {
      ...props,
      logGroupName: `/aws/vendedlogs/${props.generationWorkflowName}`,
    });

    const persistenceHandler = GenerationPersistenceLambda.from(this, 'PersistenceLambda', { ...props });
    const persist = (status: GenerationStatus, inputs?: Record<string, string>) =>
      GenerationPersistenceStep.from(this, `Persist_${status}`, {
        ...props,
        status,
        handler: persistenceHandler,
        inputs,
      });

    const processing = persist(GenerationStatus.PROCESSING);
    const processed = persist(GenerationStatus.PROCESSED, {
      text: '{% $text %}',
      inputGenerationIds: '{% $inputGenerationIds %}',
      inputDocumentIds: '{% $inputDocumentIds %}',
    });
    const error = persist(GenerationStatus.ERROR);

    const invocationLambda = ConverseLambda.from(this, 'ConverseLambda', { ...props });
    const invocation = LambdaInvoke.jsonata(this, 'Invoke', {
      ...props,
      stateName: 'Bedrock: ConverseStream',
      lambdaFunction: invocationLambda,
      payload: TaskInput.fromObject({ params: '{% $params %}' }),
      assign: {
        text: '{% $states.result.Payload.text %}',
        inputGenerationIds: '{% $states.result.Payload.inputGenerationIds %}',
        inputDocumentIds: '{% $states.result.Payload.inputDocumentIds %}',
      },
    })
      .addRetry({
        jitterStrategy: JitterType.FULL,
        interval: Duration.seconds(10),
        errors: ['ThrottlingException'],
      })
      .addCatch(error, { assign: { error: '{% $states.errorOutput %}' } });

    new Prompts(this, 'Prompts', { ...props, invocationLambda });

    const configuration = Pass.jsonata(this, 'Configuration', {
      assign: {
        params: '{% $states.input.params %}',
      },
    });

    const workflow = Chain.start(configuration).next(processing).next(invocation).next(processed);

    const stateMachine = new StateMachine(this, 'GenerationWorkflow', {
      stateMachineName: props.generationWorkflowName,
      definitionBody: DefinitionBody.fromChainable(workflow),
      tracingEnabled: true,
      comment: 'Generation Workflow',
      logs: {
        destination: workflowLogs,
        level: LogLevel.ALL,
      },
    });

    RuntimeConfig.ensure<IRuntimeBackendConfig>(this, RuntimeBackendConfigKey).config.generationWorkflowArn =
      stateMachine.stateMachineArn;

    props._appEnvironment.grantReadConfig(stateMachine);
    stateMachine.grantStartExecution(props.routerFunction);
  }
}
