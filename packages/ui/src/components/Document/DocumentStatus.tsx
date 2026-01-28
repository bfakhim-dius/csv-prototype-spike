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

import { DocumentStatus as DocumentStatusEnum } from ':wwpse-anz-coronator/common-types';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

interface DocumentStatusProps {
  status: DocumentStatusEnum;
  showIcon?: boolean;
}

export function DocumentStatus({ status, showIcon = true }: DocumentStatusProps) {
  const getStatusConfig = () => {
    switch (status) {
      case DocumentStatusEnum.NOT_PROCESSED:
        return {
          type: 'pending' as const,
          text: 'Not Processed',
        };
      case DocumentStatusEnum.PROCESSING:
        return {
          type: 'loading' as const,
          text: 'Processing',
        };
      case DocumentStatusEnum.PROCESSED:
        return {
          type: 'success' as const,
          text: 'Processed',
        };
      case DocumentStatusEnum.ERROR:
        return {
          type: 'error' as const,
          text: 'Error',
        };
      default:
        return {
          type: 'pending' as const,
          text: 'Unknown',
        };
    }
  };

  const config = getStatusConfig();

  return <StatusIndicator type={config.type}>{config.text}</StatusIndicator>;
}
