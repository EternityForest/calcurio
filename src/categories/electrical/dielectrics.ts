import type { TableDefinition } from '../../framework/types.js';

/**
 * Relative permittivity (dielectric constant) of common insulating materials.
 * Values are typical figures at room temperature and low frequency; a plastic
 * or glass can vary by a few percent with grade, moisture, and frequency, and
 * high-k ceramics are strongly voltage dependent, so this table stays with the
 * stable materials a parallel-plate capacitor is usually built from.
 */
export const dielectricsTable: TableDefinition = {
  id: 'dielectrics',
  title: 'Dielectrics',
  description:
    'Relative permittivity of air and common plastics, glasses, and ' +
    'insulating materials. Values are typical room-temperature figures at ' +
    'low frequency; actual parts vary by grade, moisture, and frequency.',
  keyColumn: 'id',
  labelColumn: 'label',
  columns: [
    { key: 'id', label: 'Dielectric ID' },
    { key: 'label', label: 'Material' },
    { key: 'family', label: 'Family' },
    {
      key: 'relativePermittivity',
      label: 'Relative permittivity',
      unit: '1',
      description: 'Dielectric constant εr (relative permittivity).',
    },
  ],
  rows: [
    {
      id: 'vacuum',
      label: 'Vacuum',
      family: 'Vacuum',
      relativePermittivity: 1,
    },
    { id: 'air', label: 'Air', family: 'Gas', relativePermittivity: 1.00059 },
    {
      id: 'nitrogen',
      label: 'Nitrogen',
      family: 'Gas',
      relativePermittivity: 1.00058,
    },
    {
      id: 'transformer-oil',
      label: 'Transformer oil',
      family: 'Liquid',
      relativePermittivity: 2.2,
    },
    {
      id: 'ptfe',
      label: 'PTFE (Teflon)',
      family: 'Plastic',
      relativePermittivity: 2.1,
    },
    {
      id: 'polyethylene',
      label: 'Polyethylene (PE)',
      family: 'Plastic',
      relativePermittivity: 2.25,
    },
    {
      id: 'polypropylene',
      label: 'Polypropylene (PP)',
      family: 'Plastic',
      relativePermittivity: 2.2,
    },
    {
      id: 'polystyrene',
      label: 'Polystyrene (PS)',
      family: 'Plastic',
      relativePermittivity: 2.55,
    },
    {
      id: 'pvc',
      label: 'PVC (rigid)',
      family: 'Plastic',
      relativePermittivity: 3,
    },
    {
      id: 'polycarbonate',
      label: 'Polycarbonate (PC)',
      family: 'Plastic',
      relativePermittivity: 2.9,
    },
    { id: 'abs', label: 'ABS', family: 'Plastic', relativePermittivity: 2.9 },
    {
      id: 'acrylic',
      label: 'Acrylic (PMMA)',
      family: 'Plastic',
      relativePermittivity: 3.3,
    },
    {
      id: 'nylon',
      label: 'Nylon (polyamide)',
      family: 'Plastic',
      relativePermittivity: 3.5,
    },
    {
      id: 'pet',
      label: 'PET (polyester)',
      family: 'Plastic',
      relativePermittivity: 3.3,
    },
    {
      id: 'polyimide',
      label: 'Polyimide (Kapton)',
      family: 'Plastic',
      relativePermittivity: 3.4,
    },
    {
      id: 'silicone',
      label: 'Silicone rubber',
      family: 'Elastomer',
      relativePermittivity: 2.7,
    },
    {
      id: 'fr4',
      label: 'FR4 (epoxy/glass)',
      family: 'Composite',
      relativePermittivity: 4.4,
    },
    { id: 'mica', label: 'Mica', family: 'Mineral', relativePermittivity: 5.4 },
    {
      id: 'soda-lime-glass',
      label: 'Soda-lime glass',
      family: 'Mineral',
      relativePermittivity: 6,
    },
  ],
};
