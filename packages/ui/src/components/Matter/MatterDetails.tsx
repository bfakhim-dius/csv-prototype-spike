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

import type { Matter } from ':wwpse-anz-coronator/common-types';
import {
  Alert,
  Box,
  Button,
  Container,
  ContentLayout,
  Header,
  KeyValuePairs,
  Modal,
  SpaceBetween,
  Tabs,
} from '@cloudscape-design/components';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useApi } from '../../hooks/useApi';
import { formatDate } from '../../utils/Utils';
import { DocumentList } from '../DocumentList';
import { DocumentUpload } from '../DocumentUpload/DocumentUpload';
import { MatterComponents } from './MatterComponents';
import { MatterDraftForm38Button } from './MatterDraftForm38Button';
import { MatterResolveConflictsButton } from './MatterResolveConflictsButton';
import { MatterStatusIndicator } from './MatterStatusIndicator';

export interface MatterDetailsProps {
  matterId: string;
  showDeveloperInfo?: boolean;
}

export const MatterDetails = ({ matterId }: MatterDetailsProps) => {
  const navigate = useNavigate();
  const api = useApi();
  const location = useLocation();

  const [activeTabId, setActiveTabId] = useState(location.hash || 'details');
  const showDeveloperInfo = location.hash === 'dev';
  const [showArchiveModal, setShowArchiveModal] = useState(false);

  const archiveMatter = useMutation(api.matters.archive.mutationOptions());

  useEffect(() => {
    window.location.hash = activeTabId;
  }, [activeTabId]);

  // Query to fetch the specific matter by ID
  const { data, isLoading, error } = useQuery(
    api.matters.get.queryOptions({ id: matterId }, { refetchInterval: 5000 }),
  );
  const matter: Matter = data!;

  // Query to fetch documents for this matter
  const documentsQuery = useQuery(api.documents.list.queryOptions({ matterId }));
  const documentCount = documentsQuery.data?.length || 0;

  const handleDocumentsRefresh = () => {
    documentsQuery.refetch();
  };

  const handleArchiveMatter = () => {
    archiveMatter.mutate(
      { id: matterId },
      {
        onSuccess: () => navigate({ to: '/matters' }),
      },
    );
  };

  return (
    <>
      <ContentLayout
        header={
          <Header
            actions={
              matter && (
                <SpaceBetween size="s" direction="horizontal">
                  <Button onClick={() => setShowArchiveModal(true)} variant="normal">
                    Archive
                  </Button>
                  <Button
                    onClick={() => navigate({ to: '/matters/$matterId/update-details', params: { matterId } })}
                    variant="normal"
                  >
                    Update details
                  </Button>
                  <MatterResolveConflictsButton matterId={matterId}>Resolve conflicts</MatterResolveConflictsButton>
                  <MatterDraftForm38Button matterId={matterId}>Draft Form 38</MatterDraftForm38Button>
                </SpaceBetween>
              )
            }
          >
            {isLoading ? '...' : matter.name}
          </Header>
        }
      >
        <SpaceBetween size="l">
          {isLoading && (
            <Container>
              <Box padding="m">Loading matter details...</Box>
            </Container>
          )}

          {error && (
            <Container>
              <Box padding="m" color="text-status-error">
                Error loading matter: {error instanceof Error ? error.message : String(error)}
              </Box>
            </Container>
          )}

          {matter && (
            <SpaceBetween size="xs">
              <Tabs
                activeTabId={activeTabId}
                onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
                tabs={[
                  {
                    id: 'details',
                    label: 'Details',
                    content: (
                      <SpaceBetween size="l">
                        <Container>
                          <KeyValuePairs
                            columns={2}
                            items={[
                              { label: 'ID', value: matter.id },
                              { label: 'Status', value: <MatterStatusIndicator matter={matter} /> },
                              { label: 'Created', value: formatDate(matter.createdAt) },
                              { label: 'Documents', value: documentCount },
                              { label: 'Description', value: matter.description || '-' },
                              { label: 'Last updated', value: formatDate(matter.updatedAt) },
                            ]}
                          />
                        </Container>
                        <MatterComponents matterId={matter.id} showDeveloperInfo={showDeveloperInfo} />
                      </SpaceBetween>
                    ),
                  },

                  {
                    id: 'documents',
                    label: `Documents (${documentCount})`,
                    content: (
                      <Container header={<Header variant="h2">Documents</Header>}>
                        <SpaceBetween direction="vertical" size="l">
                          <DocumentUpload matterId={matterId} onUploadComplete={handleDocumentsRefresh} />
                          <DocumentList matterId={matterId} onRefresh={handleDocumentsRefresh} />
                        </SpaceBetween>
                      </Container>
                    ),
                  },
                ]}
              />
            </SpaceBetween>
          )}
        </SpaceBetween>
      </ContentLayout>

      <Modal
        visible={showArchiveModal}
        onDismiss={() => setShowArchiveModal(false)}
        header="Archive matter"
        closeAriaLabel="Close modal"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowArchiveModal(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleArchiveMatter}>
                Archive
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <p>Are you sure you want to archive this Matter?</p>
        <Alert>
          <strong>The Matter will no longer be accessible.</strong>
        </Alert>
      </Modal>
    </>
  );
};
