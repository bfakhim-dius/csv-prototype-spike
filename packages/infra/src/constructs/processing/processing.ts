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

import { Principal, RuntimeConfig, SecureBucket, SecureKey } from ':wwpse-anz-coronator/common-constructs';
import {
  type IRuntimeBackendConfig,
  type IRuntimeUiConfig,
  RuntimeBackendConfigKey,
  RuntimeUiConfigKey,
} from ':wwpse-anz-coronator/common-types';
import { Aws, CfnOutput, type RemovalPolicy, Stack } from 'aws-cdk-lib';
import type { IVpc, SubnetSelection } from 'aws-cdk-lib/aws-ec2';
import type { Function as LambdaFunction } from 'aws-cdk-lib/aws-lambda';
import { Bucket, BucketEncryption, HttpMethods } from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { DynamoDBTable } from '../dynamodb-table.js';
import type { EnvironmentConfiguration } from '../environment-configuration.js';
import { GenerationWorkflow } from './step-functions/generation-workflow/generation-workflow.js';
import { PreprocessingWorkflow } from './step-functions/preprocessing-workflow/preprocessing-workflow.js';

interface ProcessingProps extends EnvironmentConfiguration {
  stage: string;
  appName: string;
  awsRegion: string;
  removalPolicy: RemovalPolicy;
  isDevelopmentEnv: boolean;
  vpc?: IVpc;
  vpcSubnets?: SubnetSelection;
  routerFunction: LambdaFunction;
  centralDocumentsBucketName?: string;
}

export class Processing extends Construct {
  constructor(scope: Construct, id: string, props: ProcessingProps) {
    super(scope, id);

    // Create a shared KMS key for both S3 bucket and Bedrock Flow
    const sharedEncryptionKey = new SecureKey(this, 'SharedEncryptionKey', {
      ...props,
      description: `Shared KMS key for ${props.appName} ${props.stage} resources`,
      alias: `alias/${props.stage}-${props.appName}-shared-key`,
      servicePrincipal: Principal.S3,
    });

    //TODO: restrict root account accessing this key

    const accessLogsBucket = new SecureBucket(this, 'DocumentsAccessLogsBucket', {
      ...props,
      bucketName: `${Aws.ACCOUNT_ID}-${props.appName}-${props.stage}-${Aws.REGION}-document-logs`,
      encryption: BucketEncryption.KMS,
      encryptionKey: sharedEncryptionKey,
      namespace: `${props.appName}-${props.stage}`,
      serverAccessLogsPrefix: 'logs-access-logs/',
    });

    const documentsBucket = new SecureBucket(this, 'ProcessingDocumentBucket', {
      ...props,
      bucketName: `${Aws.ACCOUNT_ID}-${props.appName}-${props.stage}-${Aws.REGION}-document-bucket`,
      encryption: BucketEncryption.KMS,
      encryptionKey: sharedEncryptionKey,
      namespace: `${props.appName}-${props.stage}`,
      cors: [
        {
          allowedHeaders: ['Content-Type', 'x-amz-date', 'Authorization', 'x-api-key'],
          allowedMethods: [HttpMethods.GET, HttpMethods.POST],
          allowedOrigins: ['*'], // TODO restrict this to the domain address
          exposedHeaders: ['ETag', 'Content-Length', 'Content-Type'],
          maxAge: 3000,
        },
      ],
      // Configure server access logging to the logs bucket
      serverAccessLogsBucket: accessLogsBucket,
      serverAccessLogsPrefix: 'document-bucket-access-logs/',
    });

    // Create or reference central documents bucket
    const centralDocumentsBucket = props.centralDocumentsBucketName
      ? Bucket.fromBucketName(this, 'CentralDocumentsBucket', props.centralDocumentsBucketName)
      : new SecureBucket(this, 'CentralDocumentsBucket', {
          ...props,
          bucketName: `${Aws.ACCOUNT_ID}-${props.appName}-${props.stage}-${Aws.REGION}-central-documents`,
          encryption: BucketEncryption.KMS,
          encryptionKey: sharedEncryptionKey,
          namespace: `${props.appName}-${props.stage}`,
          serverAccessLogsBucket: accessLogsBucket,
          serverAccessLogsPrefix: 'central-documents-access-logs/',
        });

    RuntimeConfig.ensure<IRuntimeBackendConfig>(this, RuntimeBackendConfigKey).config.centralDocumentsBucketName =
      centralDocumentsBucket.bucketName;
    RuntimeConfig.ensure<IRuntimeUiConfig>(this, RuntimeUiConfigKey).config.centralDocumentsBucketName =
      centralDocumentsBucket.bucketName;

    RuntimeConfig.ensure<IRuntimeBackendConfig>(this, RuntimeBackendConfigKey).config.documentsBucketName =
      documentsBucket.bucketName;
    RuntimeConfig.ensure<IRuntimeUiConfig>(this, RuntimeUiConfigKey).config.documentsBucketName =
      documentsBucket.bucketName;

    new CfnOutput(this, 'DocumentBucketName', {
      value: documentsBucket.bucketName,
      description: 'Name of the S3 bucket for document storage',
    });

    new CfnOutput(this, 'CentralDocumentsBucketName', {
      value: centralDocumentsBucket.bucketName,
      description: 'Name of the S3 bucket for central documents storage',
    });

    // Create DynamoDB table
    const dataTable = new DynamoDBTable(this, 'DataTable', {
      ...props,
      encryptionKey: sharedEncryptionKey,
    }).table;

    new CfnOutput(this, 'dataTable', {
      value: dataTable.tableName,
      description: 'Name of the DynamoDB table',
    });

    // Grant permissions to the API Lambda using the resources from Processing
    dataTable.grantReadWriteData(props.routerFunction);
    documentsBucket.grantReadWrite(props.routerFunction);
    centralDocumentsBucket.grantRead(props.routerFunction);
    sharedEncryptionKey.grantDecrypt(props.routerFunction);

    // new BedrockFlows(this, 'BedrockFlows', {
    //   ...props,
    //   documentsBucket: this.documentsBucket,
    //   sharedEncryptionKey: this.sharedEncryptionKey,
    // });

    const generationWorkflowName = `${props.stage}-${props.appName}-generation-workflow`;
    // avoid cycle by allowing children of this workflow to be granted executed to start this workflow
    const generationWorkflowArn = `arn:aws:states:${Stack.of(this).region}:${Stack.of(this).account}:stateMachine:${generationWorkflowName}`;

    new PreprocessingWorkflow(this, 'PreprocessingWorkflow', {
      ...props,
      dataTable,
      documentsBucket,
      generationWorkflowArn,
    });

    new GenerationWorkflow(this, 'GenerationWorkflow', {
      ...props,
      dataTable,
      documentsBucket,
      centralDocumentsBucket,
      generationWorkflowName,
      generationWorkflowArn,
    });
  }
}
