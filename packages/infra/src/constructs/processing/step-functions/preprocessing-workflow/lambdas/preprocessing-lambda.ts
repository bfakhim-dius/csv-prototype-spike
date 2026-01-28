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
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import type { Bucket } from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';
import type { EnvironmentConfiguration } from '../../../../environment-configuration.js';

interface PreprocessingLambdaProps extends EnvironmentConfiguration {
  stage: string;
  appName: string;
  dataTable: Table;
  documentsBucket: Bucket;
  vpc?: IVpc;
  vpcSubnets?: SubnetSelection;
  isDevelopmentEnv: boolean;
}

export class PreprocessingLambda extends NodejsFunction {
  static from(scope: Construct, id: string, props: PreprocessingLambdaProps): NodejsFunction {
    const lambdaFunction = new NodejsFunction(scope, `${id}Handler`, {
      ...props,
      timeout: Duration.minutes(10),
      functionName: `${props.stage}-${props.appName}-preprocessing`,
      memorySize: 1024,
      entry: url.fileURLToPath(new URL('preprocessing-function.ts', import.meta.url)),
      environment: props._powertoolsSetup,
      ...props._lambdaProps,
    });

    props._appEnvironment.grantReadConfig(lambdaFunction);
    props.dataTable.grantReadWriteData(lambdaFunction);
    props.documentsBucket.grantReadWrite(lambdaFunction);
    lambdaFunction.addToRolePolicy(
      new PolicyStatement({
        actions: ['textract:GetDocumentTextDetection'],
        resources: ['*'],
      }),
    );

    return lambdaFunction;
  }
}
