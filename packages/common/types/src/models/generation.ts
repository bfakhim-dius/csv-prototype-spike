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

import type { DynamoDBItem } from './dynamodb.js';

export enum ComputedGenerationType {
  CONFLICT_RESOLUTION = 'CONFLICT_RESOLUTION',
  CLEAN_BRIEF = 'CLEAN_BRIEF',
}

export enum TextGenerationType {
  SUMMARY = 'SUMMARY',
  SEQUENCE = 'SEQUENCE',
  FURTHER_EVIDENCE = 'FURTHER_EVIDENCE',
  FORM38_INTRODUCTION = 'FORM38_INTRODUCTION',
  FORM38_CORONIAL_INVESTIGATION = 'FORM38_CORONIAL_INVESTIGATION',
  FORM38_CIRCUMSTANCES = 'FORM38_CIRCUMSTANCES',
  FORM38_IDENTITY = 'FORM38_IDENTITY',
  FORM38_MEDICAL_CAUSE_OF_DEATH = 'FORM38_MEDICAL_CAUSE_OF_DEATH',
  FORM38_SUGGESTIONS = 'FORM38_SUGGESTIONS',
}

// Chat for tools
export enum ChatGenerationType {
  DOCUMENT_INDEX = 'DOCUMENT_INDEX',
  CONFLICT_SUMMARY = 'CONFLICT_SUMMARY',
  MATTER_OUTLINE = 'MATTER_OUTLINE',
}

export const GenerationType = { ...TextGenerationType, ...ChatGenerationType, ...ComputedGenerationType };
export type GenerationType = TextGenerationType | ChatGenerationType | ComputedGenerationType;

export enum GenerationStatus {
  NOT_PROCESSED = 'NOT_PROCESSED',
  PROCESSING = 'PROCESSING',
  PROCESSED = 'PROCESSED',
  ERROR = 'ERROR',
}

export type PageMap = Record<string, number>;

export interface Generation {
  id: string;
  matterId: string;
  createdAt: string;
  updatedAt: string;
  type: GenerationType;
  status: GenerationStatus;
  inputGenerationIds: string[];
  inputDocumentIds: string[];
  text: string;
  // owner: string;
}

export interface GenerationItem extends Generation, DynamoDBItem {}
