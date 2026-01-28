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

import { type IRuntimeUiConfig, RuntimeUiConfigKey } from ':wwpse-anz-coronator/common-types';
import { IdentityPool, UserPoolAuthenticationProvider } from '@aws-cdk/aws-cognito-identitypool-alpha';
import { CfnOutput, Duration, Lazy, type RemovalPolicy, Stack } from 'aws-cdk-lib';
import {
  AccountRecovery,
  CfnManagedLoginBranding,
  CfnUserPoolDomain,
  FeaturePlan,
  Mfa,
  OAuthScope,
  UserPool,
  type UserPoolClient,
} from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';
import { UiThroughApiGateway } from '../app/index.js';
import { RuntimeConfig } from './runtime-config.js';

const WEB_CLIENT_ID = 'WebClient';

interface UserIdentityProps {
  awsRegion: string;
  appName: string;
  stage: string;
  removalPolicy: RemovalPolicy;
  isDevelopmentEnv: boolean;
  customCallbacks?: string[];
}

/**
 * Creates a UserPool and Identity Pool with sane defaults configured intended for usage from a web client.
 */
export class UserIdentity extends Construct {
  public readonly region: string;
  public readonly identityPool: IdentityPool;
  public readonly userPool: UserPool;
  public readonly userPoolClient: UserPoolClient;
  public readonly userPoolDomain: CfnUserPoolDomain;
  public readonly domainPrefix: string;
  public get endpoint(): string {
    return `https://${this.userPoolDomain.domain}.auth.${this.region}.amazoncognito.com`;
  }
  public get issuer(): string {
    return `https://cognito-idp.${this.region}.amazonaws.com/${this.userPool.userPoolId}`;
  }

  constructor(scope: Construct, id: string, props: UserIdentityProps) {
    super(scope, id);

    this.domainPrefix = `${props.stage}-${props.awsRegion}-${props.appName}`;
    this.region = Stack.of(this).region;
    this.userPool = this.createUserPool(props.isDevelopmentEnv);
    this.userPoolDomain = this.createUserPoolDomain(this.userPool);
    this.userPoolClient = this.createUserPoolClient(this.userPool, props.customCallbacks);
    this.identityPool = this.createIdentityPool(this.userPool, this.userPoolClient);
    this.createManagedLoginBranding(this.userPool, this.userPoolClient, this.userPoolDomain);

    RuntimeConfig.ensure<IRuntimeUiConfig>(this, RuntimeUiConfigKey).config.cognitoProps = {
      region: Stack.of(this).region,
      identityPoolId: this.identityPool.identityPoolId,
      userPoolId: this.userPool.userPoolId,
      userPoolWebClientId: this.userPoolClient.userPoolClientId,
      userPoolWebClientSecret: this.userPoolClient.userPoolClientSecret.unsafeUnwrap(),
    };

    new CfnOutput(this, `${id}-UserPoolId`, {
      value: this.userPool.userPoolId,
    });

    new CfnOutput(this, `${id}-IdentityPoolId`, {
      value: this.identityPool.identityPoolId,
    });
  }

  private createUserPool = (isDevelopmentEnv: boolean) =>
    new UserPool(this, 'UserPool', {
      userPoolName: this.domainPrefix,
      deletionProtection: !isDevelopmentEnv,
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
        tempPasswordValidity: Duration.days(3),
      },
      mfa: Mfa.OPTIONAL,
      featurePlan: FeaturePlan.ESSENTIALS,
      mfaSecondFactor: { sms: true, otp: true },
      signInCaseSensitive: false,
      signInAliases: { username: true, email: true },
      accountRecovery: AccountRecovery.EMAIL_ONLY,
      selfSignUpEnabled: false,
      standardAttributes: {
        phoneNumber: { required: false },
        email: { required: true },
        givenName: { required: true },
        familyName: { required: true },
      },
      autoVerify: {
        email: true,
        phone: true,
      },
      keepOriginal: {
        email: true,
        phone: true,
      },
    });

  private createUserPoolDomain = (userPool: UserPool) =>
    new CfnUserPoolDomain(this, 'UserPoolDomain', {
      domain: `${this.domainPrefix}-${Stack.of(this).account}`,
      userPoolId: userPool.userPoolId,
      managedLoginVersion: 2,
    });

  private createUserPoolClient = (userPool: UserPool, customCallbacks?: string[]) => {
    const maybeCustomDomainCallback = customCallbacks ?? [];
    const lazilyComputedCallbackUrls = Lazy.list({
      produce: () =>
        ['http://localhost:4200/'].concat(
          this.findUiThroughApiGateway().map((u) => u.api.url),
          ...maybeCustomDomainCallback,
        ),
    });

    return userPool.addClient(WEB_CLIENT_ID, {
      authFlows: {
        userPassword: true,
        userSrp: true,
        user: true,
      },
      oAuth: {
        flows: {
          authorizationCodeGrant: true,
        },
        scopes: [OAuthScope.EMAIL, OAuthScope.OPENID, OAuthScope.PROFILE],
        callbackUrls: lazilyComputedCallbackUrls,
        logoutUrls: lazilyComputedCallbackUrls,
      },
      preventUserExistenceErrors: true,
      generateSecret: true,
    });
  };

  private createIdentityPool = (userPool: UserPool, userPoolClient: UserPoolClient) => {
    const identityPool = new IdentityPool(this, 'IdentityPool');

    identityPool.addUserPoolAuthentication(
      new UserPoolAuthenticationProvider({
        userPool,
        userPoolClient,
      }),
    );

    return identityPool;
  };

  private createManagedLoginBranding = (
    userPool: UserPool,
    userPoolClient: UserPoolClient,
    userPoolDomain: CfnUserPoolDomain,
  ) => {
    new CfnManagedLoginBranding(this, 'ManagedLoginBranding', {
      userPoolId: userPool.userPoolId,
      clientId: userPoolClient.userPoolClientId,
      useCognitoProvidedValues: true,
    }).node.addDependency(userPoolClient, userPool, userPoolDomain);
  };

  private findUiThroughApiGateway = (): UiThroughApiGateway[] =>
    Stack.of(this)
      .node.findAll()
      .filter((child) => child instanceof UiThroughApiGateway);
}
