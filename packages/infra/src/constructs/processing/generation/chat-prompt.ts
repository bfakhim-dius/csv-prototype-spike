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

import * as fs from 'node:fs';
import * as url from 'node:url';
import * as bedrock from '@aws-cdk/aws-bedrock-alpha';
import type { DocumentType as __DocumentType } from '@smithy/types';
import type { Construct } from 'constructs';
import { PROMPT_VARIABLE_KEYS } from './prompt-variables.js';

interface PromptProps {
  stage: string;
  appName: string;
  model: bedrock.CrossRegionInferenceProfile;
  jsonSchema: __DocumentType;
}

export class ChatPrompt extends bedrock.Prompt {
  constructor(
    scope: Construct,
    id: string,
    props: Omit<bedrock.PromptProps, 'promptName' | 'defaultVariant'> & PromptProps,
  ) {
    const promptText = fs.readFileSync(url.fileURLToPath(new URL(`prompts/chat/${id}.txt`, import.meta.url)), 'utf-8');

    const variant = bedrock.PromptVariant.chat({
      variantName: 'default',
      model: props.model,
      messages: [bedrock.ChatMessage.user(promptText)],
      promptVariables: PROMPT_VARIABLE_KEYS,
      toolConfiguration: {
        tools: [
          bedrock.Tool.function({
            name: 'dataExtract',
            description: 'Extract structured data from the input',
            inputSchema: props.jsonSchema,
          }),
        ],
        toolChoice: bedrock.ToolChoice.specificTool('dataExtract'),
      },
    });

    super(scope, id, {
      ...props,
      promptName: `${props.stage}-${props.appName}-${id}`,
      defaultVariant: variant,
      variants: [variant],
    });
  }
}
