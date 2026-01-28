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

import { GenerationType } from ':wwpse-anz-coronator/common-types';
import { ExpandableSection, SpaceBetween } from '@cloudscape-design/components';
import { useNavigate } from '@tanstack/react-router';
import { GenerationComponent } from '../Generation/GenerationComponent';

interface MatterComponentsProps {
  matterId: string;
  showDeveloperInfo?: boolean;
}

export const MatterComponents = ({ matterId, showDeveloperInfo }: MatterComponentsProps) => {
  const navigate = useNavigate();
  return (
    <SpaceBetween size="s">
      <GenerationComponent matterId={matterId} title="Summary" type={GenerationType.SUMMARY} />
      <GenerationComponent matterId={matterId} title="Sequence of events" type={GenerationType.SEQUENCE} />
      <GenerationComponent
        matterId={matterId}
        title="Recommendations for further evidence"
        type={GenerationType.FURTHER_EVIDENCE}
      />
      {showDeveloperInfo && (
        <ExpandableSection headerText="Developer info">
          <GenerationComponent
            matterId={matterId}
            title="Conflicts [dev]"
            type={GenerationType.CONFLICT_SUMMARY}
            moreInfo={() => navigate({ to: '/matters/$matterId/resolve-conflicts', params: { matterId } })}
            style="dev"
          />
          <GenerationComponent
            matterId={matterId}
            title="Document index [dev]"
            type={GenerationType.DOCUMENT_INDEX}
            style="dev"
          />
          <GenerationComponent
            matterId={matterId}
            title="Matter outline [dev]"
            type={GenerationType.MATTER_OUTLINE}
            style="dev"
          />
        </ExpandableSection>
      )}
    </SpaceBetween>
  );
};
