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

import * as url from 'node:url';
import { CfnGuardValidator as _CfnGuardValidator } from '@cdklabs/cdk-validator-cfnguard';
import { CfnResource } from 'aws-cdk-lib';
import type { IConstruct } from 'constructs';

/**
 * Suppresses a rule for a construct tree.
 *
 * @param construct The root construct to suppress the rule for.
 * @param ruleName The name of the rule to suppress.
 * @param predicate A predicate function that determines whether the rule should be suppressed for the given construct or any of its descendants.
 *
 * @example
 * The following example suppresses the RULE_NAME for the given construct.
 * suppressRule(construct, 'RULE_NAME')
 *
 * @example
 * The following example suppresses the RULE_NAME for the construct or any of its descendants if it is an instance of Bucket:
 * suppressRule(construct, 'RULE_NAME', (construct) => construct instanceof Bucket)
 */
export const suppressRule = (
  construct: IConstruct,
  ruleName: string,
  predicate?: (construct: IConstruct) => boolean,
) => {
  const resources = (predicate ? construct.node.findAll().filter(predicate) : [construct])
    .map((resource) => {
      if (CfnResource.isCfnResource(resource)) {
        return resource;
      } else return resource.node.defaultChild;
    })
    .filter((resource) => CfnResource.isCfnResource(resource));

  resources.forEach((resource) => {
    const metadata = resource.getMetadata('guard') || {};
    metadata.SuppressedRules = [...(metadata.SuppressedRules ?? []), ruleName];
    resource.addMetadata('guard', metadata);
  });
};

export enum RuleSet {
  AWS_PROTOTYPING = 'aws-prototyping.guard',
  CFN_NAG = 'cfn-nag.guard',
  HIPAA = 'hipaa-security.guard',
  NIST_CSF = 'nist-csf.guard',
  PCI_DSS_3_2_1 = 'pci-dss-3-2-1.guard',
  WELL_ARCHITECTED_RELIABILITY = 'wa-reliability-pillar.guard',
  WELL_ARCHITECTED_SECURITY = 'wa-security-pillar.guard',
}

export class CfnGuardValidator extends _CfnGuardValidator {
  constructor(guardRule: RuleSet) {
    super({
      controlTowerRulesEnabled: false,
      rules: [url.fileURLToPath(new URL(`./cfn-guard-rules/${guardRule}`, import.meta.url))],
    });
  }
}
