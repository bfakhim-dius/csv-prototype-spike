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

import { RuntimeConfig } from ':ccov-smartbrief/common-constructs';
import {
  ChatGenerationType,
  ConflictsToolSchema,
  GenerationType,
  type IRuntimeBackendConfig,
  MatterCreateToolSchema,
  RuntimeBackendConfigKey,
  TableOfContentsToolSchema,
  TextGenerationType,
} from ':ccov-smartbrief/common-types';
import * as bedrock from '@aws-cdk/aws-bedrock-alpha';
import type { RemovalPolicy } from 'aws-cdk-lib';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';
import type { ConverseLambda } from '../step-functions/generation-workflow/lambdas/converse.lambda.js';
import { ChatPrompt } from './chat-prompt.js';
import { TextPrompt } from './text-prompt.js';

interface PromptsProps {
  stage: string;
  appName: string;
  isDevelopmentEnv: boolean;
  removalPolicy: RemovalPolicy;
  invocationLambda: ConverseLambda;
}

const defaultModel = bedrock.CrossRegionInferenceProfile.fromConfig({
  geoRegion: bedrock.CrossRegionInferenceProfileRegion.AU,
  model: bedrock.BedrockFoundationModel.ANTHROPIC_CLAUDE_SONNET_4_6,
  // Note: You may need to define the model manually if it is a recent release and CDK library not updated
  // Find Model ID at https://docs.aws.amazon.com/bedrock/latest/userguide/models-supported.html
  // Example
  // new bedrock.BedrockFoundationModel('anthropic.claude-sonnet-4-6', {
  //   supportsAgents: true,
  //   supportsCrossRegion: true,
  //   optimizedForAgents: true,
  // }),
});

export class Prompts extends Construct {
  constructor(scope: Construct, id: string, props: PromptsProps) {
    super(scope, id);

    const textPrompts = Object.fromEntries(
      Object.values(TextGenerationType).map((k) => [
        k as GenerationType,
        new TextPrompt(this, k, {
          ...props,
          model: defaultModel,
        }),
      ]),
    ) as Record<TextGenerationType, bedrock.Prompt>;

    const chatPrompts = Object.fromEntries(
      [
        new ChatPrompt(this, ChatGenerationType.CONFLICT_SUMMARY, {
          ...props,
          jsonSchema: ConflictsToolSchema,
          model: defaultModel,
        }),
        new ChatPrompt(this, ChatGenerationType.DOCUMENT_INDEX, {
          ...props,
          model: defaultModel,
          jsonSchema: TableOfContentsToolSchema,
        }),
        new ChatPrompt(this, ChatGenerationType.MATTER_OUTLINE, {
          ...props,
          model: defaultModel,
          jsonSchema: MatterCreateToolSchema,
        }),
      ].map((p) => [p.node.id, p]),
    ) as Record<ChatGenerationType, bedrock.Prompt>;

    // Grant permissions for prompts
    for (const p of [...Object.values(chatPrompts), ...Object.values(textPrompts)]) {
      props.invocationLambda.addToRolePolicy(
        new PolicyStatement({
          actions: ['bedrock:GetPrompt', 'bedrock:GetPromptVersion', 'bedrock:RenderPrompt'],
          resources: [p.promptArn],
        }),
      );
    }

    // Grant invoke permissions for using model
    defaultModel.grantInvoke(props.invocationLambda);

    // n.b. ComputedGenerationType is not here because they do not go through an invocation.
    // TODO: perhaps rethink the categories and simplify.
    const prompts: Record<TextGenerationType | ChatGenerationType, bedrock.Prompt> = {
      ...chatPrompts,
      ...textPrompts,
    };

    const promptIds = Object.fromEntries(
      Object.values(prompts).map((p) => [GenerationType[p.node.id as GenerationType], p.promptArn]),
    ) as Record<GenerationType, string>;

    RuntimeConfig.ensure<IRuntimeBackendConfig>(this, RuntimeBackendConfigKey).config.prompts = promptIds;
  }
}
