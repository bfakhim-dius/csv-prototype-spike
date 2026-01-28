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
// npx typescript-json-schema packages/common/types/src/tools/matterCreateToolInput.ts MatterCreate | npx biome format --stdin-file-path=file.json > packages/common/types/src/tools/matterCreateToolInput.json
export interface MatterCreate {
  /**
   * The first name of the deceased.
   */
  firstName: string;

  /**
   * The last name of the deceased.
   */
  lastName: string;

  /**
   * The full name of the deceased.
   */
  fullName: string;

  /**
   * The date of birth of the deceased.
   */
  dob: string;

  /**
   * The date of death of the deceased.
   */
  dod: string;

  /**
   * The cause of death.
   */
  cause: string;

  /**
   * The place or location of death.
   */
  location: string;

  /**
   * The gender of the deceased.
   */
  gender: string;

  /**
   * The senior next of kin (SNOK).
   */
  snok: string;
}
