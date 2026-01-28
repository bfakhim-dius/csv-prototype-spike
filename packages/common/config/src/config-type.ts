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

import type { RemovalPolicy } from 'aws-cdk-lib';
import type { HostedZoneAttributes } from 'aws-cdk-lib/aws-route53';
import type { CfnWebACL } from 'aws-cdk-lib/aws-wafv2';

const SYDNEY_REGION = 'ap-southeast-2';
const allowed_regions = [SYDNEY_REGION] as const;

type REGION_TYPE = (typeof allowed_regions)[number];

export interface Configuration {
  /**
   * Specify a valid region to deploy to.
   * @default CDK_DEFAULT_REGION
   */
  region?: REGION_TYPE;

  /**
   * Specify an account to deploy to.
   * @default CDK_DEFAULT_ACCOUNT
   */
  account?: string;

  /**
   * Specify if this stage is for a development environment.
   * This will enable certain features.
   */
  isDevelopmentEnv: boolean;

  /**
   * The id of the VPC to use.
   */
  vpcId?: string;

  /**
   * A list of the VPC SubnetIds to use.
   */
  vpcSubnetIds?: string[];

  /**
   * A The API GW endpoint that AVA will use
   */
  apiGatewayVpcEndpointId?: string;

  /**
   * Activate Amazon Verified Access for the deployment.
   */
  ava?: boolean;

  /**
   * Whether we rely on WAF IP rules or not
   */

  wafIpListEnabled: boolean;

  /**
   * A list of CIDR blocks that will be allowed to access the solution.
   */
  allowedIpList: string[];

  /**
   * Configuration for the Route53 hosted zone. A record will be created in this
   * domain for the deployment.
   */
  hostedZone?: HostedZoneAttributes;

  /**
   * The removal policy controls what happens to the resource if it stops being
   * managed by CloudFormation.
   */
  removalPolicy: RemovalPolicy;

  /**
   * Documents to use in generation that aren't per-matter, i.e. practice manuals.
   */
  centralDocumentsBucketName?: string;

  /**
   * For development: turn off automatic triggering of generation dependencies.
   */
  dependentWorkflows: boolean;
}
