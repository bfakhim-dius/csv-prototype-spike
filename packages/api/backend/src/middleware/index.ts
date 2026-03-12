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

import type { CreateAWSLambdaContextOptions } from '@trpc/server/adapters/aws-lambda';
import type { APIGatewayProxyEventV2WithIAMAuthorizer } from 'aws-lambda';
import type { IAppConfigContext } from './appconfig.js';
import type { ILoggerContext } from './logger.js';
import type { IMetricsContext } from './metrics.js';
import type { ITracerContext } from './tracer.js';

export * from './appconfig.js';
export * from './error.js';
export * from './logger.js';
export * from './metrics.js';
export * from './tracer.js';

export type IMiddlewareContext = CreateAWSLambdaContextOptions<APIGatewayProxyEventV2WithIAMAuthorizer> &
  ILoggerContext &
  IMetricsContext &
  ITracerContext &
  IAppConfigContext;
