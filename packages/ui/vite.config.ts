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

import tanstackRouter from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
/// <reference types='vitest' />
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { loadConfig } from '../common/config/src/loader.js';
import { PRESENTATION_APP_NAME } from '../common/types/src/config/runtime-ui-config';

const stage = process.env.STAGE;
if (!stage) {
  throw new Error('No stage specified');
}

process.env.VITE_TITLE = PRESENTATION_APP_NAME;

const config = await loadConfig(stage);

export default defineConfig(() => ({
  define: {
    global: {},
  },
  root: __dirname,
  cacheDir: '../../node_modules/.vite/packages/ui',
  base: config.hostedZone ? '/' : `/${process.env.STAGE}/`,
  server: {
    port: 4200,
    host: 'localhost',
    proxy: {
      '/api': {
        target: 'http://localhost:2022',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  preview: {
    port: 4300,
    host: 'localhost',
  },
  plugins: [react(), tanstackRouter(), tsconfigPaths({ projects: ['../../tsconfig.base.json'] })],
  resolve: {
    alias: {
      // Ensure AWS SDK uses browser runtime configuration for UI
      './runtimeConfig': './runtimeConfig.browser',
    },
  },
  build: {
    outDir: '../../dist/packages/ui',
    emptyOutDir: true,
    reportCompressedSize: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
    sourcemap: true,
    minify: false,
  },
  optimizeDeps: {
    esbuildOptions: {
      sourcemap: true,
    },
  },
  test: {
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: './test-output/vitest/coverage',
      provider: 'v8' as const,
    },
    passWithNoTests: true,
  },
}));
