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

import { PolicyStatement, ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import { Key, type KeyProps } from 'aws-cdk-lib/aws-kms';
import type { Construct } from 'constructs';
import { unsafe__bypassKeySafetyCheck } from '../util/bypassKeyCheck.js';

export enum Principal {
  S3 = 's3.amazonaws.com',
  DynamoDB = 'dynamodb.amazonaws.com',
  Bedrock = 'bedrock.amazonaws.com',
}

export interface SecureKeyProps extends KeyProps {
  servicePrincipal: Principal;
}
/**
 * Secure KMS key
 *
 * This Construct creates a key that:
 * * Has enabled key rotation
 * * Has policy statement to Encrypt, Decrypt, ReEncrypt, GenerateDataKey and DescribeKey
 * * Implements unsafe__bypassKeySafetyCheck
 */
export class SecureKey extends Key {
  constructor(scope: Construct, id: string, props?: SecureKeyProps) {
    const secureProps: KeyProps = {
      ...props,
      enableKeyRotation: true,
    };

    super(scope, id, secureProps);

    if (props !== undefined) {
      this.addToResourcePolicy(
        new PolicyStatement({
          sid: `Allow use of the key in ${props.servicePrincipal}`,
          principals: [new ServicePrincipal(props.servicePrincipal)],
          actions: ['kms:Encrypt', 'kms:Decrypt', 'kms:ReEncrypt*', 'kms:GenerateDataKey*', 'kms:DescribeKey'],
          resources: ['*'],
        }),
      );
    }
    unsafe__bypassKeySafetyCheck(this);
  }
}
