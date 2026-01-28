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

import { z } from 'zod';
import { serviceProcedure, t } from '../init.js';
import { ConflictResolutionService } from '../services/conflict-resolution-service.js';

const conflictResolutionInputSchema = z.object({
  id: z.number(),
  matterId: z.string().uuid(),
  documents: z.array(z.string().uuid()),
  ignored: z.boolean(),
  conflict: z.string(),
  preferredVariant: z
    .object({
      pages: z.array(z.string()),
      originalText: z.string(),
      source: z.string(),
    })
    .optional(),
});

const conflictResolutionOutputSchema = z.object({
  id: z.number(),
  matterId: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  documents: z.array(z.string().uuid()),
  ignored: z.boolean(),
  conflict: z.string(),
  preferredVariant: z
    .object({
      pages: z.array(z.string()),
      originalText: z.string(),
      source: z.string(),
    })
    .optional(),
});

export const conflictResolutions = t.router({
  create: serviceProcedure
    .input(conflictResolutionInputSchema)
    .output(conflictResolutionOutputSchema)
    .mutation(async ({ input }) => ConflictResolutionService.createConflictResolution(input)),

  // Get a conflictResolution by ID & number
  maybeGet: serviceProcedure
    .input(z.object({ id: z.number(), matterId: z.string().uuid() }))
    .output(conflictResolutionOutputSchema.optional())
    .query(async ({ input }) => ConflictResolutionService.getConflictResolution(input)),

  // Update conflictResolution metadata
  update: serviceProcedure
    .input(conflictResolutionInputSchema)
    .output(conflictResolutionOutputSchema)
    .mutation(async ({ input }) => ConflictResolutionService.updateConflictResolution(input)),

  // Delete a conflictResolution
  delete: serviceProcedure
    .input(z.object({ id: z.number(), matterId: z.string().uuid() }))
    .output(conflictResolutionOutputSchema)
    .mutation(async ({ input }) => ConflictResolutionService.deleteConflictResolution(input)),

  // List conflictResolutions for a matter
  list: serviceProcedure
    .input(z.object({ matterId: z.string().uuid(), limit: z.number().optional() }))
    .output(z.array(conflictResolutionOutputSchema))
    .query(async ({ input }) =>
      ConflictResolutionService.listConflictResolutionsForMatter(input.matterId, input.limit),
    ),

  commence: serviceProcedure
    .input(z.object({ matterId: z.string().uuid() }))
    .mutation(async ({ input }) => ConflictResolutionService.injectConflictResolutions(input)),
});
