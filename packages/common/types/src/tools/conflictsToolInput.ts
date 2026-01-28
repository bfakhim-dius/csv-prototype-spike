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

// The JSON schema can be generated from this file with the command line:
// npx typescript-json-schema packages/common/types/src/tools/conflictsToolInput.ts Conflicts | npx biome format --stdin-file-path=file.json > packages/common/types/src/tools/conflictsToolInput.json
export interface Variant {
    /**
     * The original text for this variant. This text is verbatim from the input.
     */
    originalText: string;

    /**
     * The identify of the author of the original text.
     */
    source: string;

    /**
     * The page IDs that contain the original text. Pay close attention to the page tags as these ids MUST EXACTLY match where the originalText is derived.
     */
    pages: string[];
}

export interface Conflict {
    /**
     * A summary of the conflict. A conflict is when the document contains multiple versions of events or facts. The user should be able to understand the difference between variants from this summary.
     */
    summary: string;

    /**
     * A list of variants that are conflicting. A variant is one version of events or facts. Include all variants, even if duplicate.
     */
    variants: Variant[];
}

export interface Conflicts {
    /**
     * A list of conflicts.
     */
    conflicts: Conflict[];
}
