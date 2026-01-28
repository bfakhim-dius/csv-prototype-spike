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

import { GenerationPartialStatus } from ':wwpse-anz-coronator/common-types';
import { z } from 'zod';
import { serviceProcedure, t } from '../init.js';
import { GenerationPartialService } from '../services/generation-partial-service.js';

const generationPartialOutputSchema = z.object({
  id: z.string().uuid(),
  generationId: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  status: z.nativeEnum(GenerationPartialStatus),
  text: z.string(),
});

export const generationPartials = t.router({
  create: serviceProcedure
    .input(
      z.object({
        generationId: z.string().uuid(),
        status: z.nativeEnum(GenerationPartialStatus),
        text: z.string(),
      }),
    )
    .output(generationPartialOutputSchema)
    .mutation(async ({ input }) => GenerationPartialService.createGenerationPartial(input)),

  get: serviceProcedure
    .input(
      z.object({
        generationId: z.string().uuid(),
        id: z.string().uuid(),
      }),
    )
    .output(generationPartialOutputSchema)
    .query(async ({ input }) => GenerationPartialService.getGenerationPartial(input.generationId, input.id)),

  delete: serviceProcedure
    .input(
      z.object({
        generationId: z.string().uuid(),
        id: z.string().uuid(),
      }),
    )
    .output(generationPartialOutputSchema)
    .mutation(async ({ input }) => GenerationPartialService.deleteGenerationPartial(input.generationId, input.id)),

  list: serviceProcedure
    .input(
      z.object({
        generationId: z.string().uuid(),
        cursor: z.string().uuid(), // for paging through results
        limit: z.number().optional(),
      }),
    )
    .output(
      z.object({
        partials: z.array(generationPartialOutputSchema),
        next: z.string().nullish(),
      }),
    )
    .query(async ({ input }) => {
      const partials = await GenerationPartialService.listGenerationPartialsForGeneration(
        input.generationId,
        input.cursor,
        input.limit,
      );
      const last = partials.at(-1);
      const next = last ? last.id : null;
      return { partials, next };
    }),
});
