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

import { execSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from ':wwpse-anz-coronator/common-config';
import { APP_NAME } from ':wwpse-anz-coronator/common-types';
import { DescribeVpcEndpointsCommand, EC2Client } from '@aws-sdk/client-ec2';
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts';
import { createOrUpdatePolicy } from './util/createOrUpdateIamPolicy.js';
import { parsePolicyTemplate } from './util/parsePolicyTemplate.js';

const sts = new STSClient();
const ec2 = new EC2Client();

const stage = process.env.STAGE;
if (!stage) {
  throw new Error('No stage specified');
}

const getNetworkInterfacesForVpcEndpoint = async (endpointId: string) => {
  const command = new DescribeVpcEndpointsCommand({
    Filters: [
      {
        Name: 'vpc-endpoint-id',
        Values: [endpointId],
      },
    ],
  });
  const results = await ec2.send(command);
  if (!results.VpcEndpoints) {
    throw new Error(`No VPC endpoints found for ${endpointId}`);
  }
  return results.VpcEndpoints.flatMap((endpoint) => endpoint.NetworkInterfaceIds);
};

const config = await loadConfig(stage);

const bootstrap = async () => {
  const currentIdentity = await sts.send(new GetCallerIdentityCommand({}));
  if (!currentIdentity.Account) {
    throw new Error('Unable to determine current AWS account ID');
  }

  const accountId = currentIdentity.Account;
  if (!config.region) {
    throw new Error('No region specified');
  }

  const endpointArns = config.apiGatewayVpcEndpointId
    ? (await getNetworkInterfacesForVpcEndpoint(config.apiGatewayVpcEndpointId))
        .map((endpointId) => `"arn:aws:ec2:${config.region}:${accountId}:network-interface/${endpointId}"`)
        .join(',')
        // This will be put in an existing pair of quotes, so remove the first and last quotes
        .slice(1, -1)
    : '';

  const templateReplacements: Record<string, string> = {
    APP: APP_NAME,
    STAGE: stage,
    ACCOUNT: accountId,
    REGION: config.region,
    DOMAIN: `${stage}.${config.hostedZone?.zoneName}`,
    API_GATEWAY_VPC_ENDPOINT_ARNS: `${endpointArns}`,
    HOSTED_ZONE_ID: config.hostedZone?.hostedZoneId ?? '',
  };

  const directoryName = dirname(fileURLToPath(import.meta.url));
  const createOrUpdateTemplate = async (nameSuffix: string, fileName: string) => {
    console.log(`Creating/Updating ${nameSuffix} policy...`);
    const policyArn = await createOrUpdatePolicy(
      accountId,
      `${APP_NAME}-${stage}-${nameSuffix}`,
      parsePolicyTemplate(resolve(directoryName, fileName), templateReplacements),
    );
    console.log('done!');
    return policyArn;
  };

  // Includes apigateway:UpdateRestApiPolicy exception (https://github.com/serverless/serverless/issues/13075)
  const coreExecPolicyArn = await createOrUpdateTemplate('cfn-exec-core', 'exec-policy-core.json');
  const extraExecPolicyArn = await createOrUpdateTemplate('cfn-exec-extra', 'exec-policy-extra.json');
  await createOrUpdateTemplate('permission-boundary', 'permission-boundary.json');
  let endpointExecPolicyCommandString = '';
  if (config.apiGatewayVpcEndpointId) {
    const endpointExecPolicyArn = await createOrUpdateTemplate('cfn-exec-endpoint', 'exec-policy-endpoint.json');
    endpointExecPolicyCommandString = `--cloudformation-execution-policies ${endpointExecPolicyArn} `;
  }
  let hostedZoneExecPolicyCommandString = '';
  if (config.hostedZone?.hostedZoneId) {
    const hostedZoneExecPolicyArn = await createOrUpdateTemplate(
      'cfn-exec-hosted-zone',
      'exec-policy-hosted-zone.json',
    );
    hostedZoneExecPolicyCommandString = `--cloudformation-execution-policies ${hostedZoneExecPolicyArn} `;
  }

  console.log('Deploying main bootstrap');
  // Run the main bootstrap
  execSync(
    `npx cdk bootstrap --qualifier ${stage} ` +
      `--toolkit-stack-name "CDKToolkit-${APP_NAME}-${stage}" ` +
      `--tags "AppName=${APP_NAME}" ` +
      `--tags "StageName=${stage}" ` +
      `--cloudformation-execution-policies ${coreExecPolicyArn}  ` +
      `--cloudformation-execution-policies ${extraExecPolicyArn}  ` +
      `${endpointExecPolicyCommandString}` +
      `${hostedZoneExecPolicyCommandString}` +
      `--custom-permissions-boundary "${APP_NAME}-${stage}-permission-boundary"`,
    {
      cwd: resolve(directoryName, '../..'),
      stdio: 'inherit',
    },
  );

  console.log('Bootstrap complete');
};

bootstrap();
