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

import { createTRPCClient, unstable_localLink } from '@trpc/client';
import { type AppRouter, appRouter } from '../router.js';

export const localClient = createTRPCClient<AppRouter>({
  links: [
    unstable_localLink({
      router: appRouter,
      createContext: async () => ({
        // biome-ignore lint/suspicious/noExplicitAny: routing magic
        event: {} as any,
        // biome-ignore lint/suspicious/noExplicitAny: routing magic
        context: {} as any,
        // biome-ignore lint/suspicious/noExplicitAny: routing magic
        info: {} as any,
      }),
    }),
  ],
});
