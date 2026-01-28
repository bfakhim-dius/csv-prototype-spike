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
  type Document,
  DocumentStatus,
  DocumentType,
  GenerationStatus,
  GenerationType,
  type Matter,
  type MatterOutline,
} from ':wwpse-anz-coronator/common-types';
import LoadingBar from '@cloudscape-design/chat-components/loading-bar';
import {
  Alert,
  Box,
  Button,
  ColumnLayout,
  Container,
  ContentLayout,
  FileUpload,
  Form,
  FormField,
  Header,
  Input,
  LiveRegion,
  ProgressBar,
  SpaceBetween,
  StatusIndicator,
} from '@cloudscape-design/components';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useApi, useApiClient } from '../../hooks/useApi';
import { uploadAndCreateDocument } from '../../utils/uploadAndCreateDocument';

const waitSeconds = async (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

interface MatterUpdateDetailsProps {
  matterId: string;
  matter: Matter;
}

const supportedFileTypes = ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const supportedExtensions = ['.docx'];

const isValidFileType = (file: File): boolean => {
  return (
    supportedFileTypes.includes(file.type) || supportedExtensions.some((ext) => file.name.toLowerCase().endsWith(ext))
  );
};

export const MatterUpdateDetails = ({ matterId, matter }: MatterUpdateDetailsProps) => {
  const api = useApi();
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // These are for the form field
  const [firstName, setFirstName] = useState(matter.outline.firstName);
  const [lastName, setLastName] = useState(matter.outline.lastName);
  const [fullName, setFullName] = useState(matter.outline.fullName);
  const [dob, setDob] = useState(matter.outline.dob);
  const [dod, setDod] = useState(matter.outline.dod);
  const [cause, setCause] = useState(matter.outline.cause);
  const [location, setLocation] = useState(matter.outline.location);
  const [gender, setGender] = useState(matter.outline.gender);
  const [snok, setSnok] = useState(matter.outline.snok);
  const [formError, setFormError] = useState('');
  const updateMatterMutation = useMutation(api.matters.update.mutationOptions());

  const formComplete =
    firstName.trim() &&
    lastName.trim() &&
    fullName.trim() &&
    dob.trim() &&
    dod.trim() &&
    cause.trim() &&
    location.trim() &&
    gender.trim() &&
    snok.trim();

  // Below is for the template file upload and processing
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generationSuccess, setGenerationSuccess] = useState(false);

  const createDocumentMutation = useMutation(api.documents.create.mutationOptions());
  const isUploading = createDocumentMutation.isPending || uploading;

  // Below is for the generation i.e. processing the document
  const genMut = useMutation(api.generations.create.mutationOptions());
  const [generationError, setGenerationError] = useState<string | null>(null);

  const handleUpload = async () => {
    if (!selectedFile) {
      setUploadError('Please select a file to upload');
      return;
    }

    if (!isValidFileType(selectedFile)) {
      setUploadError('Invalid file type. Only Word Docx files are supported.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    setUploadProgress(0);

    let document: Document | undefined;

    try {
      const result = await uploadAndCreateDocument({
        mutateFn: () =>
          createDocumentMutation.mutateAsync({
            matterId,
            fileName: selectedFile.name,
            fileType: selectedFile.type,
            fileSize: selectedFile.size,
            type: DocumentType.F38_TEMPLATE,
            status: DocumentStatus.PROCESSED,
          }),
        selectedFile,
        setUploadProgress,
      });

      // TODO: actually use cache keys and/or figure out how trpc does it.
      queryClient.invalidateQueries();
      document = result.document;

      // Handle success
      setUploadSuccess(true);
      setSelectedFile(null);
      setUploadProgress(0);

      // Ensure mutations are properly reset
      createDocumentMutation.reset();
    } catch (error) {
      setUploading(false);
      console.error('Upload error:', error);
      setUploadError(error instanceof Error ? error.message : 'An error occurred during the upload process');
      createDocumentMutation.reset();
    }

    if (document) {
      try {
        // Trigger the generation
        let generation = await genMut.mutateAsync({
          type: GenerationType.MATTER_OUTLINE,
          matterId: matter.id,
          inputDocumentIds: [document.id],
        });
        let remainingIterations = 3;
        do {
          await waitSeconds(1);
          generation = await apiClient.generations.get.query({ id: generation.id, matterId: matter.id });

          if (generation.status === GenerationStatus.ERROR) {
            remainingIterations = remainingIterations - 1;
            if (remainingIterations > 0) {
              generation = await genMut.mutateAsync({
                type: GenerationType.MATTER_OUTLINE,
                matterId: matter.id,
                inputDocumentIds: [document.id],
              });
            }
          }
        } while (generation.status !== GenerationStatus.PROCESSED && remainingIterations > 0);

        // At this stage we have a valid generation, so fill in the fields.
        const outline: MatterOutline = JSON.parse(generation.text);
        setFirstName(outline.firstName);
        setLastName(outline.lastName);
        setFullName(outline.fullName);
        setDob(outline.dob);
        setDod(outline.dod);
        setCause(outline.cause);
        setLocation(outline.location);
        setGender(outline.gender);
        setSnok(outline.snok);
        setGenerationSuccess(true);
      } catch (error) {
        setGenerationError(error instanceof Error ? error.message : 'An error occurred during the generation process');
        genMut.reset();
      }
    }
  };

  const handleClearSelection = () => {
    setSelectedFile(null);
    setUploadProgress(0);
    setUploadError(null);
    setUploadSuccess(false);
  };

  const handleUpdateMatterSubmit = () => {
    setFormError('');

    updateMatterMutation.mutate(
      {
        ...matter,
        outline: {
          firstName,
          lastName,
          fullName,
          dob,
          dod,
          cause,
          location,
          gender,
          snok,
        },
      },
      {
        onSuccess: (matter) =>
          navigate({ to: '/matters/$matterId', params: { matterId: matter.id }, hash: 'documents' }),
        onError: (error) => {
          setFormError(error.message || 'An error occurred while creating the matter');
        },
      },
    );
  };

  return (
    <ContentLayout header={<Header>Update details</Header>} maxContentWidth={1000}>
      <ColumnLayout columns={2}>
        <Container>
          <Form
            header={<Header variant="h1">Matter details</Header>}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  variant="link"
                  onClick={() => navigate({ to: '/matters/$matterId', params: { matterId: matter.id } })}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleUpdateMatterSubmit}
                  loading={updateMatterMutation.isPending}
                  disabled={updateMatterMutation.isPending || !formComplete}
                >
                  Submit
                </Button>
              </SpaceBetween>
            }
            errorText={formError}
          >
            <SpaceBetween direction="vertical" size="l">
              <FormField
                label="Deceased first name"
                description="The first name of the deceased"
                constraintText="Required"
              >
                <Input value={firstName} onChange={({ detail }) => setFirstName(detail.value)} />
              </FormField>
              <FormField
                label="Deceased last name"
                description="The last name of the deceased"
                constraintText="Required"
              >
                <Input value={lastName} onChange={({ detail }) => setLastName(detail.value)} />
              </FormField>
              <FormField
                label="Deceased full name"
                description="The full name of the deceased"
                constraintText="Required"
              >
                <Input value={fullName} onChange={({ detail }) => setFullName(detail.value)} />
              </FormField>
              <FormField
                label="Deceased date of birth"
                description="The date of birth of the deceased"
                constraintText="Required"
              >
                {/* TODO: Change to a date picker? */}
                <Input value={dob} onChange={({ detail }) => setDob(detail.value)} placeholder="DD/MM/YYYY" />
              </FormField>
              <FormField
                label="Deceased date of death"
                description="The date of death of the deceased"
                constraintText="Required"
              >
                {/* TODO: Change to a date picker? */}
                <Input value={dod} onChange={({ detail }) => setDod(detail.value)} placeholder="DD/MM/YYYY" />
              </FormField>
              <FormField
                label="Cause of death"
                description="The cause of death of the deceased"
                constraintText="Required"
              >
                <Input value={cause} onChange={({ detail }) => setCause(detail.value)} />
              </FormField>
              <FormField
                label="Location of death"
                description="The location of death of the deceased"
                constraintText="Required"
              >
                <Input value={location} onChange={({ detail }) => setLocation(detail.value)} />
              </FormField>
              <FormField label="Gender" description="The gender of the deceased" constraintText="Required">
                {/* TODO: Change to a dropdown or radio buttons? */}
                <Input value={gender} onChange={({ detail }) => setGender(detail.value)} />
              </FormField>
              <FormField
                label="Senior next of kin"
                description="The name of the Sr Next of Kin"
                constraintText="Required"
              >
                <Input value={snok} onChange={({ detail }) => setSnok(detail.value)} />
              </FormField>
            </SpaceBetween>
          </Form>
        </Container>
        <Container
          header={
            !generationSuccess ? (
              <Header variant="h2" description="Upload the Form 38 template for this matter to extract the fields">
                Upload Form 38 template
              </Header>
            ) : (
              <Header variant="h2" description="Processing successful">
                Document processed
              </Header>
            )
          }
        >
          <SpaceBetween direction="vertical" size="l">
            {uploadError && (
              <Alert type="error" dismissible onDismiss={() => setUploadError(null)}>
                {uploadError}
              </Alert>
            )}
            {generationError && (
              <Alert type="error" dismissible onDismiss={() => setGenerationError(null)}>
                {generationError}
              </Alert>
            )}

            {!uploadSuccess && (
              <FormField label="Select document">
                <FileUpload
                  onChange={({ detail }) => setSelectedFile(detail.value[0])}
                  value={selectedFile ? [selectedFile] : []}
                  accept={supportedFileTypes.join(',')}
                  i18nStrings={{
                    uploadButtonText: (e) => (e ? 'Choose files' : 'Choose file'),
                    dropzoneText: (e) => (e ? 'Drop files to upload' : 'Drop file to upload'),
                    removeFileAriaLabel: (e) => `Remove file ${e + 1}`,
                    limitShowFewer: 'Show fewer files',
                    limitShowMore: 'Show more files',
                    errorIconAriaLabel: 'Error',
                    warningIconAriaLabel: 'Warning',
                  }}
                  showFileLastModified
                  showFileSize
                  showFileThumbnail
                  constraintText="Supported formats: Word Docx"
                />
              </FormField>
            )}
            {selectedFile && !uploadSuccess && (
              <>
                {uploadProgress > 0 && (
                  <ProgressBar
                    value={uploadProgress}
                    label="Upload progress"
                    description={`${uploadProgress}% complete`}
                  />
                )}
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={handleClearSelection} disabled={isUploading}>
                    Clear
                  </Button>
                  <Button
                    variant="primary"
                    onClick={handleUpload}
                    loading={createDocumentMutation.isPending}
                    disabled={isUploading}
                  >
                    Upload
                  </Button>
                </SpaceBetween>
              </>
            )}
            {uploadSuccess && !generationSuccess && (
              <LiveRegion>
                <Box margin={{ bottom: 'xs', left: 'l' }} color="text-body-secondary">
                  Processing document
                </Box>
                <LoadingBar variant="gen-ai" />
              </LiveRegion>
            )}
            {generationSuccess && <StatusIndicator type="success">Processed</StatusIndicator>}
          </SpaceBetween>
        </Container>
      </ColumnLayout>
    </ContentLayout>
  );
};
