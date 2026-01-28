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

import fs from 'node:fs';
import url from 'node:url';
import { Fn } from 'aws-cdk-lib';
import type { Certificate } from 'aws-cdk-lib/aws-certificatemanager';
import {
  CfnVerifiedAccessEndpoint,
  CfnVerifiedAccessGroup,
  CfnVerifiedAccessInstance,
  CfnVerifiedAccessTrustProvider,
  type IVpc,
  SecurityGroup,
} from 'aws-cdk-lib/aws-ec2';
import { LogGroup } from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';
import { WebAcl } from './regional-waf.js';
import type { UserIdentity } from './user-identity.js';

export interface VerifiedAccessProps {
  namespace: string;
  isDevelopmentEnv: boolean;
  vpc: IVpc;
  vpcEndpointNetworkInterfaceIds: string[];
  userIdentity: UserIdentity;
  certificate: Certificate;
  domainName: string;
  allowedIpList?: string[];
  wafIpListEnabled: boolean;
}

export class VerifiedAccess extends Construct {
  public readonly verifedAccessEndpoint: CfnVerifiedAccessEndpoint | undefined;

  constructor(scope: Construct, id: string, props: VerifiedAccessProps) {
    super(scope, id);

    const tp = new CfnVerifiedAccessTrustProvider(this, 'SSOTrustProvider', {
      description: 'Access to web app',
      trustProviderType: 'user',
      policyReferenceName: `${props.namespace}-webapp`.replace(/-/g, '_').slice(0, 31), // 32 character limit on the length
      userTrustProviderType: 'oidc',
      oidcOptions: {
        authorizationEndpoint: `${props.userIdentity.endpoint}/oauth2/authorize`,
        clientId: props.userIdentity.userPoolClient.userPoolClientId,
        clientSecret: props.userIdentity.userPoolClient.userPoolClientSecret.unsafeUnwrap(),
        scope: 'openid',
        issuer: props.userIdentity.issuer,
        tokenEndpoint: `${props.userIdentity.endpoint}/oauth2/token`,
        userInfoEndpoint: `${props.userIdentity.endpoint}/oauth2/userInfo`,
      },
      tags: [{ key: 'Name', value: `${props.namespace}-webapp-access` }],
    });

    const logGroup = new LogGroup(this, 'InstanceLogs', {});

    // AVA Instance, connecting the trust provider to the group (and its policy) below.
    const instance = new CfnVerifiedAccessInstance(this, 'WebappInstance', {
      description: 'Instance for web app',
      loggingConfigurations: {
        cloudWatchLogs: { enabled: true, logGroup: logGroup.logGroupName },
        includeTrustContext: true,
      },
      verifiedAccessTrustProviderIds: [tp.attrVerifiedAccessTrustProviderId],
      tags: [{ key: 'Name', value: `${props.namespace}-webapp-instance` }],
    });

    // The access group allows a Cedar policy to be evaluated against
    // claims from the idp.
    const group = new CfnVerifiedAccessGroup(this, 'WebappUsers', {
      description: 'Access for web app',
      policyDocument: fs
        .readFileSync(url.fileURLToPath(new URL('./verified-access-policy.cedar', import.meta.url)))
        .toString(),
      policyEnabled: true,
      verifiedAccessInstanceId: instance.attrVerifiedAccessInstanceId,
      tags: [{ key: 'Name', value: `${props.namespace}-webapp-users` }],
    });

    const avaSecurityGroup = new SecurityGroup(this, 'AVASG', {
      vpc: props.vpc,
    });

    if (props.vpcEndpointNetworkInterfaceIds) {
      this.verifedAccessEndpoint = new CfnVerifiedAccessEndpoint(this, 'WebappEndpoint', {
        description: `${props.namespace} webapp endpoint`,
        applicationDomain: props.domainName,
        domainCertificateArn: props.certificate.certificateArn,
        endpointDomainPrefix: 'ava',
        attachmentType: 'vpc',
        // We can use an NLB pointing at the IPs of the ENIs if we want to. Pointing to just an ENI
        // is a bit easier, and this is a demonstration.
        endpointType: 'network-interface',
        networkInterfaceOptions: {
          networkInterfaceId: Fn.select(0, props.vpcEndpointNetworkInterfaceIds),
          port: 443,
          protocol: 'https',
        },
        verifiedAccessGroupId: group.attrVerifiedAccessGroupId,
        securityGroupIds: [avaSecurityGroup.securityGroupId],
        tags: [{ key: 'Name', value: `${props.namespace}-webapp` }],
      });
    }

    // Don't pass the VPC to this as this is for the public endpoint.
    const webAcl = new WebAcl(this, 'AvaWebAcl', {
      ...props,
      namespace: `${props.namespace}-ava`,
    });

    webAcl.associateVerifiedAccessInstance(instance);
  }
}
