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

import { type CreateAWSLambdaContextOptions, awsLambdaRequestHandler } from '@trpc/server/adapters/aws-lambda';
import type { APIGatewayProxyEventV2WithIAMAuthorizer } from 'aws-lambda';
import { t } from './init.js';
import { conflictResolutions } from './procedures/conflict-resolutions.js';
import { documents } from './procedures/documents.js';
import { generationPartials } from './procedures/generation-partials.js';
import { generations } from './procedures/generations.js';
import { manuals } from './procedures/manuals.js';
import { matters } from './procedures/matters.js';

export const appRouter = t.router({
  matters,
  documents,
  generations,
  generationPartials,
  conflictResolutions,
  manuals,
});

export const handler = awsLambdaRequestHandler({
  router: appRouter,
  createContext: (ctx: CreateAWSLambdaContextOptions<APIGatewayProxyEventV2WithIAMAuthorizer>) => ctx,
});

export type AppRouter = typeof appRouter;
