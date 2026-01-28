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
import { NodejsFunction, type NodejsFunctionProps, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import type { Bucket, IBucket } from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';
import type { EnvironmentConfiguration } from '../../../../environment-configuration.js';

interface ConverseLambdaProps extends EnvironmentConfiguration {
  stage: string;
  appName: string;
  dataTable: Table;
  documentsBucket: Bucket;
  vpc?: IVpc;
  vpcSubnets?: SubnetSelection;
  isDevelopmentEnv: boolean;
  centralDocumentsBucket: IBucket;
}

export abstract class ConverseLambda extends NodejsFunction {
  static from(scope: Construct, id: string, props: NodejsFunctionProps & ConverseLambdaProps): ConverseLambda {
    const lambdaFunction = new NodejsFunction(scope, `${id}Handler`, {
      ...props,
      functionName: `${props.stage}-${props.appName}-converse`,
      timeout: Duration.minutes(15),
      memorySize: 512,
      entry: url.fileURLToPath(new URL('converse.function.ts', import.meta.url)),
      environment: props._powertoolsSetup,
      ...props._lambdaProps,
    });

    props._appEnvironment.grantReadConfig(lambdaFunction);
    props.dataTable.grantReadWriteData(lambdaFunction);
    props.documentsBucket.grantRead(lambdaFunction);
    props.centralDocumentsBucket.grantRead(lambdaFunction);

    return lambdaFunction;
  }
}
