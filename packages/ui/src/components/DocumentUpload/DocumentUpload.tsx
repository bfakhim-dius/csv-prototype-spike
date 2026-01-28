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

import { DocumentType } from ':wwpse-anz-coronator/common-types';
import {
  Alert,
  Box,
  Button,
  FileUpload,
  FormField,
  ProgressBar,
  Select,
  SpaceBetween,
  Textarea,
} from '@cloudscape-design/components';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApi } from '../../hooks/useApi';
import { uploadAndCreateDocument } from '../../utils/uploadAndCreateDocument';

interface DocumentUploadProps {
  matterId: string;
  onUploadComplete?: () => void;
}

interface FileWithPreview extends File {
  preview?: string;
}

// https://docs.aws.amazon.com/textract/latest/dg/API_StartDocumentTextDetection.html
const supportedFileTypes = ['application/pdf', 'image/tiff', 'image/jpeg', 'image/png'];
const supportedExtensions = ['.pdf', '.tiff', '.tif', '.jpeg', '.jpg', '.png'];
const invalidFileTypeMessage = 'Invalid file type. Only PDF, TIFF, JPG, PNG, and TXT files are supported.';

const isValidFileType = (file: File): boolean => {
  return (
    supportedFileTypes.includes(file.type) || supportedExtensions.some((ext) => file.name.toLowerCase().endsWith(ext))
  );
};

export function DocumentUpload({ matterId, onUploadComplete }: DocumentUploadProps) {
  const api = useApi();

  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<FileWithPreview | null>(null);
  const [description, setDescription] = useState('');
  const [documentType, setDocumentType] = useState<{ label: string; value: DocumentType }>({
    label: 'Brief',
    value: DocumentType.BRIEF,
  });
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);

  const documentsQuery = useQuery(api.documents.list.queryOptions({ matterId }));

  // Document type options
  const documentTypeOptions = [
    { label: 'Brief', value: DocumentType.BRIEF },
    { label: 'Identity (SOID)', value: DocumentType.IDENTITY },
  ];

  const createDocumentMutation = useMutation(api.documents.create.mutationOptions());

  // Check if any upload operation is in progress
  const isUploading = createDocumentMutation.isPending || uploadProgress > 0 || isPreparing;

  // Clean up preview URL when component unmounts or file changes
  useEffect(() => {
    return () => {
      if (selectedFile?.preview) {
        URL.revokeObjectURL(selectedFile.preview);
      }
    };
  }, [selectedFile]);

  const handleFileChange = ({ detail }: { detail: { value: File[] } }) => {
    // Clean up existing preview URL
    if (selectedFile?.preview) {
      URL.revokeObjectURL(selectedFile.preview);
    }

    const file = detail.value[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!isValidFileType(file)) {
      setUploadError(invalidFileTypeMessage);
      return;
    }

    const fileWithPreview = file as FileWithPreview;

    fileWithPreview.preview = URL.createObjectURL(file);
    setSelectedFile(fileWithPreview);
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setUploadError('Please select a file to upload');
      return;
    }

    if (!documentType) {
      setUploadError('Please select a document type');
      return;
    }

    if (!isValidFileType(selectedFile)) {
      setUploadError(invalidFileTypeMessage);
      return;
    }

    setIsPreparing(true);
    setUploadError(null);
    setUploadProgress(0);

    try {
      await uploadAndCreateDocument({
        mutateFn: () =>
          createDocumentMutation.mutateAsync({
            matterId,
            fileName: selectedFile.name,
            fileType: selectedFile.type,
            fileSize: selectedFile.size,
            description,
            type: documentType.value,
          }),
        selectedFile,
        setUploadProgress,
      });

      // TODO: actually use cache keys and/or figure out how trpc does it.
      queryClient.invalidateQueries();

      // Handle success
      setUploadSuccess(true);
      setSelectedFile(null);
      setDescription('');
      setDocumentType({ label: 'Brief', value: DocumentType.BRIEF }); // Reset to default
      setUploadProgress(0);
      // Ensure mutations are properly reset
      createDocumentMutation.reset();

      documentsQuery.refetch();
      if (onUploadComplete) {
        onUploadComplete();
      }
    } catch (error) {
      console.error('Upload error:', error);
      setUploadError(error instanceof Error ? error.message : 'An error occurred during the upload process');
    }

    setIsPreparing(false);
    createDocumentMutation.reset();
  };

  const handleClearSelection = () => {
    if (selectedFile?.preview) {
      URL.revokeObjectURL(selectedFile.preview);
    }
    setSelectedFile(null);
    setDescription('');
    setDocumentType({ label: 'Brief', value: DocumentType.BRIEF }); // Reset to default
    setUploadProgress(0);
    setUploadError(null);
    setUploadSuccess(false);
  };

  const renderFilePreview = () => {
    if (!selectedFile || !selectedFile.preview) {
      return null;
    }

    if (selectedFile.type.startsWith('image/')) {
      return (
        <div
          style={{
            marginTop: '15px',
            marginBottom: '15px',
            width: '100%',
            textAlign: 'center',
          }}
        >
          <img
            src={selectedFile.preview}
            alt={`Preview of ${selectedFile.name}`}
            style={{
              maxWidth: '100%',
              maxHeight: '600px',
              border: '1px solid #eaeded',
              borderRadius: '4px',
            }}
          />
        </div>
      );
    } else if (selectedFile.type === 'application/pdf') {
      return (
        <div
          style={{
            marginTop: '15px',
            marginBottom: '15px',
            height: '700px',
            width: '100%',
          }}
        >
          <object
            data={selectedFile.preview}
            type="application/pdf"
            width="100%"
            height="100%"
            style={{ border: '1px solid #eaeded', borderRadius: '4px' }}
            aria-label={`PDF preview of ${selectedFile.name}`}
          >
            <p>PDF preview not available. Your browser doesn't support PDF previews.</p>
          </object>
        </div>
      );
    }

    return;
  };

  return (
    <SpaceBetween direction="vertical" size="l">
      {uploadSuccess && (
        <Alert type="success" dismissible onDismiss={() => setUploadSuccess(false)}>
          Document uploaded successfully!
        </Alert>
      )}

      {uploadError && (
        <Alert type="error" dismissible onDismiss={() => setUploadError(null)}>
          {uploadError}
        </Alert>
      )}

      {/* Form controls section */}
      <SpaceBetween size={'m'}>
        <FormField>
          <FileUpload
            onChange={handleFileChange}
            value={selectedFile ? [selectedFile] : []}
            accept={supportedFileTypes.join(',')}
            i18nStrings={{
              uploadButtonText: (e) => (e ? 'Upload files' : 'Upload file'),
              errorIconAriaLabel: 'Error',
              warningIconAriaLabel: 'Warning',
            }}
          />
        </FormField>

        {selectedFile && (
          <SpaceBetween size={'m'}>
            <FormField label="Document Type">
              <Select
                selectedOption={documentType}
                onChange={({ detail }) =>
                  setDocumentType(detail.selectedOption as { label: string; value: DocumentType })
                }
                options={documentTypeOptions}
                placeholder="Select document type"
                disabled={isUploading}
              />
            </FormField>

            <FormField label="Description (Optional)">
              <Textarea
                value={description}
                onChange={({ detail }) => setDescription(detail.value)}
                placeholder="Enter document description..."
                disabled={isUploading}
              />
            </FormField>

            {isPreparing && (
              <Box padding="s">
                <div>Preparing upload...</div>
              </Box>
            )}

            {uploadProgress > 0 && (
              <ProgressBar value={uploadProgress} label="Upload progress" description={`${uploadProgress}% complete`} />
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
          </SpaceBetween>
        )}
      </SpaceBetween>
      {/* Preview section - full width */}
      {selectedFile && renderFilePreview()}
    </SpaceBetween>
  );
}
