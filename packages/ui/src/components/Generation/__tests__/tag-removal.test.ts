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

import { cleanup } from '../GenerationComponent';

describe('Tag removal', () => {
  it('should strip text until the desired tag', () => {
    const text = `
Based on the provided documents, I'll help create an appropriate introduction:

<introduction>
blah blah
</introduction>
    `;

    const result = cleanup(text);
    expect(result.trim()).to.eq('blah blah');
  });

  it('should strip text when partially received', () => {
    const text = `
  Based on the provided documents, I'll help create an appropriate introduction:

  <
      `;

    const result = cleanup(text);
    expect(result.trim()).to.eq('');
  });

  it('should strip text when partially received (a little bit more)', () => {
    const text = `
Based on the provided documents, I'll help create an appropriate introduction:

<introduction>blah blah
    `;
    const result = cleanup(text);
    expect(result.trim()).to.eq('blah blah');
  });

  it('should strip text when partially received (no < yet)', () => {
    const text = `
Based on the provided documents, I'll help create an appropriate introduction:

    `;
    const result = cleanup(text);
    expect(result.trim()).to.eq('');
  });
});
