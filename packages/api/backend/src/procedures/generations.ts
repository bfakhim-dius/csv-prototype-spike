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

import { GenerationStatus, GenerationType } from ':wwpse-anz-coronator/common-types';
import { z } from 'zod';
import { serviceProcedure, t } from '../init.js';
import { DocumentService } from '../services/document-service.js';
import { GenerationService } from '../services/generation-service.js';

const generationOutputSchema = z.object({
  id: z.string().uuid(),
  matterId: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  type: z.nativeEnum(GenerationType),
  status: z.nativeEnum(GenerationStatus),
  inputDocumentIds: z.array(z.string()),
  inputGenerationIds: z.array(z.string()),
  text: z.string(),
});

export const generations = t.router({
  create: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        type: z.nativeEnum(GenerationType),
        status: z.nativeEnum(GenerationStatus).default(GenerationStatus.NOT_PROCESSED),
        inputDocumentIds: z.array(z.string()).default([]),
        inputGenerationIds: z.array(z.string()).default([]),
        text: z.string().default(''),
      }),
    )
    .output(generationOutputSchema)
    .mutation(async ({ input }) => GenerationService.createGeneration(input)),

  // Get a generation by ID
  get: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        id: z.string().uuid(),
      }),
    )
    .output(generationOutputSchema)
    .query(async ({ input }) => GenerationService.getGeneration(input.matterId, input.id)),

  // Update generation metadata
  update: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        id: z.string().uuid(),
        status: z.nativeEnum(GenerationStatus).optional(),
        inputDocumentIds: z.array(z.string()),
        inputGenerationIds: z.array(z.string()),
        text: z.string().optional(),
      }),
    )
    .output(generationOutputSchema)
    .mutation(async ({ input }) => GenerationService.updateGeneration(input)),

  // Delete a generation
  delete: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        id: z.string().uuid(),
      }),
    )
    .output(generationOutputSchema)
    .mutation(async ({ input }) => GenerationService.deleteGeneration(input.matterId, input.id)),

  // List generations for a matter
  list: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        type: z.nativeEnum(GenerationType).optional(),
        status: z.nativeEnum(GenerationStatus).optional(),
        limit: z.number().min(1).optional(),
      }),
    )
    .output(z.array(generationOutputSchema))
    .query(async ({ input }) =>
      GenerationService.listGenerationsForMatter(input.matterId, input.type, input.status, input.limit),
    ),

  latest: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        type: z.nativeEnum(GenerationType),
        status: z.nativeEnum(GenerationStatus).optional(),
        limit: z.number().min(1).optional(),
      }),
    )
    .output(generationOutputSchema.optional())
    .query(async ({ input }) => GenerationService.latestGenerationForMatter(input.matterId, input.type, input.status)),

  allLatest: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        status: z.nativeEnum(GenerationStatus).optional(),
        limit: z.number().min(1).optional(),
      }),
    )
    .output(z.array(generationOutputSchema))
    .query(async ({ input }) => GenerationService.latestGenerationsForMatter(input.matterId, input.status)),
});
