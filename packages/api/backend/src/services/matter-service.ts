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
  type Conflicts,
  DocumentStatus,
  GenerationStatus,
  GenerationType,
  type Matter,
  type MatterItem,
  type MatterOutline,
  MatterStatus,
  type Variant,
} from ':ccov-smartbrief/common-types';
import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { v7 as uuidv7 } from 'uuid';
import { loadAppConfig } from '../load-app-config.js';
import { Factory, paginateQuery } from './clients/ddb-client.js';

const config = await loadAppConfig();

import { ConflictResolutionService } from './conflict-resolution-service.js';
import { DocumentService } from './document-service.js';
import { GenerationService } from './generation-service.js';

const logger = new Logger();
const tracer = new Tracer();
const now = () => new Date().toISOString();
const { client, GetCommand, PutCommand, DeleteCommand, QueryCommand } = Factory<MatterItem>();

const PK = (): string => 'Matter';
const SK = (id?: string): string => `Matter#${id || ''}`;

export class MatterService {
  /**
   * Create a new matter
   */
  @tracer.captureMethod()
  static async createMatter(data: Omit<Matter, 'id' | 'createdAt' | 'updatedAt'>): Promise<Matter> {
    const timestamp = now();
    const id = uuidv7();

    const cmd = new PutCommand({
      TableName: config.dataTable,
      Item: {
        ...data,
        PK: PK(),
        SK: SK(id),
        id,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      ConditionExpression: 'attribute_not_exists(PK) AND attribute_not_exists(SK)',
    });

    await client.send(cmd);

    MatterService.injectMatterOutline(cmd.input.Item);

    return cmd.input.Item;
  }

  /**
   * Get matter by ID
   */
  @tracer.captureMethod()
  static async getMatter(id: string): Promise<Matter> {
    const response = await client.send(
      new GetCommand({
        TableName: config.dataTable,
        Key: {
          PK: PK(),
          SK: SK(id),
        },
      }),
    );

    return response.Item!;
  }

  /**
   * Update matter
   */
  @tracer.captureMethod()
  static async updateMatter({ id, ...data }: Pick<Matter, 'id' | 'name' | 'description' | 'status'>): Promise<Matter> {
    const existing = await MatterService.getMatter(id);

    const cmd = new PutCommand({
      TableName: config.dataTable,
      Item: {
        ...existing,
        ...data,
        PK: PK(),
        SK: SK(id),
        updatedAt: now(),
      },
    });

    await client.send(cmd);

    MatterService.injectMatterOutline(cmd.input.Item);

    if (existing.status !== data.status) {
      logger.trace('Matter status', { oldStatus: existing.status, newStatus: data.status });
    }

    return cmd.input.Item;
  }

  /**
   * List all matters
   */
  @tracer.captureMethod()
  static async listMatters(limit?: number): Promise<Matter[]> {
    const items: Matter[] = [];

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
          ':pk': PK(),
          ':sk': SK(),
        },
        ScanIndexForward: false,
      },
    )) {
      for (const item of page.Items || []) {
        items.push(item as Matter);
      }
    }

    return items;
  }

  @tracer.captureMethod()
  static async archiveMatter(id: string): Promise<Matter> {
    const existing = await MatterService.getMatter(id);

    await MatterService.deleteMatter(id);

    const cmd = new PutCommand({
      TableName: config.dataTable,
      Item: {
        ...existing,
        PK: 'ArchivedMatter',
        SK: SK(id),
        updatedAt: now(),
      },
    });

    await client.send(cmd);

    return cmd.input.Item;
  }

  @tracer.captureMethod()
  static async deleteMatter(id: string): Promise<Matter> {
    const matter = await MatterService.getMatter(id);
    await client.send(
      new DeleteCommand({
        TableName: config.dataTable,
        Key: {
          PK: PK(),
          SK: SK(id),
        },
      }),
    );
    return matter;
  }

  @tracer.captureMethod()
  static async injectMatterOutline(matter: Matter): Promise<void> {
    const taskLogger = logger.createChild();
    const type = GenerationType.MATTER_OUTLINE;

    taskLogger.appendKeys({ id: matter.id, type });

    const previous = await GenerationService.latestGenerationForMatter(
      matter.id,
      GenerationType.MATTER_OUTLINE,
      GenerationStatus.PROCESSED,
    );

    if (previous) taskLogger.appendKeys({ generationId: previous.id });

    if (previous?.text) {
      const prevOutline: MatterOutline = JSON.parse(previous.text);
      const newOutline: MatterOutline = matter.outline;
      if ((Object.keys(matter.outline) as Array<keyof MatterOutline>).every((k) => prevOutline[k] === newOutline[k])) {
        return taskLogger.trace('MATTER_OUTLINE not updated');
      }
    }

    taskLogger.debug('Injecting MATTER_OUTLINE from matter');

    await GenerationService.createGeneration({
      matterId: matter.id,
      type,
      status: GenerationStatus.PROCESSED,
      text: JSON.stringify(matter.outline),
      inputGenerationIds: [],
      inputDocumentIds: [],
    });
  }

  @tracer.captureMethod()
  static async computeStatus(matterId: string): Promise<void> {
    const taskLogger = logger.createChild();

    const matter = await MatterService.getMatter(matterId);

    const documents = await DocumentService.listDocumentsForMatter(matter.id);
    taskLogger.appendKeys({ documents: [documents.length, documents.map((d) => d.status)] });

    const generations = await GenerationService.latestGenerationsForMatter(matter.id);
    taskLogger.appendKeys({ generations: [generations.length, generations.map((g) => g.status)] });

    const conflictSummary = generations.find((g) => g.type === GenerationType.CONFLICT_SUMMARY);
    taskLogger.appendKeys({ conflictSummary: !!conflictSummary });

    const conflictResolutions = await ConflictResolutionService.listConflictResolutionsForMatter(matter.id);
    taskLogger.appendKeys({ conflictResolutions: conflictResolutions.length });

    const compute = (): MatterStatus => {
      if (
        documents.some((d) => d.status === DocumentStatus.ERROR) ||
        generations.some((g) => g.status === GenerationStatus.ERROR)
      )
        return MatterStatus.ERROR;

      if (
        documents.some((d) => d.status === DocumentStatus.PROCESSING) ||
        generations.some((g) => g.status === GenerationStatus.PROCESSING)
      )
        return MatterStatus.PROCESSING;

      if (conflictSummary) {
        const toolResponse: Conflicts = JSON.parse(conflictSummary.text);
        const conflicts = toolResponse.conflicts;
        taskLogger.appendKeys({ conflicts: conflicts.length });
        if (conflicts.length > 0 && conflictResolutions.length < conflicts.length) return MatterStatus.CONFLICTS;
      }

      if (
        documents.length > 0 &&
        documents.every((d) => d.status === DocumentStatus.PROCESSED) &&
        generations.length > 0 &&
        generations.every((g) => g.status === GenerationStatus.PROCESSED)
      )
        return MatterStatus.PROCESSED;

      return MatterStatus.NOT_PROCESSED;
    };

    const status = compute();

    taskLogger.debug('Computed status', { status });

    await MatterService.updateMatter({ ...matter, status });
  }
}
