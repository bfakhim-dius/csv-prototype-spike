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

import * as url from 'node:url';
import {
  AwsIntegration,
  type CfnRestApi,
  ContentHandling,
  type IntegrationResponse,
  type MethodResponse,
  Model,
  PassthroughBehavior,
  type RestApi,
} from 'aws-cdk-lib/aws-apigateway';
import { Role, ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import type { IConstruct } from 'constructs';
import { StaticWebsite } from '../../core/index.js';

export interface UiThroughApiGatewayProps {
  /**
   * The API Gateway REST API that will host the website
   */
  api: RestApi;

  /**
   * The URL prefix where the website will be reachable.
   *
   * @default '/'
   */
  apiPrefix?: string;

  /**
   * Content Security Policy `connect-src`.
   *
   * Any string you pass here will be added to the `connect-src`
   * part of the `Content-Security-Policy` header.
   */
  otherConnectSrc?: string;

  /**
   * Content Security Policy `img-src`.
   *
   * Any string you pass here will be added to the `img-src`
   * part of the `Content-Security-Policy` header.
   */
  otherImageSrc?: string;

  /**
   * Content Security Policy `frame-src`.
   *
   * Any string you pass here will be added to the `frame-src`
   * part of the `Content-Security-Policy` header.
   */
  otherFrameSrc?: string;

  /**
   * Content Security Policy `script-src`.
   *
   * Any string you pass here will be added to the `script-src`
   * part of the `Content-Security-Policy` header.
   */
  otherScriptSrc?: string;
}

/**
 * Hosts a website on API Gateway
 */
export class UiThroughApiGateway extends StaticWebsite {
  public readonly api: RestApi;

  constructor(scope: IConstruct, id: string, props: UiThroughApiGatewayProps) {
    super(scope, id, {
      websiteFilePath: url.fileURLToPath(new URL('../../../../../../dist/packages/ui/bundle', import.meta.url)),
    });

    this.api = props.api;
    const apiResource = props.apiPrefix ? props.api.root.addResource(props.apiPrefix) : props.api.root;

    const integrationRole = new Role(this, 'RoleWebsiteApiGatewayS3Integration', {
      assumedBy: new ServicePrincipal('apigateway.amazonaws.com'),
    });

    this.websiteBucket.grantRead(integrationRole);

    const integrationResponses: IntegrationResponse[] = [
      {
        statusCode: '200',
        responseParameters: {
          'method.response.header.Content-Type': 'integration.response.header.Content-Type',
          'method.response.header.Content-Length': 'integration.response.header.Content-Length',
          'method.response.header.Date': 'integration.response.header.Date',
          'method.response.header.Content-Security-Policy': `'${this.createCSPHeaders(
            props.otherConnectSrc,
            props.otherImageSrc,
            props.otherFrameSrc,
            props.otherScriptSrc,
          )}'`,
          'method.response.header.X-Frame-Options': "'DENY'",
          'method.response.header.X-Content-Type-Options': "'nosniff'",
          'method.response.header.Strict-Transport-Security': "'max-age=47304000; includeSubDomains'",
          'method.response.header.Cache-Control': "'no-store, no-cache'",
        },
      },
      {
        statusCode: '403',
        responseTemplates: {
          'application/json': JSON.stringify({
            message: 'Page not found',
          }),
        },
      },
      {
        statusCode: '404',
        responseTemplates: {
          'application/json': JSON.stringify({
            message: 'Page not found',
          }),
        },
      },
    ];

    // Create the name prefix for the integration as <bucketName>/.
    const bucketPrefix = `${this.websiteBucket.bucketName}/`;
    const webRootIntegration = new AwsIntegration({
      service: 's3',
      integrationHttpMethod: 'GET',
      path: `${bucketPrefix}/index.html`.replace(/\/+/g, '/'), // Remove double forward slashes
      options: {
        credentialsRole: integrationRole,
        requestParameters: {
          'integration.request.header.Accept': 'method.request.header.Accept',
          'integration.request.header.Content-Type': 'method.request.header.Content-Type',
        },
        contentHandling: ContentHandling.CONVERT_TO_TEXT,
        passthroughBehavior: PassthroughBehavior.WHEN_NO_TEMPLATES,
        integrationResponses,
      },
    });

    const methodResponses: MethodResponse[] = [
      {
        statusCode: '200',
        responseModels: { 'application/json': Model.EMPTY_MODEL },
        responseParameters: {
          'method.response.header.Content-Type': true,
          'method.response.header.Content-Length': true,
          'method.response.header.Date': true,
          'method.response.header.Content-Security-Policy': true,
          'method.response.header.X-Content-Type-Options': true,
          'method.response.header.X-Frame-Options': true,
          'method.response.header.X-XSS-Protection': true,
          'method.response.header.Strict-Transport-Security': true,
          'method.response.header.Cache-Control': true,
        },
      },
    ];

    const publicMethods: IConstruct[] = [];

    publicMethods.push(
      apiResource.addMethod('GET', webRootIntegration, {
        requestParameters: {
          'method.request.header.Accept': true,
          'method.request.header.Content-Type': true,
        },
        methodResponses,
      }),
    );

    const websiteApiResource = apiResource.addProxy({
      anyMethod: false,
    });

    const webIntegration = new AwsIntegration({
      service: 's3',
      integrationHttpMethod: 'GET',
      path: `${bucketPrefix}/{proxy}`.replace(/\/+/g, '/'), // Remove double forward slashes
      options: {
        credentialsRole: integrationRole,
        requestParameters: {
          'integration.request.path.proxy': 'method.request.path.proxy',
          'integration.request.header.Accept': 'method.request.header.Accept',
          'integration.request.header.Content-Type': 'method.request.header.Content-Type',
        },
        contentHandling: ContentHandling.CONVERT_TO_TEXT,
        passthroughBehavior: PassthroughBehavior.WHEN_NO_TEMPLATES,
        requestTemplates: {
          // If the requested path doesn't contain a period (i.e., it does not have an
          // extension), assume routing is handled by the React app and return index.html.
          'application/json': `
            #if(!$input.params('proxy').contains('.'))
              #set($context.requestOverride.path.proxy = 'index.html')
            #end
          `,
        },
        integrationResponses,
      },
    });
    publicMethods.push(
      websiteApiResource.addMethod('GET', webIntegration, {
        requestParameters: {
          'method.request.path.proxy': true,
          'method.request.header.Accept': true,
          'method.request.header.Content-Type': true,
        },
        methodResponses,
      }),
    );

    // The L2 construct does not allow to amend the Binary Media types
    // Need to use the L1 escape hatch
    const cfnApi = props.api.node.defaultChild as CfnRestApi;
    cfnApi.binaryMediaTypes = ['image/png', 'image/gif', 'image/x-icon', 'image/webp', '*/*'];
  }

  private createCSPHeaders(
    otherConnectSrc?: string,
    otherImageSrc?: string,
    otherFrameSrc?: string,
    otherScriptSrc?: string,
  ): string {
    const cspRules = [
      `default-src 'self' *.amazonaws.com`,
      'object-src blob:',
      `connect-src 'self' *.amazonaws.com *.amazoncognito.com ${otherConnectSrc ?? ''}`,
      `img-src 'self' *.amazonaws.com ${otherImageSrc ?? ''} data:`,
      `script-src 'self' *.amazonaws.com ${otherScriptSrc ?? ''} blob:`, // 'unsafe-eval' and 'unsafe-inline' are not needed for react with chunk inlining disabled
      `style-src 'self' 'unsafe-inline'`, // Styles are still inlined by react. TODO: Look into hashing or nonceing solutions
      `frame-src 'self' ${otherFrameSrc ?? ''} blob:`,
      `font-src 'self' data:`,
      `frame-ancestors 'none'`,
    ];

    return cspRules.join('; ');
  }
}
