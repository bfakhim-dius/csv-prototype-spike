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

import { MatterStatus } from ':wwpse-anz-coronator/common-types';
import { z } from 'zod';
import { serviceProcedure, t } from '../init.js';
import { MatterService } from '../services/matter-service.js';

const matterOutputSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string(),
  status: z.nativeEnum(MatterStatus),
  outline: z.object({
    firstName: z.string(),
    lastName: z.string(),
    fullName: z.string().default(''),
    dob: z.string(),
    dod: z.string(),
    cause: z.string(),
    location: z.string(),
    gender: z.string(),
    snok: z.string(),
  }),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const matterOutlineSchema = z.object({
  firstName: z.string(),
  lastName: z.string(),
  fullName: z.string(),
  dob: z.string(),
  dod: z.string(),
  cause: z.string(),
  location: z.string(),
  gender: z.string(),
  snok: z.string(),
});

export const matters = t.router({
  // Create a new matter
  create: serviceProcedure
    .input(
      z.object({
        name: z.string(),
        description: z.string().default(''),
        status: z.nativeEnum(MatterStatus).default(MatterStatus.NOT_PROCESSED),
        outline: matterOutlineSchema.optional().default({
          firstName: '',
          lastName: '',
          fullName: '',
          dob: '',
          dod: '',
          cause: '',
          location: '',
          gender: '',
          snok: '',
        }),
      }),
    )
    .output(matterOutputSchema)
    .mutation(async ({ input }) => MatterService.createMatter(input)),

  // Get a specific matter by ID
  get: serviceProcedure
    .input(
      z.object({
        id: z.string().uuid(),
      }),
    )
    .output(matterOutputSchema)
    .query(async ({ input }) => MatterService.getMatter(input.id)),

  // Update a matter
  update: serviceProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        name: z.string(),
        description: z.string(),
        status: z.nativeEnum(MatterStatus),
        outline: matterOutlineSchema,
      }),
    )
    .output(matterOutputSchema)
    .mutation(async ({ input }) => MatterService.updateMatter(input)),

  archive: serviceProcedure
    .input(z.object({ id: z.string().uuid() }))
    .output(matterOutputSchema)
    .mutation(async ({ input }) => MatterService.archiveMatter(input.id)),

  delete: serviceProcedure
    .input(z.object({ id: z.string().uuid() }))
    .output(matterOutputSchema)
    .mutation(async ({ input }) => MatterService.deleteMatter(input.id)),

  list: serviceProcedure
    .input(z.object({ limit: z.number().optional() }))
    .output(z.array(matterOutputSchema))
    .query(async ({ input }) => MatterService.listMatters(input.limit)),
});
