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

import { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';
import { fromCognitoIdentityPool } from '@aws-sdk/credential-provider-cognito-identity';
import type { AwsCredentialIdentity, AwsCredentialIdentityProvider } from '@smithy/types';
import { AwsClient } from 'aws4fetch';
import { useCallback, useState } from 'react';
import { useAuth } from 'react-oidc-context';
import { useRuntimeConfig } from './useRuntimeConfig';

// Credential expiration grace time before considering credentials as expired
const CREDENTIAL_EXPIRY_OFFSET_MILLIS = 30 * 1000;

export const useSigV4 = () => {
  const { cognitoProps, awsRegion } = useRuntimeConfig();
  const { user } = useAuth();

  const [cachedCredentials, setCachedCredentials] = useState<{
    [key: string]: AwsCredentialIdentity;
  }>({});

  const withCachedCredentials = useCallback(
    async (provider: AwsCredentialIdentityProvider, ...cacheKeys: string[]): Promise<AwsCredentialIdentity> => {
      const key = `sigv4/${cacheKeys.join('/')}`;
      const cachedCreds = cachedCredentials[key];
      if (cachedCreds?.expiration && cachedCreds.expiration.getTime() > Date.now() + CREDENTIAL_EXPIRY_OFFSET_MILLIS) {
        return cachedCreds;
      }
      const credentials = await provider();
      setCachedCredentials((prev) => ({ ...prev, [key]: credentials }));
      return credentials;
    },
    [cachedCredentials, setCachedCredentials],
  );

  return useCallback(
    async (input: RequestInfo | URL, init?: RequestInit | undefined) => {
      if (!cognitoProps) {
        throw new Error('cognitoProps is undefined!');
      }
      if (!user?.id_token) {
        throw new Error('user.id_token is undefined!');
      }

      const credentialsFromCognitoIdentityPool = fromCognitoIdentityPool({
        client: new CognitoIdentityClient({ region: cognitoProps.region }),
        identityPoolId: cognitoProps.identityPoolId,
        logins: {
          [`cognito-idp.${cognitoProps.region}.amazonaws.com/${cognitoProps.userPoolId}`]: user.id_token,
        },
      });
      const cognitoidentity = new CognitoIdentityClient({
        credentials: credentialsFromCognitoIdentityPool,
      });
      const credential = await withCachedCredentials(
        cognitoidentity.config.credentials,
        cognitoProps.identityPoolId,
        user.profile.sub,
      );
      const awsClient = new AwsClient({
        ...credential,
        service: 'execute-api',
        region: awsRegion,
      });
      return awsClient.fetch(input, init);
    },
    [cognitoProps, user?.id_token, user?.profile.sub, withCachedCredentials],
  );
};
