import type {
  CalculatorDefinition,
  GuidebookDefinition,
  TableSource,
} from '../../framework/types.js';

export const tables: readonly TableSource[] = [];

export const calculators: readonly CalculatorDefinition[] = [];

export const guidebooks: readonly GuidebookDefinition[] = [
  {
    id: 'bowline-on-a-bight',
    title: 'Bowline on a Bight',
    description: 'Two fixed loops tied in the middle of a rope.',
    source: 'guidebooks/knots/bowline_on_a_bight/index.md',
  },
];
