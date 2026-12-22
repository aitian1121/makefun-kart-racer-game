// Kart state, arcade physics and rival AI. A kart carries a velocity
// vector separate from its heading: grip bleeds off the sideways part,
// drifting keeps it, and releasing a charged drift pays out a boost —
// that loop is the heart of the handling.

import { KART, TRACK_HALF_WIDTH } from './config.js';
import { SAMPLE_COUNT, indexDelta, nearestOnTrack, trackPoint } from './track.js';

export function createKart(rosterEntry, rosterIndex, gridSlot) {
  // Two staggered columns behind the start line, pole position ahead.
  const row = Math.floor(gridSlot / 2);
  const column = gridSlot % 2 === 0 ? -42 : 42;
  const index = -14 - row * 17;
  const spot = trackPoint(index, column);
  return {
    rosterIndex,
    name: rosterEntry.name,
    driver: rosterEntry.driver,
    body: rosterEntry.body,
    trim: rosterEntry.trim,
    helmet: rosterEntry.helmet,
    skill: rosterEntry.skill,
    aggression: rosterEntry.aggression,
    isPlayer: rosterIndex === 0,
    x: spot.x, y: spot.y,
    angle: spot.angle,
    vx: 0, vy: 0,
    steerVisual: 0,
    wheelSpin: 0,
    trackIndex: ((index % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT,
    lateral: column,
    distanceFromCentre: Math.abs(column),
    progress: index,          // total samples driven, grows past SAMPLE_COUNT per lap
    lap: 1,
    lapStartTime: 0,
    bestLap: Infinity,
    lastLap: Infinity,
    finished: false,
    finishTime: Infinity,
    position: gridSlot + 1,
    item: null,
    itemRoulette: 0,
    boostTimer: 0,
    shieldTimer: 0,
    cometTimer: 0,
    spinTimer: 0,
    spinAngle: 0,
    drifting: false,
    driftCharge: 0,
    driftDirection: 0,
    offTrack: false,
    aiLane: column * 0.7,
    aiLaneTarget: column * 0.7,
    aiLaneTimer: 2 + gridSlot,
    aiItemTimer: 3 + gridSlot * 1.7,
    bumpCooldown: 0,
  };
}

export function kartSpeed(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

export function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
}

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

// controls: { steer -1..1, throttle -1..1, drift bool }
export function stepKartPhysics(kart, controls, dt, events) {
  const spinning = kart.spinTimer > 0;
  if (spinning) {
    kart.spinTimer -= dt;
    kart.spinAngle += dt * 11;
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
  }

  const fwdX = Math.cos(kart.angle);
  const fwdY = Math.sin(kart.angle);
  let forward = kart.vx * fwdX + kart.vy * fwdY;
  let lateralVel = -kart.vx * fwdY + kart.vy * fwdX;

  const boosting = kart.boostTimer > 0 || kart.cometTimer > 0;
  if (kart.boostTimer > 0) kart.boostTimer -= dt;
  if (kart.shieldTimer > 0) kart.shieldTimer -= dt;
  if (kart.cometTimer > 0) kart.cometTimer -= dt;
  if (kart.bumpCooldown > 0) kart.bumpCooldown -= dt;

  // Steering only bites while rolling; drifting sharpens the turn.
  const speedRatio = Math.min(1, Math.abs(forward) / 190);
  const wantDrift = controls.drift && Math.abs(forward) > 215 && controls.steer !== 0 && !spinning;
  if (wantDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDirection = Math.sign(controls.steer);
    kart.driftCharge = 0;
  }
  if (kart.drifting) {
    if (!controls.drift || Math.abs(forward) < 130 || spinning) {
      // Release: a charged drift pays out in boost tiers.
      if (kart.driftCharge > 1.15) { kart.boostTimer = Math.max(kart.boostTimer, 1.15); events.push({ type: 'driftBoost', kart, level: 2 }); }
      else if (kart.driftCharge > 0.55) { kart.boostTimer = Math.max(kart.boostTimer, 0.7); events.push({ type: 'driftBoost', kart, level: 1 }); }
      kart.drifting = false;
      kart.driftCharge = 0;
    } else {
      kart.driftCharge += dt * (0.75 + Math.abs(controls.steer) * 0.45);
    }
  }

  if (!spinning) {
    const turn = KART.turnRate * (kart.drifting ? 1.38 : 1) * speedRatio;
    const direction = forward < -8 ? -1 : 1;
    kart.angle += controls.steer * turn * direction * dt;
    kart.steerVisual += (controls.steer - kart.steerVisual) * Math.min(1, dt * 12);
  }

  // Re-decompose velocity in the (possibly new) heading frame, apply grip.
  const nfX = Math.cos(kart.angle);
  const nfY = Math.sin(kart.angle);
  forward = kart.vx * nfX + kart.vy * nfY;
  lateralVel = -kart.vx * nfY + kart.vy * nfX;
  const grip = kart.drifting ? KART.driftGrip : KART.grip;
  lateralVel *= Math.exp(-grip * dt);

  const topSpeed = boosting ? KART.boostSpeed : (kart.offTrack ? KART.offTrackTop : KART.topSpeed);
  if (!spinning) {
    if (controls.throttle > 0) {
      const headroom = Math.max(0, 1 - forward / (topSpeed * 1.12));
      forward += KART.acceleration * controls.throttle * (0.35 + headroom) * dt;
      if (boosting && forward < KART.boostSpeed) forward += 520 * dt;
    } else if (controls.throttle < 0) {
      if (forward > 24) forward -= KART.brakePower * dt;
      else forward = Math.max(-KART.reverseSpeed, forward - 300 * dt);
    }
  }
  // Rolling drag, stronger off the asphalt.
  const drag = kart.offTrack ? KART.offTrackDrag : 0.32;
  forward *= Math.exp(-drag * dt * (Math.abs(forward) > topSpeed ? 2.6 : 1));
  if (Math.abs(forward) < 2 && controls.throttle === 0) forward = 0;

  kart.vx = nfX * forward - nfY * lateralVel;
  kart.vy = nfY * forward + nfX * lateralVel;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += (forward * dt) / 11;

  updateTrackPosition(kart, dt);
  applyTyreWall(kart, events);
}

// Progress, lap counting and off-track state from the centreline.
export function updateTrackPosition(kart, dt) {
  const near = nearestOnTrack(kart.x, kart.y, kart.trackIndex);
  const delta = indexDelta(kart.trackIndex, near.index);
  // Ignore implausible jumps (a spin across the infield) for progress.
  if (Math.abs(delta) <= 26) kart.progress += delta;
  kart.trackIndex = near.index;
  kart.lateral = near.lateral;
  kart.distanceFromCentre = near.distance;
  kart.offTrack = !isWithinAsphalt(near.distance);
  return near;
}

function isWithinAsphalt(distance) {
  return distance <= TRACK_HALF_WIDTH;
}

// A soft tyre wall beyond the run-off: push back toward the circuit and
// scrub the outward velocity instead of a hard stop.
function applyTyreWall(kart, events) {
  const limit = TRACK_HALF_WIDTH + 64;
  if (kart.distanceFromCentre <= limit) return;
  const centre = trackPoint(kart.trackIndex, 0);
  const dx = kart.x - centre.x;
  const dy = kart.y - centre.y;
  const dist = Math.hypot(dx, dy) || 1;
  kart.x = centre.x + (dx / dist) * limit;
  kart.y = centre.y + (dy / dist) * limit;
  const outward = (kart.vx * dx + kart.vy * dy) / dist;
  if (outward > 0) {
    kart.vx -= (dx / dist) * outward * 1.25;
    kart.vy -= (dy / dist) * outward * 1.25;
    if (outward > 130 && kart.bumpCooldown <= 0) {
      kart.bumpCooldown = 0.5;
      events.push({ type: 'bump', kart, strength: outward });
    }
  }
  updateTrackPosition(kart, 0);
}

// --- Rival AI -------------------------------------------------------------
// Rivals chase a look-ahead point on the racing line, brake for curvature,
// wander between lanes, dodge slicks roughly, and spend items with intent.
// Rubber-banding is gentle: trailing rivals gain a few percent, the leader
// loses a couple, so comebacks happen without feeling scripted.

export function aiControls(kart, race, dt, rng) {
  const player = race.karts[0];
  const gapSamples = kart.progress - player.progress;
  const rubberBand = Math.max(-0.035, Math.min(0.055, -gapSamples / 2600));

  kart.aiLaneTimer -= dt;
  if (kart.aiLaneTimer <= 0) {
    kart.aiLaneTimer = 2.4 + rng() * 3.2;
    // Prefer the inside of the coming bend, with personal variety.
    const ahead = trackPoint(kart.trackIndex + 90, 0);
    const bendSide = Math.sign(wrapAngle(ahead.angle - kart.angle)) || 1;
    kart.aiLaneTarget = Math.max(-62, Math.min(62, bendSide * -34 + (rng() - 0.5) * 76));
  }
  kart.aiLane += (kart.aiLaneTarget - kart.aiLane) * Math.min(1, dt * 0.8);

  const speed = kartSpeed(kart);
  const lookAhead = 26 + speed * 0.16;
  const target = trackPoint(kart.trackIndex + lookAhead, kart.aiLane);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const headingError = wrapAngle(desired - kart.angle);
  const steer = Math.max(-1, Math.min(1, headingError * 2.4));

  // Brake for the tightest curvature in the next stretch of road.
  let worstCurvature = 0;
  for (let aheadBy = 18; aheadBy <= 110; aheadBy += 16) {
    worstCurvature = Math.max(worstCurvature, trackPoint(kart.trackIndex + aheadBy, 0).curvature);
  }
  const cornerSpeed = KART.topSpeed * kart.skill * (1 + rubberBand) *
    Math.max(0.42, 1 - worstCurvature * 0.62);
  let throttle = 1;
  if (speed > cornerSpeed + 26) throttle = -0.55;
  else if (speed > cornerSpeed) throttle = 0.15;

  // Drift the fast sweepers when the heading error is large and speed high.
  const drift = Math.abs(headingError) > 0.42 && speed > 330 && worstCurvature > 0.35;

  // Spend items: orbs at a rival ahead, slicks when chased, boost on straights.
  kart.aiItemTimer -= dt;
  let useItem = false;
  if (kart.item && kart.itemRoulette <= 0 && kart.aiItemTimer <= 0) {
    const rivalAhead = race.karts.some((other) =>
      other !== kart && other.progress > kart.progress && other.progress - kart.progress < 46);
    const rivalBehind = race.karts.some((other) =>
      other !== kart && other.progress < kart.progress && kart.progress - other.progress < 34);
    if (kart.item === 'orb') useItem = rivalAhead || rng() < 0.02;
    else if (kart.item === 'slick') useItem = rivalBehind || rng() < 0.015;
    else if (kart.item === 'turbo' || kart.item === 'comet') useItem = worstCurvature < 0.3;
    else if (kart.item === 'shield') useItem = rivalBehind || rng() < 0.02;
    if (useItem) kart.aiItemTimer = 2.5 + rng() * 3;
  }
  return { steer, throttle, drift, useItem, skillTopSpeed: kart.skill * (1 + rubberBand) };
}

// Cap AI top speed by skill: applied as extra drag above their ceiling.
export function applyAiSpeedCap(kart, skillTopSpeed, dt) {
  if (kart.boostTimer > 0 || kart.cometTimer > 0) return;
  const cap = KART.topSpeed * skillTopSpeed;
  const speed = kartSpeed(kart);
  if (speed > cap) {
    const scale = Math.max(cap / speed, 1 - dt * 1.8);
    kart.vx *= scale;
    kart.vy *= scale;
  }
}

// Kart-to-kart contact: circle push-apart with a little speed exchange.
// A comet-charged kart spins anyone it touches (unless shielded).
export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = KART.radius * 2 - 4;
      if (dist === 0 || dist >= minDist) continue;
      const push = (minDist - dist) / 2;
      const nx = dx / dist;
      const ny = dy / dist;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing > 0) {
        a.vx -= nx * closing * 0.42;
        a.vy -= ny * closing * 0.42;
        b.vx += nx * closing * 0.42;
        b.vy += ny * closing * 0.42;
        if (closing > 150) events.push({ type: 'bump', kart: a, other: b, strength: closing });
      }
      if (a.cometTimer > 0 && b.spinTimer <= 0) events.push({ type: 'cometHit', kart: b, by: a });
      if (b.cometTimer > 0 && a.spinTimer <= 0) events.push({ type: 'cometHit', kart: a, by: b });
    }
  }
}

export function computePositions(karts) {
  const sorted = karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
  return sorted;
}
