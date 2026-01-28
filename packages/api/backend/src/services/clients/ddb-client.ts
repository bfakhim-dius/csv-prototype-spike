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

import type { DynamoDBItem } from ':wwpse-anz-coronator/common-types';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  type DynamoDBDocumentPaginationConfiguration,
  type Paginator,
  type QueryCommandInput,
  type QueryCommandOutput,
  paginateQuery as _paginateQuery,
} from '@aws-sdk/lib-dynamodb';
import { TypeSafeDeleteDocumentCommand } from 'typesafe-dynamodb/lib/delete-document-command.js';
import type { TypeSafeDocumentClientV3 } from 'typesafe-dynamodb/lib/document-client-v3.js';
import { TypeSafeGetDocumentCommand } from 'typesafe-dynamodb/lib/get-document-command.js';
import { TypeSafePutDocumentCommand } from 'typesafe-dynamodb/lib/put-document-command.js';
import { TypeSafeQueryDocumentCommand } from 'typesafe-dynamodb/lib/query-document-command.js';
import { TypeSafeUpdateDocumentCommand } from 'typesafe-dynamodb/lib/update-document-command.js';

const tracer = new Tracer();
const dynamoDBClient = tracer.captureAWSv3Client(new DynamoDBClient());

export const Factory = <
  T extends DynamoDBItem,
  PK extends keyof DynamoDBItem = 'PK',
  SK extends keyof DynamoDBItem = 'SK',
>() => ({
  client: ((): TypeSafeDocumentClientV3<T, PK, SK> => {
    return DynamoDBDocumentClient.from(dynamoDBClient) as TypeSafeDocumentClientV3<T, PK, SK>;
  })(),

  GetCommand: TypeSafeGetDocumentCommand<T, PK, SK>(),
  PutCommand: TypeSafePutDocumentCommand<T>(),
  DeleteCommand: TypeSafeDeleteDocumentCommand<T, PK, SK>(),
  QueryCommand: TypeSafeQueryDocumentCommand<T>(),
  UpdateCommand: TypeSafeUpdateDocumentCommand<T, PK, SK>(),
});

const mkPage = <T extends object>(items: T[]): QueryCommandOutput => {
  const pageItems = [...items];
  items.length = 0;
  return {
    $metadata: {},
    Count: pageItems.length,
    Items: pageItems,
  };
};

export async function* paginateQuery<T extends object>(
  { maxItems, ...config }: DynamoDBDocumentPaginationConfiguration & { maxItems?: number },
  input: QueryCommandInput,
): Paginator<QueryCommandOutput> {
  let count = 0;

  for await (const page of _paginateQuery({ ...config, pageSize: maxItems }, input)) {
    const items: T[] = [];
    for (const item of page.Items || []) {
      count++;
      items.push(item as T);
      if (maxItems && count >= maxItems) {
        yield mkPage(items);
        return;
      }
    }
    yield mkPage(items);
  }
}
