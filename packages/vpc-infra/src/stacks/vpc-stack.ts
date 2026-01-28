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

import { Principal, SecureBucket, SecureKey } from ':wwpse-anz-coronator/common-constructs';
import { Aws, CfnOutput, type RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import {
  FlowLogDestination,
  FlowLogTrafficType,
  GatewayVpcEndpoint,
  GatewayVpcEndpointAwsService,
  InterfaceVpcEndpointAwsService,
  SubnetType,
  Vpc,
} from 'aws-cdk-lib/aws-ec2';
import { BucketEncryption } from 'aws-cdk-lib/aws-s3';
import type { IConstruct } from 'constructs';
import { InterfaceEndpoint } from '../constructs/vpc/interface-endpoints.js';

export interface VpcStackProps {
  stage: string;
  namespace: string;
  removalPolicy: RemovalPolicy;
  vpcCidrBlock: string;
}

export class VpcStack extends Stack {
  /**
   * This override is used to ensure a deployment to 3 AZ's (the CDK default is 2), without the need
   * to specify an account ID to rely on account specific lookups. This does mean the solution
   * cannot be deployed to regions with less than 3 AZ's.
   */
  override get availabilityZones(): string[] {
    return [`${Aws.REGION}a`, `${Aws.REGION}b`, `${Aws.REGION}c`];
  }

  constructor(scope: IConstruct, id: string, props: VpcStackProps & StackProps) {
    super(scope, id, props);

    const key = new SecureKey(this, 'Key', {
      ...props,
      description: `KMS key for ${props.namespace} resources`,
      alias: `alias/${props.namespace}-key`,
      servicePrincipal: Principal.S3,
    });

    const logBucket = new SecureBucket(this, 'LogBucket', {
      ...props,
      bucketName: `${Aws.ACCOUNT_ID}-${props.namespace}-logs`,
      encryption: BucketEncryption.KMS,
      encryptionKey: key,
      namespace: props.namespace,
    });

    const vpcName = props.namespace;

    const vpc = new Vpc(this, 'Resource', {
      vpcName,
      cidr: props.vpcCidrBlock,
      maxAzs: 3,
      flowLogs: {
        AllLogs: {
          destination: FlowLogDestination.toS3(logBucket, 'vpcflow-logs/'),
          trafficType: FlowLogTrafficType.ALL,
        },
      },
      subnetConfiguration: [
        {
          name: SubnetType.PRIVATE_ISOLATED,
          subnetType: SubnetType.PRIVATE_ISOLATED,
          cidrMask: 23,
        },
      ],
    });

    new GatewayVpcEndpoint(this, 'S3GatewayVpcEndpoint', {
      vpc,
      service: GatewayVpcEndpointAwsService.S3,
    });

    new GatewayVpcEndpoint(this, 'DDBGatewayVpcEndpoint', {
      vpc,
      service: GatewayVpcEndpointAwsService.DYNAMODB,
    });

    const endpoints = InterfaceEndpoint.BuildVpcEndpoints(this, { vpc, vpcName, vpcCidrBlock: props.vpcCidrBlock });

    new CfnOutput(this, 'ApiGatewayVpcEndpointId', {
      value: endpoints[InterfaceVpcEndpointAwsService.APIGATEWAY.shortName].Endpoint.vpcEndpointId,
    }).overrideLogicalId('ApiGatewayVpcEndpointId');

    new CfnOutput(this, 'VpcIsolatedSubnetIds', {
      value: JSON.stringify(vpc.isolatedSubnets.map((s) => s.subnetId)),
    }).overrideLogicalId('VpcIsolatedSubnetIds');

    new CfnOutput(this, 'VpcId', {
      value: vpc.vpcId,
    }).overrideLogicalId('VpcId');
  }
}
