import type { CalculatorDefinition } from '../../framework/types.js';
import { friis } from './friis.js';
import { smallLoopRadiationResistance } from './small-loop-radiation-resistance.js';

export const calculators: readonly CalculatorDefinition[] = [
  friis,
  smallLoopRadiationResistance,
];
