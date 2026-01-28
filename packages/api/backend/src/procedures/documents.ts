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
  DocumentStatus,
  DocumentType,
  PreprocessedDocuments,
  documentPath,
  processedPath,
} from ':wwpse-anz-coronator/common-types';
import { serviceProcedure, t } from '../init.js';
import { DocumentService } from '../services/document-service.js';

import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { DeleteObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { z } from 'zod';
import { loadAppConfig } from '../load-app-config.js';

const config = await loadAppConfig();

const logger = new Logger();
const tracer = new Tracer();
const s3Client = tracer.captureAWSv3Client(new S3Client());

const documentOutputSchema = z.object({
  id: z.string().uuid(),
  matterId: z.string().uuid(),
  fileName: z.string(),
  fileType: z.string(),
  fileSize: z.number(),
  description: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  type: z.nativeEnum(DocumentType),
  status: z.nativeEnum(DocumentStatus),
});

const documentOutputWithUploadUrlSchema = z.object({
  uploadPresignedPost: z.object({
    url: z.string(),
    fields: z.record(z.string(), z.string()),
  }),
  document: documentOutputSchema,
});

const generatePresignedUpload = async (bucketName: string, key: string) => {
  const presignedPost = await createPresignedPost(s3Client, {
    Bucket: bucketName,
    Key: key,
    Conditions: [
      ['content-length-range', 0, 1 * 1024 * 1024 * 1024], // 1GB
    ],
    Expires: 6, // seconds
  });

  return {
    url: presignedPost.url,
    fields: presignedPost.fields,
    key,
  };
};

export const documents = t.router({
  create: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        fileName: z.string(),
        fileType: z.string(),
        fileSize: z.number(),
        description: z.string().default(''),
        type: z.nativeEnum(DocumentType),
        status: z.nativeEnum(DocumentStatus).default(DocumentStatus.NOT_PROCESSED),
      }),
    )
    .output(documentOutputWithUploadUrlSchema)
    .mutation(async ({ input }) => {
      const document = await DocumentService.createDocument(input);
      const uploadPresignedPost = await generatePresignedUpload(config.documentsBucketName, documentPath(document));
      return {
        uploadPresignedPost,
        document,
      };
    }),

  // Get a document by ID
  get: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        id: z.string().uuid(),
        type: z.nativeEnum(DocumentType).optional(),
      }),
    )
    .output(documentOutputSchema)
    .query(async ({ input }) => DocumentService.getDocument(input.matterId, input.id, input.type)),

  update: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        id: z.string().uuid(),
        description: z.string(),
        type: z.nativeEnum(DocumentType),
        status: z.nativeEnum(DocumentStatus).optional(),
      }),
    )
    .output(documentOutputSchema)
    .mutation(async ({ input }) => DocumentService.updateDocument(input)),

  // Delete a document
  delete: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        id: z.string().uuid(),
      }),
    )
    .output(documentOutputSchema)
    .mutation(async ({ input }) => {
      const document = await DocumentService.getDocument(input.matterId, input.id);
      const object = {
        Bucket: config.documentsBucketName,
        Key: documentPath(document),
      };

      await s3Client
        .send(new DeleteObjectCommand(object))
        .catch((error) => logger.error('Document delete: s3 error', { object, error: error as Error }));

      // Delete from DynamoDB
      return DocumentService.deleteDocument(input.matterId, input.id);
    }),

  // List documents for a matter
  list: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        type: z.nativeEnum(DocumentType).optional(),
        internal: z.boolean().optional(),
        limit: z.number().optional(),
      }),
    )
    .output(z.array(documentOutputSchema))
    .query(async ({ input }) =>
      DocumentService.listDocumentsForMatter(input.matterId, input.type, input.internal, input.limit),
    ),

  // Generate a download URL for a document
  generateDownloadUrl: serviceProcedure
    .input(
      z.object({
        matterId: z.string().uuid(),
        id: z.string().uuid(),
        dispositon: z.enum(['attachment']).optional(),
        raw: z.boolean().default(true),
      }),
    )
    .mutation(async ({ input: { matterId, id, dispositon, raw } }) => {
      const document = await DocumentService.getDocument(matterId, id);

      const filename = `filename="${encodeURI(document.fileName)}"`;
      const disposition = dispositon === 'attachment' ? `attachment; ${filename}` : filename;

      // Generate presigned URL for download
      const command = new GetObjectCommand({
        Bucket: config.documentsBucketName,
        Key: !raw && PreprocessedDocuments.includes(document.type) ? processedPath(document) : documentPath(document),
        ResponseContentDisposition: disposition,
        ResponseContentType: document.fileType,
      });

      const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 6 }); // seconds

      return {
        downloadUrl: signedUrl,
        document,
      };
    }),

  clean: serviceProcedure
    .input(z.object({ matterId: z.string().uuid(), documentIndexId: z.string().uuid() }))
    .mutation(async ({ input: { matterId, documentIndexId } }) =>
      DocumentService.injectCleanBrief({ matterId, documentIndexId }),
    ),
});
