/**
 * Empirical MLCC DC-bias measurement data from published papers.
 *
 * Each data set records capacitance ratio C(V)/C(0) at various bias voltages
 * for a specific (dielectric, package, voltage rating, vendor) combination.
 * The ratio is normalised to the measured zero-bias capacitance so the model
 * can be scaled to any rated value.
 */

export interface BiasDataPoint {
  /** Bias voltage in volts. */
  readonly voltage: number;
  /** C(V) / C(0)_measured — normalised capacitance ratio. */
  readonly ratio: number;
}

export interface BiasDataSet {
  /** Table row id, e.g. "x5r-0805-10V". */
  readonly id: string;
  /** Dielectric class. */
  readonly dielectric: string;
  /** Package imperial/metric, e.g. "0805/2012". */
  readonly package: string;
  /** Rated voltage in volts. */
  readonly voltageRating: number;
  /** Vendor that provided the data. */
  readonly vendor: string;
  /** Measured data points. */
  readonly data: readonly BiasDataPoint[];
  /** Notes about the data source or quality. */
  readonly notes?: string;
}

/**
 * Empirical DC-bias data. Each entry is one (dielectric, package, voltage
 * rating, vendor) combination. The worst-case vendor is chosen where
 * multiple vendors are available for the same combination.
 */
export const mlccBiasData: readonly BiasDataSet[] = [
  // ── 10 µF measurements ──────────────────────────────────────────────

  {
    id: 'x5r-0805-10V',
    dielectric: 'X5R',
    package: '0805/2012',
    voltageRating: 10,
    vendor: 'AVX',
    notes: '10 µF rated, 10 kHz / 50 mV test signal. Worst-case: 10 V rating.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 6.6 / 6.7 },
      { voltage: 2, ratio: 5.9 / 6.7 },
      { voltage: 3, ratio: 5.0 / 6.7 },
      { voltage: 4, ratio: 4.2 / 6.7 },
      { voltage: 5, ratio: 3.5 / 6.7 },
      { voltage: 6, ratio: 3.0 / 6.7 },
      { voltage: 7, ratio: 2.6 / 6.7 },
      { voltage: 8, ratio: 2.2 / 6.7 },
      { voltage: 9, ratio: 2.0 / 6.7 },
      { voltage: 10, ratio: 1.8 / 6.7 },
    ],
  },

  {
    id: 'x7r-1206-10V',
    dielectric: 'X7R',
    package: '1206/3216',
    voltageRating: 10,
    vendor: 'AVX',
    notes: '10 µF rated, 10 kHz / 50 mV test signal.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 7.2 / 7.0 },
      { voltage: 2, ratio: 7.1 / 7.0 },
      { voltage: 3, ratio: 7.0 / 7.0 },
      { voltage: 4, ratio: 6.9 / 7.0 },
      { voltage: 5, ratio: 6.7 / 7.0 },
      { voltage: 6, ratio: 6.5 / 7.0 },
      { voltage: 7, ratio: 6.3 / 7.0 },
      { voltage: 8, ratio: 6.0 / 7.0 },
      { voltage: 9, ratio: 5.7 / 7.0 },
      { voltage: 10, ratio: 5.4 / 7.0 },
    ],
  },

  {
    id: 'x5r-1210-16V',
    dielectric: 'X5R',
    package: '1210/3225',
    voltageRating: 16,
    vendor: 'AVX',
    notes: '10 µF rated, 10 kHz / 50 mV test signal.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 8.8 / 8.6 },
      { voltage: 2, ratio: 8.7 / 8.6 },
      { voltage: 3, ratio: 8.6 / 8.6 },
      { voltage: 4, ratio: 8.5 / 8.6 },
      { voltage: 5, ratio: 8.3 / 8.6 },
      { voltage: 6, ratio: 8.0 / 8.6 },
      { voltage: 7, ratio: 7.8 / 8.6 },
      { voltage: 8, ratio: 7.4 / 8.6 },
      { voltage: 9, ratio: 7.1 / 8.6 },
      { voltage: 10, ratio: 6.8 / 8.6 },
    ],
  },

  // ── 1 µF measurements ───────────────────────────────────────────────

  {
    id: 'x7r-1812-50V',
    dielectric: 'X7R',
    package: '1812/4532',
    voltageRating: 50,
    vendor: 'AVX',
    notes: '1 µF rated, 10 kHz / 50 mV test signal. High voltage rating → very mild bias.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 885 / 885 },
      { voltage: 2, ratio: 885 / 885 },
      { voltage: 3, ratio: 885 / 885 },
      { voltage: 4, ratio: 885 / 885 },
      { voltage: 5, ratio: 880 / 885 },
      { voltage: 6, ratio: 875 / 885 },
      { voltage: 7, ratio: 870 / 885 },
      { voltage: 8, ratio: 865 / 885 },
      { voltage: 9, ratio: 865 / 885 },
      { voltage: 10, ratio: 865 / 885 },
    ],
  },

  {
    id: 'x7r-1206-100V',
    dielectric: 'X7R',
    package: '1206/3216',
    voltageRating: 100,
    vendor: 'AVX',
    notes: '1 µF rated, 10 kHz / 50 mV test signal. Very high voltage rating → minimal bias.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 845 / 830 },
      { voltage: 2, ratio: 850 / 830 },
      { voltage: 3, ratio: 850 / 830 },
      { voltage: 4, ratio: 848 / 830 },
      { voltage: 5, ratio: 845 / 830 },
      { voltage: 6, ratio: 840 / 830 },
      { voltage: 7, ratio: 835 / 830 },
      { voltage: 8, ratio: 830 / 830 },
      { voltage: 9, ratio: 820 / 830 },
      { voltage: 10, ratio: 805 / 830 },
    ],
  },

  {
    id: 'x7r-0805-25V',
    dielectric: 'X7R',
    package: '0805/2012',
    voltageRating: 25,
    vendor: 'AVX',
    notes: '1 µF rated, 10 kHz / 50 mV test signal. Worst-case AVX vs Panasonic for 0805 X7R 25 V.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 910 / 900 },
      { voltage: 2, ratio: 920 / 900 },
      { voltage: 3, ratio: 925 / 900 },
      { voltage: 4, ratio: 920 / 900 },
      { voltage: 5, ratio: 905 / 900 },
      { voltage: 6, ratio: 890 / 900 },
      { voltage: 7, ratio: 875 / 900 },
      { voltage: 8, ratio: 855 / 900 },
      { voltage: 9, ratio: 835 / 900 },
      { voltage: 10, ratio: 810 / 900 },
    ],
  },

  {
    id: 'x5r-0805-25V',
    dielectric: 'X5R',
    package: '0805/2012',
    voltageRating: 25,
    vendor: 'AVX',
    notes: '1 µF rated, 10 kHz / 50 mV test signal. AVX worse than Panasonic at 25 V.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 940 / 950 },
      { voltage: 2, ratio: 935 / 950 },
      { voltage: 3, ratio: 930 / 950 },
      { voltage: 4, ratio: 920 / 950 },
      { voltage: 5, ratio: 905 / 950 },
      { voltage: 6, ratio: 885 / 950 },
      { voltage: 7, ratio: 865 / 950 },
      { voltage: 8, ratio: 840 / 950 },
      { voltage: 9, ratio: 815 / 950 },
      { voltage: 10, ratio: 795 / 950 },
    ],
  },

  {
    id: 'x5r-0603-10V',
    dielectric: 'X5R',
    package: '0603/1608',
    voltageRating: 10,
    vendor: 'AVX',
    notes: '1 µF rated, 10 kHz / 50 mV test signal. Severe drop — worst-case for 0603 X5R.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 780 / 795 },
      { voltage: 2, ratio: 750 / 795 },
      { voltage: 3, ratio: 705 / 795 },
      { voltage: 4, ratio: 655 / 795 },
      { voltage: 5, ratio: 595 / 795 },
      { voltage: 6, ratio: 540 / 795 },
      { voltage: 7, ratio: 485 / 795 },
      { voltage: 8, ratio: 435 / 795 },
      { voltage: 9, ratio: 390 / 795 },
      { voltage: 10, ratio: 355 / 795 },
    ],
  },

  // ── 100 nF measurements ─────────────────────────────────────────────

  {
    id: 'x7r-0805-16V',
    dielectric: 'X7R',
    package: '0805/2012',
    voltageRating: 16,
    vendor: 'Murata',
    notes: '100 nF rated. Murata 0805 X7R 16 V is the best performer; AVX 0603 X7R 16 V is worse.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 85.5 / 85.5 },
      { voltage: 2, ratio: 85.8 / 85.5 },
      { voltage: 3, ratio: 86.0 / 85.5 },
      { voltage: 4, ratio: 86.0 / 85.5 },
      { voltage: 5, ratio: 86.0 / 85.5 },
      { voltage: 6, ratio: 86.0 / 85.5 },
      { voltage: 7, ratio: 86.0 / 85.5 },
      { voltage: 8, ratio: 86.0 / 85.5 },
      { voltage: 9, ratio: 86.0 / 85.5 },
      { voltage: 10, ratio: 85.5 / 85.5 },
    ],
  },

  {
    id: 'x7r-0603-16V',
    dielectric: 'X7R',
    package: '0603/1608',
    voltageRating: 16,
    vendor: 'AVX',
    notes: '100 nF rated. AVX worse than Murata for 0603 X7R 16 V.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 84.0 / 83.5 },
      { voltage: 2, ratio: 84.2 / 83.5 },
      { voltage: 3, ratio: 84.3 / 83.5 },
      { voltage: 4, ratio: 84.2 / 83.5 },
      { voltage: 5, ratio: 84.0 / 83.5 },
      { voltage: 6, ratio: 83.5 / 83.5 },
      { voltage: 7, ratio: 83.0 / 83.5 },
      { voltage: 8, ratio: 82.5 / 83.5 },
      { voltage: 9, ratio: 81.5 / 83.5 },
      { voltage: 10, ratio: 80.0 / 83.5 },
    ],
  },

  {
    id: 'x7r-0603-10V',
    dielectric: 'X7R',
    package: '0603/1608',
    voltageRating: 10,
    vendor: 'AVX',
    notes: '100 nF rated. 10 V rating is worse-case for 0603 X7R.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 90.5 / 89.0 },
      { voltage: 2, ratio: 91.0 / 89.0 },
      { voltage: 3, ratio: 91.0 / 89.0 },
      { voltage: 4, ratio: 89.0 / 89.0 },
      { voltage: 5, ratio: 86.5 / 89.0 },
      { voltage: 6, ratio: 84.5 / 89.0 },
      { voltage: 7, ratio: 83.0 / 89.0 },
      { voltage: 8, ratio: 81.5 / 89.0 },
      { voltage: 9, ratio: 80.0 / 89.0 },
      { voltage: 10, ratio: 79.5 / 89.0 },
    ],
  },

  {
    id: 'x5r-0603-25V',
    dielectric: 'X5R',
    package: '0603/1608',
    voltageRating: 25,
    vendor: 'Taiyo-Yuden',
    notes: '100 nF rated. Only Taiyo-Yuden data available for 0603 X5R 25 V.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 91.0 / 88.5 },
      { voltage: 2, ratio: 91.5 / 88.5 },
      { voltage: 3, ratio: 91.5 / 88.5 },
      { voltage: 4, ratio: 91.0 / 88.5 },
      { voltage: 5, ratio: 90.0 / 88.5 },
      { voltage: 6, ratio: 89.0 / 88.5 },
      { voltage: 7, ratio: 88.0 / 88.5 },
      { voltage: 8, ratio: 87.0 / 88.5 },
      { voltage: 9, ratio: 85.5 / 88.5 },
      { voltage: 10, ratio: 84.5 / 88.5 },
    ],
  },

  {
    id: 'x7r-0402-25V',
    dielectric: 'X7R',
    package: '0402/1005',
    voltageRating: 25,
    vendor: 'AVX',
    notes: '100 nF rated. AVX 0402 X7R 25 V — severe drop for small package.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 88.0 / 87.5 },
      { voltage: 2, ratio: 87.5 / 87.5 },
      { voltage: 3, ratio: 86.5 / 87.5 },
      { voltage: 4, ratio: 84.0 / 87.5 },
      { voltage: 5, ratio: 81.5 / 87.5 },
      { voltage: 6, ratio: 78.5 / 87.5 },
      { voltage: 7, ratio: 75.5 / 87.5 },
      { voltage: 8, ratio: 72.5 / 87.5 },
      { voltage: 9, ratio: 69.0 / 87.5 },
      { voltage: 10, ratio: 65.5 / 87.5 },
    ],
  },

  {
    id: 'x5r-0402-16V',
    dielectric: 'X5R',
    package: '0402/1005',
    voltageRating: 16,
    vendor: 'AVX',
    notes: '100 nF rated. AVX 0402 X5R 16 V — severe drop.',
    data: [
      { voltage: 0, ratio: 1.0 },
      { voltage: 1, ratio: 90.5 / 89.0 },
      { voltage: 2, ratio: 90.5 / 89.0 },
      { voltage: 3, ratio: 89.0 / 89.0 },
      { voltage: 4, ratio: 87.5 / 89.0 },
      { voltage: 5, ratio: 85.5 / 89.0 },
      { voltage: 6, ratio: 82.5 / 89.0 },
      { voltage: 7, ratio: 79.0 / 89.0 },
      { voltage: 8, ratio: 75.5 / 89.0 },
      { voltage: 9, ratio: 71.5 / 89.0 },
      { voltage: 10, ratio: 68.0 / 89.0 },
    ],
  },


  {
    id: 'x5r-1206-10V',
    dielectric: 'X5R',
    package: '1206/3216',
    voltageRating: 10,
    vendor: 'Unknown',
    notes: '~10 µF rated 1206 X5R 10 V. Bias peaking at ~1 V, drops to ~38% at 10 V.',
    data: [
      { voltage: 0, ratio: 10.4 / 10.5 },
      { voltage: 1, ratio: 10.5 / 10.5 },
      { voltage: 2, ratio: 10.0 / 10.5 },
      { voltage: 3, ratio: 9.0 / 10.5 },
      { voltage: 4, ratio: 8.0 / 10.5 },
      { voltage: 5, ratio: 7.0 / 10.5 },
      { voltage: 6, ratio: 6.2 / 10.5 },
      { voltage: 7, ratio: 5.8 / 10.5 },
      { voltage: 8, ratio: 5.2 / 10.5 },
      { voltage: 9, ratio: 4.5 / 10.5 },
      { voltage: 10, ratio: 4.0 / 10.5 },
    ],
  },
] as const;
