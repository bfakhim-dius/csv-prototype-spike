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

import { DocumentFormat } from '@aws-sdk/client-bedrock-runtime';
import { type Document, DocumentType } from '../models/document.js';
import type { GenerationType } from '../models/generation.js';
import { GenerationDependencies } from './generation-dependencies.js';

// TODO: align with the actual service and UI
export const DocumentTypes: Record<DocumentType, DocumentFormat> = {
  [DocumentType.BRIEF]: DocumentFormat.TXT, // preprocessed into text
  [DocumentType.CLEAN_BRIEF]: DocumentFormat.TXT, // preprocessed into text
  [DocumentType.IDENTITY]: DocumentFormat.TXT, // preprocessed into text
  [DocumentType.MANUAL]: DocumentFormat.PDF, // only supporting pdf
  [DocumentType.F38_TEMPLATE]: DocumentFormat.DOCX, // only supporting docx
};

export const missingDocumentsForGeneration = (
  generation: GenerationType,
  matterDocuments: Document[],
): DocumentType[] => {
  const neededDocumentTypes = GenerationDependencies[generation].documentTypes.filter(
    (d) => !ManualDocuments.includes(d),
  );
  const matterDocumentTypes = matterDocuments.map((d) => d.type);
  return neededDocumentTypes.filter((x) => !matterDocumentTypes.includes(x));
};

export const InternalDocuments = [DocumentType.CLEAN_BRIEF];

export const PreprocessedDocuments = [DocumentType.BRIEF, DocumentType.CLEAN_BRIEF, DocumentType.IDENTITY];

export const ManualDocuments = [DocumentType.MANUAL];

export const CORONIAL_LAW_PRACTICE_MANUAL_KEY =
  'Chapter 7 - Coronial law practice manual - Writing a finding (pending CG approval to release).pdf';

export const CORONIAL_LAW_PRACTICE_MANUAL_NAME = 'Coronial Law Practice Manual';

export const MANUALS = {
  [CORONIAL_LAW_PRACTICE_MANUAL_NAME]: CORONIAL_LAW_PRACTICE_MANUAL_KEY,
};

export const CORONIAL_LAW_PRACTICE_MANUAL_OFFSET = 87;
