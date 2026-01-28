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

import * as url from 'node:url';
import { Duration } from 'aws-cdk-lib';
import type { Table } from 'aws-cdk-lib/aws-dynamodb';
import type { IVpc, SubnetSelection } from 'aws-cdk-lib/aws-ec2';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import type { Function as LambdaFunction } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Construct } from 'constructs';
import type { EnvironmentConfiguration } from '../../../../environment-configuration.js';

interface DocumentPersistenceLambdaProps extends EnvironmentConfiguration {
  stage: string;
  appName: string;
  dataTable: Table;
  vpc?: IVpc;
  vpcSubnets?: SubnetSelection;
  isDevelopmentEnv: boolean;
  generationWorkflowArn: string;
}

export class DocumentPersistenceLambda extends Construct {
  function: LambdaFunction;

  constructor(scope: Construct, id: string, props: DocumentPersistenceLambdaProps) {
    super(scope, id);

    this.function = new NodejsFunction(this, `${id}Handler`, {
      ...props,
      functionName: `${props.stage}-${props.appName}-document-persistence`,
      timeout: Duration.seconds(30),
      entry: url.fileURLToPath(new URL('document-persistence.function.ts', import.meta.url)),
      environment: props._powertoolsSetup,
      ...props._lambdaProps,
    });

    props.dataTable.grantReadWriteData(this.function);
    props._appEnvironment.grantReadConfig(this.function);

    this.function.addToRolePolicy(
      new PolicyStatement({
        actions: ['states:StartExecution'],
        resources: [props.generationWorkflowArn],
      }),
    );
  }
}
