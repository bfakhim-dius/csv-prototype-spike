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

import { Box, SpaceBetween } from '@cloudscape-design/components';
import type { ReactNode } from 'react';
import { AIGeneratedIndicator } from './AIGeneratedIndicator';

interface AIContentWrapperProps {
  children: ReactNode;
  showIndicator?: boolean;
  hasContent?: boolean;
}

export const AIContentWrapper = ({ children, showIndicator = true, hasContent = true }: AIContentWrapperProps) => (
  <SpaceBetween size="xs">
    {children}
    {showIndicator && hasContent && (
      <Box margin={{ top: 'xs' }}>
        <AIGeneratedIndicator />
      </Box>
    )}
  </SpaceBetween>
);
