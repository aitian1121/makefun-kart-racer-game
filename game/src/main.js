// Lantern Bay Kart Cup — race state machine and main loop.
// Title → countdown → three laps against seven rivals → results.
// Items, drifting and the gravel cut create the comebacks; the standings
// tower, minimap and lap counter keep the story readable at all times.

import { RACERS, TOTAL_LAPS, VIEW_H, VIEW_W, ordinal } from './config.js';
import { makeRng, seedFromQuery, shotFromQuery, shuffleWith } from './random.js';
import { SAMPLE_COUNT, trackPoint } from './track.js';
import { aiControls, applyAiSpeedCap, collideKarts, computePositions, createKart, forwardSpeed, kartSpeed, stepKartPhysics } from './kart.js';
import { ageSlicks, applyHit, checkKartPickups, createItemWorld, resetItemWorld, stepItemRoulette, stepItems, useHeldItem } from './items.js';
import { cameraFor, drawWorld, renderBackdrop, spawnParticle, stepParticles } from './render.js';
import { drawCountdown, drawHud, drawPauseScreen, drawResultsScreen, drawTitleScreen, drawWrongWay } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { arrangeShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const view = { w: VIEW_W, h: VIEW_H };
const seed = seedFromQuery();
const shot = shotFromQuery();
const backdrop = renderBackdrop(seed);
const input = createInput(canvas, view);
const audio = createAudio();

let raceNumber = 0;
let race = null;
let camera = null;
let elapsed = 0;
let lastTimestamp = performance.now();
let countdownBeepStage = 99;

function createRace() {
  raceNumber++;
  const rng = makeRng(seed + raceNumber * 7919);
  const rivalOrder = shuffleWith(rng, RACERS.slice(1));
  // The player starts mid-grid: poles are earned, not given.
  const grid = [rivalOrder[0], rivalOrder[1], rivalOrder[2], rivalOrder[3], RACERS[0], rivalOrder[4], rivalOrder[5], rivalOrder[6]];
  const karts = grid.map((entry, slot) => createKart(entry, RACERS.indexOf(entry), slot));
  karts.sort((a, b) => a.rosterIndex - b.rosterIndex);
  return {
    state: 'title',
    karts,
    standings: computePositions(karts),
    items: createItemWorld(),
    particles: [],
    clock: 0,
    countdown: 0,
    banner: null,
    wrongWay: false,
    wrongWayTimer: 0,
    showTouchHints: false,
    rng,
    confettiTimer: 0,
    finishAnnounced: false,
  };
}

function resetRace(toState) {
  const items = race ? race.items : null;
  race = createRace();
  if (items) {
    race.items = items;
    resetItemWorld(race.items);
  }
  race.state = toState;
  camera = null;
  countdownBeepStage = 99;
  announce('Lantern Bay Kart Cup. Press Enter to start the race.');
}

function announce(message) {
  if (statusLine) statusLine.textContent = message;
}

function showBanner(text, colour = '#ffd93d', seconds = 2.2) {
  race.banner = { text, colour, until: elapsed + seconds, duration: seconds };
}

function startCountdown() {
  resetRace('countdown');
  race.countdown = 3.45;
  audio.unlock();
  audio.startEngine();
  announce('Countdown started. Three laps against seven rivals.');
}

function burstAt(x, y, colours, count, speed, size, shape = 'circle') {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.3 + Math.random() * 0.9);
    spawnParticle(race, {
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 30,
      life: 0.55 + Math.random() * 0.7,
      maxLife: 1.2,
      size: size * (0.6 + Math.random()),
      colour: colours[i % colours.length],
      shape,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 10,
      gravity: shape === 'rect' ? 210 : 0,
      drag: 0.55,
    });
  }
}

function handleEvents(events) {
  const player = race.karts[0];
  for (const event of events) {
    const kart = event.kart;
    const isPlayer = kart && kart.isPlayer;
    if (event.type === 'pickup') {
      burstAt(kart.x, kart.y - 12, ['#ffd93d', '#fff6e8', '#ff8c42'], 14, 130, 5);
      if (isPlayer) audio.pickup();
    } else if (event.type === 'itemReady') {
      if (isPlayer) {
        audio.itemReady();
        showBanner('ITEM: ' + event.item.toUpperCase() + ' — PRESS E!', '#9fe8ff', 1.5);
      }
    } else if (event.type === 'boost' || event.type === 'boostPad') {
      burstAt(kart.x, kart.y, ['#ff8c42', '#ffd93d', '#ffffff'], 16, 170, 6);
      if (isPlayer) audio.boost();
    } else if (event.type === 'driftBoost') {
      burstAt(kart.x, kart.y, event.level > 1 ? ['#ffd93d', '#fff6e8'] : ['#57c7e3', '#ffffff'], 18, 190, 5.5);
      if (isPlayer) {
        audio.driftBoost(event.level);
        showBanner(event.level > 1 ? 'GOLD DRIFT BOOST!' : 'DRIFT BOOST!', event.level > 1 ? '#ffd93d' : '#9fe8ff', 1.3);
      }
    } else if (event.type === 'orbLaunch') {
      if (isPlayer) audio.launch();
    } else if (event.type === 'slickDrop') {
      if (isPlayer) audio.slickDrop();
    } else if (event.type === 'shieldUp') {
      burstAt(kart.x, kart.y, ['#57c7e3', '#ffffff'], 14, 120, 5);
      if (isPlayer) audio.shieldPop();
    } else if (event.type === 'cometUp') {
      burstAt(kart.x, kart.y, ['#ffd93d', '#ffffff', '#ff8c42'], 26, 220, 6);
      if (isPlayer) { audio.boost(); showBanner('★ COMET CROWN! ★', '#ffd93d', 1.8); }
      else if (kart.position < player.position) showBanner(kart.name + ' HAS THE COMET CROWN!', '#ff9d5c', 1.8);
    } else if (event.type === 'orbHit' || event.type === 'slickHit' || event.type === 'cometHit') {
      const spun = applyHit(kart, events, event.type);
      if (spun) {
        burstAt(kart.x, kart.y - 14, ['#ffe9a8', '#ffffff', '#ff8c42'], 20, 200, 6);
        if (isPlayer) { audio.hit(); showBanner('SPUN OUT!', '#ff7b6b', 1.5); }
        else if (event.byIndex === 0 || (event.by && event.by.isPlayer)) {
          audio.hit();
          showBanner('YOU SPUN ' + kart.name + '!', '#7be495', 1.6);
        }
      }
    } else if (event.type === 'shieldPop') {
      burstAt(kart.x, kart.y, ['#57c7e3', '#ffffff'], 18, 180, 5.5);
      if (isPlayer) { audio.shieldPop(); showBanner('SHIELD SAVED YOU!', '#9fe8ff', 1.5); }
    } else if (event.type === 'bump') {
      if (isPlayer || (event.other && event.other.isPlayer)) audio.bump();
      burstAt(kart.x, kart.y, ['#ffffff', '#ffd93d'], 7, 130, 4);
    }
  }
}

function emitKartParticles(kart, dt) {
  const speed = kartSpeed(kart);
  if (kart.drifting && speed > 200) {
    const charged = kart.driftCharge > 1.15;
    const armed = kart.driftCharge > 0.55;
    for (let i = 0; i < 2; i++) {
      spawnParticle(race, {
        x: kart.x - Math.cos(kart.angle) * 20 + (Math.random() - 0.5) * 26,
        y: kart.y - Math.sin(kart.angle) * 20 + (Math.random() - 0.5) * 26,
        vx: -kart.vx * 0.16 + (Math.random() - 0.5) * 50,
        vy: -kart.vy * 0.16 - 24,
        life: 0.55, maxLife: 0.55,
        size: charged ? 5 : 10,
        colour: charged ? '#ffd93d' : armed ? '#57c7e3' : 'rgba(240,244,248,0.85)',
        shape: charged || armed ? 'circle' : 'smoke',
        alpha: 0.8, drag: 0.5,
      });
    }
  }
  if ((kart.boostTimer > 0 || kart.cometTimer > 0) && speed > 260 && Math.random() < 0.85) {
    spawnParticle(race, {
      x: kart.x - Math.cos(kart.angle) * 34,
      y: kart.y - Math.sin(kart.angle) * 34 + (Math.random() - 0.5) * 16,
      vx: -kart.vx * 0.2, vy: -kart.vy * 0.2,
      life: 0.4, maxLife: 0.4, size: 8,
      colour: kart.cometTimer > 0 ? '#ffd93d' : 'rgba(255,170,80,0.9)',
      shape: 'smoke', alpha: 0.6, drag: 0.5,
    });
  }
  if (kart.offTrack && speed > 150 && Math.random() < 0.7) {
    spawnParticle(race, {
      x: kart.x + (Math.random() - 0.5) * 30,
      y: kart.y + (Math.random() - 0.5) * 30,
      vx: -kart.vx * 0.12, vy: -kart.vy * 0.12 - 16,
      life: 0.6, maxLife: 0.6, size: 9,
      colour: 'rgba(216,190,140,0.8)', shape: 'smoke', alpha: 0.65, drag: 0.5,
    });
  }
  void dt;
}

function updateLapAndFinish(kart, events) {
  const lapFromProgress = Math.floor(kart.progress / SAMPLE_COUNT) + 1;
  if (!kart.finished && kart.progress >= TOTAL_LAPS * SAMPLE_COUNT) {
    kart.finished = true;
    kart.finishTime = race.clock;
    kart.lap = TOTAL_LAPS;
    events.push({ type: 'kartFinished', kart });
    return;
  }
  if (lapFromProgress > kart.lap && lapFromProgress <= TOTAL_LAPS) {
    const lapTime = race.clock - kart.lapStartTime;
    if (kart.lap >= 1 && race.clock > 5) {
      kart.lastLap = lapTime;
      kart.bestLap = Math.min(kart.bestLap, lapTime);
    }
    kart.lap = lapFromProgress;
    kart.lapStartTime = race.clock;
    if (kart.isPlayer) {
      if (kart.lap === TOTAL_LAPS) {
        showBanner('🔔 FINAL LAP!', '#ffd93d', 2.4);
        audio.finalLap();
      } else {
        showBanner('LAP ' + kart.lap + '/' + TOTAL_LAPS, '#ffffff', 2);
        audio.lapJingle();
      }
      announce('Lap ' + kart.lap + ' of ' + TOTAL_LAPS + ', position ' + kart.position + '.');
    }
  }
}

function stepRace(dt) {
  const events = [];
  const player = race.karts[0];
  race.clock += dt;

  for (const kart of race.karts) {
    let controls;
    if (kart.isPlayer && race.state === 'race') {
      controls = input.axes();
    } else {
      controls = aiControls(kart, race, dt, race.rng);
      if (controls.useItem) useHeldItem(race.items, kart, events);
    }
    stepKartPhysics(kart, controls, dt, events);
    if (!kart.isPlayer || race.state === 'finish') {
      applyAiSpeedCap(kart, controls.skillTopSpeed || kart.skill, dt);
    }
    stepItemRoulette(kart, dt, events);
    checkKartPickups(race.items, kart, race.karts.length, race.rng, events);
    updateLapAndFinish(kart, events);
    emitKartParticles(kart, dt);
  }
  collideKarts(race.karts, events);
  ageSlicks(race.items, dt);
  stepItems(race.items, race.karts, dt, events);
  handleEvents(events);
  race.standings = computePositions(race.karts);

  // Wrong-way detection from the player's progress trend.
  const progressRate = (player.progress - (player.lastProgress ?? player.progress)) / Math.max(dt, 0.001);
  player.lastProgress = player.progress;
  if (forwardSpeed(player) > 120 && progressRate < -6) race.wrongWayTimer += dt;
  else race.wrongWayTimer = Math.max(0, race.wrongWayTimer - dt * 2);
  race.wrongWay = race.wrongWayTimer > 0.7;

  const finishedEvent = events.find((e) => e.type === 'kartFinished' && e.kart.isPlayer);
  if (finishedEvent && race.state === 'race') {
    race.state = 'finish';
    race.confettiTimer = 3.2;
    audio.finishFanfare();
    showBanner(player.position === 1 ? '🏁 YOU CROSS FIRST!' : '🏁 FINISH — ' + ordinal(player.position).toUpperCase(), '#7be495', 3);
    announce('Finished ' + ordinal(player.position) + ' of ' + race.karts.length + '.');
  }
  if (race.state === 'finish' && race.confettiTimer > 0) {
    race.confettiTimer -= dt;
    if (Math.random() < 0.55) {
      burstAt(player.x + (Math.random() - 0.5) * 320, player.y - 90 - Math.random() * 90,
        ['#ffd93d', '#ef476f', '#57c7e3', '#9bc53d', '#ff8c42'], 16, 170, 9, 'rect');
    }
  }
  audio.updateEngine(Math.min(1, kartSpeed(player) / 640), player.drifting);
}

function handlePressedActions() {
  const actions = input.takePressed();
  const player = race.karts[0];
  for (const action of actions) {
    if (action === 'mute') {
      const muted = audio.toggleMute();
      showBanner(muted ? 'SOUND OFF' : 'SOUND ON', '#9fe8ff', 1.2);
    }
    if (race.state === 'title') {
      if (action === 'confirm' || action === 'pointer' || action === 'item') {
        audio.unlock();
        audio.uiClick();
        startCountdown();
      }
    } else if (race.state === 'race') {
      if (action === 'item') { const ev = []; useHeldItem(race.items, player, ev); handleEvents(ev); }
      if (action === 'pointer') {
        const pointer = input.pointerState();
        if (pointer.type === 'mouse') { const ev = []; useHeldItem(race.items, player, ev); handleEvents(ev); }
        else race.showTouchHints = true;
      }
      if (action === 'pause') {
        race.state = 'paused';
        audio.stopEngine();
      }
      if (action === 'restart') startCountdown();
    } else if (race.state === 'paused') {
      if (action === 'pause' || action === 'confirm' || action === 'pointer') {
        race.state = 'race';
        audio.startEngine();
      }
      if (action === 'restart') startCountdown();
    } else if (race.state === 'finish') {
      if (action === 'restart' || action === 'confirm' || action === 'pointer') startCountdown();
    } else if (race.state === 'countdown') {
      if (action === 'restart') startCountdown();
    }
  }
}

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function draw() {
  const player = race.karts[0];
  if (race.state === 'title') {
    // Wide establishing shot: whole grid, gantry and first item boxes.
    const gridCentre = trackPoint(-26, 0);
    camera = { x: gridCentre.x + 150, y: gridCentre.y - 30, zoom: 0.8 };
  } else {
    camera = cameraFor(player, view, shot !== null, camera);
  }
  const scale = Math.min(canvas.width / view.w, canvas.height / view.h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#12303f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate((canvas.width - view.w * scale) / 2, (canvas.height - view.h * scale) / 2);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(0, 0, view.w, view.h);
  ctx.clip();

  drawWorld(ctx, backdrop, race, camera, view, elapsed);
  drawHud(ctx, race, view, elapsed);
  drawWrongWay(ctx, race, view, elapsed);
  if (race.state === 'title') drawTitleScreen(ctx, race, view, elapsed);
  if (race.state === 'countdown') drawCountdown(ctx, race, view, elapsed);
  if (race.state === 'paused') drawPauseScreen(ctx, race, view);
  if (race.state === 'finish') drawResultsScreen(ctx, race, view, elapsed);
}

function frame(timestamp) {
  const dt = Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1000));
  lastTimestamp = timestamp;
  elapsed += dt;

  if (!shot) handlePressedActions();
  else input.takePressed();

  if (shot) {
    // Screenshot scene: render only, the staged race stays frozen.
  } else if (race.state === 'countdown') {
    race.countdown -= dt;
    const stage = Math.ceil(race.countdown);
    if (stage !== countdownBeepStage && stage >= 0 && stage <= 3) {
      countdownBeepStage = stage;
      audio.countdownBeep(stage === 0);
    }
    if (race.countdown <= 0) {
      race.state = 'race';
      race.clock = 0;
      for (const kart of race.karts) kart.lapStartTime = 0;
      showBanner('GO!', '#7be495', 1.1);
    }
    // Revving on the grid: exhaust puffs while the lights count down.
    if (Math.random() < 0.4) {
      const kart = race.karts[Math.floor(Math.random() * race.karts.length)];
      spawnParticle(race, {
        x: kart.x - Math.cos(kart.angle) * 34,
        y: kart.y - Math.sin(kart.angle) * 34,
        vx: -Math.cos(kart.angle) * 60, vy: -Math.sin(kart.angle) * 60 - 12,
        life: 0.5, maxLife: 0.5, size: 8,
        colour: 'rgba(235,240,245,0.8)', shape: 'smoke', alpha: 0.7, drag: 0.5,
      });
    }
  } else if (race.state === 'race' || race.state === 'finish') {
    // Fixed substeps keep kart contact stable at any refresh rate.
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) stepRace(dt / steps);
  }
  if (race.state !== 'paused' && !shot) stepParticles(race, dt);
  draw();
  requestAnimationFrame(frame);
}

resetRace('title');
if (shot) {
  // Stage the screenshot scene; the frame loop renders it frozen so the
  // shot is reproducible (lanterns and item boxes still shimmer).
  arrangeShot(race, shot);
  camera = null;
}
requestAnimationFrame(frame);

// Small debug surface for automated play-testing (not used by the game).
window.__kartGame = {
  get race() { return race; },
  startRace: () => startCountdown(),
  steerHint() {
    const kart = race.karts[0];
    const target = trackPoint(kart.trackIndex + 34, 0);
    let err = Math.atan2(target.y - kart.y, target.x - kart.x) - kart.angle;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    return err;
  },
  debugState() {
    const player = race.karts[0];
    return {
      state: race.state,
      clock: race.clock,
      playerPosition: player.position,
      playerLap: player.lap,
      playerProgress: player.progress,
      playerSpeed: kartSpeed(player),
      playerItem: player.item,
      standings: race.standings.map((k) => k.name),
      finished: player.finished,
    };
  },
};
