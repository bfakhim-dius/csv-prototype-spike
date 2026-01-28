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

import type { CfnKey, IKey } from 'aws-cdk-lib/aws-kms';

/**
 * READ AND UNDERSTAND THIS BEFORE USING THIS FUNCTION
 *
 * The policy lockout check in KMS is designed to ensure that a KMS key can always be
 * managed. See https://docs.aws.amazon.com/kms/latest/developerguide/key-policy-default.html#prevent-unmanageable-key
 * for an explanation of this. In this case, the check is failing incorrectly because
 * of the way the App and Stage tags are used in conjunction with the permission
 * boundaries. The specific error message that is observed during deployment is
 * "The new key policy will not allow you to update the key policy in the future".
 * This flag tells KMS to ignore this check. Only use this in scenarios where it
 * is known to be safe to do so. If the permissions policies are changed in future
 * this should be considered. Additionally, if the default key policy is changed
 * regarding the admin access to a key, then this is a very unsafe call.
 *
 * @param key The KMS to bypass the safety check on
 */
// eslint-disable-next-line camelcase
export const unsafe__bypassKeySafetyCheck = (key: IKey) => {
  (key.node.defaultChild as CfnKey).bypassPolicyLockoutSafetyCheck = true;
};
