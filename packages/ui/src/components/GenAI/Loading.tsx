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

import LoadingBar from '@cloudscape-design/chat-components/loading-bar';
import { Box, LiveRegion } from '@cloudscape-design/components';

export interface LoadingProps {
  text?: string;
}

export const Loading = ({ text = 'Generating a response' }: LoadingProps) => (
  <LiveRegion>
    <Box margin={{ bottom: 'xs', left: 'l' }} color="text-body-secondary">
      {text}
    </Box>
    <LoadingBar variant="gen-ai" />
  </LiveRegion>
);
