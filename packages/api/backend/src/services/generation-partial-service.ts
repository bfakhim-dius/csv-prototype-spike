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

import type { GenerationPartial, GenerationPartialItem } from ':wwpse-anz-coronator/common-types';
import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { v7 as uuidv7 } from 'uuid';
import { loadAppConfig } from '../load-app-config.js';
import { Factory, paginateQuery } from './clients/ddb-client.js';

const config = await loadAppConfig();

const logger = new Logger();
const tracer = new Tracer();
const now = () => new Date().toISOString();
const { client, GetCommand, PutCommand, DeleteCommand, QueryCommand } = Factory<GenerationPartialItem>();

// for debugging..
export const _GP_PK = (gp: GenerationPartial) => PK(gp.generationId);
export const _GP_SK = (gp: GenerationPartial) => SK(gp.generationId, gp.id);

// GenerationPartials belong to a Generation, and have many Partials (bits of text)
const PK = (generationId: string): string => `Generation#${generationId}|GenerationPartial`;
const SK = (generationId: string, id?: string): string => `Generation#${generationId}|GenerationPartial#${id || ''}`;

// GenerationPartials use uuidv7 in their sort keys, and uuidv7 is time-based (up to 50 ns precision)
// We can use this to sort partials in ascending order.
// https://uuid7.com/

export class GenerationPartialService {
  @tracer.captureMethod()
  static async createGenerationPartial({
    generationId,
    status,
    ...data
  }: Omit<GenerationPartial, 'id' | 'createdAt' | 'updatedAt'>): Promise<GenerationPartial> {
    const timestamp = now();
    const id = uuidv7();

    const cmd = new PutCommand({
      TableName: config.dataTable,
      Item: {
        ...data,
        PK: PK(generationId),
        SK: SK(generationId, id),
        id,
        generationId,
        status,
        createdAt: timestamp,
        updatedAt: timestamp,
        ttl: Math.ceil(Date.now() / 1000) + 86400, // https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html
      },
    });

    await client.send(cmd);

    logger.trace('GenerationPartial created', { id, generationId, status, bytes: data.text.length });

    return cmd.input.Item;
  }

  @tracer.captureMethod()
  static async getGenerationPartial(generationId: string, id: string): Promise<GenerationPartial> {
    return client
      .send(
        new GetCommand({
          TableName: config.dataTable,
          Key: {
            PK: PK(generationId),
            SK: SK(generationId, id),
          },
        }),
      )
      .then((r) => r.Item!);
  }

  @tracer.captureMethod()
  static async listGenerationPartialsForGeneration(
    generationId: string,
    start: string,
    limit?: number,
  ): Promise<GenerationPartial[]> {
    const items: GenerationPartial[] = [];

    for await (const page of paginateQuery(
      { client, maxItems: limit },
      {
        TableName: config.dataTable,
        KeyConditionExpression: '#pk = :pk AND #sk > :sk',
        ExpressionAttributeNames: {
          '#pk': 'PK',
          '#sk': 'SK',
        },
        ExpressionAttributeValues: {
          ':pk': PK(generationId),
          ':sk': SK(generationId, start),
        },
        ScanIndexForward: true,
      },
    )) {
      for (const item of page.Items || []) {
        items.push(item as GenerationPartial);
      }
    }

    return items;
  }

  @tracer.captureMethod()
  static async deleteGenerationPartial(generationId: string, id: string): Promise<GenerationPartial> {
    const existing = GenerationPartialService.getGenerationPartial(generationId, id);
    await client.send(
      new DeleteCommand({
        TableName: config.dataTable,
        Key: {
          PK: PK(generationId),
          SK: SK(generationId, id),
        },
      }),
    );
    return existing;
  }
}
