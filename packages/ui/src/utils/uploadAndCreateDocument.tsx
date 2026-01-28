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

import type { PresignedPost } from '@aws-sdk/s3-presigned-post';

interface UploadMutateResponse {
  uploadPresignedPost: PresignedPost;
}

interface UploadAndCreateDocumentOptions<T> {
  mutateFn: () => Promise<UploadMutateResponse & T>;
  selectedFile: File;
  setUploadProgress: (a: number) => void;
}

export async function uploadAndCreateDocument<T>({
  mutateFn,
  selectedFile,
  setUploadProgress,
}: UploadAndCreateDocumentOptions<T>): Promise<T> {
  return mutateFn().then(
    (response) =>
      new Promise<T>((resolve, reject) => {
        const { url, fields } = response.uploadPresignedPost;

        const xhr = new XMLHttpRequest();

        // Set up progress tracking
        xhr.upload.addEventListener('progress', (event) => {
          if (event.lengthComputable) {
            const percentComplete = Math.round((event.loaded / event.total) * 100);
            setUploadProgress(percentComplete);
          }
        });

        // Set up completion handler
        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(response);
          } else {
            reject(new Error(`Upload failed with status: ${xhr.status}`));
          }
        });

        // Set up error handler
        xhr.addEventListener('error', () => {
          reject(new Error('An error occurred during the upload'));
        });

        const formData = new FormData();
        // Add all the fields from the presigned post
        Object.entries(fields).forEach(([key, value]) => {
          formData.append(key, value);
        });
        formData.append('file', selectedFile);

        xhr.open('POST', url);
        xhr.send(formData);
      }),
  );
}
