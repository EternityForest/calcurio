#!/usr/bin/env node
/**
 * Fit MLCC DC-bias model parameters from empirical data.
 *
 * Reads src/models/mlcc-bias-data.ts, fits the model
 *   ratio(V) = csatRatio + (1 - csatRatio) / (1 + (V / kneeVoltage)^kneeN)
 * to each data set using Nelder-Mead minimisation with bound clamping,
 * and writes the results to src/models/fitted-bias-params.ts.
 *
 * Run:  npx tsx scripts/fit-bias-model.ts
 *
 * The generated file is imported by src/models/capacitor-types.ts at runtime.
 */

import { mlccBiasData } from '../src/models/mlcc-bias-data.js';
import * as fs from 'node:fs';

// ── Bounded Nelder-Mead ───────────────────────────────────────────────

function nelderMeadBounded(
  objective: (x: number[]) => number,
  x0: number[],
  bounds: readonly { lo: number; hi: number }[],
  opts: { maxIter?: number; tol?: number } = {},
): { x: number[]; f: number } {
  const maxIter = opts.maxIter ?? 8000;
  const tol = opts.tol ?? 1e-12;
  const alpha = 1.0;
  const gamma = 2.0;
  const rho = 0.5;
  const sigma = 0.5;
  const n = x0.length;

  function clamp(x: number[], b: readonly { lo: number; hi: number }[]): number[] {
    return x.map((v, i) => Math.max(b[i].lo, Math.min(b[i].hi, v)));
  }

  const step = x0.map((v, _i) => Math.max(Math.abs(v) * 0.05, 1e-6));
  const simplex: number[][] = [clamp(x0.slice(), bounds)];
  for (let i = 0; i < n; i++) {
    const p = clamp(x0.slice(), bounds);
    p[i] += step[i];
    simplex.push(p);
  }

  const evalAll = simplex.map((p) => ({ p: p.slice(), f: objective(p) }));
  let iter = 0;

  while (iter < maxIter) {
    evalAll.sort((a, b) => a.f - b.f);
    const best = evalAll[0].f;
    const worst = evalAll[evalAll.length - 1].f;
    if (worst - best < tol) break;

    const centroid = new Array(n).fill(0);
    for (let i = 0; i < evalAll.length - 1; i++) {
      for (let j = 0; j < n; j++) centroid[j] += evalAll[i].p[j];
    }
    for (let j = 0; j < n; j++) centroid[j] /= evalAll.length - 1;

    const reflected = centroid.map((c, j) => c + alpha * (c - evalAll[evalAll.length - 1].p[j]));
    const fReflected = objective(reflected);

    if (fReflected < best) {
      const expanded = centroid.map((c, j) => c + gamma * (reflected[j] - centroid[j]));
      const fExpanded = objective(expanded);
      if (fExpanded < fReflected) {
        evalAll[evalAll.length - 1] = { p: clamp(expanded, bounds), f: fExpanded };
      } else {
        evalAll[evalAll.length - 1] = { p: clamp(reflected, bounds), f: fReflected };
      }
    } else if (fReflected < evalAll[evalAll.length - 2].f) {
      evalAll[evalAll.length - 1] = { p: clamp(reflected, bounds), f: fReflected };
    } else {
      const contracted = centroid.map((c, j) => c + rho * (evalAll[evalAll.length - 1].p[j] - c));
      const fContracted = objective(contracted);
      if (fContracted < evalAll[evalAll.length - 1].f) {
        evalAll[evalAll.length - 1] = { p: clamp(contracted, bounds), f: fContracted };
      } else {
        for (let i = 1; i < evalAll.length; i++) {
          evalAll[i].p = clamp(
            evalAll[0].p.map((c, j) => c + sigma * (evalAll[i].p[j] - c)),
            bounds,
          );
          evalAll[i].f = objective(evalAll[i].p);
        }
      }
    }

    iter++;
  }

  evalAll.sort((a, b) => a.f - b.f);
  return { x: evalAll[0].p, f: evalAll[0].f };
}

// ── Bias model ────────────────────────────────────────────────────────

function biasModel(r: number, v0: number, n: number, v: number): number {
  const ratio = v / v0;
  return r + (1 - r) / (1 + Math.pow(ratio, n));
}

function objectiveFn(params: number[], data: readonly { voltage: number; ratio: number }[]): number {
  const [r, v0, n] = params;
  let sse = 0;
  for (const d of data) {
    const predicted = biasModel(r, v0, n, d.voltage);
    const err = predicted - d.ratio;
    sse += err * err;
  }
  return sse;
}

function fitDataSet(
  rawData: readonly { voltage: number; ratio: number }[],
  voltageRating: number,
): { csatRatio: number; kneeVoltage: number; kneeN: number; rmse: number } {
  // Preprocess: cap ratios at 1.0 to remove bias peaking
  const data = rawData.map((d) => ({
    voltage: d.voltage,
    ratio: Math.min(d.ratio, 1.0),
  }));

  // Minimum ratio at non-zero voltage
  const nonZero = data.filter((d) => d.voltage > 0);
  const minRatio = Math.min(...nonZero.map((d) => d.ratio));
  const maxRatio = Math.max(...nonZero.map((d) => d.ratio));

  // Detect flat data (mild bias effect)
  const isFlat = minRatio > 0.95;

  if (isFlat) {
    // For flat data, use a simple model with minimal drop
    return {
      csatRatio: minRatio,
      kneeVoltage: 1.5 * voltageRating,
      kneeN: 1.0,
      rmse: 0,
    };
  }

  // For non-flat data, fit with Nelder-Mead
  // Constraints:
  // - csatRatio <= minRatio (model can't go below observed minimum)
  // - csatRatio >= minRatio * 0.85 (allow 15% further drop for extrapolation)
  // - kneeVoltage in [0.2, 1.5 * voltageRating]
  // - kneeN in [1.0, 3.0]

  const csatRatioMax = Math.min(0.90, minRatio);
  const csatRatioMin = minRatio * 0.85;

  // Initial guess for csatRatio: slightly below minimum observed
  const r0 = Math.max(csatRatioMin, csatRatioMax * 0.9);

  // Initial guess for kneeVoltage: voltage where ratio ≈ (1 + r0) / 2
  const targetMid = (1 + r0) / 2;
  let v0 = 1;
  for (const d of nonZero) {
    if (d.ratio <= targetMid) {
      v0 = d.voltage;
      break;
    }
  }
  v0 = Math.max(0.2, Math.min(1.5 * voltageRating, v0));

  // Initial guess for kneeN: 2.0 (middle of range)
  const n0 = 2.0;

  const bounds = [
    { lo: csatRatioMin, hi: csatRatioMax },
    { lo: 0.1, hi: 1.5 * voltageRating },
    { lo: 1.0, hi: 3.0 },
  ];

  // Try multiple initial guesses and pick the best fit
  const initialGuesses = [
    [r0, v0, n0],
    [csatRatioMin, v0, 1.5],
    [csatRatioMax, v0 * 0.5, 2.5],
    [r0, v0 * 2, 1.2],
    [r0, v0 * 0.5, 2.8],
  ];

  let bestResult = { x: initialGuesses[0], f: Infinity };
  for (const guess of initialGuesses) {
    const result = nelderMeadBounded(
      (p) => objectiveFn(p, data),
      guess,
      bounds,
      { maxIter: 5000, tol: 1e-12 },
    );
    if (result.f < bestResult.f) {
      bestResult = result;
    }
  }

  const [r, v0_fit, n] = bestResult.x;

  // Compute RMSE
  let sse = 0;
  for (const d of data) {
    const predicted = biasModel(r, v0_fit, n, d.voltage);
    const err = predicted - d.ratio;
    sse += err * err;
  }
  const rmse = Math.sqrt(sse / data.length);

  return {
    csatRatio: r,
    kneeVoltage: v0_fit,
    kneeN: n,
    rmse,
  };
}

// ── Main ──────────────────────────────────────────────────────────────

function main() {
  const results: { id: string; fit: ReturnType<typeof fitDataSet> }[] = [];

  for (const ds of mlccBiasData) {
    const fit = fitDataSet(ds.data, ds.voltageRating);
    results.push({ id: ds.id, fit });

    const worstRatio = Math.min(...ds.data.map((d) => d.ratio));
    // Evaluate model at max bias voltage in data (10V for all our datasets)
    const evalVoltage = Math.min(10, ds.voltageRating);
    const modelAtEvalV = biasModel(fit.csatRatio, fit.kneeVoltage, fit.kneeN, evalVoltage);
    const errorPct = Math.abs(modelAtEvalV - worstRatio) * 100;
    console.log(
      `${ds.id.padEnd(20)} ${ds.vendor.padEnd(12)} ` +
      `csatR=${fit.csatRatio.toFixed(4)}  ` +
      `kneeV=${fit.kneeVoltage.toFixed(2)}V  ` +
      `n=${fit.kneeN.toFixed(2)}  ` +
      `RMSE=${(fit.rmse * 100).toFixed(2)}%  ` +
      `data_min=${(worstRatio * 100).toFixed(1)}%  ` +
      `model@${evalVoltage}V=${(modelAtEvalV * 100).toFixed(1)}%  ` +
      `error=${errorPct.toFixed(1)}%`,
    );
  }

  // Generate output file
  const lines: string[] = [];
  lines.push('// Auto-generated by scripts/fit-bias-model.ts — do not edit manually.');
  lines.push('// Run:  npx tsx scripts/fit-bias-model.ts');
  lines.push('');
  lines.push('/**');
  lines.push(' * Fitted DC-bias model parameters for MLCC types.');
  lines.push(' * Generated from empirical measurement data in mlcc-bias-data.ts.');
  lines.push(' *');
  lines.push(' * Model:  C(V) = Csat + (C0 − Csat) / (1 + (V / V0)^n)');
  lines.push(' * where Csat = csatRatio × C0,  V0 = kneeVoltage,  n = kneeN.');
  lines.push(' * kneeVoltage is capped at 1.5× voltage rating at runtime.');
  lines.push(' */');
  lines.push('');
  lines.push('export interface FittedBiasParam {');
  lines.push('  /** Saturated capacitance ratio Csat/C0 (0.05 … 0.90). */');
  lines.push('  readonly csatRatio: number;');
  lines.push('  /** Knee voltage in volts (capped at 1.5× voltage rating at runtime). */');
  lines.push('  readonly kneeVoltage: number;');
  lines.push('  /** Knee exponent n. */');
  lines.push('  readonly kneeN: number;');
  lines.push('}');
  lines.push('');
  lines.push('/**');
  lines.push(' * Lookup table: fitted parameters keyed by capacitor-type id.');
  lines.push(' * Each id encodes (dielectric-package-voltageRating), e.g. "x5r-0805-10V".');
  lines.push(' */');
  lines.push('export const fittedBiasParams: Readonly<Record<string, FittedBiasParam>> = {');

  for (const { id, fit } of results) {
    lines.push(`  ${JSON.stringify(id)}: {`);
    lines.push(`    csatRatio: ${fit.csatRatio.toFixed(6)},`);
    lines.push(`    kneeVoltage: ${fit.kneeVoltage.toFixed(4)},`);
    lines.push(`    kneeN: ${fit.kneeN.toFixed(4)},`);
    lines.push('  },');
  }

  lines.push('};');
  lines.push('');

  const output = lines.join('\n');
  fs.writeFileSync('src/models/fitted-bias-params.ts', output);
  console.log('\nWrote src/models/fitted-bias-params.ts');
}

main();
