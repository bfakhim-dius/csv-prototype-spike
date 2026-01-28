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

import {
  type ConflictResolution,
  type ConflictResolutionItem,
  type Document,
  GenerationStatus,
  GenerationType,
} from ':wwpse-anz-coronator/common-types';
import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { loadAppConfig } from '../load-app-config.js';
import { Factory, paginateQuery } from './clients/ddb-client.js';
import { GenerationService } from './generation-service.js';

const config = await loadAppConfig();

const tracer = new Tracer();
const logger = new Logger();
const now = () => new Date().toISOString();
const { client, GetCommand, PutCommand, DeleteCommand, QueryCommand } = Factory<ConflictResolutionItem>();

// ConflictResolutions belong to a Matter, and have many Documents (documents association not expressed in keys)
const PK = (matterId: string): string => `Matter#${matterId}|ConflictResolution`;
const SK = (matterId: string, conflictNumber?: number): string =>
  `Matter#${matterId}|ConflictNumber#${conflictNumber !== undefined ? conflictNumber : ''}`;

export class ConflictResolutionService {
  @tracer.captureMethod()
  static async createConflictResolution({
    id,
    matterId,
    ...data
  }: Partial<Pick<ConflictResolution, 'preferredVariant'>> &
    Omit<ConflictResolution, 'preferred' | 'createdAt' | 'updatedAt'>): Promise<ConflictResolution> {
    const timestamp = now();

    const cmd = new PutCommand({
      TableName: config.dataTable,
      Item: {
        ...data,
        PK: PK(matterId),
        SK: SK(matterId, id),
        id,
        matterId,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    });

    await client.send(cmd);

    return cmd.input.Item;
  }

  @tracer.captureMethod()
  static async maybeGetConflictResolution({
    id,
    matterId,
  }: Pick<ConflictResolution, 'id' | 'matterId'>): Promise<ConflictResolution | undefined> {
    return ConflictResolutionService.getConflictResolution({ matterId, id }).catch(() => undefined);
  }

  @tracer.captureMethod()
  static async getConflictResolution({
    id,
    matterId,
  }: Pick<ConflictResolution, 'id' | 'matterId'>): Promise<ConflictResolution> {
    return client
      .send(
        new GetCommand({
          TableName: config.dataTable,
          Key: {
            PK: PK(matterId),
            SK: SK(matterId, id),
          },
        }),
      )

      .then((r) => r.Item!);
  }

  @tracer.captureMethod()
  static async updateConflictResolution({
    id,
    matterId,
    preferredVariant,
    ...data
  }: Pick<ConflictResolution, 'id' | 'matterId' | 'preferredVariant'> &
    Partial<Pick<ConflictResolution, 'ignored' | 'conflict'>>): Promise<ConflictResolution> {
    const existing = await ConflictResolutionService.getConflictResolution({ matterId, id });

    const cmd = new PutCommand({
      TableName: config.dataTable,
      Item: {
        ...existing,
        ...data,
        preferredVariant,
        PK: PK(matterId),
        SK: SK(matterId, id),
        updatedAt: now(),
      },
    });

    await client.send(cmd);

    return cmd.input.Item;
  }

  @tracer.captureMethod()
  static async listConflictResolutionsForMatter(matterId: string, limit?: number): Promise<ConflictResolution[]> {
    const items: ConflictResolution[] = [];

    for await (const page of paginateQuery(
      { client, maxItems: limit },
      {
        TableName: config.dataTable,
        KeyConditionExpression: '#pk = :pk AND begins_with(#sk, :sk)',

        ExpressionAttributeNames: {
          '#pk': 'PK',
          '#sk': 'SK',
        },
        ExpressionAttributeValues: {
          ':pk': PK(matterId),
          ':sk': SK(matterId),
        },
        ScanIndexForward: false,
      },
    )) {
      for (const item of page.Items || []) {
        items.push(item as ConflictResolution);
      }
    }

    return items;
  }

  @tracer.captureMethod()
  static async deleteConflictResolution({
    id,
    matterId,
  }: Pick<ConflictResolution, 'id' | 'matterId'>): Promise<ConflictResolution> {
    const existing = ConflictResolutionService.getConflictResolution({ matterId, id });
    await client.send(
      new DeleteCommand({
        TableName: config.dataTable,
        Key: {
          PK: PK(matterId),
          SK: SK(matterId, id),
        },
      }),
    );
    return existing;
  }

  @tracer.captureMethod()
  static async injectConflictResolutions({ matterId }: Pick<ConflictResolution, 'matterId'>): Promise<void> {
    const type = GenerationType.CONFLICT_RESOLUTION;

    const generation = await GenerationService.createGeneration({
      matterId,
      type,
      status: GenerationStatus.PROCESSING,
      text: '',
      inputDocumentIds: [],
      inputGenerationIds: [],
    });

    const resolutions = await ConflictResolutionService.listConflictResolutionsForMatter(matterId);

    const nonIgnoredResolutions = resolutions.filter((r) => !r.ignored);
    const conflictResolutionText = nonIgnoredResolutions.length
      ? `
    Below are conflicts detected along with the version of text that is preferred.

    ${nonIgnoredResolutions
      .map(
        (r) => `
    <conflict>
      ${r.conflict}
      <preferred text>
        ${r.preferredVariant?.originalText}
      </preferred text>
      <text source>
        ${r.preferredVariant?.source}
      </text source>
    </conflict>`,
      )
      .join('\n\n')}
    `
      : '';

    GenerationService.updateGeneration({
      ...generation,
      status: GenerationStatus.PROCESSED,
      text: conflictResolutionText,
    });

    tracer.putAnnotation('dependent', type);
  }
}
