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
  type DocumentItem,
  DocumentStatus,
  DocumentType,
  GenerationDependencies,
  GenerationStatus,
  GenerationType,
  InternalDocuments,
  PreprocessedDocuments,
  type TableOfContents,
  documentPath,
  missingDocumentsForGeneration,
  missingGenerationsForGeneration,
  processedPath,
  suppressSummary,
} from ':wwpse-anz-coronator/common-types';
import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { CopyObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import { v7 as uuidv7 } from 'uuid';
import { loadAppConfig } from '../load-app-config.js';
import { Factory, paginateQuery } from './clients/ddb-client.js';
import { GenerationService } from './generation-service.js';
import { MatterService } from './matter-service.js';

const config = await loadAppConfig();

const tracer = new Tracer();
const logger = new Logger();
const sfnClient = tracer.captureAWSv3Client(new SFNClient());
const s3Client = tracer.captureAWSv3Client(new S3Client());
const now = () => new Date().toISOString();
const { client, GetCommand, PutCommand, DeleteCommand } = Factory<DocumentItem>();

// Documents belong to a Matter
const PK = (matterId: string): string => `Matter#${matterId}|Document`;
const SK = (matterId: string, id?: string): string => `Matter#${matterId}|Document#${id || ''}`;
const GSI1PK = (matterId: string): string => `Matter#${matterId}|Document|TYPE`;
const GSI1SK = (type: DocumentType, id?: string): string => `TYPE#${type}|Document#${id || ''}`;
const GSI2PK = (matterId: string): string => `Matter#${matterId}|Document|INTERNAL`;
const GSI2SK = (internal: boolean, id?: string): string => `INTERNAL#${internal}|Document#${id || ''}`;

export class DocumentService {
  static generateExecutionName(matterId: string, documentId: string): string {
    const shortMatterId = matterId.slice(-8);
    const shortDocId = documentId.slice(-8);
    const timestamp = Date.now().toString().slice(-8);
    const name = `doc-${shortMatterId}-${shortDocId}-${timestamp}`;
    return name;
  }

  /**
   * Create a new document
   */
  @tracer.captureMethod()
  static async createDocument({
    matterId,
    type,
    ...data
  }: Omit<Document, 'id' | 'createdAt' | 'updatedAt'>): Promise<Document> {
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
        GSI2PK: GSI2PK(matterId),
        GSI2SK: GSI2SK(InternalDocuments.includes(type), id),
        id,
        matterId,
        type,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    });

    await client.send(cmd);

    logger.debug('Document created', { id, matterId, type, fileName: data.fileName });

    if (PreprocessedDocuments.includes(type) && !InternalDocuments.includes(type)) {
      const result = await sfnClient.send(
        new StartExecutionCommand({
          stateMachineArn: config.preprocessingWorkflowArn,
          input: JSON.stringify({
            matterId,
            documentId: id,
            type,
            bucket: config.documentsBucketName,
            key: documentPath({ matterId, id, type } as Document),
          }),
          name: DocumentService.generateExecutionName(matterId, id),
        }),
      );
      tracer.putAnnotation('StartExecutionCommand', result.executionArn!);
      logger.debug('Preprocessing workflow triggered', { id, matterId, type, executionArn: result.executionArn });
    } else {
      logger.trace('Preprocessing workflow: not a preprocessing document', { id, matterId, type });
    }

    await MatterService.computeStatus(matterId);

    return cmd.input.Item;
  }

  /**
   * Get a document by ID
   */
  @tracer.captureMethod()
  static async getDocument(matterId: string, id: string, type?: DocumentType): Promise<Document> {
    return client
      .send(
        new GetCommand({
          TableName: config.dataTable,
          Key: {
            PK: type ? GSI1PK(matterId) : PK(matterId),
            SK: type ? GSI1SK(type, id) : SK(matterId, id),
          },
        }),
      )
      .then((r) => r.Item!);
  }

  /**
   * Update document
   */
  @tracer.captureMethod()
  static async updateDocument({
    matterId,
    id,
    type,
    ...data
  }: Pick<Document, 'id' | 'matterId' | 'description' | 'type'> &
    Partial<Pick<Document, 'status'>>): Promise<Document> {
    const existing = await DocumentService.getDocument(matterId, id);
    const status = data.status || existing.status;

    const cmd = new PutCommand({
      TableName: config.dataTable,
      Item: {
        ...existing,
        ...data,
        id,
        type,
        status,
        PK: PK(matterId),
        SK: SK(matterId, id),
        GSI1PK: GSI1PK(matterId),
        GSI1SK: GSI1SK(type, id),
        GSI2PK: GSI2PK(matterId),
        GSI2SK: GSI2SK(InternalDocuments.includes(type), id),
        createdAt: existing.createdAt,
        updatedAt: now(),
      },
    });

    await client.send(cmd);

    logger.debug('Document updated', { id, matterId, type, fileName: existing.fileName, status });

    if (existing.status === DocumentStatus.PROCESSING && status === DocumentStatus.PROCESSED) {
      await DocumentService.triggerDependencies({ id, matterId, type });
    }

    await MatterService.computeStatus(matterId);

    return cmd.input.Item;
  }

  /**
   * List documents for a matter
   */
  @tracer.captureMethod()
  static async listDocumentsForMatter(
    matterId: string,
    type?: DocumentType,
    internal?: boolean,
    limit?: number,
  ): Promise<Document[]> {
    const items: Document[] = [];

    for await (const page of paginateQuery(
      { client, maxItems: limit },
      {
        TableName: config.dataTable,
        KeyConditionExpression: '#pk = :pk AND begins_with(#sk, :sk)',
        ExpressionAttributeNames: {
          '#pk': type ? 'GSI1PK' : internal !== undefined ? 'GSI2PK' : 'PK',
          '#sk': type ? 'GSI1SK' : internal !== undefined ? 'GSI2SK' : 'SK',
        },
        ExpressionAttributeValues: {
          ':pk': type ? GSI1PK(matterId) : internal !== undefined ? GSI2PK(matterId) : PK(matterId),
          ':sk': type ? GSI1SK(type) : internal !== undefined ? GSI2SK(internal) : SK(matterId),
        },
        IndexName: type ? 'GSI1' : internal !== undefined ? 'GSI2' : undefined,
        ScanIndexForward: false,
      },
    )) {
      for (const item of page.Items || []) {
        items.push(item as Document);
      }
    }

    return items;
  }

  /**
   * Delete a document
   */
  @tracer.captureMethod()
  static async deleteDocument(matterId: string, id: string): Promise<Document> {
    const existing = DocumentService.getDocument(matterId, id);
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
  static async injectCleanBrief({
    matterId,
    documentIndexId,
  }: Pick<Document, 'matterId'> & { documentIndexId: string }): Promise<void> {
    const taskLogger = logger.createChild();
    const type = GenerationType.CLEAN_BRIEF;

    taskLogger.appendKeys({ matterId, documentIndexId, type });

    const documentIndex = await GenerationService.getGeneration(matterId, documentIndexId);
    const inputDocumentIds: string[] = [];

    if (!documentIndex) return taskLogger.error('Generation DOCUMENT_INDEX not found');

    taskLogger.debug('Injecting clean brief from DOCUMENT_INDEX', { generationId: documentIndex.id });

    const docs = await Promise.all(
      documentIndex.inputDocumentIds.map((id) => DocumentService.getDocument(matterId, id)),
    );
    if (docs.length === 0 || docs.length > 1) {
      return taskLogger.error('Generation DOCUMENT_INDEX: wrong amount of docs', { docs: docs.length });
    }

    const brief = docs.at(0)!;
    taskLogger.debug('Brief', { key: processedPath(brief) });

    if (!brief) return taskLogger.error('Generation DOCUMENT_INDEX: missing brief');

    inputDocumentIds.push(brief.id);

    const text = await s3Client
      .send(
        new GetObjectCommand({
          Bucket: config.documentsBucketName,
          Key: processedPath(brief),
        }),
      )
      .then((result) => result.Body?.transformToString());

    if (!text)
      return taskLogger.error('Generation DOCUMENT_INDEX: missing file', {
        key: processedPath(brief),
      });

    logger.debug('Injecting clean brief with brief', { brief: brief.id });

    const data: TableOfContents = JSON.parse(documentIndex.text);
    const cleanData = suppressSummary(data, text!);

    const cleanBrief = await DocumentService.createDocument({
      matterId,
      type: DocumentType.CLEAN_BRIEF,
      fileName: brief.fileName,
      fileType: brief.fileType,
      fileSize: cleanData.length,
      description: `${brief.description} (cleaned)`,
      status: DocumentStatus.PROCESSING,
    });

    // copy the original to the documentPath
    await s3Client.send(
      new CopyObjectCommand({
        Bucket: config.documentsBucketName,
        CopySource: encodeURI(`/${config.documentsBucketName}/${documentPath(brief)}`),
        Key: documentPath(cleanBrief),
      }),
    );

    // the changed version is the processedPath
    await s3Client.send(
      new PutObjectCommand({
        Bucket: config.documentsBucketName,
        Key: processedPath(cleanBrief),
        Body: cleanData,
        ContentType: 'text/plain',
      }),
    );

    await DocumentService.updateDocument({ ...cleanBrief, status: DocumentStatus.PROCESSED });

    await GenerationService.createGeneration({
      matterId,
      type,
      status: GenerationStatus.PROCESSED,
      text: '(see s3 for details)',
      inputGenerationIds: [brief.id],
      inputDocumentIds: [documentIndexId],
    });
  }

  @tracer.captureMethod()
  static async triggerDependencies({
    matterId,
    id,
    type: documentType,
  }: Pick<Document, 'id' | 'matterId' | 'type'>): Promise<void> {
    const matterDocuments = await DocumentService.listDocumentsForMatter(matterId);
    const matterGenerations = await GenerationService.listGenerationsForMatter(matterId);

    await Promise.all(
      Object.entries(GenerationDependencies).map(async ([dependent, mats]) => {
        if (!mats.documentTypes.includes(documentType)) return;

        const taskLogger = logger.createChild();
        taskLogger.appendKeys({ id, matterId, from: documentType });

        const dependentType = dependent as GenerationType;
        taskLogger.appendKeys({ dependentType });

        if (mats.computed) return taskLogger.debug('Generation trigger skipped', { computed: true });

        const missingDocuments = missingDocumentsForGeneration(dependentType, matterDocuments);
        if (missingDocuments.length > 0) return taskLogger.debug('Generation trigger skipped', { missingDocuments });

        const missingGenerations = missingGenerationsForGeneration(dependentType, matterGenerations);
        if (missingGenerations.length > 0)
          return taskLogger.debug('Generation trigger skipped', { missingGenerations });

        if (GenerationDependencies[dependent as GenerationType].manuallyTriggered)
          return taskLogger.debug('Generation not triggered', { manuallyTriggered: true });

        if (config.dependentWorkflows) {
          await GenerationService.createGeneration({
            matterId,
            type: dependent as GenerationType,
            status: GenerationStatus.NOT_PROCESSED,
            text: '',
            inputGenerationIds: [],
            inputDocumentIds: [id],
          });
          taskLogger.debug('Generation triggered');
        } else {
          taskLogger.debug('Generation skipped', { dependentWorkflows: config.dependentWorkflows });
        }
        tracer.putAnnotation('dependent', dependentType);
      }),
    );
  }
}
