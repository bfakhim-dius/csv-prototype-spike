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

import { Button, type ButtonProps, type IconProps } from '@cloudscape-design/components';

interface JITDownloadButtonProps {
  fetchUrl: () => Promise<string>;
  label: string;
  iconName: IconProps.Name;
  variant: ButtonProps.Variant;
}

export const JITDownloadButton = (props: JITDownloadButtonProps) => {
  const onClickDownload = async () => {
    const url = await props.fetchUrl();
    const link = document.createElement('a');
    link.download = url;
    link.href = url;
    link.target = '_blank';
    link.click();
  };
  return (
    <Button variant={props.variant} iconName={props.iconName} iconAlign="right" onClick={onClickDownload}>
      {props.label}
    </Button>
  );
};
