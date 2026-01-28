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
import { Container, ContentLayout, Header } from '@cloudscape-design/components';
import { GenerationComponent } from '../Generation/GenerationComponent';

interface MatterForm38Props {
  matterId: string;
}

export const MatterForm38 = ({ matterId }: MatterForm38Props) => (
  <ContentLayout header={<Header>Draft — Finding into death without inquest (Form 38 rule 63(2))</Header>}>
    <>
      <GenerationComponent matterId={matterId} title="Introduction" type={GenerationType.FORM38_INTRODUCTION} />
      <GenerationComponent
        matterId={matterId}
        title="The coronial investigation"
        type={GenerationType.FORM38_CORONIAL_INVESTIGATION}
      />
      <Container
        variant="stacked"
        header={<Header variant="h2">Matters in relation to which a finding must, if possible, be made</Header>}
      >
        <GenerationComponent matterId={matterId} title="Circumstances" type={GenerationType.FORM38_CIRCUMSTANCES} />
        <GenerationComponent
          matterId={matterId}
          title="Identity of the deceased"
          type={GenerationType.FORM38_IDENTITY}
        />
        <GenerationComponent
          matterId={matterId}
          title="Medical cause of death"
          type={GenerationType.FORM38_MEDICAL_CAUSE_OF_DEATH}
        />
      </Container>
      <GenerationComponent matterId={matterId} title="Suggestions" type={GenerationType.FORM38_SUGGESTIONS} />
    </>
  </ContentLayout>
);
