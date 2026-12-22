// The Lantern Bay circuit: a closed Catmull-Rom spline sampled into a
// centreline. Everything spatial — progress, laps, off-track, AI steering,
// the minimap — is answered from these samples, so a kart can never cut a
// corner and gain progress it did not drive.

import { TRACK_HALF_WIDTH, WORLD_W, WORLD_H } from './config.js';
import { makeRng, rngRange } from './random.js';

// Control points, clockwise from the start straight along the south shore.
// The loop mixes a fast harbour sweep, a lighthouse hairpin (top left),
// an S-bend through the pine hollow and a long home straight.
const CONTROL_POINTS = [
  [520, 1480], [1120, 1480], [1680, 1400], [2060, 1160],
  [2180, 820], [1980, 500], [1580, 590], [1280, 400],
  [880, 450], [610, 260], [360, 470], [310, 880],
  [430, 1180],
];

export const SAMPLE_COUNT = 900;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildCentreline() {
  const points = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = (i / SAMPLE_COUNT) * n;
    const seg = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const p = catmullRom(
      CONTROL_POINTS[(seg - 1 + n) % n],
      CONTROL_POINTS[seg],
      CONTROL_POINTS[(seg + 1) % n],
      CONTROL_POINTS[(seg + 2) % n],
      t,
    );
    points.push({ x: p[0], y: p[1], tx: 1, ty: 0, nx: 0, ny: 1, curvature: 0 });
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = points[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = points[(i + 1) % SAMPLE_COUNT];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    points[i].tx = dx / len;
    points[i].ty = dy / len;
    points[i].nx = -points[i].ty;
    points[i].ny = points[i].tx;
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = points[(i - 14 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const b = points[(i + 14) % SAMPLE_COUNT];
    const dot = Math.max(-1, Math.min(1, a.tx * b.tx + a.ty * b.ty));
    points[i].curvature = Math.acos(dot); // radians of direction change nearby
  }
  return points;
}

export const CENTRELINE = buildCentreline();
export const START_INDEX = 0;

// A point on the track: `index` may be fractional and wraps; `lateral` is
// signed distance from the centreline (positive = left of travel).
export function trackPoint(index, lateral = 0) {
  const wrapped = ((index % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  const i0 = Math.floor(wrapped);
  const i1 = (i0 + 1) % SAMPLE_COUNT;
  const frac = wrapped - i0;
  const a = CENTRELINE[i0];
  const b = CENTRELINE[i1];
  const x = a.x + (b.x - a.x) * frac;
  const y = a.y + (b.y - a.y) * frac;
  const nx = a.nx + (b.nx - a.nx) * frac;
  const ny = a.ny + (b.ny - a.ny) * frac;
  const tx = a.tx + (b.tx - a.tx) * frac;
  const ty = a.ty + (b.ty - a.ty) * frac;
  return {
    x: x + nx * lateral,
    y: y + ny * lateral,
    angle: Math.atan2(ty, tx),
    nx, ny, tx, ty,
    curvature: a.curvature,
  };
}

// Nearest centreline sample to (x, y), searching a window around the kart's
// last known index so progress stays continuous and shortcuts across the
// infield cannot teleport a kart forward.
export function nearestOnTrack(x, y, hintIndex) {
  let best = hintIndex;
  let bestDist2 = Infinity;
  for (let offset = -70; offset <= 90; offset++) {
    const idx = ((hintIndex + offset) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
    const p = CENTRELINE[idx];
    const d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d2 < bestDist2) {
      bestDist2 = d2;
      best = idx;
    }
  }
  const p = CENTRELINE[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, distance: Math.sqrt(bestDist2), lateral };
}

export function isOnAsphalt(distanceFromCentre) {
  return distanceFromCentre <= TRACK_HALF_WIDTH;
}

// Signed smallest step between two sample indices, for progress deltas.
export function indexDelta(from, to) {
  let delta = to - from;
  if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
  if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
  return delta;
}

// Item box rows and boost pads are fixed to the circuit so players learn
// where they are; boxes respawn, pads are always live.
export function buildItemBoxRows() {
  const rows = [];
  const fractions = [0.055, 0.19, 0.33, 0.47, 0.60, 0.74, 0.87];
  for (const fraction of fractions) {
    const index = Math.floor(fraction * SAMPLE_COUNT);
    for (const lateral of [-58, 0, 58]) {
      const p = trackPoint(index, lateral);
      rows.push({ x: p.x, y: p.y, index, lateral, taken: 0, spin: fraction * 9 + lateral });
    }
  }
  return rows;
}

export function buildBoostPads() {
  const pads = [];
  const spots = [
    { fraction: 0.115, lateral: -34 }, { fraction: 0.115, lateral: 34 },
    { fraction: 0.405, lateral: 0 },
    { fraction: 0.665, lateral: -38 }, { fraction: 0.665, lateral: 38 },
    { fraction: 0.955, lateral: 0 },
  ];
  for (const spot of spots) {
    const index = Math.floor(spot.fraction * SAMPLE_COUNT);
    const p = trackPoint(index, spot.lateral);
    pads.push({ x: p.x, y: p.y, angle: p.angle, index, lateral: spot.lateral });
  }
  return pads;
}

// Pre-placed kelp slicks on two apexes: learn the line or slide.
export function buildStaticSlicks() {
  return [0.275, 0.815].map((fraction) => {
    const p = trackPoint(Math.floor(fraction * SAMPLE_COUNT), 26);
    return { x: p.x, y: p.y, radius: 34, life: Infinity, owner: -1, wobble: fraction * 20 };
  });
}

// Seeded scenery kept clear of the asphalt: pines, lanterns, rocks, tents
// and beach umbrellas. Rendered once into the world backdrop.
export function buildScenery(seed) {
  const rng = makeRng(seed ^ 0x5eed);
  const scenery = [];
  let guard = 0;
  while (scenery.length < 240 && guard < 4000) {
    guard++;
    const x = rngRange(rng, 60, WORLD_W - 60);
    const y = rngRange(rng, 60, WORLD_H - 60);
    let clear = true;
    for (let i = 0; i < SAMPLE_COUNT; i += 6) {
      const p = CENTRELINE[i];
      if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < 190 * 190) { clear = false; break; }
    }
    if (!clear) continue;
    const roll = rng();
    const kind = roll < 0.52 ? 'pine' : roll < 0.68 ? 'lantern' : roll < 0.8 ? 'rock' : roll < 0.9 ? 'tent' : 'umbrella';
    scenery.push({ kind, x, y, scale: rngRange(rng, 0.75, 1.45), hue: rng(), phase: rng() * Math.PI * 2 });
  }
  // Lanterns also line the home straight like a festival gate.
  for (let i = -4; i <= 10; i++) {
    for (const side of [-1, 1]) {
      const p = trackPoint(i * 9, side * (TRACK_HALF_WIDTH + 42));
      scenery.push({ kind: 'lantern', x: p.x, y: p.y, scale: 1.15, hue: (i + 10) / 16, phase: i });
    }
  }
  return scenery;
}
