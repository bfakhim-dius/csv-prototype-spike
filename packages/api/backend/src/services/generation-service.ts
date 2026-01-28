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
  type Document,
  type DocumentType,
  type Generation,
  GenerationDependencies,
  type GenerationItem,
  GenerationStatus,
  GenerationType,
  missingDocumentsForGeneration,
  missingGenerationsForGeneration,
} from ':wwpse-anz-coronator/common-types';
import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import { v7 as uuidv7 } from 'uuid';
import { loadAppConfig } from '../load-app-config.js';
import { Factory, paginateQuery } from './clients/ddb-client.js';
import { DocumentService } from './document-service.js';
import { MatterService } from './matter-service.js';

const config = await loadAppConfig();

const logger = new Logger();
const tracer = new Tracer();
const { client, GetCommand, PutCommand, DeleteCommand, QueryCommand } = Factory<GenerationItem>();
const sfnClient = tracer.captureAWSv3Client(new SFNClient());
const now = () => new Date().toISOString();

// for debugging..
export const _G_PK = (g: Generation) => PK(g.matterId);
export const _G_SK = (g: Generation) => SK(g.matterId, g.id);

// Generations belong to a Matter, and have many Documents (documents association not expressed in keys)
const PK = (matterId: string): string => `Matter#${matterId}|Generation`;
const SK = (matterId: string, id?: string): string => `Matter#${matterId}|Generation#${id || ''}`;
const GSI1PK = (matterId: string): string => `Matter#${matterId}|Generation|TYPE`;
const GSI1SK = (type: GenerationType, id?: string): string => `TYPE#${type}|Generation#${id || ''}`;
const GSI2PK = (matterId: string, status: GenerationStatus): string =>
  `Matter#${matterId}|Generation|STATUS#${status}|TYPE`;
const GSI2SK = (type: GenerationType, id?: string): string => `TYPE|${type}#Generation|${id || ''}`;

export class GenerationService {
  @tracer.captureMethod()
  static async createGeneration({
    matterId,
    type,
    status,
    ...data
  }: Omit<Generation, 'id' | 'createdAt' | 'updatedAt'>): Promise<Generation> {
    const timestamp = now();
    const id = uuidv7();

    const cmd = new PutCommand({
      TableName: config.dataTable,
      Item: {
        ...data,
        PK: PK(matterId),
        SK: SK(matterId, id),
        GSI1PK: GSI1PK(matterId),
        GSI1SK: GSI1SK(type, id),
        GSI2PK: GSI2PK(matterId, status),
        GSI2SK: GSI2SK(type, id),
        id,
        matterId,
        type,
        status,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    });

    await client.send(cmd);

    const generation = cmd.input.Item;

    logger.debug('Generation created', { id, matterId, type });

    if (status !== GenerationStatus.PROCESSED) {
      if (!GenerationDependencies[type].computed) {
        const result = await sfnClient.send(
          new StartExecutionCommand({
            stateMachineArn: config.generationWorkflowArn,
            input: JSON.stringify({ params: { id, type, matterId } }),
            name: `${type}-${id}`,
          }),
        );
        tracer.putAnnotation('StartExecutionCommand', result.executionArn!);
        logger.debug('Generation workflow triggered', { id, matterId, type, executionArn: result.executionArn });
      } else {
        logger.debug('Generation workflow skipped', { id, matterId, type, computed: true });
      }
    } else {
      // skip triggering, we've been told that we're all good to go.
      logger.debug('Generation workflow skipped', { id, matterId, type, status: GenerationStatus.PROCESSED });
      await GenerationService.triggerDependencies(generation);
    }

    await MatterService.computeStatus(matterId);

    return generation;
  }

  @tracer.captureMethod()
  static async getGeneration(matterId: string, id: string): Promise<Generation> {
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
  static async updateGeneration({
    id,
    matterId,
    ...data
  }: Pick<Generation, 'id' | 'matterId'> &
    Partial<Pick<Generation, 'text' | 'status' | 'inputDocumentIds' | 'inputGenerationIds'>>): Promise<Generation> {
    const existing = await GenerationService.getGeneration(matterId, id);
    const status = data.status || existing.status;

    const cmd = new PutCommand({
      TableName: config.dataTable,
      Item: {
        ...existing,
        ...data,
        id,
        PK: PK(matterId),
        SK: SK(matterId, id),
        GSI1PK: GSI1PK(matterId),
        GSI1SK: GSI1SK(existing.type, id),
        GSI2PK: GSI2PK(matterId, status),
        GSI2SK: GSI2SK(existing.type, id),
        status,
        createdAt: existing.createdAt,
        updatedAt: now(),
      },
    });

    await client.send(cmd);

    const generation = cmd.input.Item;

    logger.debug('Generation updated', {
      id,
      matterId,
      oldStatus: existing.status,
      type: generation.type,
      status,
      bytes: generation.text.length,
      inputGenerationIds: generation.inputGenerationIds,
      inputDocumentIds: generation.inputDocumentIds,
    });

    await MatterService.computeStatus(matterId);

    if (existing.status === GenerationStatus.PROCESSING && status === GenerationStatus.PROCESSED)
      await GenerationService.triggerDependencies(generation);

    await MatterService.computeStatus(matterId);

    return cmd.input.Item;
  }

  @tracer.captureMethod()
  static async latestGenerationForMatter(
    matterId: string,
    type: GenerationType,
    status?: GenerationStatus,
  ): Promise<Generation | undefined> {
    return (await GenerationService.listGenerationsForMatter(matterId, type, status, 1)).at(0);
  }

  @tracer.captureMethod()
  static async latestGenerationsForMatter(matterId: string, status?: GenerationStatus): Promise<Generation[]> {
    return Promise.all(
      Object.values(GenerationType).map(async (type) =>
        (await GenerationService.listGenerationsForMatter(matterId, type, status, 1)).at(0),
      ),
    ).then((results) => results.filter((item) => !!item));
  }

  @tracer.captureMethod()
  static async listGenerationsForMatter(
    matterId: string,
    type?: GenerationType,
    status?: GenerationStatus,
    limit?: number,
  ): Promise<Generation[]> {
    const items: Generation[] = [];

    for await (const page of paginateQuery(
      { client, maxItems: limit },
      {
        TableName: config.dataTable,
        KeyConditionExpression: '#pk = :pk AND begins_with(#sk, :sk)',
        ExpressionAttributeNames: {
          '#pk': status ? 'GSI2PK' : type ? 'GSI1PK' : 'PK',
          '#sk': status ? 'GSI2SK' : type ? 'GSI1SK' : 'SK',
        },
        ExpressionAttributeValues: {
          ':pk': status && type ? GSI2PK(matterId, status) : type ? GSI1PK(matterId) : PK(matterId),
          ':sk': status && type ? GSI2SK(type) : type ? GSI1SK(type) : SK(matterId),
        },
        IndexName: status ? 'GSI2' : type ? 'GSI1' : undefined,
        ScanIndexForward: false,
      },
    )) {
      for (const item of page.Items || []) {
        items.push(item as Generation);
      }
    }

    return items;
  }

  @tracer.captureMethod()
  static async deleteGeneration(matterId: string, id: string): Promise<Generation> {
    const existing = GenerationService.getGeneration(matterId, id);
    await client.send(
      new DeleteCommand({
        TableName: config.dataTable,
        Key: {
          PK: PK(matterId),
          SK: SK(matterId, id),
        },
      }),
    );
    await MatterService.computeStatus(matterId);
    return existing;
  }

  @tracer.captureMethod()
  static async triggerDependencies({ id, matterId, type }: Generation): Promise<void> {
    const matterDocuments = await DocumentService.listDocumentsForMatter(matterId);
    const matterGenerations = await GenerationService.listGenerationsForMatter(matterId);

    await Promise.all(
      Object.entries(GenerationDependencies).map(async ([dependent, mats]) => {
        if (!mats.generationTypes.includes(type)) return;

        const taskLogger = logger.createChild();
        taskLogger.appendKeys({ id, matterId, from: type });

        const dependentType = dependent as GenerationType;
        taskLogger.appendKeys({ dependentType });

        if (type === dependentType) return; // no loops please

        const missingDocuments = missingDocumentsForGeneration(dependentType, matterDocuments);
        if (missingDocuments.length > 0) return taskLogger.debug('Generation trigger skipped', { missingDocuments });

        const missingGenerations = missingGenerationsForGeneration(dependentType, matterGenerations);
        if (missingGenerations.length > 0)
          return taskLogger.debug('Generation trigger skipped', { missingGenerations });

        // special case. Perhaps we can register handlers in `ComputedGenerationHandlers`, e.g.
        // {
        //   CLEAN_BRIEF: DocumentService.prototype.injectCleanBrief,
        //   CONFLICT_RESOLUTION: ConflictResolutionService.prototype.injectConflictResolutions,
        //   ...
        //  }
        // but ES6 + decorators makes it difficult, and we only have 1 case now.
        if (dependentType === GenerationType.CLEAN_BRIEF) {
          taskLogger.debug('Generation trigger special case');
          await DocumentService.injectCleanBrief({
            matterId,
            documentIndexId: id,
          });
        }

        if (mats.computed) return taskLogger.debug('Generation trigger skipped', { computed: true });

        if (config.dependentWorkflows) {
          await GenerationService.createGeneration({
            matterId,
            type: dependent as GenerationType,
            status: GenerationStatus.NOT_PROCESSED,
            text: '',
            inputGenerationIds: [id],
            inputDocumentIds: [],
          });
          taskLogger.debug('Generation triggered');
        } else {
          taskLogger.debug('Generation trigged skipped', { dependentWorkflows: config.dependentWorkflows });
        }

        tracer.putAnnotation('dependent', dependentType);
      }),
    );
  }
}
