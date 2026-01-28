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
import { Spinner } from '@cloudscape-design/components';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { MatterUpdateDetails } from '../../../components/Matter/MatterUpdateDetails';
import { useApi } from '../../../hooks/useApi';

export const Route = createFileRoute('/matters/$matterId/update-details')({
  component: () => {
    const api = useApi();
    const { matterId } = Route.useParams();
    // TODO: Add an error boundary and error handling
    const { data, isLoading } = useQuery(api.matters.get.queryOptions({ id: matterId }));
    if (isLoading || !data) {
      return <Spinner size="large" />;
    }

    const matter: Matter = data;

    return <MatterUpdateDetails matterId={matterId} matter={matter} />;
  },
});
