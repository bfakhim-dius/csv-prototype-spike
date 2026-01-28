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
import { DocumentStatus, type IRuntimeBackendConfig, RuntimeBackendConfigKey } from ':wwpse-anz-coronator/common-types';
import { Duration, type RemovalPolicy } from 'aws-cdk-lib';
import type { Table } from 'aws-cdk-lib/aws-dynamodb';
import type { IVpc, SubnetSelection } from 'aws-cdk-lib/aws-ec2';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import type { Function as LambdaFunction } from 'aws-cdk-lib/aws-lambda';
import type { Bucket } from 'aws-cdk-lib/aws-s3';
import {
  Choice,
  Condition,
  DefinitionBody,
  Fail,
  StateMachine,
  StateMachineType,
  Succeed,
  TaskInput,
  Wait,
  WaitTime,
} from 'aws-cdk-lib/aws-stepfunctions';
import { CallAwsService, LambdaInvoke } from 'aws-cdk-lib/aws-stepfunctions-tasks';
import { Construct } from 'constructs';
import type { EnvironmentConfiguration } from '../../../environment-configuration.js';
import { DocumentPersistenceLambda } from './lambdas/document-persistence-lambda.js';
import { PreprocessingLambda } from './lambdas/preprocessing-lambda.js';

const RETRY_CONFIG = {
  TEXTRACT: {
    MAX_ATTEMPTS: 5,
    BACKOFF_RATE: 2.0,
    INTERVAL_SECONDS: 2,
  },
  LAMBDA: {
    MAX_ATTEMPTS: 6,
    BACKOFF_RATE: 2.0,
    INTERVAL_SECONDS: 2,
  },
} as const;

interface PreprocessingWorkflowProps extends EnvironmentConfiguration {
  stage: string;
  appName: string;
  dataTable: Table;
  documentsBucket: Bucket;
  vpc?: IVpc;
  vpcSubnets?: SubnetSelection;
  isDevelopmentEnv: boolean;
  removalPolicy: RemovalPolicy;
  routerFunction: LambdaFunction;
  generationWorkflowArn: string;
}

export class PreprocessingWorkflow extends Construct {
  constructor(scope: Construct, id: string, props: PreprocessingWorkflowProps) {
    super(scope, id);

    const preprocessorLambda = PreprocessingLambda.from(this, 'Preprocessor', { ...props });

    const documentPersistenceLambda = new DocumentPersistenceLambda(this, 'DocumentPersistence', props);

    const updateDocumentStatusProcessing = this.updateDocumentStatus(
      documentPersistenceLambda.function,
      DocumentStatus.PROCESSING,
    );

    const startTextractJob = this.createTextractCall(
      'StartTextractJob',
      'startDocumentTextDetection',
      {
        DocumentLocation: {
          S3Object: {
            'Bucket.$': '$.bucket',
            'Name.$': '$.key',
          },
        },
      },
      '$.textractJobId',
    );

    const waitForTextract = new Wait(this, 'WaitForTextract', {
      time: WaitTime.duration(Duration.seconds(10)),
    });

    const checkAndProcessTextract = this.createLambdaInvoke(
      'CheckAndProcessTextract',
      preprocessorLambda,
      {
        'matterId.$': '$.matterId',
        'documentId.$': '$.documentId',
        'type.$': '$.type',
        'textractJobId.$': '$.textractJobId.JobId',
      },
      '$.processingResult',
    );

    const updateDocumentStatusProcessed = this.updateDocumentStatus(
      documentPersistenceLambda.function,
      DocumentStatus.PROCESSED,
    );

    const updateDocumentStatusError = this.updateDocumentStatus(
      documentPersistenceLambda.function,
      DocumentStatus.ERROR,
      { 'errorMessage.$': '$.processingResult.Payload.message' },
    );

    const checkProcessingResult = new Choice(this, 'CheckProcessingResult')
      .when(
        Condition.stringEquals('$.processingResult.Payload.status', 'COMPLETED'),
        updateDocumentStatusProcessed.next(new Succeed(this, 'ProcessingComplete')),
      )
      .when(Condition.stringEquals('$.processingResult.Payload.status', 'IN_PROGRESS'), waitForTextract)
      .when(
        Condition.stringEquals('$.processingResult.Payload.status', 'THROTTLED'),
        new Wait(this, 'WaitForThrottling', {
          time: WaitTime.duration(Duration.seconds(30)),
        }).next(checkAndProcessTextract),
      )
      .when(
        Condition.stringEquals('$.processingResult.Payload.status', 'FAILED'),
        updateDocumentStatusError.next(
          new Fail(this, 'TextractJobFailed', {
            cause: 'Textract job failed',
            error: 'TextractJobFailure',
          }),
        ),
      )
      .otherwise(
        new Fail(this, 'UnknownProcessingStatus', {
          cause: 'Unknown processing status returned from Lambda',
          error: 'UnknownStatus',
        }),
      );

    const definition = updateDocumentStatusProcessing
      .next(startTextractJob)
      .next(waitForTextract)
      .next(checkAndProcessTextract)
      .next(checkProcessingResult);

    const stateMachine = new StateMachine(this, 'TextractStateMachine', {
      definitionBody: DefinitionBody.fromChainable(definition),
      stateMachineType: StateMachineType.STANDARD,
      stateMachineName: `${props.stage}-${props.appName}-preprocessing-workflow`,
      timeout: Duration.hours(2),
    });

    RuntimeConfig.ensure<IRuntimeBackendConfig>(this, RuntimeBackendConfigKey).config.preprocessingWorkflowArn =
      stateMachine.stateMachineArn;

    stateMachine.addToRolePolicy(
      new PolicyStatement({
        actions: ['textract:StartDocumentTextDetection'],
        resources: ['*'],
      }),
    );

    props.documentsBucket.grantRead(stateMachine);

    stateMachine.grantStartExecution(props.routerFunction);
  }

  private createTextractCall(
    id: string,
    action: string,
    parameters: Record<string, unknown>,
    resultPath?: string,
  ): CallAwsService {
    const task = new CallAwsService(this, id, {
      service: 'textract',
      action,
      parameters,
      iamResources: ['*'], // https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazontextract.html
      resultPath,
    });

    task.addRetry({
      errors: [
        'Textract.ThrottlingException',
        'Textract.ProvisionedThroughputExceededException',
        'Textract.ServiceException',
        'States.TaskFailed',
      ],
      interval: Duration.seconds(RETRY_CONFIG.TEXTRACT.INTERVAL_SECONDS),
      maxAttempts: RETRY_CONFIG.TEXTRACT.MAX_ATTEMPTS,
      backoffRate: RETRY_CONFIG.TEXTRACT.BACKOFF_RATE,
    });

    return task;
  }

  private createLambdaInvoke(
    id: string,
    lambdaFunction: LambdaFunction,
    payload: Record<string, unknown>,
    resultPath?: string,
  ): LambdaInvoke {
    const task = new LambdaInvoke(this, id, {
      lambdaFunction,
      payload: TaskInput.fromObject(payload),
      resultPath,
    });

    task.addRetry({
      errors: [
        'Lambda.ClientExecutionTimeoutException',
        'Lambda.ServiceException',
        'Lambda.AWSLambdaException',
        'Lambda.SdkClientException',
        'States.TaskFailed',
      ],
      interval: Duration.seconds(RETRY_CONFIG.LAMBDA.INTERVAL_SECONDS),
      maxAttempts: RETRY_CONFIG.LAMBDA.MAX_ATTEMPTS,
      backoffRate: RETRY_CONFIG.LAMBDA.BACKOFF_RATE,
    });

    return task;
  }

  private updateDocumentStatus(
    lambdaFunction: LambdaFunction,
    status: DocumentStatus,
    payload: Record<string, unknown> = {},
  ): LambdaInvoke {
    const task = new LambdaInvoke(this, `UpdateDocumentStatus${status}`, {
      lambdaFunction,
      payload: TaskInput.fromObject({
        'matterId.$': '$.matterId',
        'documentId.$': '$.documentId',
        status,
        ...payload,
      }),
      resultPath: '$.updateResult',
    });

    task.addRetry({
      errors: [
        'Lambda.ClientExecutionTimeoutException',
        'Lambda.ServiceException',
        'Lambda.AWSLambdaException',
        'Lambda.SdkClientException',
      ],
      interval: Duration.seconds(RETRY_CONFIG.LAMBDA.INTERVAL_SECONDS),
      maxAttempts: RETRY_CONFIG.LAMBDA.MAX_ATTEMPTS,
      backoffRate: RETRY_CONFIG.LAMBDA.BACKOFF_RATE,
    });

    return task;
  }
}
