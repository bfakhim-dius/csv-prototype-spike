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

import { readFileSync } from 'node:fs';
import * as url from 'node:url';
import { tsImport } from 'tsx/esm/api';
import type { Configuration } from './config-type.js';
import { config as defaultConfiguration } from './stages/default.js';

export const loadConfig = async (stage: string): Promise<Configuration> => {
  // If stage configuration is defined, load this and override the default configuration
  const configPath = `./stages/${stage}`;
  try {
    // await here so we can catch the exception here.
    return (await tsImport(configPath, import.meta.url)).config;
  } catch {
    console.warn(`No config found for stage ${stage} (${configPath}) - using the default configuration.`);
    return defaultConfiguration;
  }
};

interface Manifest {
  version: string;
}

export const loadManifest = (): Manifest =>
  JSON.parse(readFileSync(url.fileURLToPath(new URL('../../../../manifest.json', import.meta.url)), 'utf-8'));
