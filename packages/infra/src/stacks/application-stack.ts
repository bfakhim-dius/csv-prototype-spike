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
  Api,
  RuntimeConfig,
  UiThroughApiGateway,
  UserIdentity,
  VerifiedAccess,
} from ':wwpse-anz-coronator/common-constructs';
import {
  type IRuntimeBackendConfig,
  type IRuntimeUiConfig,
  RuntimeBackendConfigKey,
  RuntimeUiConfigKey,
} from ':wwpse-anz-coronator/common-types';
import { Annotations, CfnOutput, Duration, type RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { EndpointType } from 'aws-cdk-lib/aws-apigateway';
import {
  Application,
  ConfigurationContent,
  DeploymentStrategy,
  Environment,
  HostedConfiguration,
  RolloutStrategy,
} from 'aws-cdk-lib/aws-appconfig';
import { Certificate, CertificateValidation } from 'aws-cdk-lib/aws-certificatemanager';
import { type IVpc, Subnet, type SubnetSelection, Vpc } from 'aws-cdk-lib/aws-ec2';
import { Architecture, Runtime, Tracing } from 'aws-cdk-lib/aws-lambda';
import { OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import {
  ARecord,
  CnameRecord,
  HostedZone,
  type HostedZoneAttributes,
  type IHostedZone,
  RecordTarget,
} from 'aws-cdk-lib/aws-route53';
import { ApiGateway } from 'aws-cdk-lib/aws-route53-targets';
import { AwsCustomResource, AwsCustomResourcePolicy, PhysicalResourceId } from 'aws-cdk-lib/custom-resources';
import type { Construct } from 'constructs';
import { Processing } from '../constructs/processing/processing.js';

interface ApplicationProps {
  awsRegion: string;
  appName: string;
  stage: string;
  removalPolicy: RemovalPolicy;
  isDevelopmentEnv: boolean;
  allowedIpList?: string[];
  vpcId?: string;
  vpcSubnetIds?: string[];
  apiGatewayVpcEndpointId?: string;
  hostedZone?: HostedZoneAttributes;
  ava?: boolean;
  wafIpListEnabled: boolean;
  centralDocumentsBucketName?: string;
  dependentWorkflows: boolean;
  appVersion: string;
}

export class ApplicationStack extends Stack {
  constructor(scope: Construct, id: string, props: StackProps & ApplicationProps) {
    super(scope, id, props);

    let vpc: IVpc | undefined;
    let vpcSubnets: SubnetSelection | undefined;

    if (props.vpcId && props.vpcSubnetIds) {
      vpc = Vpc.fromLookup(this, 'vpc', {
        vpcId: props.vpcId,
      });

      vpcSubnets = {
        subnets: props.vpcSubnetIds.map((id) => Subnet.fromSubnetId(this, id, id)),
      };

      Annotations.of(scope).acknowledgeWarning('@aws-cdk/aws-ec2:noSubnetRouteTableId');
    }

    RuntimeConfig.ensure<IRuntimeBackendConfig>(this, RuntimeBackendConfigKey).config.dependentWorkflows =
      props.dependentWorkflows;
    RuntimeConfig.ensure<IRuntimeUiConfig>(this, RuntimeUiConfigKey).config.awsRegion = props.awsRegion;

    RuntimeConfig.ensure<IRuntimeBackendConfig>(this, RuntimeBackendConfigKey).config.version = props.appVersion;
    RuntimeConfig.ensure<IRuntimeUiConfig>(this, RuntimeUiConfigKey).config.version = props.appVersion;

    const _powertoolsSetup = {
      STAGE: props.stage,
      APP_NAME: props.appName,
      POWERTOOLS_SERVICE_NAME: 'API',
      POWERTOOLS_METRICS_NAMESPACE: 'API',
      POWERTOOLS_METRICS_DISABLED: props.isDevelopmentEnv ? 'true' : 'false',
      POWERTOOLS_LOG_LEVEL: props.isDevelopmentEnv ? 'DEBUG' : 'INFO',
      NODE_OPTIONS: props.isDevelopmentEnv ? '--enable-source-maps --stack-trace-limit=100' : '', // see https://docs.aws.amazon.com/lambda/latest/dg/typescript-exceptions.html
      // rarely, an exception pops up showing up from our use of top-level await to import app config.
      // this is probably a regression from node 18.x to 22.x but does not harm prototype functioning.
      AWS_XRAY_CONTEXT_MISSING: 'IGNORE_ERROR',
    };

    const _lambdaProps = {
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      tracing: Tracing.ACTIVE,
      bundling: {
        sourceMap: true,
        format: OutputFormat.ESM,
        mainFields: ['module', 'main'],
        banner: "import { createRequire } from 'module';const require = createRequire(import.meta.url);",
      },
    };

    const application = new Application(this, 'AppConfig', {
      applicationName: `${props.stage}-${props.awsRegion}-${props.appName}`,
    });
    const environment = new Environment(this, 'Environment', { application, environmentName: props.stage });
    const stack = Stack.of(this);
    const config = new HostedConfiguration(this, 'Config', {
      application,
      name: 'RuntimeConfig',
      content: ConfigurationContent.fromInlineJson(
        stack.toJsonString(RuntimeConfig.ensure<IRuntimeBackendConfig>(this, RuntimeBackendConfigKey).config),
      ),
      deploymentStrategy: new DeploymentStrategy(this, 'DeploymentStrategy', {
        rolloutStrategy: RolloutStrategy.linear({
          growthFactor: 100,
          deploymentDuration: Duration.minutes(0),
          finalBakeTime: Duration.minutes(0),
        }),
      }),
    });
    environment.addDeployment(config);

    if (props.ava && !props.hostedZone && !props.hostedZone) {
      Annotations.of(this).addError(
        'Missing Hosted Zone configuration. When deploying with AVA, a custom domain is required.',
      );
    }

    // We can host in a custom domain, or let it be undefined to use the api gateway
    // domain.
    let hostedZone: IHostedZone | undefined;
    let domainPrefix: string | undefined;
    let domainName: string | undefined;
    let customCallbacks: string[] | undefined;
    let customDomainProps: { domainName: string; certificate: Certificate } | undefined;

    if (props.hostedZone) {
      hostedZone = HostedZone.fromHostedZoneAttributes(this, 'DelegatingZone', {
        hostedZoneId: props.hostedZone.hostedZoneId,
        zoneName: props.hostedZone.zoneName,
      });

      domainPrefix = props.stage;
      domainName = `${domainPrefix}.${props.hostedZone.zoneName}`.toLowerCase();

      const certificate = new Certificate(this, 'WebappCert', {
        domainName,
        validation: CertificateValidation.fromDns(hostedZone),
      });

      customCallbacks = [
        `https://${domainName}/`, // We need to allow the UI auth to work
        `https://${domainName}/oauth2/idpresponse`, // And the Verified Access OIDC integration
      ];

      customDomainProps = { domainName, certificate };
    }

    const identity = new UserIdentity(this, 'identity', {
      ...props,
      customCallbacks,
    });

    let vpcEndpointNetworkInterfaceIds: string[] | undefined;

    if (props.apiGatewayVpcEndpointId) {
      const response = new AwsCustomResource(this, 'DescribeApiGatewayVpcEndpoint', {
        onCreate: {
          service: 'EC2',
          action: 'describeVpcEndpoints',
          parameters: {
            VpcEndpointIds: [props.apiGatewayVpcEndpointId],
          },
          physicalResourceId: PhysicalResourceId.of(props.apiGatewayVpcEndpointId),
        },
        policy: AwsCustomResourcePolicy.fromSdkCalls({ resources: AwsCustomResourcePolicy.ANY_RESOURCE }),
      });

      vpcEndpointNetworkInterfaceIds = [0, 1, 2].map((i) =>
        response.getResponseField(`VpcEndpoints.0.NetworkInterfaceIds.${i}`),
      );
    }

    const api = new Api(this, 'api', {
      ...props,
      ...customDomainProps,
      namespace: `${props.stage}-${props.awsRegion}-${props.appName}`,
      endpointType: props.hostedZone ? EndpointType.PRIVATE : EndpointType.REGIONAL,
      functionName: `${props.stage}-${props.appName}-api`,
      environment: _powertoolsSetup,
      vpc,
      // Don't allow the external IP addresses here if using AVA
      allowedIpList: props.ava ? [] : props.allowedIpList,
    });

    new Processing(this, 'processing', {
      ...props,
      _appEnvironment: environment,
      _powertoolsSetup,
      _lambdaProps,
      routerFunction: api.routerFunction,
      vpc,
      vpcSubnets,
    });

    environment.grantReadConfig(api.routerFunction);
    api.grantInvokeAccess(identity.identityPool.authenticatedRole);

    new UiThroughApiGateway(this, 'ui', {
      api: api.api,
      otherConnectSrc: props.isDevelopmentEnv ? 'http://localhost:8080' : '',
    });

    if (vpc && customDomainProps && hostedZone && vpcEndpointNetworkInterfaceIds) {
      if (props.ava) {
        const verifiedAccess = new VerifiedAccess(this, 'verifiedAccess', {
          ...props,
          namespace: `${props.stage}-${props.awsRegion}-${props.appName}`,
          vpc,
          vpcEndpointNetworkInterfaceIds,
          userIdentity: identity,
          ...customDomainProps,
        });
        if (!verifiedAccess.verifedAccessEndpoint) {
          throw new Error('VerifiedAccessEndpoint ');
        }
        new CnameRecord(this, 'WebappCname', {
          zone: hostedZone,
          recordName: domainPrefix,
          ttl: Duration.minutes(1),
          domainName: verifiedAccess.verifedAccessEndpoint?.attrEndpointDomain || '',
        });
      } else {
        new ARecord(this, 'Dns', {
          zone: hostedZone,
          target: RecordTarget.fromAlias(new ApiGateway(api.api)),
          recordName: props.stage,
        });
      }

      new CfnOutput(this, 'WebappEndpoint', {
        value: `https://${domainName}`,
      });
    }
  }
}
