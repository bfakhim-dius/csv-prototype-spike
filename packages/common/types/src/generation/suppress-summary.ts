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

import _, { sum } from 'lodash';
import { DocumentSection, type TableOfContents } from '../tools/tableOfContentsToolInput.js';
import { PAGE_DELIMITER, PAGE_MARKER } from './page-marker.js';

const SuppressedSections = [DocumentSection.SummaryPage, DocumentSection.TitlePage];

export const suppressSummary = (data: TableOfContents, text: string): string => {
  // We need to preserve the original page numbers so that subsequent thinks can generate correct links
  // To do this, find the page boundaries in text and remove the text between.
  const parts = text.split(PAGE_DELIMITER).slice(1);

  const summaryPages = data.contents.filter((c) => SuppressedSections.includes(c.documentSection)).map((sp) => sp.page);

  const pages: string[] = [];

  let i = 0;
  do {
    const pageNum = Number.parseInt(parts[i]);
    pages.push(...[PAGE_MARKER(pageNum), summaryPages.includes(pageNum) ? '\n' : parts[i + 1]]);
    i += 2;
  } while (i < parts.length);

  return pages.join('');
};
