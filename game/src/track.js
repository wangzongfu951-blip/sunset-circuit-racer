// The Sunset Circuit layout: a closed Catmull-Rom loop through hand-placed
// control points, sampled into a centreline with tangents, normals,
// curvature and arc lengths. Everything else (physics, rivals, minimap,
// progress) reads the track through this module.

import { TRACK, WORLD } from './config.js';

// Control points run counter-clockwise from the start straight at the
// bottom: a long main straight, a fast right sweeper, an S-bend across
// the top, a tight hairpin on the left and a kink back onto the straight.
const CONTROL = [
  [420, 1620], [1050, 1680], [1750, 1640], [2180, 1400], [2240, 1000],
  [1850, 830], [1960, 470], [1560, 300], [1080, 390], [700, 260],
  [420, 520], [640, 880], [430, 1220],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const n = TRACK.samples;
  const pts = [];
  const perSegment = Math.floor(n / CONTROL.length);
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < perSegment; j++) pts.push(catmull(p0, p1, p2, p3, j / perSegment));
  }
  while (pts.length < n) pts.push(pts[pts.length - 1].slice());
  pts.length = n;

  const samples = [];
  let length = 0;
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % n];
    const dx = nx - x;
    const dy = ny - y;
    const seg = Math.hypot(dx, dy) || 1;
    samples.push({
      x, y,
      tx: dx / seg, ty: dy / seg,       // tangent (direction of travel)
      nx: -dy / seg, ny: dx / seg,      // left normal
      s: length,
      seg,
      curve: 0,
    });
    length += seg;
  }
  // Curvature: heading change over a short window, smoothed.
  for (let i = 0; i < n; i++) {
    const a = samples[(i - 6 + n) % n];
    const b = samples[(i + 6) % n];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    samples[i].curve = Math.atan2(cross, dot);
  }

  return { samples, length, width: WORLD.width, height: WORLD.height };
}

/** Point (and frame) at arc length s, wrapped around the lap. */
export function pointAt(track, s) {
  const total = track.length;
  let wrapped = s % total;
  if (wrapped < 0) wrapped += total;
  const samples = track.samples;
  // Binary search for the segment holding wrapped.
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const f = a.seg > 0 ? (wrapped - a.s) / a.seg : 0;
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    curve: a.curve,
    index: lo,
  };
}

/**
 * Nearest centreline sample to (x, y), searching a window around `hint`
 * (the car's last index). Returns the sample index, the signed lateral
 * offset (positive = left of travel) and the distance.
 */
export function nearest(track, x, y, hint) {
  const samples = track.samples;
  const n = samples.length;
  let best = hint % n;
  let bestDist = Infinity;
  const WINDOW = 60;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    const i = (hint + k + n) % n;
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  const sm = samples[best];
  const lateral = (x - sm.x) * sm.nx + (y - sm.y) * sm.ny;
  const along = (x - sm.x) * sm.tx + (y - sm.y) * sm.ty;
  return { index: best, lateral, dist: Math.sqrt(bestDist), s: sm.s + along };
}

/** Shortest signed distance between two arc lengths on the lap. */
export function sDelta(track, from, to) {
  let d = (to - from) % track.length;
  if (d > track.length / 2) d -= track.length;
  if (d < -track.length / 2) d += track.length;
  return d;
}
