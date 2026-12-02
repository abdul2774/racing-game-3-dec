// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, cut into TRACK_SAMPLES
// evenly spaced samples, each with a position and a tangent angle. Sample 0 is the start/finish
// line on the main straight, and the lap runs forward through rising sample numbers.
// nearest(x, y, hint) finds the closest sample, searching near the hint first so a car is never
// snapped across the track when two straights run close together.
import { TRACK_HALF, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = TRACK_POINTS;
  const n = points.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const steps = Math.max(4, Math.round(TRACK_SAMPLES / n));
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Resample by arc length so every sample is the same distance apart: lap progress then
  // measures real distance, not control-point density.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const step = total / TRACK_SAMPLES;
  const samples = [];
  let j = 0;
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const target = i * step;
    while (j < raw.length - 1 && cum[j + 1] < target) j += 1;
    const a = raw[j];
    const b = raw[(j + 1) % raw.length];
    const seg = cum[j + 1] - cum[j] || 1;
    const f = Math.min(1, Math.max(0, (target - cum[j]) / seg));
    const x = a[0] + (b[0] - a[0]) * f;
    const y = a[1] + (b[1] - a[1]) * f;
    const nx = raw[(j + 2) % raw.length];
    const px = raw[(j - 1 + raw.length) % raw.length];
    samples.push({ x, y, angle: Math.atan2(nx[1] - px[1], nx[0] - px[0]) });
  }
  return { samples, length: total };
}

const built = buildSamples();

// Rotate the samples so sample 0 sits on the start/finish line: the point nearest (300, 590),
// the first control point, on the main straight.
let startIndex = 0;
let startBest = Infinity;
for (let i = 0; i < built.samples.length; i += 1) {
  const d = Math.hypot(built.samples[i].x - 300, built.samples[i].y - 590);
  if (d < startBest) { startBest = d; startIndex = i; }
}
const SAMPLES = built.samples.slice(startIndex).concat(built.samples.slice(0, startIndex));
export const TRACK_LENGTH = built.length;
export const SAMPLE_COUNT = SAMPLES.length;

export function sampleAt(index) {
  return SAMPLES[((index % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
}

/** Signed distance from (x, y) to the centreline: negative is inside the asphalt. */
export function trackOffset(x, y, hint) {
  const near = nearest(x, y, hint);
  const s = SAMPLES[near];
  const dx = x - s.x;
  const dy = y - s.y;
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return { index: near, lateral: dx * nx + dy * ny, along: dx * Math.cos(s.angle) + dy * Math.sin(s.angle) };
}

/** Index of the closest sample, searching a window around `hint` before falling back to all. */
export function nearest(x, y, hint) {
  const window = 40;
  let best = -1;
  let bestD = Infinity;
  const scan = (from, to) => {
    for (let k = from; k < to; k += 1) {
      const i = ((k % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
      const s = SAMPLES[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
  };
  if (hint !== undefined && hint !== null) scan(hint - window, hint + window);
  if (best < 0 || bestD > TRACK_HALF * TRACK_HALF * 4) {
    best = -1;
    bestD = Infinity;
    scan(0, SAMPLE_COUNT);
  }
  return best;
}

/** Curvature ahead of `index`, as the angle change over the next samples: big = brake early. */
export function curvatureAhead(index, look) {
  const a = sampleAt(index).angle;
  const b = sampleAt(index + look).angle;
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
