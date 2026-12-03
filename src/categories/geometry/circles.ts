import { missing } from '../../framework/missing.js';
import type { CalcState, CalculatorDefinition } from '../../framework/types.js';

const PI = Math.PI;

function numberOrNull(state: Readonly<CalcState>, name: string): number | null {
  const value = state[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Every circle measurement is another way to describe the same circle, so the
 * four form one equivalent group: entering any one value fills the rest.
 * Conversions route through the radius, the simplest shared form.
 */
const toRadius = {
  diameter: (value: number) => value / 2,
  circumference: (value: number) => value / (2 * PI),
  area: (value: number) => Math.sqrt(value / PI),
};

const fromRadius = {
  diameter: (value: number) => 2 * value,
  circumference: (value: number) => 2 * PI * value,
  area: (value: number) => PI * value * value,
};

type RadiusForm = keyof typeof toRadius;

/** Converts between two non-radius forms by routing through the radius. */
function between(source: RadiusForm, target: RadiusForm) {
  return (value: number) => fromRadius[target](toRadius[source](value));
}

/**
 * Circle geometry. Enter a radius, diameter, area, or circumference and the
 * rest fill in from it.
 */
export const circles: CalculatorDefinition = {
  id: 'circles',
  title: 'Circles',
  description:
    'Relate the radius, diameter, area, and circumference of a circle. ' +
    'Enter any one value and the others fill in.',
  variables: [
    {
      name: 'radius',
      label: 'Radius',
      unit: 'm',
      defaultDisplayUnit: 'm',
      description: 'Distance from the centre to the edge.',
      validate: (state) => {
        const radius = numberOrNull(state, 'radius');
        return radius !== null && radius < 0
          ? 'Radius cannot be negative.'
          : undefined;
      },
      equivalent: {
        diameter: fromRadius.diameter,
        circumference: fromRadius.circumference,
        area: fromRadius.area,
      },
      computable: (state) => {
        const area = numberOrNull(state, 'area');
        if (area === null || area < 0) {
          return missing(['area']);
        }
        return Math.sqrt(area / PI);
      },
    },
    {
      name: 'diameter',
      label: 'Diameter',
      unit: 'm',
      defaultDisplayUnit: 'm',
      description: 'Distance across the circle through its centre.',
      validate: (state) => {
        const diameter = numberOrNull(state, 'diameter');
        return diameter !== null && diameter < 0
          ? 'Diameter cannot be negative.'
          : undefined;
      },
      equivalent: {
        radius: toRadius.diameter,
        circumference: between('diameter', 'circumference'),
        area: between('diameter', 'area'),
      },
    },
    {
      name: 'area',
      label: 'Area',
      unit: 'm^2',
      defaultDisplayUnit: 'm^2',
      description: 'Enclosed area.',
      validate: (state) => {
        const area = numberOrNull(state, 'area');
        return area !== null && area < 0
          ? 'Area cannot be negative.'
          : undefined;
      },
      equivalent: {
        radius: toRadius.area,
        diameter: between('area', 'diameter'),
        circumference: between('area', 'circumference'),
      },
      computable: (state) => {
        const radius = numberOrNull(state, 'radius');
        if (radius === null || radius < 0) {
          return missing(['radius']);
        }
        return PI * radius * radius;
      },
    },
    {
      name: 'circumference',
      label: 'Circumference',
      unit: 'm',
      defaultDisplayUnit: 'm',
      description: 'Distance around the circle.',
      validate: (state) => {
        const circumference = numberOrNull(state, 'circumference');
        return circumference !== null && circumference < 0
          ? 'Circumference cannot be negative.'
          : undefined;
      },
      equivalent: {
        radius: toRadius.circumference,
        diameter: between('circumference', 'diameter'),
        area: between('circumference', 'area'),
      },
    },
  ],
  testCases: [
    {
      radius: 2,
      diameter: 4,
      area: PI * 4,
      circumference: 4 * PI,
    },
  ],
};