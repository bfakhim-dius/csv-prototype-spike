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

import { localClient } from ':wwpse-anz-coronator/api-backend';
import type { Document, DocumentStatus } from ':wwpse-anz-coronator/common-types';
import type { LambdaInterface } from '@aws-lambda-powertools/commons/types';
import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import type { Context } from 'aws-lambda';

interface DocumentPersistenceHandlerInput {
  matterId: string;
  documentId: string;
  status: DocumentStatus;
  errorMessage?: string;
}

interface DocumentPersistenceHandlerOutput {
  document: Document;
}

const logger = new Logger();
const tracer = new Tracer();

class DocumentPersistenceHandler implements LambdaInterface {
  @logger.injectLambdaContext()
  @tracer.captureLambdaHandler()
  async handler(
    { matterId, documentId, status, errorMessage }: DocumentPersistenceHandlerInput,
    context: Context,
  ): Promise<DocumentPersistenceHandlerOutput> {
    logger.debug('Updating document status', {
      matterId,
      documentId,
      status,
      errorMessage,
    });

    try {
      if (!matterId || !documentId || !status) {
        throw new Error('Missing required parameters: matterId, documentId, and status are required');
      }

      const existing = await localClient.documents.get.query({ id: documentId, matterId });

      // Note: errorMessage is not part of the Document interface,
      // but we can log it for debugging purposes
      if (errorMessage) {
        logger.error('Document processing error', { errorMessage, matterId, documentId });
      }

      const response = await localClient.documents.update.mutate({
        matterId,
        id: documentId,
        description: existing.description,
        type: existing.type,
        status,
      });

      logger.debug('Document status updated successfully', {
        matterId,
        documentId,
        status,
      });

      return { document: response };
    } catch (error) {
      logger.error('Error updating document status', {
        error,
        matterId,
        documentId,
        status,
        errorMessage,
      });

      throw error;
    }
  }
}

const f = new DocumentPersistenceHandler();
export const handler = f.handler.bind(f);
