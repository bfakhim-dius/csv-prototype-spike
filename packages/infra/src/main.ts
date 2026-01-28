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

import { loadConfig, loadManifest } from ':wwpse-anz-coronator/common-config';
import { App, CfnGuardValidator, RuleSet } from ':wwpse-anz-coronator/common-constructs';
import { APP_NAME } from ':wwpse-anz-coronator/common-types';
import { Tags } from 'aws-cdk-lib';
import { ApplicationStack } from './stacks/application-stack.js';

const stage = process.env.STAGE;
if (!stage) {
  throw new Error('No stage specified');
}

const config = await loadConfig(stage);

const region = config?.region || process.env.CDK_DEFAULT_REGION;
if (!region) {
  throw new Error('No region specified');
}
const account = config?.account || process.env.CDK_DEFAULT_ACCOUNT;

const { version: appVersion } = loadManifest();

const app = new App({
  policyValidationBeta1: [
    new CfnGuardValidator(RuleSet.AWS_PROTOTYPING),
    // new CfnGuardValidator(RuleSet.CFN_NAG),
    // new CfnGuardValidator(RuleSet.WELL_ARCHITECTED_SECURITY),
  ],
  context: {
    '@aws-cdk/core:permissionsBoundary': {
      name: `${APP_NAME}-${stage}-permission-boundary`,
    },
    '@aws-cdk/core:bootstrapQualifier': stage,
  },
});
Tags.of(app).add('App', APP_NAME);
Tags.of(app).add('Stage', stage);

// Use this to deploy your own sandbox environment (assumes your CLI credentials)
new ApplicationStack(app, APP_NAME, {
  ...config,
  stackName: `${stage}-${region}-${APP_NAME}`,
  env: {
    account,
    region,
  },
  crossRegionReferences: true,
  awsRegion: region,
  appName: APP_NAME,
  appVersion,
  stage,
});

app.synth();
