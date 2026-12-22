// Item boxes, boost pads, projectiles and dropped slicks. Picking up a box
// starts a short roulette; the item you draw depends on your position, so
// the back of the field gets the comeback tools.

import { ITEMS, drawItemForPosition } from './config.js';
import { buildBoostPads, buildItemBoxRows, buildStaticSlicks } from './track.js';

export function createItemWorld() {
  return {
    boxes: buildItemBoxRows(),
    pads: buildBoostPads(),
    slicks: buildStaticSlicks(),
    orbs: [],
  };
}

export function resetItemWorld(world) {
  const fresh = createItemWorld();
  world.boxes = fresh.boxes;
  world.pads = fresh.pads;
  world.slicks = fresh.slicks;
  world.orbs = [];
}

// Advance boxes (respawn), slicks (expire) and orbs (fly, home, hit).
export function stepItems(world, karts, dt, events) {
  for (const box of world.boxes) {
    if (box.taken > 0) box.taken -= dt;
    box.spin += dt * 2.4;
  }
  world.slicks = world.slicks.filter((slick) => {
    if (Number.isFinite(slick.life)) slick.life -= dt;
    return slick.life > 0;
  });

  for (const orb of world.orbs) {
    orb.life -= dt;
    // Gentle homing toward the nearest kart ahead of the owner.
    let target = null;
    let bestGap = Infinity;
    for (const kart of karts) {
      if (kart.rosterIndex === orb.owner || kart.finished) continue;
      const gap = kart.progress - orb.ownerProgress;
      if (gap > 4 && gap < 150 && gap < bestGap) { bestGap = gap; target = kart; }
    }
    if (target) {
      const desired = Math.atan2(target.y - orb.y, target.x - orb.x);
      let turn = desired - orb.angle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      orb.angle += Math.max(-2.1 * dt, Math.min(2.1 * dt, turn));
    }
    orb.x += Math.cos(orb.angle) * 560 * dt;
    orb.y += Math.sin(orb.angle) * 560 * dt;
    orb.trail.push({ x: orb.x, y: orb.y });
    if (orb.trail.length > 14) orb.trail.shift();
    for (const kart of karts) {
      if (kart.rosterIndex === orb.owner || kart.finished) continue;
      if (Math.hypot(kart.x - orb.x, kart.y - orb.y) < 30) {
        orb.life = 0;
        events.push({ type: 'orbHit', kart, byIndex: orb.owner });
        break;
      }
    }
  }
  world.orbs = world.orbs.filter((orb) => orb.life > 0);
}

// Box pickups, boost pads and slick contact for one kart.
export function checkKartPickups(world, kart, fieldSize, rng, events) {
  if (kart.finished) return;
  if (!kart.item && kart.itemRoulette <= 0) {
    for (const box of world.boxes) {
      if (box.taken > 0) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 34) {
        box.taken = 6;
        kart.itemRoulette = 0.85;
        kart.pendingItem = drawItemForPosition(kart.position, fieldSize, rng);
        events.push({ type: 'pickup', kart });
        break;
      }
    }
  }
  for (const pad of world.pads) {
    if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 46) {
      if (kart.boostTimer < 0.55) {
        kart.boostTimer = 0.95;
        events.push({ type: 'boostPad', kart });
      }
    }
  }
  if (kart.spinTimer <= 0 && kart.cometTimer <= 0) {
    for (const slick of world.slicks) {
      if (slick.owner === kart.rosterIndex && slick.age < 1.2) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < slick.radius) {
        events.push({ type: 'slickHit', kart });
        break;
      }
    }
  }
}

export function stepItemRoulette(kart, dt, events) {
  if (kart.itemRoulette <= 0) return;
  kart.itemRoulette -= dt;
  if (kart.itemRoulette <= 0) {
    kart.item = kart.pendingItem || 'turbo';
    kart.pendingItem = null;
    events.push({ type: 'itemReady', kart, item: kart.item });
  }
}

// Fire the held item. Returns true when something actually happened.
export function useHeldItem(world, kart, events) {
  if (!kart.item || kart.spinTimer > 0 || kart.finished) return false;
  const item = kart.item;
  kart.item = null;
  if (item === 'turbo') {
    kart.boostTimer = Math.max(kart.boostTimer, 1.5);
    events.push({ type: 'boost', kart });
  } else if (item === 'shield') {
    kart.shieldTimer = 9;
    events.push({ type: 'shieldUp', kart });
  } else if (item === 'comet') {
    kart.cometTimer = 6.5;
    kart.boostTimer = Math.max(kart.boostTimer, 6.5);
    events.push({ type: 'cometUp', kart });
  } else if (item === 'orb') {
    world.orbs.push({
      x: kart.x + Math.cos(kart.angle) * 34,
      y: kart.y + Math.sin(kart.angle) * 34,
      angle: kart.angle,
      owner: kart.rosterIndex,
      ownerProgress: kart.progress,
      life: 5,
      trail: [],
    });
    events.push({ type: 'orbLaunch', kart });
  } else if (item === 'slick') {
    world.slicks.push({
      x: kart.x - Math.cos(kart.angle) * 40,
      y: kart.y - Math.sin(kart.angle) * 40,
      radius: 36,
      life: 26,
      age: 0,
      owner: kart.rosterIndex,
      wobble: kart.progress * 0.1,
    });
    events.push({ type: 'slickDrop', kart });
  }
  return true;
}

export function ageSlicks(world, dt) {
  for (const slick of world.slicks) slick.age = (slick.age || 0) + dt;
}

// A hit spins the kart exactly once — unless a shield eats it or the
// comet crown makes it untouchable.
export function applyHit(kart, events, source) {
  if (kart.finished || kart.spinTimer > 0) return false;
  if (kart.cometTimer > 0) return false;
  if (kart.shieldTimer > 0) {
    kart.shieldTimer = 0;
    events.push({ type: 'shieldPop', kart, source });
    return false;
  }
  kart.spinTimer = 1.25;
  kart.spinAngle = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.boostTimer = 0;
  events.push({ type: 'spinOut', kart, source });
  return true;
}

export function itemLabel(key) {
  return key ? ITEMS[key].label : '';
}
