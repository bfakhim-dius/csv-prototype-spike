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
  CursorStart,
  type Generation,
  GenerationDependencies,
  GenerationPartialStatus,
  GenerationStatus,
  type GenerationType,
  buildGraph,
} from ':wwpse-anz-coronator/common-types';
import {
  Box,
  Button,
  Container,
  CopyToClipboard,
  ExpandableSection,
  Header,
  LiveRegion,
  Pagination,
  SpaceBetween,
  Spinner,
} from '@cloudscape-design/components';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorComponent } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useApi } from '../../hooks/useApi';
import { useRuntimeConfig } from '../../hooks/useRuntimeConfig';
import { formatDate } from '../../utils/Utils';
import { componentTransformers } from '../../utils/transforms';
import { AIContentWrapper } from '../GenAI';
import { Loading } from '../GenAI/Loading';
import { addCitations, removeCitations } from './Citations';
import GenerationDevView from './GenerationDevView';
import { GenerationStatusIndicator } from './GenerationStatusIndicator';

export const cleanup = (text: string) => {
  // text is streamed. during streaming, we get partial strings.
  // strips content until the start of an angle-bracket tag, then returns
  // the content inside, and stops when the tag finishes.
  const re = /^.*?(<[^>]+>)(.*?)(?:<\/[^>]+>.*$|$)/s; // 2.65μs average execution time, 240μs max
  const match = text.match(re);
  // no tags yet
  if (match) {
    return match[2];
  }
  return '';
};

const TYPE_SPEED = 250;

export interface GenerationProps {
  matterId: string;
  title: string;
  type: GenerationType;
  moreInfo?: () => Promise<void>;
  style?: 'dev';
}

export const GenerationComponent = ({ matterId, title, type, moreInfo, style }: GenerationProps) => {
  const { documentsBucketName, centralDocumentsBucketName } = useRuntimeConfig();

  const api = useApi();

  const manual = useMutation(api.manuals.generateDownloadUrl.mutationOptions());
  const document = useMutation(api.documents.generateDownloadUrl.mutationOptions());

  const [cursor, setCursor] = useState<string | undefined | null>(CursorStart);
  const [content, setContent] = useState<string[]>([]);
  const [versions, setVersions] = useState<Generation[]>([]);
  const [current, setCurrent] = useState<Generation>();
  const [json, setJson] = useState<string>();

  const queryClient = useQueryClient();
  const genMut = useMutation(
    api.generations.create.mutationOptions({
      onSuccess: () => {
        buildGraph(GenerationDependencies)
          .getSubGraphStartingFrom(type)
          .getNodes()
          .map((gen) =>
            queryClient.invalidateQueries({ queryKey: api.generations.list.queryKey({ matterId, type: gen }) }),
          );
      },
    }),
  );

  const { data: documents } = useQuery(api.documents.list.queryOptions({ matterId }));

  const { data: generationPartials } = useQuery(
    api.generationPartials.list.queryOptions(
      {
        cursor: cursor!,
        generationId: current?.id || '',
      },
      {
        enabled:
          !!current &&
          [GenerationStatus.PROCESSING, GenerationStatus.NOT_PROCESSED].includes(current.status) &&
          new Date(current.updatedAt).getTime() / 1000 > Date.now() / 1000 - 300 && // only bother checking for recent updates.
          !!cursor,
        refetchInterval: (query) => {
          if (
            query.state.data?.partials.some((pg) =>
              [GenerationPartialStatus.PROCESSED, GenerationPartialStatus.ERROR].includes(pg.status),
            )
          ) {
            return false;
          }
          return TYPE_SPEED;
        },
      },
    ),
  );

  useEffect(() => {
    if (generationPartials?.next) setCursor(generationPartials?.next);
    setContent([...content, (generationPartials?.partials || []).map((pg) => pg.text).join('')]);
  }, [generationPartials]);

  const {
    data: generations,
    isLoading,
    isError,
  } = useQuery(
    api.generations.list.queryOptions(
      {
        matterId,
        type,
      },
      {
        refetchInterval: () => 1000,
      },
    ),
  );

  useEffect(() => {
    if (current?.text) setContent([current?.text]);
  }, [current]);
  useEffect(() => setVersions(generations || []), [generations]);
  useEffect(() => {
    if (documents && versions[0]) setCurrent(versions[0] || undefined);
  }, [documents, versions]);

  const contentString = content.join('');
  useEffect(() => {
    try {
      setJson(JSON.stringify(JSON.parse(contentString), null, 2));
    } catch (e) {
      setJson(contentString);
    }
  }, [contentString]);

  const regenerate = () => {
    setContent([]);
    genMut.mutate({ type, matterId });
  };

  return (
    <Container
      variant="stacked"
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween size="s" direction="horizontal">
              {current && current.status === GenerationStatus.PROCESSED && moreInfo && (
                <Button onClick={() => moreInfo()} variant="normal">
                  More
                </Button>
              )}
              {current && current.status === GenerationStatus.PROCESSED && (
                <CopyToClipboard
                  copyButtonText="Copy"
                  copyErrorText="Failed to copy"
                  copySuccessText="Copied!"
                  textToCopy={removeCitations(cleanup(content.join('')))}
                />
              )}

              <Button onClick={() => regenerate()} iconName="refresh" disabled={!documents}>
                Refresh
              </Button>
            </SpaceBetween>
          }
        >
          <SpaceBetween size="s" direction="horizontal">
            <div>{title}</div>
            {current && <GenerationStatusIndicator generation={current} />}
          </SpaceBetween>
        </Header>
      }
    >
      <div style={{ flexWrap: 'wrap', display: 'flex' }}>
        {current && <Box variant="awsui-key-label">{current && formatDate(current.updatedAt)}</Box>}
        <div style={{ marginInlineStart: 'auto' }}>
          <Pagination
            currentPageIndex={current ? versions.indexOf(current) + 1 : 1}
            pagesCount={versions.length}
            onChange={({ detail }) => setCurrent(versions[detail.currentPageIndex - 1])}
          />
        </div>
      </div>

      {isError && <ErrorComponent error="nope" />}

      {isLoading && <Spinner />}

      {current && current.status === GenerationStatus.PROCESSING && <Loading />}

      {style !== 'dev' ? (
        <AIContentWrapper hasContent={!!contentString?.trim()}>
          <LiveRegion>
            <ReactMarkdown
              components={componentTransformers({
                manual,
                document,
                documentsBucketName,
                centralDocumentsBucketName,
              })}
              remarkPlugins={[remarkGfm]}
            >
              {addCitations(cleanup(content.join('')), matterId, documentsBucketName, centralDocumentsBucketName)}
            </ReactMarkdown>
          </LiveRegion>
        </AIContentWrapper>
      ) : (
        <ExpandableSection headerText="Developer Info" variant="inline">
          <GenerationDevView content={json || ''} />
        </ExpandableSection>
      )}
    </Container>
  );
};
