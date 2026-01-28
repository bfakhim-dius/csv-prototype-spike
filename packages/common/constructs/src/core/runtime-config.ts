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

import { Stack } from 'aws-cdk-lib';
import { Construct } from 'constructs';

export class RuntimeConfig<T> extends Construct {
  private readonly _runtimeConfig: Partial<T> = {};

  static ensure<T>(scope: Construct, key: string): RuntimeConfig<T> {
    const stack = Stack.of(scope);
    return RuntimeConfig.of(scope, key) ?? new RuntimeConfig(stack, key);
  }

  static of<T>(scope: Construct, key: string): RuntimeConfig<T> | undefined {
    const stack = Stack.of(scope);
    return stack.node.tryFindChild(key) as RuntimeConfig<T> | undefined;
  }

  constructor(scope: Construct, id: string) {
    super(scope, id);
  }

  get config(): Partial<T> {
    return this._runtimeConfig;
  }
}
