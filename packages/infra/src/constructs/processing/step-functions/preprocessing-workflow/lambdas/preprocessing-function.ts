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

import { loadAppConfig, localClient } from ':wwpse-anz-coronator/api-backend';
import {
  type Document,
  type DocumentType,
  PAGE_MARKER,
  documentPath,
  processedPath,
} from ':wwpse-anz-coronator/common-types';
import type { LambdaInterface } from '@aws-lambda-powertools/commons/types';
import { Logger } from '@aws-lambda-powertools/logger';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { GetDocumentTextDetectionCommand, TextractClient } from '@aws-sdk/client-textract';
import type { Block, GetDocumentTextDetectionCommandOutput } from '@aws-sdk/client-textract';
import type { Context, Handler } from 'aws-lambda';

interface TextractProcessorEvent {
  matterId: string;
  documentId: string;
  type: DocumentType;
  textractJobId: string;
}

interface ProcessorResult {
  status: 'COMPLETED' | 'IN_PROGRESS' | 'FAILED' | 'THROTTLED';
  message: string;
}

const config = await loadAppConfig();

const logger = new Logger();
const tracer = new Tracer();
const s3Client = tracer.captureAWSv3Client(new S3Client());
const textractClient = tracer.captureAWSv3Client(new TextractClient());

interface ErrorLike {
  name?: string;
  code?: string;
  message?: string;
}

function isThrottlingError(error: unknown): boolean {
  if (!error) return false;

  const err = error as ErrorLike;
  const errorCode = err.name || err.code || '';
  const errorMessage = err.message || '';

  const throttlingPatterns = [
    'ThrottlingException',
    'ProvisionedThroughputExceededException',
    'RequestLimitExceeded',
    'TooManyRequestsException',
    'Throttling',
    'Rate exceeded',
    'throttled',
  ];

  return throttlingPatterns.some((pattern) => errorCode.includes(pattern) || errorMessage.includes(pattern));
}

function extractTextFromBlocks(blocks: Block[]): string {
  const pageTextMap = new Map<number, string[]>();

  for (const block of blocks) {
    if (block.BlockType === 'LINE' && block.Text && block.Page) {
      if (!pageTextMap.has(block.Page)) {
        pageTextMap.set(block.Page, []);
      }
      pageTextMap.get(block.Page)!.push(block.Text);
    }
  }

  const result: string[] = [];
  const sortedPages = Array.from(pageTextMap.keys()).sort((a, b) => a - b);

  for (const pageNum of sortedPages) {
    const pageLines = pageTextMap.get(pageNum)!;
    result.push(`\n${PAGE_MARKER(pageNum)}`);
    result.push(pageLines.join('\n'));
  }

  return result.join('\n').trim();
}

function getPageCount(blocks: Block[]): number {
  const pages = new Set<number>();

  for (const block of blocks) {
    if (block.Page) {
      pages.add(block.Page);
    }
  }

  return pages.size || 1;
}

async function saveExtractedText(document: Document, extractedText: string, pageCount: number): Promise<void> {
  await s3Client.send(
    new PutObjectCommand({
      Bucket: config.documentsBucketName,
      Key: processedPath(document),
      Body: extractedText,
      ContentType: 'text/plain',
      Metadata: {
        'matter-id': document.matterId,
        'original-file': documentPath(document),
        'extraction-method': 'textract-stepfunction-direct',
        'extracted-at': new Date().toISOString(),
        'page-count': pageCount.toString(),
        'text-length': extractedText.length.toString(),
      },
    }),
  );

  logger.debug(`Successfully extracted text with embedded page numbers and saved to ${processedPath(document)}`);
}

async function getAllTextractResults(textractJobId: string): Promise<GetDocumentTextDetectionCommandOutput> {
  logger.debug(`Retrieving all Textract results for JobId: ${textractJobId}`);

  let allBlocks: Block[] = [];
  let nextToken: string | undefined;
  let pageCount = 0;
  let finalResponse: GetDocumentTextDetectionCommandOutput;

  do {
    pageCount++;
    logger.debug(
      `Fetching Textract results page ${pageCount}${nextToken ? ` with NextToken: ${nextToken.substring(0, 20)}...` : ''}`,
    );

    try {
      const response = await textractClient.send(
        new GetDocumentTextDetectionCommand({
          JobId: textractJobId,
          NextToken: nextToken,
        }),
      );

      finalResponse = response;

      if (response.Blocks) {
        allBlocks = allBlocks.concat(response.Blocks);
        logger.debug(`Page ${pageCount}: Retrieved ${response.Blocks.length} blocks (Total: ${allBlocks.length})`);
      }

      nextToken = response.NextToken;
    } catch (error) {
      console.error(`Error fetching Textract results page ${pageCount}:`, error);

      // Check for network-related errors that should be retried
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isNetworkError =
        errorMessage.includes('socket hang up') ||
        errorMessage.includes('ECONNRESET') ||
        errorMessage.includes('ETIMEDOUT') ||
        errorMessage.includes('Network Error') ||
        errorMessage.includes('Connection reset');

      if (isNetworkError && pageCount <= 3) {
        logger.debug(`Network error detected on page ${pageCount}, retrying after 5 seconds...`);
        await new Promise((resolve) => setTimeout(resolve, 5000));
        continue; // Retry the same page
      }

      // Re-throw the error to be handled by the calling function
      throw new Error(`Failed to retrieve Textract results on page ${pageCount}: ${errorMessage}`);
    }
  } while (nextToken);

  logger.debug(`Completed pagination: Retrieved ${allBlocks.length} total blocks across ${pageCount} pages`);

  return {
    ...finalResponse!,
    Blocks: allBlocks,
  };
}

async function processTextractResults(
  textractResponse: GetDocumentTextDetectionCommandOutput,
  document: Document,
): Promise<ProcessorResult> {
  logger.debug('Textract job succeeded, processing results...');
  logger.debug(`Output will be saved to: ${processedPath(document)}`);

  try {
    if (!textractResponse.Blocks || textractResponse.Blocks.length === 0) {
      return { status: 'FAILED', message: 'No text blocks found in Textract response' };
    }

    logger.debug(`Processing ${textractResponse.Blocks.length} Textract blocks...`);
    const extractedText = extractTextFromBlocks(textractResponse.Blocks);
    const pageCount = getPageCount(textractResponse.Blocks);

    if (!extractedText.trim()) {
      return { status: 'FAILED', message: 'No text content extracted from the document' };
    }

    logger.debug(`Extracted ${extractedText.length} characters from ${pageCount} pages`);

    await saveExtractedText(document, extractedText, pageCount);

    logger.debug('Document processing completed successfully');

    return {
      status: 'COMPLETED',
      message: `Successfully processed Textract results and saved to ${processedPath(document)}`,
    };
  } catch (error) {
    console.error('Error in processTextractResults:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';

    // Check for S3-related errors
    const isS3Error =
      errorMessage.includes('NoSuchBucket') ||
      errorMessage.includes('AccessDenied') ||
      errorMessage.includes('InvalidBucketName');

    if (isS3Error) {
      return { status: 'FAILED', message: `S3 error while saving processed text: ${errorMessage}` };
    }

    return { status: 'FAILED', message: `Error processing Textract results: ${errorMessage}` };
  }
}

async function checkAndProcessTextract(document: Document, textractJobId: string): Promise<ProcessorResult> {
  logger.debug(`Checking Textract job status for JobId: ${textractJobId}`);
  logger.debug(`Input document: ${documentPath(document)}`);

  try {
    const statusResponse = await textractClient.send(
      new GetDocumentTextDetectionCommand({
        JobId: textractJobId,
      }),
    );

    logger.debug(`Textract job status: ${statusResponse.JobStatus}`);

    if (statusResponse.JobStatus === 'IN_PROGRESS') {
      logger.debug('Textract job still in progress, returning IN_PROGRESS status');
      return {
        status: 'IN_PROGRESS',
        message: 'Textract job is still in progress',
      };
    }

    if (statusResponse.JobStatus === 'FAILED') {
      return { status: 'FAILED', message: `Textract job failed: ${statusResponse.StatusMessage || 'Unknown error'}` };
    }

    if (statusResponse.JobStatus !== 'SUCCEEDED') {
      return { status: 'FAILED', message: `Unexpected Textract job status: ${statusResponse.JobStatus}` };
    }

    const textractResponse = await getAllTextractResults(textractJobId);
    return await processTextractResults(textractResponse, document);
  } catch (error) {
    console.error('Error in checkAndProcessTextract:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';

    // Check for network-related errors
    const isNetworkError =
      errorMessage.includes('socket hang up') ||
      errorMessage.includes('ECONNRESET') ||
      errorMessage.includes('ETIMEDOUT') ||
      errorMessage.includes('Network Error') ||
      errorMessage.includes('Connection reset');

    if (isNetworkError) {
      return {
        status: 'FAILED',
        message: `Network error while checking/processing Textract job: ${errorMessage}. This may be due to large document size.`,
      };
    }

    return { status: 'FAILED', message: `Error checking Textract job status: ${errorMessage}` };
  }
}

class Processor implements LambdaInterface {
  @tracer.captureLambdaHandler()
  @logger.injectLambdaContext()
  async handler(event: TextractProcessorEvent, context: Context): Promise<ProcessorResult> {
    logger.debug('Textract Processor Lambda invoked with event:', JSON.stringify(event, null, 2));
    logger.debug('Lambda context:', JSON.stringify(context, null, 2));

    const document = await localClient.documents.get.query({ id: event.documentId, matterId: event.matterId });

    try {
      return await checkAndProcessTextract(document, event.textractJobId);
    } catch (error) {
      console.error('Error during Textract processing:', error);

      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';

      // Log additional error details for debugging
      if (error instanceof Error) {
        console.error('Error stack:', error.stack);
        console.error('Error name:', error.name);
      }

      // Check for specific error types that indicate network issues
      const isNetworkError =
        errorMessage.includes('socket hang up') ||
        errorMessage.includes('ECONNRESET') ||
        errorMessage.includes('ETIMEDOUT') ||
        errorMessage.includes('Network Error') ||
        errorMessage.includes('Connection reset') ||
        errorMessage.includes('RequestTimeout');

      if (isNetworkError) {
        logger.debug('Network error detected, returning FAILED status for proper error handling');
        return {
          status: 'FAILED',
          message: `Network error while processing Textract results: ${errorMessage}. This may be due to large document size causing connection timeouts.`,
        };
      }

      if (isThrottlingError(error)) {
        logger.debug('Throttling error detected, returning THROTTLED status for Step Function retry');

        return {
          status: 'FAILED',
          message: `Textract API throttled: ${errorMessage}`,
        };
      }

      // For any other errors, return FAILED status to ensure proper error handling
      return {
        status: 'FAILED',
        message: `Failed to process Textract results: ${errorMessage}`,
      };
    }
  }
}

const f = new Processor();
export const handler = f.handler.bind(f);
