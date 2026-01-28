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

import { App, Stack } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { AuthorizationType, EndpointType } from 'aws-cdk-lib/aws-apigateway';

import { Api, UiThroughApiGateway } from '../../../common/constructs/src/app/index.js';

describe('Api', () => {
  describe.each`
    stage     | namespace | endpointType             | functionName | wafIpListEnabled | allowedIpList       | otherConnectSrc
    ${'test'} | ${'test'} | ${EndpointType.PRIVATE}  | ${'api'}     | ${false}         | ${[]}               | ${''}
    ${'test'} | ${'test'} | ${EndpointType.REGIONAL} | ${'api'}     | ${false}         | ${[]}               | ${''}
    ${'test'} | ${'test'} | ${EndpointType.EDGE}     | ${'api'}     | ${false}         | ${[]}               | ${''}
    ${'test'} | ${'test'} | ${EndpointType.PRIVATE}  | ${'api'}     | ${true}          | ${[]}               | ${''}
    ${'test'} | ${'test'} | ${EndpointType.REGIONAL} | ${'api'}     | ${true}          | ${[]}               | ${''}
    ${'test'} | ${'test'} | ${EndpointType.EDGE}     | ${'api'}     | ${true}          | ${[]}               | ${''}
    ${'test'} | ${'test'} | ${EndpointType.PRIVATE}  | ${'api'}     | ${false}         | ${['127.0.0.1/32']} | ${''}
    ${'test'} | ${'test'} | ${EndpointType.REGIONAL} | ${'api'}     | ${false}         | ${['127.0.0.1/32']} | ${''}
    ${'test'} | ${'test'} | ${EndpointType.EDGE}     | ${'api'}     | ${false}         | ${['127.0.0.1/32']} | ${''}
    ${'test'} | ${'test'} | ${EndpointType.PRIVATE}  | ${'api'}     | ${true}          | ${['127.0.0.1/32']} | ${''}
    ${'test'} | ${'test'} | ${EndpointType.REGIONAL} | ${'api'}     | ${true}          | ${['127.0.0.1/32']} | ${''}
    ${'test'} | ${'test'} | ${EndpointType.EDGE}     | ${'api'}     | ${true}          | ${['127.0.0.1/32']} | ${''}
    ${'test'} | ${'test'} | ${EndpointType.PRIVATE}  | ${'api'}     | ${false}         | ${[]}               | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.REGIONAL} | ${'api'}     | ${false}         | ${[]}               | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.EDGE}     | ${'api'}     | ${false}         | ${[]}               | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.PRIVATE}  | ${'api'}     | ${true}          | ${[]}               | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.REGIONAL} | ${'api'}     | ${true}          | ${[]}               | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.EDGE}     | ${'api'}     | ${true}          | ${[]}               | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.PRIVATE}  | ${'api'}     | ${false}         | ${['127.0.0.1/32']} | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.REGIONAL} | ${'api'}     | ${false}         | ${['127.0.0.1/32']} | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.EDGE}     | ${'api'}     | ${false}         | ${['127.0.0.1/32']} | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.PRIVATE}  | ${'api'}     | ${true}          | ${['127.0.0.1/32']} | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.REGIONAL} | ${'api'}     | ${true}          | ${['127.0.0.1/32']} | ${'http://localhost:8080'}
    ${'test'} | ${'test'} | ${EndpointType.EDGE}     | ${'api'}     | ${true}          | ${['127.0.0.1/32']} | ${'http://localhost:8080'}
  `(
    'API ($stage, $namespace, $endpointType, $functionName, $wafIpListEnabled, $allowedIpList, $otherConnectSrc)',
    ({ stage, namespace, endpointType, functionName, wafIpListEnabled, allowedIpList, otherConnectSrc }) => {
      it('should match what we expect', () => {
        const app = new App();
        const stack = new Stack(app, 'TestStack');

        const api = new Api(stack, 'api', {
          stage,
          namespace,
          endpointType,
          functionName,
          wafIpListEnabled,
          allowedIpList,
        });

        new UiThroughApiGateway(stack, 'ui', { api: api.api, otherConnectSrc });

        const template = Template.fromStack(stack);
        const methods = template.findResources('AWS::ApiGateway::Method');
        const expectedMethodNames = [
          // API proxy methods
          'apiApiapiproxyGETC2475E6F',
          'apiApiapiproxyPOST05B42409',
          'apiApiapiproxyPUT2E45F262',
          'apiApiapiproxyDELETE58376FBE',
          'apiApiapiproxyPATCHA266B214',
          // UI GET /
          'apiApiGET4667F7CF',
          // UI S3 proxy for static assets
          'apiApiproxyGETA9679FDF',
        ];
        const methodNames = Object.keys(methods);
        expect(methodNames).toMatchObject(expectedMethodNames);
      });

      it('should have IAM auth for the API', () => {
        const app = new App();
        const stack = new Stack(app, 'TestStack');

        const api = new Api(stack, 'api', {
          stage,
          namespace,
          endpointType,
          functionName,
          wafIpListEnabled,
          allowedIpList,
        });

        new UiThroughApiGateway(stack, 'ui', { api: api.api, otherConnectSrc });

        const template = Template.fromStack(stack);
        const methods = template.findResources('AWS::ApiGateway::Method');
        const methodNames = Object.keys(methods);
        const apiMethodNames = methodNames.filter((name) => name.startsWith('apiApiapiproxy'));
        apiMethodNames.forEach((name) => {
          expect(methods[name].Properties.AuthorizationType).toBe(AuthorizationType.IAM);
        });
      });

      it('should should not have auth for the UI', () => {
        const app = new App();
        const stack = new Stack(app, 'TestStack');

        const api = new Api(stack, 'api', {
          stage,
          namespace,
          endpointType,
          functionName,
          wafIpListEnabled,
          allowedIpList,
        });

        new UiThroughApiGateway(stack, 'ui', { api: api.api, otherConnectSrc });

        const template = Template.fromStack(stack);
        const methods = template.findResources('AWS::ApiGateway::Method');
        const methodNames = Object.keys(methods);
        const apiMethodNames = methodNames.filter((name) => !name.startsWith('apiApiapiproxy'));
        apiMethodNames.forEach((name) => {
          expect(methods[name].Properties.AuthorizationType).toBe(AuthorizationType.NONE);
        });
      });

      it('should have an associated WAF', () => {
        const app = new App();
        const stack = new Stack(app, 'TestStack');

        const api = new Api(stack, 'api', {
          stage,
          namespace,
          endpointType,
          functionName,
          wafIpListEnabled,
          allowedIpList,
        });

        new UiThroughApiGateway(stack, 'ui', { api: api.api, otherConnectSrc });

        const template = Template.fromStack(stack);
        template.resourceCountIs('AWS::WAFv2::WebACL', 1);
        template.hasResourceProperties('AWS::WAFv2::WebACLAssociation', {
          ResourceArn: {
            'Fn::Join': [
              '',
              [
                'arn:',
                {
                  Ref: 'AWS::Partition',
                },
                ':apigateway:',
                {
                  Ref: 'AWS::Region',
                },
                ':',
                {
                  Ref: 'AWS::AccountId',
                },
                ':/restapis/',
                {
                  Ref: 'apiApiC3C473D0',
                },
                '/stages/',
                {
                  Ref: 'apiApiDeploymentStagetestCFF82E94',
                },
              ],
            ],
          },
        });
      });

      it('should have WAF with rules', () => {
        const app = new App();
        const stack = new Stack(app, 'TestStack');

        const api = new Api(stack, 'api', {
          stage,
          namespace,
          endpointType,
          functionName,
          wafIpListEnabled,
          allowedIpList,
        });

        new UiThroughApiGateway(stack, 'ui', { api: api.api, otherConnectSrc });

        const template = Template.fromStack(stack);
        const wafs = template.findResources('AWS::WAFv2::WebACL');
        const resourceNames = Object.keys(wafs);
        const waf = wafs[resourceNames[0]];
        expect(waf.Properties.Rules.length).toBeGreaterThan(0);
      });
    },
  );
});
