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

import {
  CORONIAL_LAW_PRACTICE_MANUAL_KEY,
  CORONIAL_LAW_PRACTICE_MANUAL_NAME,
  CORONIAL_LAW_PRACTICE_MANUAL_OFFSET,
} from ':ccov-smartbrief/common-types';

// see in/out comments below for context on what these regexps need to be doing.
// Coronial Law Practice Manual
const manualMatch = /\(Coronial Law Practice Manual \[page (?<manualPage>\d+)(-\d+)*\]\)/;
// docs (brief, soid, ...)
const docMatch = /\((?<title>[^()[\]]*?) \[(?<doc>[^()[\]]*?), page (?<docPage>\d+)(-\d+)*\]\)/;

// biome-ignore lint/style/useTemplate: clarity needed
const re = new RegExp(manualMatch.source + '|' + docMatch.source, 'gi');

// https://github.com/mozilla/pdf.js/wiki/Viewer-options

// text input e.g.
//   ...
//   determining the circumstances of death (Coronial Law Practice Manual [page 90]).
//   (Summary [0197bf2a-c004-7340-8d42-f7d6682f7501.txt, page 5]) 2. The content
//   nclosed motor vehicle. (Autopsy Report [0197bf2a-c004-7340-8d42-f7d6682f7501.txt, page 27])
//   ...

export const addCitations = (
  text: string,
  matterId: string,
  documentsBucket: string,
  centralDocumentsBucket: string,
): string => {
  return text.replace(re, (_match, manualPage, _, title, doc, docPage) => {
    if (manualPage) {
      // in: (Coronial Law Practice Manual [page 89])
      // out: ([Coronial Law Practice Manual p90]([central-docs-bucket/manual.pdf#page=90))
      const page = Number.parseInt(manualPage);
      return `([${CORONIAL_LAW_PRACTICE_MANUAL_NAME} p${page}](${centralDocumentsBucket}/${encodeURI(CORONIAL_LAW_PRACTICE_MANUAL_KEY)}#page=${page - CORONIAL_LAW_PRACTICE_MANUAL_OFFSET + 1}))`;
    } else {
      // in: (Summary [blah.txt, page 5])
      // out: (Summary](docs-bucket/matterid/docid/blah#page=0))
      const page = Number.parseInt(docPage);
      const id = doc.split('.')[0];
      return `([${title} p${page}](${documentsBucket}/${encodeURI(`${matterId}/${id}`)}#page=${page}))`;
    }
  });
};

export const removeCitations = (text: string): string => {
  // sometimes we have multiple statements separated by a space, and terminated at the
  // end of the line with '.'.
  // when replacing these, we just need to strip any trailing whitespace up until the '.'.
  return text.replace(re, '').replace(/\s+\./g, '.');
};
