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
import { Box, Header, Link, Pagination, SpaceBetween, Table, TextFilter } from '@cloudscape-design/components';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import React, { useState } from 'react';
import { useApi } from '../../hooks/useApi';
import { formatDate } from '../../utils/Utils';
import { MatterStatusIndicator } from './MatterStatusIndicator';

export const ListMatters = () => {
  const api = useApi();
  const [filterText, setFilterText] = useState('');
  const navigate = useNavigate();

  const { data: matters, isLoading } = useQuery(api.matters.list.queryOptions({}, { refetchInterval: 5000 }));

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Filter matters based on filter text
  const filteredMatters = (matters || []).filter((matter) => {
    // Filter by text if provided
    if (filterText) {
      const lowerCaseFilter = filterText.toLowerCase();
      return (
        matter.name.toLowerCase().includes(lowerCaseFilter) ||
        matter.description?.toLowerCase().includes(lowerCaseFilter)
      );
    }

    return true;
  });

  // Calculate pagination on UI
  const totalPages = Math.ceil(filteredMatters.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedMatters = filteredMatters.slice(startIndex, startIndex + itemsPerPage);

  // Reset to first page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [filterText]);

  return (
    <SpaceBetween direction="vertical" size="l">
      <TextFilter
        filteringText={filterText}
        filteringPlaceholder="Find matters"
        filteringAriaLabel="Filter matters"
        onChange={({ detail }) => setFilterText(detail.filteringText)}
      />

      <Table
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (matter: Matter) => (
              <Link
                onFollow={(event) => {
                  event.preventDefault();
                  navigate({ to: '/matters/$matterId', params: { matterId: matter.id } });
                }}
              >
                {matter.name}
              </Link>
            ),
            sortingField: 'name',
          },
          {
            id: 'description',
            header: 'Description',
            cell: (matter: Matter) => matter.description || '-',
          },
          {
            id: 'status',
            header: 'Status',
            cell: (matter: Matter) => <MatterStatusIndicator matter={matter} />,
          },
          {
            id: 'createdAt',
            header: 'Created',
            cell: (matter: Matter) => formatDate(matter.createdAt),
          },
          {
            id: 'updatedAt',
            header: 'Updated',
            cell: (matter: Matter) => formatDate(matter.updatedAt),
          },
        ]}
        items={paginatedMatters}
        loading={isLoading}
        loadingText="Loading matters"
        resizableColumns={true}
        empty={
          <Box textAlign="center" color="inherit">
            <b>No matters</b>
            <Box padding={{ bottom: 's' }} variant="p" color="inherit">
              No matters to display.
            </Box>
          </Box>
        }
        header={<Header counter={`(${filteredMatters.length})`}>Matters</Header>}
      />

      {totalPages > 1 && (
        <Box textAlign="center">
          <Pagination
            currentPageIndex={currentPage}
            pagesCount={totalPages}
            onChange={({ detail }) => setCurrentPage(detail.currentPageIndex)}
          />
        </Box>
      )}
    </SpaceBetween>
  );
};
