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
import type { Generation, GenerationStatus } from ':wwpse-anz-coronator/common-types';
import type { LambdaInterface } from '@aws-lambda-powertools/commons/types';
import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import type { Context } from 'aws-lambda';

interface GenerationPersistenceHandlerInput {
  params: Pick<Generation, 'id' | 'matterId'>;
  status: GenerationStatus;
  text?: string;
  inputGenerationIds?: string[];
  inputDocumentIds?: string[];
}

const logger = new Logger();
const tracer = new Tracer();

class GenerationPersistenceHandler implements LambdaInterface {
  @logger.injectLambdaContext()
  @tracer.captureLambdaHandler()
  async handler(
    { params: { id, matterId }, status, text, inputGenerationIds, inputDocumentIds }: GenerationPersistenceHandlerInput,
    context: Context,
  ): Promise<void> {
    const existing: Omit<Generation, 'status' | 'text'> = await localClient.generations.get.query({ id, matterId });
    await localClient.generations.update.mutate({
      ...existing,
      status,
      inputGenerationIds: inputGenerationIds || [],
      inputDocumentIds: inputDocumentIds || [],
      text: text || '',
    });
  }
}

const f = new GenerationPersistenceHandler();
export const handler = f.handler.bind(f);
