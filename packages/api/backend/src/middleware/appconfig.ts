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

import type { IRuntimeBackendConfig } from ':wwpse-anz-coronator/common-types';
import { initTRPC } from '@trpc/server';
import { loadAppConfig } from '../load-app-config.js';

export interface IAppConfigContext {
  appConfig?: IRuntimeBackendConfig;
}

export const createAppConfigPlugin = () => {
  const t = initTRPC.context<IAppConfigContext>().create();
  return t.procedure.use(async (opts) => {
    const appConfig = await loadAppConfig();

    const response = await opts.next({
      ctx: {
        ...opts.ctx,
        appConfig,
      },
    });

    return response;
  });
};
