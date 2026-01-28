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
  Button,
  Container,
  ContentLayout,
  Form,
  FormField,
  Header,
  Input,
  SpaceBetween,
  Textarea,
} from '@cloudscape-design/components';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useApi } from '../../hooks/useApi';

export const Route = createFileRoute('/matters/create')({
  component: CreateMatterComponent,
});

function CreateMatterComponent() {
  const api = useApi();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const createMatterMutation = useMutation(api.matters.create.mutationOptions());

  const handleSubmit = () => {
    setFormError('');

    // Call the mutation with the matter data
    createMatterMutation.mutate(
      {
        name,
        description,
      },
      {
        onSuccess: (matter) => navigate({ to: '/matters/$matterId/update-details', params: { matterId: matter.id } }),
        onError: (error) => {
          setFormError(error.message || 'An error occurred while creating the matter');
        },
      },
    );
  };

  return (
    <ContentLayout header={<Header>Create a matter</Header>} maxContentWidth={1000}>
      <Container>
        <form>
          <Form
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button variant="link" onClick={() => navigate({ to: '/matters' })}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleSubmit}
                  loading={createMatterMutation.isPending}
                  disabled={createMatterMutation.isPending || !name.trim()}
                >
                  Create matter
                </Button>
              </SpaceBetween>
            }
            errorText={formError}
          >
            <SpaceBetween direction="vertical" size="l">
              <FormField
                label="Matter name"
                description="Enter a descriptive name for this matter"
                constraintText="Required"
              >
                <Input value={name} onChange={({ detail }) => setName(detail.value)} />
              </FormField>

              <FormField label="Description" description="Provide additional details about this matter">
                <Textarea
                  value={description}
                  onChange={({ detail }) => setDescription(detail.value)}
                  placeholder="Enter matter description..."
                  rows={4}
                />
              </FormField>
            </SpaceBetween>
          </Form>
        </form>
      </Container>
    </ContentLayout>
  );
}
