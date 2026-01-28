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

export enum DocumentType {
  BRIEF = 'BRIEF',
  CLEAN_BRIEF = 'CLEAN_BRIEF',
  IDENTITY = 'IDENTITY',
  MANUAL = 'MANUAL',
  F38_TEMPLATE = 'F38_TEMPLATE',
}

export enum DocumentStatus {
  NOT_PROCESSED = 'NOT_PROCESSED',
  PROCESSING = 'PROCESSING',
  PROCESSED = 'PROCESSED',
  ERROR = 'ERROR',
}

export interface Document {
  id: string;
  matterId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  description: string;
  createdAt: string;
  updatedAt: string;
  // owner: string;
  type: DocumentType;
  status: DocumentStatus;
}

export interface DocumentItem extends Document, DynamoDBItem {}

export const documentPath = ({ matterId, id, type }: Document) => `matters/${matterId}/documents/${type}/${id}`;

export const processedPath = ({ matterId, id, type }: Document) =>
  `matters/${matterId}/documents/${type}/${id}.processed`;
