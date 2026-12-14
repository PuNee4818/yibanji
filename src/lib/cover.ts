// Build the engraving once. The nine broader bands approximate the same ink
// coverage for the defocused planes without duplicating all 54 fine paths.
const upper = [
  -710, 365, -498, 573, -340, 586, -32, 562, 215, 542, 241, 48, 491, 48, 692, 48, 640, 420, 968,
  371,
];
const lower = [
  -710, 501, -498, 621, -340, 588, -32, 642, 396, 717, 494, 375, 431, 216, 372, 61, 700, 99, 940,
  695,
];

export const lineWidth = 0.66;

// Sample the same two cubic outlines as the static print. Every intermediate
// curve is a linear interpolation between corresponding points on these edges.
export function section(t: number) {
  const segment = Math.min(2, Math.floor(t));
  const u = t - segment;
  const v = 1 - u;
  const cubic = (points: number[], axis: number) => {
    const i = segment * 6 + axis;
    return (
      v ** 3 * points[i]! +
      3 * v * v * u * points[i + 2]! +
      3 * v * u * u * points[i + 4]! +
      u ** 3 * points[i + 6]!
    );
  };
  return [cubic(upper, 0), cubic(upper, 1), cubic(lower, 0), cubic(lower, 1)];
}

function edge(t: number) {
  return upper.map((v, i) => Math.round((v + (lower[i]! - v) * t) * 100) / 100);
}

export function band(start: number, end: number) {
  const a = edge(start);
  const b = edge(end);
  const reverse = [16, 14, 12, 10, 8, 6, 4, 2, 0].map((i) => b[i] + ' ' + b[i + 1]);
  return (
    'M' +
    a[0] +
    ' ' +
    a[1] +
    'C' +
    a.slice(2).join(' ') +
    'L' +
    b[18] +
    ' ' +
    b[19] +
    'C' +
    reverse.join(' ') +
    'Z'
  );
}
