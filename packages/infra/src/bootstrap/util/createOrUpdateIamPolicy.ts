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
  CreatePolicyCommand,
  CreatePolicyVersionCommand,
  DeletePolicyVersionCommand,
  IAMClient,
  ListPolicyVersionsCommand,
} from '@aws-sdk/client-iam';

const MAX_POLICY_VERSIONS = 5;

const iam = new IAMClient();

export const createOrUpdatePolicy = async (accountId: string, policyName: string, policyDocument: string) => {
  const policyArn = `arn:aws:iam::${accountId}:policy/${policyName}`;
  try {
    // This will throw an exception if the role doesn't exist, with the creation logic kicking in there
    const versions = await iam.send(
      new ListPolicyVersionsCommand({
        PolicyArn: policyArn,
      }),
    );

    if (versions.Versions?.length === MAX_POLICY_VERSIONS) {
      // Remove the oldest version so we can add a new one
      await iam.send(
        new DeletePolicyVersionCommand({
          PolicyArn: policyArn,
          VersionId: versions.Versions[versions.Versions.length - 1].VersionId,
        }),
      );
    }

    await iam.send(
      new CreatePolicyVersionCommand({
        PolicyArn: policyArn,
        PolicyDocument: policyDocument,
        SetAsDefault: true,
      }),
    );

    // biome-ignore lint/suspicious/noExplicitAny: <explanation>
  } catch (e: any) {
    try {
      if (e.Error.Code === 'NoSuchEntity') {
        // The policy doesn't exist so create it
        await iam.send(
          new CreatePolicyCommand({
            PolicyName: policyName,
            PolicyDocument: policyDocument,
          }),
        );
      } else {
        throw e;
      }
      // biome-ignore lint/suspicious/noExplicitAny: <explanation>
    } catch (createError: any) {
      console.error('Failed to create');
      throw createError;
    }
  }

  return policyArn;
};
