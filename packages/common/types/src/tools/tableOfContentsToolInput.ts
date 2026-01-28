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
// npx typescript-json-schema packages/common/types/src/tools/tableOfContentsToolInput.ts TableOfContents | npx biome format --stdin-file-path=file.json > packages/common/types/src/tools/tableOfContentsToolInput.json

export enum DocumentSection {
  TitlePage = 'TitlePage',
  TableOfContentsPage = 'TableOfContentsPage',
  BlankPage = 'BlankPage',
  SummaryPage = 'SummaryPage',
  StatementPage = 'StatementPage',
  AutopsyReportPage = 'AutopsyReportPage',
  ToxicologyReportPage = 'ToxicologyReportPage',
  MiscellaneousPage = 'MiscellaneousPage',
}

export interface Content {
  /**
   * A suitable title for the content of the page.
   */
  title: string;

  /**
   * The page number of the page.
   */
  page: number;

  /**
   * The type of document. The following types are available:
   * - TitlePage: A title page solely introduces the organisation that prepared the document.
   * - TableOfContentsPage: A table of contents page contains a table of contents.
   * - BlankPage: A blank page is a page that has no substantive content. It may indicate it has intentionally been left blank.
   * - SummaryPage: A summary page is a page that forms part of a summary.
   * - StatementPage: A statement page is a page that forms part of a statement from an individual.
   * - AutopsyReportPage: An autopsy report page is a page that forms part of an autopsy report.
   * - ToxicologyReportPage: A toxicology report page is a page that forms part of a toxicology report.
   * - MiscellaneousPage: A miscellaneous page is a page that does not fall into any of the other categories.
   */
  documentSection: DocumentSection;
}

export interface TableOfContents {
  /**
   * A list of content items. Create one content item per page in the input document.
   */
  contents: Content[];
}
