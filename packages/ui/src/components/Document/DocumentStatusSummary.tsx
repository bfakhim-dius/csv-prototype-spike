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

import type { Document } from ':ccov-smartbrief/common-types';
import { DocumentStatus } from ':ccov-smartbrief/common-types';
import { Box, ColumnLayout, SpaceBetween } from '@cloudscape-design/components';
import React from 'react';
import { DocumentStatus as DocumentStatusComponent } from './DocumentStatus';

interface DocumentStatusSummaryProps {
  documents: Document[];
}

export function DocumentStatusSummary({ documents }: DocumentStatusSummaryProps) {
  const statusCounts = documents.reduce(
    (acc, doc) => {
      acc[doc.status] = (acc[doc.status] || 0) + 1;
      return acc;
    },
    {} as Record<DocumentStatus, number>,
  );

  const statusItems = [
    {
      status: DocumentStatus.NOT_PROCESSED,
      count: statusCounts[DocumentStatus.NOT_PROCESSED] || 0,
    },
    {
      status: DocumentStatus.PROCESSING,
      count: statusCounts[DocumentStatus.PROCESSING] || 0,
    },
    {
      status: DocumentStatus.PROCESSED,
      count: statusCounts[DocumentStatus.PROCESSED] || 0,
    },
    {
      status: DocumentStatus.ERROR,
      count: statusCounts[DocumentStatus.ERROR] || 0,
    },
  ];

  return (
    <ColumnLayout columns={4} variant="text-grid">
      {statusItems.map(({ status, count }) => (
        <Box key={status} textAlign="center">
          <SpaceBetween direction="vertical" size="xs">
            <DocumentStatusComponent status={status} />
            <Box variant="h3" color={count > 0 ? 'text-status-info' : 'text-status-inactive'}>
              {count}
            </Box>
          </SpaceBetween>
        </Box>
      ))}
    </ColumnLayout>
  );
}
