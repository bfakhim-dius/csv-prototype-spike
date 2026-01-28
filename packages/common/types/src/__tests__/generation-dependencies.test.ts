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

import { GenerationDependencies } from '../generation/generation-dependencies.js';
import { buildGraph } from '../generation/graph.js';
import { GenerationType } from '../models/generation.js';

const badHierarchy: Partial<typeof GenerationDependencies> = {
  [GenerationType.SUMMARY]: {
    generationTypes: [GenerationType.FURTHER_EVIDENCE],
    documentTypes: [],
  },
  [GenerationType.SEQUENCE]: {
    generationTypes: [GenerationType.SUMMARY],
    documentTypes: [],
  },
  [GenerationType.FURTHER_EVIDENCE]: {
    generationTypes: [GenerationType.SEQUENCE],
    documentTypes: [],
  },
};

describe('GenerationDependencies', () => {
  describe('testing the tests', () => {
    it('should check for cycles', () => {
      expect(() => buildGraph(badHierarchy)).toThrow();
    });
  });

  describe('the actual dependencies', () => {
    it('should not have cycles', () => {
      const graph = buildGraph(GenerationDependencies);
      expect(graph.isAcyclic()).to.be.true;
    });
  });
});
