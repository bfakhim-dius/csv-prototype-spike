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
import { Annotations, CfnOutput, Duration, Stack } from 'aws-cdk-lib';
import {
  AccessLogField,
  AccessLogFormat,
  type AuthorizationType,
  EndpointType,
  LambdaRestApi,
  type LambdaRestApiProps,
  LogGroupLogDestination,
  MethodLoggingLevel,
  type Resource,
  ResponseType,
} from 'aws-cdk-lib/aws-apigateway';
import type { Certificate } from 'aws-cdk-lib/aws-certificatemanager';
import { type IVpc, InterfaceVpcEndpoint } from 'aws-cdk-lib/aws-ec2';
import { Grant, type IGrantable } from 'aws-cdk-lib/aws-iam';
import { AnyPrincipal, Effect, PolicyDocument, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Architecture, Code, Function as LambdaFunction, type Runtime, Tracing } from 'aws-cdk-lib/aws-lambda';
import { LogGroup } from 'aws-cdk-lib/aws-logs';
import { Construct, type IConstruct } from 'constructs';
import { WebAcl } from './regional-waf.js';
import { RuntimeConfig } from './runtime-config.js';

const API_RESOURCE_NAME = 'api';

export interface RestApiProps {
  readonly apiName: string;
  readonly handler: string;
  readonly handlerFilePath: string;
  readonly functionName?: string;
  readonly runtime: Runtime;
  readonly defaultAuthorizationType: AuthorizationType;

  /**
   * The endpoint type of the API or its custom domain name.
   *
   * @default EndpointType.EDGE
   */
  endpointType?: EndpointType;

  /**
   * The VPC that the API Gateway will be installed into.
   *
   * Only used for `endpointType: EndpointType.PRIVATE`
   */
  vpc?: IVpc;

  /**
   * The ID of the VPC endpoint used to connect to API Gateway.
   *
   * Only used for `endpointType: EndpointType.PRIVATE`
   */
  apiGatewayVpcEndpointId?: string;

  /**
   * Applies more relaxed security settings for a development environment
   *
   * @default false
   */
  isDevelopmentEnv?: boolean;

  /**
   * Environment variables to pass to the Lambda function
   */
  environment?: Record<string, string>;

  namespace: string;
  allowedIpList?: string[];
  domainName?: string;
  certificate?: Certificate;
  stage: string;
  wafIpListEnabled: boolean;
}

type Writable<T> = { -readonly [P in keyof T]: T[P] };

export class RestApi extends Construct {
  public readonly api: LambdaRestApi;
  public readonly routerFunction: LambdaFunction;
  // public readonly vpcEndpoint: InterfaceVpcEndpoint;

  public get url(): string {
    return this.api.url;
  }

  public get arn(): string {
    return Stack.of(this).formatArn({
      service: 'apigateway',
      resource: `/restapis/${this.api.restApiId}/stages/${this.api.deploymentStage.stageName}`,
    });
  }

  private readonly requestAuthorizationType!: AuthorizationType;

  constructor(scope: IConstruct, id: string, props: RestApiProps) {
    super(scope, id);

    this.requestAuthorizationType = props.defaultAuthorizationType;
    const logGroup = new LogGroup(this, 'ApiLogGroup');

    // TODO: should this be a NodejsFunction so we can set bundling options?
    this.routerFunction = new LambdaFunction(this, `${id}Handler`, {
      ...props,
      timeout: Duration.seconds(30),
      runtime: props.runtime,
      handler: props.handler,
      functionName: props.functionName,
      architecture: Architecture.ARM_64,
      code: Code.fromAsset(props.handlerFilePath),
      tracing: Tracing.ACTIVE,
      environment: {
        AWS_CONNECTION_REUSE_ENABLED: '1',
        ...(props.environment || {}),
      },
    });

    const restApiProps: Writable<LambdaRestApiProps> = {
      restApiName: `${props.namespace}-api`,
      handler: this.routerFunction,
      proxy: false,

      deployOptions: {
        stageName: props.stage,
        loggingLevel: MethodLoggingLevel.INFO,
        accessLogDestination: new LogGroupLogDestination(logGroup),
        accessLogFormat: this.getAccessLogFormat(props.namespace),
      },
    };

    if (props.domainName && props.certificate) {
      restApiProps.domainName = {
        domainName: props.domainName,
        certificate: props.certificate,
      };
      restApiProps.disableExecuteApiEndpoint = true;
    }

    if (props.endpointType?.toString() === EndpointType.PRIVATE.toString()) {
      // The API GW need to be deployed with private VPC endpoint
      // Make sure VPC and API GW endpoint is specified
      if (!props.apiGatewayVpcEndpointId) {
        Annotations.of(this).addError(
          `Missing VPC configuration. When deploying private API Gateway (when endpointType = 'PRIVATE') "vpcEndpointId" and "endpointType" must be specified.`,
        );
      } else {
        // Attach the VPC Endpoint to the API
        // Specify endpointConfiguration when the endpointType is PRIVATE or REGIONAL
        // No need to specify endpointConfiguration when endpointType is EDGE since that's the default
        const endpoint = InterfaceVpcEndpoint.fromInterfaceVpcEndpointAttributes(this, 'vpce', {
          vpcEndpointId: props.apiGatewayVpcEndpointId,
          port: 443,
        });

        restApiProps.endpointConfiguration = {
          types: [EndpointType.PRIVATE],
          vpcEndpoints: [endpoint],
        };

        // Only allow calls to the API via the VPC Endpoint
        restApiProps.policy = new PolicyDocument({
          statements: [
            new PolicyStatement({
              principals: [new AnyPrincipal()],
              actions: ['execute-api:Invoke'],
              resources: ['execute-api:/*'],
              effect: Effect.DENY,
              conditions: {
                StringNotEquals: {
                  'aws:SourceVpce': endpoint.vpcEndpointId,
                },
              },
            }),
            new PolicyStatement({
              principals: [new AnyPrincipal()],
              actions: ['execute-api:Invoke'],
              resources: ['execute-api:/*'],
              effect: Effect.ALLOW,
            }),
          ],
        });
      }
    }

    // Specify endpointConfiguration when the endpointType is PRIVATE or REGIONAL
    // No need to specify endpointConfiguration when endpointType is EDGE since that's the default
    if (props.endpointType === EndpointType.REGIONAL) {
      restApiProps.endpointConfiguration = {
        types: [EndpointType.REGIONAL],
      };
    }

    this.api = new LambdaRestApi(this, 'Api', restApiProps);

    this.defineMethods();

    const webAcl = new WebAcl(this, 'ApiWebAcl', {
      namespace: props.namespace,
      isDevelopmentEnv: props.isDevelopmentEnv,
      allowedIpList: props.allowedIpList,
      vpc: props.vpc,
      wafIpListEnabled: props.wafIpListEnabled,
    });

    webAcl.associateRestApi(this.api);

    const apiUrl =
      props.domainName && props.certificate
        ? `https://${props.domainName}/${API_RESOURCE_NAME}`
        : `${this.api.url}${API_RESOURCE_NAME}`;
    RuntimeConfig.ensure<IRuntimeUiConfig>(this, RuntimeUiConfigKey).config.httpApis = {
      ...RuntimeConfig.ensure<IRuntimeUiConfig>(this, RuntimeUiConfigKey).config.httpApis!,
      [props.apiName]: apiUrl,
    };

    new CfnOutput(Stack.of(this), 'ApiUrl', {
      value: apiUrl,
    });
  }

  private defineMethods(): void {
    const addPrivateMethod = (resource: Resource, ...httpMethods: string[]) => {
      for (const httpMethod of httpMethods) {
        resource.addMethod(httpMethod, undefined, {
          authorizationType: this.requestAuthorizationType,
        });
      }
    };

    const addPublicMethod = (resource: Resource, httpMethod: string) => {
      resource.addMethod(httpMethod);
    };

    // api
    const apiRes = this.api.root.addResource(API_RESOURCE_NAME);

    // api/{proxy+}
    const apiProxy = apiRes.addProxy({ anyMethod: false });

    addPrivateMethod(apiProxy, 'GET', 'POST', 'PUT', 'DELETE', 'PATCH');

    /*
       This sets the correct response headers when the Authorizer Lambda rejects the call.
       If this is not configured, a cross origin consumer would be blocked
       from receiving the 401 response.
     */
    this.api.addGatewayResponse('UnauthorizedResponse', {
      type: ResponseType.UNAUTHORIZED,
      statusCode: '401',
      responseHeaders: {
        'Access-Control-Allow-Origin': 'method.request.header.Origin',
        'Access-Control-Allow-Credentials': "'true'",
      },
    });
  }

  /**
   * Function returns the access-log-format for the API Gateway.
   * This enables API Gateway to publish API level logs in JSON format,
   * which can be used to build CloudWatch widgets & dashboard.
   */
  private getAccessLogFormat = (namespace: string) =>
    AccessLogFormat.custom(
      JSON.stringify({
        _aws: {
          CloudWatchMetrics: [
            {
              Dimensions: [['ApiName', 'Stage', 'Method']],
              Metrics: [
                { Name: 'count', Unit: 'Count' },
                {
                  Name: 'latency',
                  Unit: 'Milliseconds',
                },
                {
                  Name: 'integrationLatency',
                  Unit: 'Milliseconds',
                },
                { Name: `status_${AccessLogField.contextStatus()}`, Unit: 'Count' },
              ],
              Namespace: namespace,
            },
          ],
          Timestamp: AccessLogField.contextRequestTimeEpoch(),
        },
        ApiName: AccessLogField.contextPath(),
        Stage: AccessLogField.contextStage(),
        count: 1,
        latency: AccessLogField.contextResponseLatency(),
        integrationLatency: AccessLogField.contextIntegrationLatency(),
        Method: AccessLogField.contextHttpMethod(),
        ApiId: AccessLogField.contextApiId(),
        RequestId: AccessLogField.contextRequestId(),
        ExtendedRequestId: AccessLogField.contextExtendedRequestId(),
        [`status_${AccessLogField.contextStatus()}`]: 1,
      }),
    );

  public grantInvokeAccess(grantee: IGrantable) {
    this.arn &&
      Grant.addToPrincipal({
        grantee,
        actions: ['execute-api:Invoke'],
        resourceArns: [this.api.arnForExecuteApi('*', '/*', '*')],
      });
  }
}
