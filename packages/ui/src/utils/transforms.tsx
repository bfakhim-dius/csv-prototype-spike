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

import { CORONIAL_LAW_PRACTICE_MANUAL_NAME } from ':wwpse-anz-coronator/common-types';
import { Button, Popover } from '@cloudscape-design/components';
import type { UseMutationResult } from '@tanstack/react-query';
import type { TRPCClientErrorLike } from '@trpc/client';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from 'packages/api/backend/src/router';
import type { Components } from 'react-markdown';
import { PdfPageLink } from '../components/Document/PDFPageLink';

// https://trpc.io/docs/client/vanilla/infer-types
export interface ComponentTransformersProps {
  manual: UseMutationResult<
    inferRouterOutputs<AppRouter>['manuals']['generateDownloadUrl'],
    TRPCClientErrorLike<AppRouter>,
    inferRouterInputs<AppRouter>['manuals']['generateDownloadUrl']
  >;
  document: UseMutationResult<
    inferRouterOutputs<AppRouter>['documents']['generateDownloadUrl'],
    TRPCClientErrorLike<AppRouter>,
    inferRouterInputs<AppRouter>['documents']['generateDownloadUrl']
  >;
  documentsBucketName: string;
  centralDocumentsBucketName: string;
}

export const componentTransformers = ({
  manual,
  document,
  documentsBucketName,
  centralDocumentsBucketName,
}: ComponentTransformersProps): Components => {
  return {
    a({ href, children }) {
      if (href?.startsWith(`${documentsBucketName}/`) || href?.startsWith(`${centralDocumentsBucketName}/`)) {
        const parts = href.split('/');
        const docsBucket = parts[0];
        let fn: (() => Promise<string>) | undefined;

        if (docsBucket === centralDocumentsBucketName) {
          const [_, page] = parts[1].split('#');
          fn = async () => {
            const { downloadUrl } = await manual.mutateAsync({ document: CORONIAL_LAW_PRACTICE_MANUAL_NAME });
            return `${downloadUrl}#${page}`;
          };
        } else if (docsBucket === documentsBucketName) {
          const [matterId, idPage] = parts.slice(1);
          const [id, page] = idPage.split('#');
          fn = async () => {
            const { downloadUrl } = await document.mutateAsync({ matterId, id });
            return `${downloadUrl}#${page}`;
          };
        }

        return fn ? (
          <Popover
            dismissButton={false}
            position="top"
            size="small"
            triggerType="custom"
            content={<PdfPageLink uri={href!} label="Open document" fetchFn={fn} />}
          >
            <Button variant="inline-link">{children}</Button>
          </Popover>
        ) : (
          <Button variant="inline-link">{children}</Button>
        );
      }

      return <Button variant="inline-link">{children}</Button>;
    },
  };
};
