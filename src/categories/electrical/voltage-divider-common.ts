import type { CalcState, CalculatorConfig } from '../../framework/types.js';
import type { UnitSymbol } from '../../framework/units.js';

/** Practical UI limits for a dynamic resistor chain. */
export const MIN_DIVIDER_RESISTORS = 2;
export const MAX_DIVIDER_RESISTORS = 10;

/** Returns the clamped resistor-chain length from calculator settings. */
export function dividerResistorCount(config: CalculatorConfig): number {
  const raw = config['nResistors'] ?? MIN_DIVIDER_RESISTORS;
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new RangeError('Number of resistors must be finite.');
  }
  return Math.max(
    MIN_DIVIDER_RESISTORS,
    Math.min(MAX_DIVIDER_RESISTORS, Math.round(value)),
  );
}

/** Reads a finite numeric value from calculator state. */
export function finiteStateNumber(
  state: Readonly<CalcState>,
  name: string,
): number | null {
  const value = state[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Reads a table selection key, or null when no row is selected. */
export function stateStringOrNull(
  state: Readonly<CalcState>,
  name: string,
): string | null {
  const value = state[name];
  return typeof value === 'string' ? value : null;
}

/** Copies display units for named fields from a source snapshot. */
export function pickUnits(
  names: readonly string[],
  units: Readonly<Record<string, UnitSymbol>>,
): Record<string, UnitSymbol> {
  const result: Record<string, UnitSymbol> = {};
  for (const name of names) {
    const unit = units[name];
    if (unit !== undefined) {
      result[name] = unit;
    }
  }
  return result;
}

/** Name of resistor R1..RN. */
export function resistorName(index: number): string {
  return `r${index}`;
}

/** Name of the E-series selector for resistor R1..RN. */
export function resistorSelectName(index: number): string {
  return `r${index}Select`;
}

/** Name of the output voltage at tap 1..N-1. */
export function outputName(index: number): string {
  return `vout_${index}`;
}

/** Name of the lowest output voltage at tap 1..N-1. */
export function outputMinName(index: number): string {
  return `vout_${index}_min`;
}

/** Name of the highest output voltage at tap 1..N-1. */
export function outputMaxName(index: number): string {
  return `vout_${index}_max`;
}

/** Name of the load current at tap 1..N-1. */
export function loadCurrentName(index: number): string {
  return `load_${index}`;
}

/** Name of the divider ratio at tap 1..N-1. */
export function ratioName(index: number): string {
  return `ratio_${index}`;
}
