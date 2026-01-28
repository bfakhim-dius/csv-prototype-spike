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

import type { FC, PropsWithChildren } from 'react';
import { useRuntimeConfig } from '../../hooks/useRuntimeConfig';
import TrpcApis from './TrpcApis';

const TrpcClientProviders: FC<PropsWithChildren> = ({ children }) => {
  const runtimeConfig = useRuntimeConfig();
  return (
    <TrpcApis.Api.Provider apiUrl={import.meta.env.VITE_BACKEND_ENDPOINT || runtimeConfig.httpApis.Api}>
      {children}
    </TrpcApis.Api.Provider>
  );
};

export default TrpcClientProviders;
