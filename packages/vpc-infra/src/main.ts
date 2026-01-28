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

import { App, CfnGuardValidator, RuleSet } from ':wwpse-anz-coronator/common-constructs';
import { APP_NAME } from ':wwpse-anz-coronator/common-types';
import { RemovalPolicy } from 'aws-cdk-lib';
import { loadConfig } from './config/loader.js';
import { VpcStack } from './stacks/vpc-stack.js';

const stage = process.env.STAGE;
if (!stage) {
  throw new Error('No stage specified');
}

const config = await loadConfig(stage);

const region = config.region || process.env.CDK_DEFAULT_REGION;
const account = config.account || process.env.CDK_DEFAULT_ACCOUNT;

const namespace = `${stage}-${region}-${APP_NAME}-vpc`;
const removalPolicy = config.isDevelopmentEnv ? RemovalPolicy.DESTROY : RemovalPolicy.RETAIN;
const vpcCidrBlock = config.vpcCidrBlock;

const app = new App({
  policyValidationBeta1: [new CfnGuardValidator(RuleSet.AWS_PROTOTYPING)],
});

// Use this to deploy your own sandbox environment (assumes your CLI credentials)
new VpcStack(app, `${APP_NAME}-vpc`, {
  stackName: namespace,
  env: {
    account,
    region,
  },
  stage,
  namespace,
  crossRegionReferences: true,
  removalPolicy,
  vpcCidrBlock,
});

app.synth();
