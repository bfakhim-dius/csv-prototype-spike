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
import { type IRuntimeBackendConfig, RuntimeBackendConfigKey } from ':wwpse-anz-coronator/common-types';
import { CfnOutput, RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, BillingMode, Table, TableEncryption } from 'aws-cdk-lib/aws-dynamodb';
import type { IKey } from 'aws-cdk-lib/aws-kms';
import { Construct } from 'constructs';

export interface TableProps {
  removalPolicy?: RemovalPolicy;
  encryptionKey?: IKey;
  awsRegion: string;
  appName: string;
  stage: string;
}

export class DynamoDBTable extends Construct {
  table: Table;

  constructor(scope: Construct, id: string, props: TableProps) {
    super(scope, id);

    const tableName = `${props.stage}-${props.awsRegion}-${props.appName}-Data`;
    const removalPolicy = props.removalPolicy || RemovalPolicy.RETAIN;

    RuntimeConfig.ensure<IRuntimeBackendConfig>(this, RuntimeBackendConfigKey).config.dataTable = tableName;

    this.table = new Table(this, 'Table', {
      tableName,
      partitionKey: { name: 'PK', type: AttributeType.STRING },
      sortKey: { name: 'SK', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      removalPolicy,
      encryption: props.encryptionKey ? TableEncryption.CUSTOMER_MANAGED : TableEncryption.AWS_MANAGED,
      encryptionKey: props.encryptionKey,
      timeToLiveAttribute: 'ttl',
    });

    // Add GSI1 - First Global Secondary Index
    this.table.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: AttributeType.STRING },
    });

    // Add GSI2 - Second Global Secondary Index
    this.table.addGlobalSecondaryIndex({
      indexName: 'GSI2',
      partitionKey: { name: 'GSI2PK', type: AttributeType.STRING },
      sortKey: { name: 'GSI2SK', type: AttributeType.STRING },
    });

    // Add GSI3 - Third Global Secondary Index
    this.table.addGlobalSecondaryIndex({
      indexName: 'GSI3',
      partitionKey: { name: 'GSI3PK', type: AttributeType.STRING },
      sortKey: { name: 'GSI3SK', type: AttributeType.STRING },
    });

    new CfnOutput(this, 'TableName', {
      value: this.table.tableName,
      description: 'The name of the Data table',
    });

    new CfnOutput(this, 'TableArn', {
      value: this.table.tableArn,
      description: 'The ARN of the Data table',
    });
  }
}
