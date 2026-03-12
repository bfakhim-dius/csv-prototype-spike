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

import {
  InterfaceVpcEndpoint,
  InterfaceVpcEndpointAwsService,
  type IVpc,
  Peer,
  Port,
  SecurityGroup,
  SubnetType,
} from 'aws-cdk-lib/aws-ec2';
import { AwsCustomResource, AwsCustomResourcePolicy, PhysicalResourceId } from 'aws-cdk-lib/custom-resources';
import { Construct } from 'constructs';

const interfaceEndpoints = [
  // observed use
  InterfaceVpcEndpointAwsService.STEP_FUNCTIONS,
  InterfaceVpcEndpointAwsService.CLOUDWATCH_LOGS,
  InterfaceVpcEndpointAwsService.APIGATEWAY,
  InterfaceVpcEndpointAwsService.BEDROCK_RUNTIME,
  InterfaceVpcEndpointAwsService.TEXTRACT,
  InterfaceVpcEndpointAwsService.APPCONFIGDATA,

  // questionable? no metrics
  InterfaceVpcEndpointAwsService.LAMBDA,
  InterfaceVpcEndpointAwsService.CLOUDWATCH_MONITORING,
  InterfaceVpcEndpointAwsService.KMS,
  InterfaceVpcEndpointAwsService.STS,
  InterfaceVpcEndpointAwsService.XRAY,
  InterfaceVpcEndpointAwsService.APPCONFIG,
  InterfaceVpcEndpointAwsService.BEDROCK,

  // SSM connect from EC2 instances (development)
  InterfaceVpcEndpointAwsService.SSM,
  InterfaceVpcEndpointAwsService.SSM_MESSAGES,
  InterfaceVpcEndpointAwsService.EC2_MESSAGES,
];

export interface InterfaceEndpointProps {
  service: InterfaceVpcEndpointAwsService;
  vpc: IVpc;
  vpcName: string;
  vpcCidrBlock: string;
}

export class InterfaceEndpoint extends Construct {
  public readonly SecurityGroup: SecurityGroup;
  public readonly Endpoint: InterfaceVpcEndpoint;

  constructor(scope: Construct, id: string, props: InterfaceEndpointProps) {
    super(scope, id);

    this.SecurityGroup = new SecurityGroup(this, 'SecurityGroup', {
      vpc: props.vpc,
      securityGroupName: `${props.vpcName}-${props.service.shortName}-sg`,
      allowAllOutbound: false,
    });

    // Replicate what CDK would do if we allowed it to automatically associate the sg with the endpoint (with open: true),
    // but explicitly use `vpcCidrBlock` to work around AwsSolutionsPack bug with the EC23 CDK Nag rule. See
    // https://github.com/cdklabs/cdk-nag/blob/main/RULES.md#awssolutions and search for AwsSolutions-EC23 for the details
    // of this rule.
    this.SecurityGroup.addIngressRule(Peer.ipv4(props.vpcCidrBlock), Port.tcp(443));

    this.Endpoint = new InterfaceVpcEndpoint(this, 'Resource', {
      service: props.service,
      vpc: props.vpc,
      open: false,
      privateDnsEnabled: true,
      securityGroups: [this.SecurityGroup],
      subnets: props.vpc.selectSubnets({ subnetGroupName: SubnetType.PRIVATE_ISOLATED }),
    });

    const action = {
      service: 'EC2',
      action: 'createTags',
      parameters: {
        Resources: [this.Endpoint.vpcEndpointId],
        Tags: [{ Key: 'Name', Value: props.service.name }],
      },
      physicalResourceId: PhysicalResourceId.of(`Tag_${props.service.shortName}`),
    };

    new AwsCustomResource(this, 'VpcEndpointServiceTagCustomResource', {
      onCreate: action,
      onUpdate: action,
      policy: AwsCustomResourcePolicy.fromSdkCalls({ resources: AwsCustomResourcePolicy.ANY_RESOURCE }),
    });
  }

  static BuildVpcEndpoints(
    scope: Construct,
    props: Omit<InterfaceEndpointProps, 'service'>,
  ): Record<string, InterfaceEndpoint> {
    const results: Record<string, InterfaceEndpoint> = {};
    for (const service of interfaceEndpoints) {
      results[service.shortName] = new InterfaceEndpoint(scope, `${service.shortName}Endpoint`, { service, ...props });
    }
    return results;
  }
}
