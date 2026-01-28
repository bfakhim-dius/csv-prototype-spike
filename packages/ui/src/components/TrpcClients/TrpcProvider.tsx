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

import { useQueryClient } from '@tanstack/react-query';
import {
  type HTTPBatchLinkOptions,
  type HTTPLinkOptions,
  createTRPCClient,
  httpBatchLink,
  httpLink,
  splitLink,
} from '@trpc/client';
import type { AnyTRPCRouter } from '@trpc/server';
import { createTRPCContext } from '@trpc/tanstack-react-query';
import { type FC, type PropsWithChildren, useMemo } from 'react';
import { useSigV4 } from '../../hooks/useSigV4';

export interface TrpcClientProviderProps extends PropsWithChildren {
  readonly apiUrl: string;
}

export const createTrpcClientProvider = <TAppRouter extends AnyTRPCRouter, TContext>() => {
  const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<TAppRouter>();

  const TrpcClientProvider: FC<TrpcClientProviderProps> = ({ apiUrl, children }) => {
    const queryClient = useQueryClient();
    const sigv4Client = useSigV4();

    const trpcClient = useMemo(() => {
      // biome-ignore lint/suspicious/noExplicitAny: <explanation>
      const linkOptions: HTTPLinkOptions<any> & HTTPBatchLinkOptions<any> = {
        url: apiUrl,
        fetch: sigv4Client,
      };

      return createTRPCClient({
        links: [
          splitLink({
            condition(op) {
              return op.context.skipBatch === true;
            },
            true: httpLink(linkOptions),
            false: httpBatchLink(linkOptions),
          }),
        ],
      });
    }, [apiUrl, sigv4Client]);

    return (
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {children}
      </TRPCProvider>
    );
  };

  return {
    useTRPC,
    useTRPCClient,
    Provider: TrpcClientProvider,
  };
};
