// Heads-up display and full-screen panels: position, lap counter, race
// clock, standings tower, minimap, speedometer, item slot, plus the title,
// countdown, pause and results screens. Everything is drawn on the game
// canvas so screenshots carry the whole story at a glance.

import { ITEMS, TOTAL_LAPS, formatRaceTime, ordinal } from './config.js';
import { CENTRELINE, SAMPLE_COUNT } from './track.js';
import { roundedRect } from './render.js';
import { kartSpeed } from './kart.js';

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = 'rgba(13,34,48,' + alpha + ')';
  roundedRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,168,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour, align = 'left', weight = 800) {
  ctx.fillStyle = colour;
  ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function drawHud(ctx, race, view, time) {
  const player = race.karts[0];
  const standings = race.standings;

  // Top-left: big position, lap counter, clock, best lap.
  panel(ctx, 18, 16, 252, 118);
  text(ctx, ordinal(player.position), 36, 58, 54, '#ffd93d');
  text(ctx, 'of ' + race.karts.length, 128, 72, 19, '#cfe6f2');
  text(ctx, 'LAP ' + Math.min(TOTAL_LAPS, player.lap) + '/' + TOTAL_LAPS, 36, 104, 24, '#ffffff');
  text(ctx, formatRaceTime(race.clock), 150, 104, 23, '#9fe8ff');
  if (Number.isFinite(player.bestLap)) {
    text(ctx, 'BEST ' + formatRaceTime(player.bestLap), 36, 126, 15, '#b8d8c8');
  }

  // Top-right: live standings tower with colour chips and gaps.
  // (Hidden on the results screen, whose panel tells the same story.)
  if (race.state !== 'finish') drawStandingsTower(ctx, race, view, standings);
  if (race.state !== 'title') {
    drawMinimap(ctx, race, view);
    drawSpeedometer(ctx, race, view);
    drawItemSlot(ctx, race, view, time);
  }
  drawRaceBanner(ctx, race, view, time);
  drawTouchHints(ctx, race, view);
}

function drawStandingsTower(ctx, race, view, standings) {
  const towerW = 196;
  panel(ctx, view.w - towerW - 18, 16, towerW, 34 + standings.length * 27);
  text(ctx, 'STANDINGS', view.w - towerW - 2, 34, 15, '#ffe9a8');
  standings.forEach((kart, i) => {
    const y = 62 + i * 27;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,217,61,0.22)';
      roundedRect(ctx, view.w - towerW - 10, y - 12, towerW - 16, 24, 7);
      ctx.fill();
    }
    text(ctx, String(i + 1), view.w - towerW + 2, y, 16, '#ffffff');
    ctx.fillStyle = kart.body;
    roundedRect(ctx, view.w - towerW + 22, y - 7, 18, 14, 4);
    ctx.fill();
    text(ctx, kart.name, view.w - towerW + 48, y, 15, kart.isPlayer ? '#ffd93d' : '#eaf6fc');
    const gap = kart.finished ? 'FIN' : gapLabel(race, kart);
    if (gap) text(ctx, gap, view.w - 30, y, 13, '#9fc6d8', 'right', 700);
  });
}

function gapLabel(race, kart) {
  const leader = race.standings[0];
  if (!leader || kart === leader) return '';
  const samplesBehind = leader.progress - kart.progress;
  if (samplesBehind > SAMPLE_COUNT * 0.92) return '+1 LAP';
  const seconds = samplesBehind / 34; // centreline samples per second at pace
  return '+' + seconds.toFixed(1);
}

function drawMinimap(ctx, race, view) {
  const w = 218;
  const h = 156;
  const x = 18;
  const y = view.h - h - 18;
  panel(ctx, x, y, w, h, 0.72);
  const scaleX = (w - 26) / 2600;
  const scaleY = (h - 26) / 1850;
  const scale = Math.min(scaleX, scaleY);
  const ox = x + (w - 2600 * scale) / 2;
  const oy = y + (h - 1850 * scale) / 2;
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 6) {
    const p = CENTRELINE[i % SAMPLE_COUNT];
    const px = ox + p.x * scale;
    const py = oy + p.y * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = '#e8f4fa';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#5a6b7a';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  // Start tick.
  const start = CENTRELINE[0];
  ctx.fillStyle = '#ffd93d';
  ctx.fillRect(ox + start.x * scale - 2, oy + start.y * scale - 7, 4, 14);
  for (const kart of race.karts) {
    ctx.fillStyle = kart.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(10,25,35,0.7)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 6.4 : 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawSpeedometer(ctx, race, view) {
  const player = race.karts[0];
  const speed = kartSpeed(player);
  const kmh = Math.round(speed * 0.34);
  const x = view.w - 150;
  const y = view.h - 96;
  panel(ctx, x, y, 132, 78);
  text(ctx, String(kmh), x + 56, y + 34, 40, speed > 500 ? '#ff9d5c' : '#ffffff', 'center', 900);
  text(ctx, 'km/h', x + 118, y + 44, 13, '#9fc6d8', 'right', 700);
  // Drift charge bar: fills blue, then gold when the boost is armed.
  const charge = Math.min(1, player.driftCharge / 1.15);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundedRect(ctx, x + 14, y + 60, 104, 9, 4.5);
  ctx.fill();
  if (charge > 0.02) {
    ctx.fillStyle = player.driftCharge > 1.15 ? '#ffd93d' : player.driftCharge > 0.55 ? '#57c7e3' : '#7fd4ff';
    roundedRect(ctx, x + 14, y + 60, 104 * charge, 9, 4.5);
    ctx.fill();
  }
  text(ctx, 'DRIFT', x + 14, y + 52, 10, '#9fc6d8', 'left', 700);
}

const ROULETTE_KEYS = Object.keys(ITEMS);

function drawItemSlot(ctx, race, view, time) {
  const player = race.karts[0];
  const size = 92;
  const x = view.w / 2 - size / 2;
  const y = view.h - size - 16;
  panel(ctx, x, y, size, size, 0.82);
  let key = player.item;
  let label = 'ITEM';
  if (player.itemRoulette > 0) {
    key = ROULETTE_KEYS[Math.floor(time * 14) % ROULETTE_KEYS.length];
    label = '···';
  } else if (key) {
    label = ITEMS[key].label.toUpperCase();
  }
  if (key) {
    const item = ITEMS[key];
    const pulse = player.item ? 1 + Math.sin(time * 5) * 0.05 : 1;
    ctx.save();
    ctx.translate(x + size / 2, y + 38);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = item.colour;
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#17384a';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.icon, 0, 2);
    ctx.restore();
  } else {
    text(ctx, '?', x + size / 2, y + 38, 34, 'rgba(255,255,255,0.4)', 'center', 900);
  }
  text(ctx, label, x + size / 2, y + 76, label.length > 11 ? 10 : 13, '#ffe9a8', 'center');
  if (player.item) text(ctx, 'E', x + size - 13, y + 14, 14, '#ffffff', 'center', 900);
}

function drawRaceBanner(ctx, race, view, time) {
  if (!race.banner || race.banner.until < time) return;
  const remaining = race.banner.until - time;
  const alpha = Math.min(1, remaining / 0.4, (race.banner.duration - remaining) / 0.25 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  const w = Math.max(340, race.banner.text.length * 25);
  panel(ctx, view.w / 2 - w / 2, 30, w, 62, 0.85);
  text(ctx, race.banner.text, view.w / 2, 62, 34, race.banner.colour || '#ffd93d', 'center', 900);
  ctx.restore();
}

function drawTouchHints(ctx, race, view) {
  if (race.state !== 'race' || !race.showTouchHints) return;
  ctx.save();
  ctx.globalAlpha = 0.5;
  text(ctx, '◀', 58, view.h - 210, 40, '#ffffff', 'center', 900);
  text(ctx, '▶', view.w - 58, view.h - 210, 40, '#ffffff', 'center', 900);
  ctx.restore();
}

// --- Screens ----------------------------------------------------------------

export function drawTitleScreen(ctx, race, view, time) {
  // A soft vignette keeps the grid and circuit visible behind the title.
  const shade = ctx.createLinearGradient(0, 0, 0, view.h);
  shade.addColorStop(0, 'rgba(10,32,48,0.72)');
  shade.addColorStop(0.45, 'rgba(10,32,48,0.18)');
  shade.addColorStop(1, 'rgba(10,32,48,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, view.w, view.h);

  text(ctx, '★ LANTERN BAY ★', view.w / 2, 74, 30, '#9fe8ff', 'center', 900);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  text(ctx, 'KART CUP', view.w / 2, 148, 96, '#ffd93d', 'center', 900);
  ctx.restore();
  text(ctx, 'Three laps · eight karts · one very smug lighthouse', view.w / 2, 206, 22, '#ffffff', 'center', 700);

  const pulse = 1 + Math.sin(time * 4) * 0.03;
  ctx.save();
  ctx.translate(view.w / 2, view.h - 86);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e4572e';
  roundedRect(ctx, -190, -32, 380, 64, 32);
  ctx.fill();
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, '▶  START RACE', 0, 2, 30, '#ffffff', 'center', 900);
  ctx.restore();
  panel(ctx, view.w / 2 - 470, view.h - 42, 940, 34, 0.82);
  text(ctx, 'WASD / Arrows drive · SPACE drift (release = boost) · E / click item · P pause · R restart · Enter or click to race',
    view.w / 2, view.h - 25, 16.5, '#eaf6fc', 'center', 700);
}

export function drawControlsCard(ctx, view, centreY) {
  const w = 760;
  panel(ctx, view.w / 2 - w / 2, centreY - 46, w, 92, 0.8);
  const lines = [
    'WASD / Arrows — drive        SPACE — drift (release for boost)        E / Click — use item',
    'P — pause      R — restart      M — mute      Grab ? boxes · hit boost pads · mind the kelp',
  ];
  text(ctx, lines[0], view.w / 2, centreY - 20, 18, '#ffffff', 'center', 700);
  text(ctx, lines[1], view.w / 2, centreY + 16, 18, '#ffe9a8', 'center', 700);
}

export function drawCountdown(ctx, race, view, time) {
  const stage = Math.ceil(race.countdown);
  const label = race.countdown > 0.25 ? String(Math.min(3, stage)) : 'GO!';
  const frac = race.countdown - Math.floor(race.countdown);
  const scale = 1 + Math.max(0, frac - 0.72) * 1.4;
  ctx.save();
  ctx.translate(view.w / 2, view.h * 0.38);
  ctx.scale(scale, scale);
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 22;
  text(ctx, label, 0, 0, label === 'GO!' ? 120 : 150, label === 'GO!' ? '#7be495' : '#ffd93d', 'center', 900);
  ctx.restore();
  // Start lights.
  const lit = race.countdown > 2.25 ? 1 : race.countdown > 1.25 ? 2 : race.countdown > 0.25 ? 3 : 0;
  panel(ctx, view.w / 2 - 96, 26, 192, 58, 0.85);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = race.countdown <= 0.25 ? '#38d977' : i < lit ? '#e63946' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(view.w / 2 - 56 + i * 56, 55, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export function drawPauseScreen(ctx, race, view) {
  ctx.fillStyle = 'rgba(9,28,42,0.62)';
  ctx.fillRect(0, 0, view.w, view.h);
  panel(ctx, view.w / 2 - 300, view.h / 2 - 190, 600, 380, 0.92);
  text(ctx, 'PAUSED', view.w / 2, view.h / 2 - 128, 56, '#ffd93d', 'center', 900);
  text(ctx, 'The lanterns wait for no kart. Well, just this once.', view.w / 2, view.h / 2 - 78, 18, '#cfe6f2', 'center', 700);
  drawControlsCard(ctx, view, view.h / 2 + 6);
  text(ctx, 'P / Esc — resume        R — restart race', view.w / 2, view.h / 2 + 112, 20, '#ffffff', 'center', 800);
}

export function drawResultsScreen(ctx, race, view, time) {
  const player = race.karts[0];
  const won = player.position === 1;
  // Side panel: the finish straight and confetti stay visible beside it.
  const w = 470;
  const x = view.w - w - 34;
  const y = 92;
  const h = 496;
  panel(ctx, x, y, w, h, 0.93);
  text(ctx, won ? '🏆 YOU WIN!' : 'FINISH — ' + ordinal(player.position).toUpperCase(), x + w / 2, y + 48, 42, won ? '#ffd93d' : '#ffffff', 'center', 900);
  text(ctx, 'Lantern Bay Kart Cup · ' + TOTAL_LAPS + ' laps', x + w / 2, y + 88, 17, '#9fc6d8', 'center', 700);
  race.standings.forEach((kart, i) => {
    const rowY = y + 132 + i * 38;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,217,61,0.2)';
      roundedRect(ctx, x + 18, rowY - 16, w - 36, 33, 9);
      ctx.fill();
    }
    text(ctx, ordinal(i + 1), x + 44, rowY, 19, i === 0 ? '#ffd93d' : '#ffffff', 'left', 900);
    ctx.fillStyle = kart.body;
    roundedRect(ctx, x + 96, rowY - 9, 26, 18, 5);
    ctx.fill();
    text(ctx, kart.driver, x + 136, rowY, 19, kart.isPlayer ? '#ffd93d' : '#eaf6fc');
    const result = kart.finished ? formatRaceTime(kart.finishTime) : '+' + Math.max(0.1, (race.standings[0].progress - kart.progress) / 34).toFixed(1) + 's';
    text(ctx, result, x + w - 34, rowY, 17, '#9fe8ff', 'right', 700);
  });
  const best = Number.isFinite(player.bestLap) ? formatRaceTime(player.bestLap) : '--:--.-';
  text(ctx, 'Your best lap  ' + best, x + w / 2, y + h - 66, 19, '#b8d8c8', 'center', 800);
  const pulse = 1 + Math.sin(time * 4) * 0.03;
  ctx.save();
  ctx.translate(x + w / 2, y + h - 28);
  ctx.scale(pulse, pulse);
  text(ctx, 'Press R or click to race again', 0, 0, 19, '#ffd93d', 'center', 900);
  ctx.restore();
}

export function drawWrongWay(ctx, race, view, time) {
  if (!race.wrongWay) return;
  if (Math.sin(time * 8) < -0.2) return;
  panel(ctx, view.w / 2 - 150, 108, 300, 54, 0.88);
  text(ctx, '⚠ WRONG WAY', view.w / 2, 136, 28, '#ff7b6b', 'center', 900);
}
