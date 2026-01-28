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

import type { Document } from ':wwpse-anz-coronator/common-types';
import { Alert, Box, Button, Header, Modal, SpaceBetween, Table } from '@cloudscape-design/components';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useMutation, useQuery } from '@tanstack/react-query';
import { filesize } from 'filesize';
import { useState } from 'react';
import { useApi } from '../../hooks/useApi';
import { formatDate } from '../../utils/Utils';
import { DocumentStatus } from '../Document/DocumentStatus';

interface DocumentListProps {
  matterId: string;
  onRefresh?: () => void;
}

export function DocumentList({ matterId, onRefresh }: DocumentListProps) {
  const api = useApi();
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const {
    data: documents,
    isLoading,
    isError,
    error,
  } = useQuery(api.documents.list.queryOptions({ matterId }, { refetchInterval: () => 5000 }));

  // Mutation to generate download URL
  const downloadMutation = useMutation(api.documents.generateDownloadUrl.mutationOptions());

  // Mutation to delete document
  const deleteMutation = useMutation(api.documents.delete.mutationOptions());

  const handleDeleteClick = (document: Document) => {
    setSelectedDocument(document);
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!selectedDocument) return;

    try {
      await deleteMutation.mutateAsync({
        matterId,
        id: selectedDocument.id,
      });

      // Close the modal
      setShowDeleteModal(false);

      if (onRefresh) {
        onRefresh();
      }
    } catch (error) {
      console.error('Error deleting document:', error);
    }
  };

  const handleDeleteCancel = () => {
    setShowDeleteModal(false);
    setSelectedDocument(null);
  };

  return (
    <>
      {isLoading ? (
        <Box padding="m">Loading documents...</Box>
      ) : isError ? (
        <Alert type="error">Error loading documents: {error instanceof Error ? error.message : 'Unknown error'}</Alert>
      ) : (
        <Table<Document>
          columnDefinitions={[
            {
              id: 'name',
              header: 'Name',
              cell: (item) => item.fileName,
            },
            {
              id: 'description',
              header: 'Description',
              cell: (item) => item.description || '-',
            },
            {
              id: 'type',
              header: 'Type',
              cell: (item) => item.type || '-',
            },
            {
              id: 'status',
              header: 'Status',
              cell: (item) => <DocumentStatus status={item.status} />,
            },
            {
              id: 'size',
              header: 'Size',
              cell: (item) => filesize(item.fileSize || 0),
            },
            {
              id: 'uploadDate',
              header: 'Upload date',
              cell: (item) => formatDate(item.createdAt),
            },
            {
              id: 'actions',
              header: 'Actions',
              cell: (item) => (
                <Button
                  iconName="remove"
                  onClick={() => handleDeleteClick(item)}
                  loading={deleteMutation.isPending}
                  wrapText={false}
                >
                  Delete
                </Button>
              ),
            },
          ]}
          resizableColumns={true}
          items={documents || []}
          loadingText="Loading documents"
          empty={
            <Box textAlign="center" padding="l">
              <b>No documents</b>
              <Box padding="s">No documents have been uploaded for this matter.</Box>
            </Box>
          }
          header={
            <Header
              counter={documents ? `(${documents.length})` : undefined}
              actions={isError && <StatusIndicator type="error">Refresh failed</StatusIndicator>}
            >
              Documents
            </Header>
          }
        />
      )}

      {/* Delete confirmation modal */}
      <Modal
        visible={showDeleteModal}
        onDismiss={handleDeleteCancel}
        header="Delete Document"
        closeAriaLabel="Close modal"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={handleDeleteCancel}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleDeleteConfirm} loading={deleteMutation.isPending}>
                Delete
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <p>Are you sure you want to delete the document "{selectedDocument?.fileName}"?</p>
        <p>
          <strong>This action cannot be undone.</strong>
        </p>
      </Modal>
    </>
  );
}
