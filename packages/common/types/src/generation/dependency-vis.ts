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

import path from 'node:path';
import { digraph, toDot } from 'ts-graphviz';
import { toFile } from 'ts-graphviz/adapter';
import { GenerationDependencies } from './generation-dependencies.js';

interface ChartOptions {
  hierarchy: Partial<typeof GenerationDependencies>;
  docs: boolean;
}

const makeChart = ({ hierarchy, docs }: ChartOptions): string => {
  const graph = digraph('G', (g) => {
    for (const [k, deps] of Object.entries(hierarchy)) {
      const child = g.node(k);

      for (const d of deps.generationTypes) {
        const parent = g.getNode(d) ?? g.node(d);
        g.edge([parent, child], { label: deps.computed ? '<computed>' : '' });
      }

      if (docs)
        for (const docType of deps.documentTypes) {
          const doc = g.getNode(docType) ?? g.node(docType, { shape: 'box' });
          g.edge([doc, child]);
        }
    }
  });

  return toDot(graph);
};

const makePrettyChart = ({ hierarchy, docs }: ChartOptions): string => {
  const graph = digraph(
    'G',
    {
      layout: 'dot',
      rankdir: 'TB',
      ranksep: 1.5,
      nodesep: 1.2,
      splines: 'curved',
      concentrate: true,
    },
    (g) => {
      for (const [k, deps] of Object.entries(hierarchy)) {
        const child = g.node(k, {
          shape: 'box',
          style: 'filled,rounded',
          fillcolor: '#E8F4FD',
          color: '#2E86AB',
          fontcolor: '#1A365D',
          fontname: 'Arial',
        });

        for (const d of deps.generationTypes) {
          const parent =
            g.getNode(d) ??
            g.node(d, {
              shape: 'box',
              style: 'filled,rounded',
              fillcolor: '#FFF2E8',
              color: '#D69E2E',
              fontcolor: '#744210',
              fontname: 'Arial',
            });
          g.edge([parent, child], {
            label: deps.computed ? 'computed' : '',
            color: deps.computed ? '#E53E3E' : '#4A90E2',
            fontcolor: deps.computed ? '#E53E3E' : '#4A90E2',
          });
        }

        if (docs)
          for (const docType of deps.documentTypes) {
            const doc =
              g.getNode(docType) ??
              g.node(docType, {
                shape: 'note',
                style: 'filled',
                fillcolor: '#F0FFF4',
                color: '#38A169',
                fontcolor: '#22543D',
                fontname: 'Arial',
              });
            g.edge([doc, child], {
              style: 'dashed',
              color: '#38A169',
            });
          }
      }
    },
  );

  return toDot(graph);
};

const writeChart = (chartFn: (opts: ChartOptions) => string, options: ChartOptions, output: string) => {
  const dot = chartFn(options);
  toFile(dot, output, { format: 'png' });
  console.log(path.join(process.cwd(), output));
};

if (process.argv[1] === import.meta.filename) {
  writeChart(makeChart, { hierarchy: GenerationDependencies, docs: false }, 'chart.png');
  writeChart(makeChart, { hierarchy: GenerationDependencies, docs: true }, 'chart-full.png');
  writeChart(makePrettyChart, { hierarchy: GenerationDependencies, docs: false }, 'chart-pretty.png');
  writeChart(makePrettyChart, { hierarchy: GenerationDependencies, docs: true }, 'chart-full-pretty.png');
}
