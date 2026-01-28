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
import { AnyPrincipal, Effect, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import type { IKey } from 'aws-cdk-lib/aws-kms';
import {
  BlockPublicAccess,
  Bucket,
  BucketAccessControl,
  BucketEncryption,
  type BucketProps,
  ObjectOwnership,
} from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';
import { Principal, SecureKey } from './secure-key.js';

export interface SecureBucketProps extends Omit<BucketProps, 'blockPublicAccess' | 'accessControl' | 'enforceSSL'> {
  removalPolicy: RemovalPolicy;
  namespace: string;
}

/**
 * Secure S3 Bucket
 *
 * This Construct creates a bucket that:
 * * Has S3 Managed Encryption enabled
 * * Has all public access blocked
 * * Enforces TLS access only
 * * Rejects clients that do not use SigV4
 * * Disables object ACLs by default. Bucket owner owns all objects.
 */
export class SecureBucket extends Bucket {
  constructor(scope: Construct, id: string, props?: SecureBucketProps) {
    const secureProps: BucketProps = {
      ...props,
      encryption: props?.encryption !== undefined ? props?.encryption : BucketEncryption.KMS,
      encryptionKey: getEncryptionKey(scope, id, props),
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      objectOwnership: props?.objectOwnership ? props.objectOwnership : ObjectOwnership.BUCKET_OWNER_ENFORCED,
      accessControl: BucketAccessControl.PRIVATE,
      enforceSSL: true,
    };

    super(scope, id, secureProps);

    this.addToResourcePolicy(
      new PolicyStatement({
        sid: 'Deny requests that do not use SigV4',
        effect: Effect.DENY,
        principals: [new AnyPrincipal()],
        actions: ['s3:*'],
        resources: [this.bucketArn, this.arnForObjects('*')],
        conditions: {
          StringNotEquals: {
            's3:signatureversion': 'AWS4-HMAC-SHA256',
          },
        },
      }),
    );
  }
}

function getEncryptionKey(scope: Construct, id: string, props?: SecureBucketProps): IKey | undefined {
  if (props?.encryption === BucketEncryption.S3_MANAGED) return undefined;

  if (props?.encryption === BucketEncryption.KMS && props?.encryptionKey === undefined) {
    return getNewKMSEncryptionKey(scope, id, props!);
  }

  if (props?.encryptionKey !== undefined || props?.encryption !== undefined) {
    return props?.encryptionKey;
  }

  return getNewKMSEncryptionKey(scope, id, props!);
}

function getNewKMSEncryptionKey(scope: Construct, id: string, props: SecureBucketProps) {
  return new SecureKey(scope, `${id}KmsKey`, {
    alias: `${props.namespace}/${id}EncryptionKey`,
    description: 'CMK to be applied to the bucket',
    removalPolicy: props.removalPolicy,
    servicePrincipal: Principal.S3,
  });
}
