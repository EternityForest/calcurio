/** Greatest common divisor of two integers, by the Euclidean algorithm. */
export function gcdOf(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const remainder = x % y;
    x = y;
    y = remainder;
  }
  return x;
}

/** Least common multiple of two integers; zero when either is zero. */
export function lcmOf(a: number, b: number): number {
  if (a === 0 || b === 0) {
    return 0;
  }
  return (Math.abs(a) / gcdOf(a, b)) * Math.abs(b);
}

/** All positive divisors of a positive integer, in ascending order. */
export function divisorsOf(value: number): readonly number[] {
  const small: number[] = [];
  const large: number[] = [];
  for (let i = 1; i * i <= value; i += 1) {
    if (value % i === 0) {
      small.push(i);
      if (i !== value / i) {
        large.push(value / i);
      }
    }
  }
  large.reverse();
  return [...small, ...large];
}
