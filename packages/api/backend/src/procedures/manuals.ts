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

import { CORONIAL_LAW_PRACTICE_MANUAL_NAME, MANUALS } from ':wwpse-anz-coronator/common-types';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { z } from 'zod';
import { serviceProcedure, t } from '../init.js';
import { loadAppConfig } from '../load-app-config.js';

const config = await loadAppConfig();
const tracer = new Tracer();
const s3Client = tracer.captureAWSv3Client(new S3Client());

export const manuals = t.router({
  generateDownloadUrl: serviceProcedure
    .input(z.object({ document: z.enum([CORONIAL_LAW_PRACTICE_MANUAL_NAME]) }))
    .mutation(async ({ input }) => {
      // Generate presigned URL for download
      const command = new GetObjectCommand({
        Bucket: config.centralDocumentsBucketName,
        Key: MANUALS[input.document],
      });

      const downloadUrl = await getSignedUrl(s3Client, command, { expiresIn: 6 }); // seconds

      return { downloadUrl };
    }),
});
