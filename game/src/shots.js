// Deterministic screenshot scenes (?shot=cover|race|drift|finish&seed=N).
// Each scene stages a real race state — same physics objects, same renderer
// — so the cover shows the grid and title, and the others show mid-race
// packs, a charged drift and the finish, HUD and all.

import { SAMPLE_COUNT, trackPoint } from './track.js';
import { computePositions, updateTrackPosition } from './kart.js';
import { spawnParticle } from './render.js';
import { makeRng } from './random.js';

function placeKart(kart, index, lateral, speed, lap, yawOffset = 0) {
  const spot = trackPoint(index, lateral);
  kart.x = spot.x;
  kart.y = spot.y;
  kart.angle = spot.angle + yawOffset;
  kart.vx = Math.cos(spot.angle) * speed;
  kart.vy = Math.sin(spot.angle) * speed;
  kart.trackIndex = ((Math.round(index) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  kart.progress = index + (lap - 1) * SAMPLE_COUNT;
  kart.lap = lap;
  kart.lapStartTime = 0;
  kart.finished = false;
  kart.finishTime = Infinity;
  kart.spinTimer = 0;
  kart.boostTimer = 0;
  kart.shieldTimer = 0;
  kart.cometTimer = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.item = null;
  kart.itemRoulette = 0;
  updateTrackPosition(kart, 0);
  kart.progress = index + (lap - 1) * SAMPLE_COUNT;
}

function burst(race, x, y, colours, count, speed, size, shape = 'circle') {
  const rng = makeRng(987654);
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const velocity = speed * (0.35 + rng() * 0.85);
    spawnParticle(race, {
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 26,
      life: 0.7 + rng() * 0.9,
      maxLife: 1.4,
      size: size * (0.6 + rng() * 0.9),
      colour: colours[i % colours.length],
      shape,
      rotation: rng() * Math.PI,
      spin: (rng() - 0.5) * 9,
      gravity: shape === 'rect' ? 190 : 0,
      drag: 0.55,
    });
  }
}

function exhaustTrail(race, kart, colour = 'rgba(255,170,80,0.9)') {
  for (let i = 1; i <= 7; i++) {
    spawnParticle(race, {
      x: kart.x - Math.cos(kart.angle) * (30 + i * 17),
      y: kart.y - Math.sin(kart.angle) * (30 + i * 17) + (i % 2 ? 8 : -8),
      vx: -kart.vx * 0.12,
      vy: -kart.vy * 0.12,
      life: 0.55,
      maxLife: 0.55,
      size: 9 - i * 0.7,
      colour,
      shape: 'smoke',
      alpha: 0.55,
      drag: 0.5,
    });
  }
}

export function arrangeShot(race, shot) {
  const byName = Object.fromEntries(race.karts.map((kart) => [kart.name, kart]));
  race.particles = [];
  race.items.orbs = [];

  if (shot === 'cover') {
    race.state = 'title';
    race.clock = 0;
    const gridOrder = ['MIRA', 'OTTO', 'JUNIPER', 'BASIL', 'YOU', 'PEPPER', 'WREN', 'SOL'];
    gridOrder.forEach((name, slot) => {
      const row = Math.floor(slot / 2);
      const column = slot % 2 === 0 ? -42 : 42;
      placeKart(byName[name], -14 - row * 17, column, 0, 1);
    });
    byName.YOU.item = 'turbo';
    race.banner = null;
  }

  if (shot === 'race') {
    race.state = 'race';
    race.clock = 84.6;
    const base = SAMPLE_COUNT * 0.155;
    placeKart(byName.MIRA, base + 34, -30, 430, 2);
    placeKart(byName.OTTO, base + 18, 38, 442, 2);
    placeKart(byName.YOU, base, -6, 458, 2);
    placeKart(byName.PEPPER, base - 15, 44, 436, 2);
    placeKart(byName.JUNIPER, base - 27, -48, 424, 2);
    placeKart(byName.BASIL, base - 44, 12, 418, 2);
    placeKart(byName.WREN, base - 62, -34, 405, 2);
    placeKart(byName.SOL, base - 80, 40, 398, 2);
    byName.YOU.item = 'orb';
    byName.YOU.bestLap = 41.8;
    byName.MIRA.shieldTimer = 6;
    byName.PEPPER.boostTimer = 0.8;
    exhaustTrail(race, byName.PEPPER);
    exhaustTrail(race, byName.YOU, 'rgba(255,220,150,0.9)');
    race.banner = { text: 'LAP 2/3 — ITEM BOXES AHEAD!', colour: '#ffd93d', until: 1e9, duration: 1e9 };
  }

  if (shot === 'drift') {
    race.state = 'race';
    race.clock = 131.2;
    const base = SAMPLE_COUNT * 0.722;
    placeKart(byName.MIRA, base + 26, 30, 392, 3);
    placeKart(byName.YOU, base + 6, -18, 438, 3, -0.52);
    placeKart(byName.JUNIPER, base - 12, 46, 421, 3);
    placeKart(byName.PEPPER, base - 26, -44, 414, 3);
    placeKart(byName.OTTO, base - 42, 8, 402, 3);
    placeKart(byName.BASIL, base - 60, -30, 394, 3);
    placeKart(byName.WREN, base - 78, 36, 384, 3);
    placeKart(byName.SOL, base - 96, -8, 376, 3);
    const player = byName.YOU;
    player.drifting = true;
    player.driftDirection = -1;
    player.driftCharge = 1.3;
    player.steerVisual = -1;
    player.item = 'shield';
    player.bestLap = 40.9;
    byName.JUNIPER.cometTimer = 4;
    byName.JUNIPER.boostTimer = 4;
    // Drift smoke and gold sparks streaming off the rear wheels.
    const rng = makeRng(424242);
    for (let i = 0; i < 34; i++) {
      const back = 18 + rng() * 130;
      spawnParticle(race, {
        x: player.x - Math.cos(player.angle - 0.5) * back + (rng() - 0.5) * 34,
        y: player.y - Math.sin(player.angle - 0.5) * back + (rng() - 0.5) * 34,
        vx: (rng() - 0.5) * 60,
        vy: (rng() - 0.5) * 60 - 18,
        life: 0.8,
        maxLife: 0.8,
        size: i % 3 === 0 ? 4.5 : 11,
        colour: i % 3 === 0 ? '#ffd93d' : 'rgba(240,244,248,0.85)',
        shape: i % 3 === 0 ? 'circle' : 'smoke',
        alpha: 0.8,
        drag: 0.5,
      });
    }
    exhaustTrail(race, byName.JUNIPER, 'rgba(255,217,61,0.9)');
    // An ember orb already hunting the leader.
    const mira = byName.MIRA;
    race.items.orbs.push({
      x: mira.x - Math.cos(mira.angle) * 150,
      y: mira.y - Math.sin(mira.angle) * 150,
      angle: mira.angle,
      owner: 0,
      ownerProgress: player.progress,
      life: 4,
      trail: Array.from({ length: 12 }, (_, i) => ({
        x: mira.x - Math.cos(mira.angle) * (150 + (12 - i) * 16),
        y: mira.y - Math.sin(mira.angle) * (150 + (12 - i) * 16),
      })),
    });
    race.banner = { text: 'FINAL LAP — DRIFT BOOST READY!', colour: '#ffd93d', until: 1e9, duration: 1e9 };
  }

  if (shot === 'finish') {
    race.state = 'finish';
    race.clock = 128.4;
    // Lap 4 in placeKart terms = progress past the 3-lap finish distance,
    // so gaps to the winner read as fractions of a second, not a lap.
    placeKart(byName.YOU, 26, -8, 452, 4);
    placeKart(byName.MIRA, -6, 36, 438, 4);
    placeKart(byName.PEPPER, -24, -42, 429, 4);
    placeKart(byName.OTTO, -44, 14, 416, 4);
    placeKart(byName.JUNIPER, -63, -28, 407, 4);
    placeKart(byName.BASIL, -82, 42, 398, 4);
    placeKart(byName.WREN, -101, -14, 390, 4);
    placeKart(byName.SOL, -120, 30, 381, 4);
    for (const kart of race.karts) kart.lap = 3;
    const player = byName.YOU;
    player.progress = SAMPLE_COUNT * 3 + 26;
    player.finished = true;
    player.finishTime = 128.4;
    player.bestLap = 40.9;
    player.item = 'comet';
    player.boostTimer = 1.2;
    byName.MIRA.shieldTimer = 5;
    exhaustTrail(race, player);
    const line = trackPoint(4, 0);
    burst(race, line.x, line.y - 40, ['#ffd93d', '#ef476f', '#57c7e3', '#9bc53d', '#ff8c42'], 90, 260, 11, 'rect');
    burst(race, player.x, player.y - 30, ['#ffd93d', '#ffffff', '#ff8c42'], 36, 190, 8, 'rect');
    race.banner = { text: '🏁 YOU CROSS FIRST!', colour: '#7be495', until: 1e9, duration: 1e9 };
  }

  race.standings = computePositions(race.karts);
  return race;
}
