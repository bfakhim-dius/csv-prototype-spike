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
  ExpandableSection,
  Header,
  Popover,
  ProgressBar,
  SpaceBetween,
  Spinner,
  Table,
  ToggleButton,
} from '@cloudscape-design/components';
import { Fragment, useEffect, useState } from 'react';

import {
  type ConflictResolution,
  type Document,
  DocumentType,
  type Generation,
  GenerationStatus,
  GenerationType,
  type Matter,
  type Variant,
} from ':wwpse-anz-coronator/common-types';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useApi, useApiClient } from '../../hooks/useApi';
import { PdfPageLink } from '../Document/PDFPageLink';

export interface ConflictsProps {
  matter: Matter;
}

type Resolution = Pick<ConflictResolution, 'ignored' | 'conflict' | 'preferredVariant'>;

export const ConflictsComponent = ({ matter }: ConflictsProps) => {
  const api = useApi();
  const apiClient = useApiClient();
  const navigate = useNavigate();

  const [toolResponse, setToolResponse] = useState<Generation>();
  const [conflicts, setConflicts] = useState<{ variants: Variant[]; summary: string }[]>();
  const [resolutions, setResolutions] = useState<Resolution[]>([]);
  const [variantResolutions, setVariantResolutions] = useState<Record<string, Resolution>>({});
  const [brief, setBrief] = useState<Document>();

  const commenceMutation = useMutation(
    api.conflictResolutions.commence.mutationOptions({
      onSuccess: () => navigate({ to: '/matters/$matterId', params: { matterId: matter.id } }),
    }),
  );

  const { data: generation, isLoading } = useQuery(
    api.generations.latest.queryOptions({
      matterId: matter.id,
      type: GenerationType.CONFLICT_SUMMARY,
      status: GenerationStatus.PROCESSED,
    }),
  );

  const { data: briefs } = useQuery(
    api.documents.list.queryOptions({
      matterId: matter.id,
      type: DocumentType.BRIEF,
      // technically from CLEAN_BRIEF, but should be compatible( they differ only in suppressed content)
      // page numbers are the same.
      limit: 1,
    }),
  );

  const { data: conflictResolutions } = useQuery(api.conflictResolutions.list.queryOptions({ matterId: matter.id }));

  useEffect(() => setResolutions(resolutions || []), [conflictResolutions]);
  useEffect(() => setToolResponse(generation), [generation]);
  useEffect(() => setBrief(briefs?.at(0) || undefined), [briefs]);

  useEffect(
    () => setConflicts((toolResponse ? JSON.parse(toolResponse.text) : undefined)?.conflicts || []),
    [toolResponse],
  );

  useEffect(() => {
    setVariantResolutions(
      Object.fromEntries(
        Object.entries(conflictResolutions || []).reduce(
          (acc: Map<string, Resolution>, [k, { conflict, ignored, preferredVariant }]) =>
            acc.set(conflict, {
              ignored,
              conflict,
              preferredVariant,
            }),
          new Map<string, Resolution>(),
        ),
      ),
    );
  }, [conflictResolutions]);

  // TODO: immer?
  const resolveConflict = async (conflict: string, conflictNumber: number, preferredVariant?: Variant) => {
    const ignored = preferredVariant === undefined;

    const upsert = (
      f: typeof apiClient.conflictResolutions.create | typeof apiClient.conflictResolutions.update,
    ): Promise<ConflictResolution> =>
      f.mutate({
        id: conflictNumber,
        matterId: matter.id,
        documents: [],
        ignored,
        conflict,
        preferredVariant,
      });

    await apiClient.conflictResolutions.maybeGet
      .query({
        id: conflictNumber,
        matterId: matter.id,
      })
      .then((maybe) =>
        maybe ? upsert(apiClient.conflictResolutions.update) : upsert(apiClient.conflictResolutions.create),
      );

    setVariantResolutions((prev) => ({
      ...prev,
      [conflict]: {
        ignored,
        conflict,
        preferredVariant,
      },
    }));
  };

  const conflictSet = new Set(conflicts?.map((c) => c.summary));
  const resolvedSet = new Set(Object.keys(variantResolutions));
  const remainingUnresolvedConflicts = conflictSet.difference(resolvedSet).size;

  const commence = () => commenceMutation.mutate({ matterId: matter.id });

  return (
    <>
      {remainingUnresolvedConflicts ? (
        <SpaceBetween direction="horizontal" size="xs">
          <ProgressBar
            value={Math.round((100 * resolvedSet.size) / conflictSet.size)}
            label="Remaining conflicts to resolve"
            description="Please either ignore the conflict or select a preferred variant."
          />
        </SpaceBetween>
      ) : null}
      <Container
        footer={
          <Button variant="primary" disabled={remainingUnresolvedConflicts !== 0} onClick={commence}>
            Submit
          </Button>
        }
      >
        <SpaceBetween direction="vertical" size="s">
          {isLoading ? (
            <Spinner />
          ) : conflicts ? (
            conflicts?.map(({ summary, variants }, i) => {
              const ignored = variantResolutions[summary]?.ignored;
              const preferred = variantResolutions[summary]?.preferredVariant;
              return (
                <Container
                  key={summary}
                  header={
                    <Header
                      variant="h3"
                      actions={
                        <SpaceBetween direction="horizontal" size="xs">
                          <ToggleButton
                            iconName={'thumbs-down'}
                            pressedIconName="thumbs-down-filled"
                            pressed={ignored}
                            onChange={() => resolveConflict(summary, i)}
                          >
                            Ignore
                          </ToggleButton>
                        </SpaceBetween>
                      }
                    >
                      {ignored ? <s>{summary}</s> : summary}
                    </Header>
                  }
                  footer={
                    <ExpandableSection headerText="Variants" variant="footer" defaultExpanded={!ignored}>
                      <Table<Variant>
                        wrapLines
                        ariaLabels={{
                          selectionGroupLabel: 'Prefer',
                        }}
                        selectionType="single"
                        onSelectionChange={({ detail }) => resolveConflict(summary, i, detail.selectedItems[0])}
                        selectedItems={preferred ? [preferred] : []}
                        trackBy="originalText"
                        columnDefinitions={[
                          {
                            id: 'source',
                            header: 'Source',
                            cell: (item) => item?.source,
                            minWidth: 100,
                          },
                          {
                            id: 'originalText',
                            header: 'Original Text',
                            cell: (item) => item?.originalText,
                          },
                          {
                            id: 'actions',
                            header: 'Actions',
                            cell: (item) => (
                              <SpaceBetween direction="horizontal" size="s">
                                {item.pages.map(
                                  (page) =>
                                    brief && (
                                      <Popover
                                        dismissButton={false}
                                        position="top"
                                        size="small"
                                        triggerType="custom"
                                        content={
                                          <PdfPageLink
                                            uri={''}
                                            label="Open"
                                            fetchFn={async (uri) => {
                                              const { downloadUrl } =
                                                await apiClient.documents.generateDownloadUrl.mutate({
                                                  id: brief.id,
                                                  matterId: matter.id,
                                                });
                                              return `${downloadUrl}#page=${page}`;
                                            }}
                                          />
                                        }
                                      >
                                        <Button wrapText={false} variant="inline-link">
                                          Brief p{page}
                                        </Button>
                                      </Popover>
                                    ),
                                )}
                              </SpaceBetween>
                            ),
                          },
                        ]}
                        items={variants}
                      />
                    </ExpandableSection>
                  }
                />
              );
            })
          ) : (
            <p>There are no conflicts.</p>
          )}
        </SpaceBetween>
      </Container>
    </>
  );
};
