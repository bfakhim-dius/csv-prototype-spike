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

import type { Matter } from ':wwpse-anz-coronator/common-types';
import { CORONIAL_LAW_PRACTICE_MANUAL_NAME, PAGE_MARKER } from ':wwpse-anz-coronator/common-types';

// TODO: indent-aware string interpolation will make us happier.
export const referencePrompt: string = `After each detail, cite exactly where in which document you found it. E.g. "(Statement John WITNESS [1_coronialBriefPaginated-dot-txt, page 5])".
      i. For the first part (i.e. "Statement John WITNESS"), retrieve this from the section heading or description of the piece of the document where the evidence is from.
      ii. For the second part (i.e. "[1_coronialBriefPaginated-dot-txt, page 5]"), identify which page the detail is contained within. Retrieve the page number from the identifying marker: ${PAGE_MARKER(5)}.
      iii. Use the filename of the relevant attached document. There are multiple.
      iv. Literally every single time you must use this format: "(Statement John WITNESS [1_coronialBriefPaginated-dot-txt, page 5])". DO NOT DEVIATE. Always include "[brief doc X, page Y]".
      v. One citation per line.
      vi. If there are multiple references, use only the first one.
`;

export const practiceManualPrompt: string = `b) When referencing any manuals, mention the section and the reason why we're referencing it.
    i. Use the format "(${CORONIAL_LAW_PRACTICE_MANUAL_NAME} [page 45])". Append it to the end of the line. DO NOT DEVIATE.
    ii. Ensure that the citation format does not include the section name.
    iii. Use the particular details in this matter when suggestion an action.
    iv. Use the past tense for how the consideration was applied to the summary above.
    v. If giving an example, ensure that it is relevant to the actual summary produced.`;

export const commonInstructions = `
Use Australian English i.e. "summarised", not "summarized".
DD Month YYYY date format.
`;

export const PROMPT_VARIABLES = {
  outline: (m: Matter) => m.outline,
  referencePrompt,
  practiceManualPrompt,
  commonInstructions,
};

export const PROMPT_VARIABLE_KEYS = Object.keys(PROMPT_VARIABLES);
