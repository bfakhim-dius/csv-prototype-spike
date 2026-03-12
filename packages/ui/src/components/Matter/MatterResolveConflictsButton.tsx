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

import { GenerationStatus, GenerationType } from ':ccov-smartbrief/common-types';
import { Button } from '@cloudscape-design/components';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useApi } from '../../hooks/useApi';

interface MatterResolveConflictsProps {
  matterId: string;
  children: ReactNode;
}

export const MatterResolveConflictsButton = ({ matterId, children }: MatterResolveConflictsProps) => {
  const navigate = useNavigate();
  const api = useApi();

  const { data } = useQuery(
    api.generations.list.queryOptions(
      {
        matterId,
        type: GenerationType.CONFLICT_SUMMARY,
        status: GenerationStatus.PROCESSED,
      },
      { refetchInterval: 3000 },
    ),
  );

  return (
    <Button
      onClick={() => navigate({ to: '/matters/$matterId/resolve-conflicts', params: { matterId } })}
      variant="normal"
      disabled={!data || data.length === 0}
    >
      {children}
    </Button>
  );
};
