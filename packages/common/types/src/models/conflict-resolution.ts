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

import type { Conflicts, Variant } from '../tools/conflictsToolInput.js';
import type { DynamoDBItem } from './dynamodb.js';
import type { Generation } from './generation.js';

export interface ConflictResolution {
  id: number;
  matterId: string;
  createdAt: string;
  updatedAt: string;
  documents: string[];
  ignored: boolean;
  conflict: string;
  preferredVariant?: Variant;
}

export interface ConflictResolutionItem extends ConflictResolution, DynamoDBItem {}

export const conflictsResolved = (conflictSummary: Generation, conflictResolutions: ConflictResolution[]): boolean => {
  if (conflictSummary) {
    const toolResponse: Conflicts = JSON.parse(conflictSummary.text);
    const conflicts = toolResponse.conflicts;
    return conflicts.length > 0 && conflictResolutions.length === conflicts.length;
  }

  return false;
};
