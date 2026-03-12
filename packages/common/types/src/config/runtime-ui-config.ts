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

export const PRESENTATION_APP_NAME: string = 'SmartBrief';
export const APP_NAME: string = PRESENTATION_APP_NAME.toLowerCase();

export interface ICognitoProps {
  region: string;
  identityPoolId: string;
  userPoolId: string;
  userPoolWebClientId: string;
  userPoolWebClientSecret: string;
}

export type ApiUrl = string;

export interface IRuntimeUiConfig {
  version: string;
  httpApis: {
    Api: ApiUrl;
  };
  cognitoProps: ICognitoProps;
  awsRegion: string;
  centralDocumentsBucketName: string;
  documentsBucketName: string;
}

export const RuntimeUiConfigKey = '__RuntimeUiConfig__';
