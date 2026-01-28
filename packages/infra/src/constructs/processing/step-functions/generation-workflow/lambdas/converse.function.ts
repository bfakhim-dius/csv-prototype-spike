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

import { loadAppConfig, localClient } from ':wwpse-anz-coronator/api-backend';
import {
  CORONIAL_LAW_PRACTICE_MANUAL_KEY,
  CORONIAL_LAW_PRACTICE_MANUAL_NAME,
  DocumentType,
  DocumentTypes,
  type Generation,
  GenerationDependencies,
  GenerationPartialStatus,
  GenerationStatus,
  ManualDocuments,
  PreprocessedDocuments,
  documentPath,
  processedPath,
} from ':wwpse-anz-coronator/common-types';
import type { LambdaInterface } from '@aws-lambda-powertools/commons/types';
import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import {
  BedrockRuntimeClient,
  type ContentBlock,
  ConverseStreamCommand,
  type ConverseStreamCommandInput,
  type DocumentBlock,
  DocumentFormat,
  type DocumentSource,
} from '@aws-sdk/client-bedrock-runtime';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Context } from 'aws-lambda';
import { PROMPT_VARIABLES } from '../../../generation/prompt-variables.js';

interface ConverseInput extends ConverseStreamCommandInput {
  params: Pick<Generation, 'id' | 'matterId' | 'type'>;
}

interface ConverseOutput {
  text: string;
  inputGenerationIds: string[];
  inputDocumentIds: string[];
}

const logger = new Logger();
const tracer = new Tracer();
const s3 = new S3Client();

const config = await loadAppConfig();

const bedrock = tracer.captureAWSv3Client(new BedrockRuntimeClient());

class Converse implements LambdaInterface {
  @tracer.captureLambdaHandler()
  @logger.injectLambdaContext()
  async handler(
    { params: { id: generationId, matterId, type }, ...props }: ConverseInput,
    context: Context,
  ): Promise<ConverseOutput> {
    const matter = await localClient.matters.get.query({ id: matterId });
    const matterDocuments = await localClient.documents.list.query({ matterId });
    const material = GenerationDependencies[type];

    const inputGenerationIds: string[] = [];
    const inputDocumentIds: string[] = [];

    const documents: {
      s3Key: string;
      s3Bucket: string;
      format: DocumentFormat;
      fileName: string;
      type: DocumentType;
    }[] = [];

    logger.debug('Considering material', { type, material });
    logger.debug('Available documents', { documents: matterDocuments.map((d) => `${d.type}: ${d.fileName}`) });

    if (material.documentTypes.includes(DocumentType.MANUAL))
      documents.push({
        s3Key: CORONIAL_LAW_PRACTICE_MANUAL_KEY,
        s3Bucket: config.centralDocumentsBucketName,
        format: DocumentTypes[DocumentType.MANUAL],
        fileName: CORONIAL_LAW_PRACTICE_MANUAL_NAME,
        type: DocumentType.MANUAL,
      });

    for (const documentType of Object.values(DocumentType)) {
      matterDocuments
        .filter(
          (document) =>
            material.documentTypes.includes(documentType) &&
            document.type === documentType &&
            !ManualDocuments.includes(documentType),
        )
        .forEach((document) => {
          documents.push({
            s3Key: PreprocessedDocuments.includes(document.type) ? processedPath(document) : documentPath(document),
            s3Bucket: config.documentsBucketName,
            format: DocumentTypes[document.type],
            fileName: document.id,
            type: document.type,
          });
          inputDocumentIds.push(document.id);
        });
    }

    logger.debug('Including document materials', {
      docs: documents,
    });

    const neededDocumentTypes = material.documentTypes;
    const availableDocumentTypes = documents.map((d) => d.type);
    const allDocumentsAvailable = neededDocumentTypes.every((t) => availableDocumentTypes.includes(t));
    const missing = neededDocumentTypes.filter((x) => !availableDocumentTypes.includes(x));

    if (!allDocumentsAvailable) {
      throw new Error(
        `Not enough documents to generate ${type} material - ${material.documentTypes.length} required, ${documents.length} available. Needed: ${missing}`,
      );
    }

    const objects: ContentBlock[] = await Promise.all(
      documents.map(
        async ({ s3Key: Key, s3Bucket: Bucket, format, fileName: name }) =>
          ({
            document: {
              format,
              name,
              source: {
                bytes: await s3.send(new GetObjectCommand({ Bucket, Key })).then((response) => {
                  if (!response.Body) throw new Error('invalid payload');
                  return response.Body.transformToByteArray();
                }),
              } satisfies DocumentSource,
            } satisfies DocumentBlock,
          }) satisfies ContentBlock,
      ),
    );

    const encoder = new TextEncoder();

    material.generationTypes.forEach((type) =>
      localClient.generations.latest
        .query({ matterId: matter.id, type, status: GenerationStatus.PROCESSED })
        .then((gen) => gen ?? Promise.reject())
        .then((gen) => {
          logger.debug('Including generation material', { type, bytes: gen.text.length });
          inputGenerationIds.push(gen.id);
          return gen.text;
        })
        .then((text) => {
          objects.push({
            document: {
              format: DocumentFormat.TXT,
              name: type,
              source: {
                bytes: encoder.encode(text),
              },
            },
          });
        })
        .catch(() => logger.debug('Rejected generation material: no generation text', { type })),
    );

    const promptVariables = Object.fromEntries(
      Object.entries(PROMPT_VARIABLES).map(([k, v]) => [
        k,
        { text: typeof v === 'string' ? v : JSON.stringify(v(matter)) },
      ]),
    );

    const fullText: string[] = [];

    // https://docs.aws.amazon.com/bedrock/latest/userguide/prompt-management-test.html
    const result = await bedrock.send(
      new ConverseStreamCommand({
        ...props,
        modelId: config.prompts[type],
        messages: [
          {
            role: 'user',
            content: [...objects, { text: 'here are the files' }],
          },
        ],
        promptVariables,
      }),
    );

    if (result.stream) {
      for await (const event of result.stream) {
        const text = event.contentBlockDelta?.delta?.text || event.contentBlockDelta?.delta?.toolUse?.input;
        logger.trace('event', { text });

        if (text) {
          fullText.push(text);

          await localClient.generationPartials.create.mutate({
            generationId,
            text,
            status: GenerationPartialStatus.PROCESSING,
          });
        }
      }
    }

    await localClient.generationPartials.create.mutate({
      generationId,
      text: '',
      status: GenerationPartialStatus.PROCESSED,
    });

    return { text: fullText.join(''), inputGenerationIds, inputDocumentIds };
  }
}

const f = new Converse();
export const handler = f.handler.bind(f);
