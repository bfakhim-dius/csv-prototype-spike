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

import { type Document, DocumentType } from '../models/document.js';
import {
  type ChatGenerationType,
  type ComputedGenerationType,
  type Generation,
  GenerationType,
  type TextGenerationType,
} from '../models/generation.js';

interface Material {
  documentTypes: DocumentType[];
  generationTypes: GenerationType[];
  computed?: boolean;
  manuallyTriggered?: boolean;
}

export const ComputedGenerationDependencies: Record<ComputedGenerationType, Material> = {
  [GenerationType.CONFLICT_RESOLUTION]: {
    documentTypes: [DocumentType.CLEAN_BRIEF],
    generationTypes: [GenerationType.CONFLICT_SUMMARY, GenerationType.MATTER_OUTLINE],
    computed: true,
  },
  [GenerationType.CLEAN_BRIEF]: {
    documentTypes: [],
    generationTypes: [GenerationType.DOCUMENT_INDEX],
    computed: true,
  },
};

export const TextGenerationDependencies: Record<TextGenerationType, Material> = {
  [GenerationType.SUMMARY]: {
    documentTypes: [DocumentType.CLEAN_BRIEF],
    generationTypes: [GenerationType.CONFLICT_RESOLUTION, GenerationType.MATTER_OUTLINE],
  },
  [GenerationType.SEQUENCE]: {
    documentTypes: [DocumentType.CLEAN_BRIEF],
    generationTypes: [GenerationType.CONFLICT_RESOLUTION, GenerationType.MATTER_OUTLINE],
  },
  [GenerationType.FURTHER_EVIDENCE]: {
    documentTypes: [DocumentType.CLEAN_BRIEF, DocumentType.MANUAL],
    generationTypes: [GenerationType.CONFLICT_RESOLUTION, GenerationType.MATTER_OUTLINE],
  },
  [GenerationType.FORM38_INTRODUCTION]: {
    documentTypes: [DocumentType.CLEAN_BRIEF, DocumentType.MANUAL],
    generationTypes: [GenerationType.CONFLICT_RESOLUTION, GenerationType.MATTER_OUTLINE],
  },
  [GenerationType.FORM38_CORONIAL_INVESTIGATION]: {
    documentTypes: [DocumentType.CLEAN_BRIEF, DocumentType.MANUAL],
    generationTypes: [GenerationType.FORM38_INTRODUCTION],
  },
  [GenerationType.FORM38_CIRCUMSTANCES]: {
    documentTypes: [DocumentType.CLEAN_BRIEF, DocumentType.MANUAL],
    generationTypes: [GenerationType.FORM38_CORONIAL_INVESTIGATION],
  },
  [GenerationType.FORM38_IDENTITY]: {
    documentTypes: [DocumentType.IDENTITY],
    generationTypes: [],
  },
  [GenerationType.FORM38_MEDICAL_CAUSE_OF_DEATH]: {
    documentTypes: [DocumentType.CLEAN_BRIEF, DocumentType.MANUAL, DocumentType.IDENTITY],
    generationTypes: [GenerationType.FORM38_CIRCUMSTANCES],
  },
  [GenerationType.FORM38_SUGGESTIONS]: {
    documentTypes: [DocumentType.CLEAN_BRIEF, DocumentType.MANUAL],
    generationTypes: [GenerationType.FORM38_MEDICAL_CAUSE_OF_DEATH],
  },
};

export const ChatGenerationDependencies: Record<ChatGenerationType, Material> = {
  [GenerationType.CONFLICT_SUMMARY]: {
    documentTypes: [DocumentType.CLEAN_BRIEF],
    generationTypes: [],
  },
  [GenerationType.DOCUMENT_INDEX]: {
    documentTypes: [DocumentType.BRIEF],
    generationTypes: [],
  },
  [GenerationType.MATTER_OUTLINE]: {
    documentTypes: [DocumentType.F38_TEMPLATE],
    generationTypes: [],
    manuallyTriggered: true,
  },
};

export const GenerationDependencies: Record<GenerationType, Material> = {
  ...TextGenerationDependencies,
  ...ChatGenerationDependencies,
  ...ComputedGenerationDependencies,
};

export const missingGenerationsForGeneration = (
  generation: GenerationType,
  matterGenerations: Generation[],
): GenerationType[] => {
  const neededGenerationTypes = GenerationDependencies[generation].generationTypes;
  const matterGenerationTypes = matterGenerations.map((d) => d.type);
  return neededGenerationTypes.filter((x) => !matterGenerationTypes.includes(x));
};
