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

import type { GenerationStatus } from ':wwpse-anz-coronator/common-types';
import type { Table } from 'aws-cdk-lib/aws-dynamodb';
import type { IVpc, SubnetSelection } from 'aws-cdk-lib/aws-ec2';
import type { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { TaskInput } from 'aws-cdk-lib/aws-stepfunctions';
import { LambdaInvoke, type LambdaInvokeJsonataProps } from 'aws-cdk-lib/aws-stepfunctions-tasks';
import type { Construct } from 'constructs';
import type { EnvironmentConfiguration } from '../../../../environment-configuration.js';

interface GenerationPersistenceStepProps extends EnvironmentConfiguration {
  stage: string;
  appName: string;
  dataTable: Table;
  vpc?: IVpc;
  vpcSubnets?: SubnetSelection;
  isDevelopmentEnv: boolean;
  status: GenerationStatus;
  handler: NodejsFunction;
  inputs?: Record<string, string>;
}

export class GenerationPersistenceStep extends LambdaInvoke {
  static from(
    scope: Construct,
    id: string,
    props: Omit<LambdaInvokeJsonataProps, 'lambdaFunction'> & GenerationPersistenceStepProps,
  ) {
    return LambdaInvoke.jsonata(scope, id, {
      ...props,
      lambdaFunction: props.handler,
      stateName: `Persist: ${props.status}`,
      comment: 'Generation -- persist to db',
      payload: TaskInput.fromObject({
        params: '{% $params %}',
        status: props.status,
        ...props.inputs,
      }),
    });
  }
}
