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

import { GenerationStatus, GenerationType, MatterStatus, conflictsResolved } from ':wwpse-anz-coronator/common-types';
import { Button } from '@cloudscape-design/components';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useApi } from '../../hooks/useApi';

interface MatterDraftForm38Props {
  matterId: string;
  children: ReactNode;
}

export const MatterDraftForm38Button = ({ matterId, children }: MatterDraftForm38Props) => {
  const navigate = useNavigate();
  const api = useApi();
  const [disabled, setDisabled] = useState(true);

  const { data: conflictSummaries } = useQuery(
    api.generations.list.queryOptions(
      {
        matterId,
        type: GenerationType.CONFLICT_SUMMARY,
        status: GenerationStatus.PROCESSED,
      },
      { refetchInterval: 3000 },
    ),
  );

  const { data: conflictResolutions } = useQuery(
    api.conflictResolutions.list.queryOptions({ matterId }, { refetchInterval: 3000 }),
  );

  useEffect(() => {
    if (conflictResolutions && conflictSummaries && conflictSummaries.length > 0) {
      const latest = conflictSummaries.at(0);
      if (latest) setDisabled(!conflictsResolved(latest, conflictResolutions));
      else setDisabled(true);
    } else {
      setDisabled(true);
    }
  }, [conflictSummaries, conflictResolutions]);

  return (
    <Button
      onClick={() => navigate({ to: '/matters/$matterId/draft-form38', params: { matterId } })}
      variant="normal"
      disabled={disabled}
    >
      {children}
    </Button>
  );
};
