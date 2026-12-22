// Rendering: a pre-rendered festival island backdrop (sea, sand, grass,
// asphalt with kerbs, start gantry, grandstand, lighthouse, boats), then
// per-frame karts, items, particles and effects on top. The camera follows
// the player with a slight look-ahead so rivals and item boxes stay in frame.

import { TRACK_HALF_WIDTH, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';
import { CENTRELINE, SAMPLE_COUNT, buildScenery, trackPoint } from './track.js';
import { makeRng, rngRange } from './random.js';

export function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function strokeCentreline(ctx, width, style, dash = null) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 3) {
    const p = CENTRELINE[i % SAMPLE_COUNT];
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}

// Alternating red/white kerb blocks just outside the asphalt edge.
function drawKerbs(ctx) {
  for (let i = 0; i < SAMPLE_COUNT; i += 6) {
    const p = CENTRELINE[i];
    ctx.strokeStyle = (i / 6) % 2 === 0 ? '#d64550' : '#f6f1e7';
    ctx.lineWidth = 17;
    ctx.lineCap = 'butt';
    for (const side of [-1, 1]) {
      const a = trackPoint(i, side * (TRACK_HALF_WIDTH + 7));
      const b = trackPoint(i + 6, side * (TRACK_HALF_WIDTH + 7));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}

function drawPine(ctx, item) {
  const s = item.scale;
  ctx.fillStyle = 'rgba(20,60,40,0.25)';
  ctx.beginPath(); ctx.ellipse(item.x + 7 * s, item.y + 9 * s, 26 * s, 12 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b4632';
  ctx.fillRect(item.x - 3 * s, item.y, 6 * s, 14 * s);
  const greens = ['#1e6f4e', '#27855c', '#2f9e68'];
  for (let layer = 0; layer < 3; layer++) {
    const w = (34 - layer * 8) * s;
    const top = item.y - (44 - layer * 15) * s;
    ctx.fillStyle = greens[layer];
    ctx.beginPath();
    ctx.moveTo(item.x - w / 2, top + 26 * s);
    ctx.lineTo(item.x, top);
    ctx.lineTo(item.x + w / 2, top + 26 * s);
    ctx.closePath(); ctx.fill();
  }
}

function drawLantern(ctx, item, time) {
  const s = item.scale;
  const flicker = 0.82 + 0.18 * Math.sin(time * 3 + item.phase * 2.1);
  const glow = ctx.createRadialGradient(item.x, item.y - 26 * s, 2, item.x, item.y - 26 * s, 44 * s);
  glow.addColorStop(0, 'rgba(255,196,86,' + (0.5 * flicker) + ')');
  glow.addColorStop(1, 'rgba(255,196,86,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(item.x, item.y - 26 * s, 44 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a3626';
  ctx.lineWidth = 4 * s;
  ctx.beginPath(); ctx.moveTo(item.x, item.y + 8 * s); ctx.lineTo(item.x, item.y - 34 * s); ctx.stroke();
  const colours = ['#ff8c42', '#ef476f', '#ffd93d', '#57c7e3', '#9bc53d'];
  ctx.fillStyle = colours[Math.floor(item.hue * colours.length) % colours.length];
  ctx.beginPath(); ctx.ellipse(item.x, item.y - 26 * s, 11 * s, 14 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,10,0.55)';
  ctx.lineWidth = 1.4 * s;
  for (const off of [-6, 0, 6]) {
    ctx.beginPath(); ctx.ellipse(item.x + off * s, item.y - 26 * s, 3.4 * s, 13 * s, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#fff2c9';
  ctx.beginPath(); ctx.ellipse(item.x, item.y - 26 * s, 4.6 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
}

function drawSceneryItem(ctx, item, time) {
  const s = item.scale;
  if (item.kind === 'pine') drawPine(ctx, item);
  else if (item.kind === 'lantern') drawLantern(ctx, item, time);
  else if (item.kind === 'rock') {
    ctx.fillStyle = '#8d99a6';
    ctx.beginPath();
    ctx.moveTo(item.x - 22 * s, item.y + 10 * s);
    ctx.lineTo(item.x - 10 * s, item.y - 14 * s);
    ctx.lineTo(item.x + 8 * s, item.y - 20 * s);
    ctx.lineTo(item.x + 24 * s, item.y + 8 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aeb9c4';
    ctx.beginPath();
    ctx.moveTo(item.x - 10 * s, item.y - 14 * s);
    ctx.lineTo(item.x + 8 * s, item.y - 20 * s);
    ctx.lineTo(item.x + 10 * s, item.y + 6 * s);
    ctx.lineTo(item.x - 4 * s, item.y + 8 * s);
    ctx.closePath(); ctx.fill();
  } else if (item.kind === 'tent') {
    const colours = ['#ef476f', '#57c7e3', '#ffd93d', '#9bc53d'];
    const c = colours[Math.floor(item.hue * 4) % 4];
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(item.x - 30 * s, item.y + 16 * s);
    ctx.lineTo(item.x, item.y - 28 * s);
    ctx.lineTo(item.x + 30 * s, item.y + 16 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(item.x - 11 * s, item.y + 16 * s);
    ctx.lineTo(item.x, item.y - 6 * s);
    ctx.lineTo(item.x + 11 * s, item.y + 16 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5b3a29';
    ctx.fillRect(item.x - 1.5 * s, item.y - 40 * s, 3 * s, 14 * s);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(item.x, item.y - 40 * s);
    ctx.lineTo(item.x + 16 * s, item.y - 35 * s);
    ctx.lineTo(item.x, item.y - 30 * s);
    ctx.closePath(); ctx.fill();
  } else if (item.kind === 'umbrella') {
    const colours = ['#ff8c42', '#ef476f', '#4cc9f0', '#ffd93d'];
    const c = colours[Math.floor(item.hue * 4) % 4];
    ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(item.x, item.y + 12 * s); ctx.lineTo(item.x + 4 * s, item.y - 16 * s); ctx.stroke();
    for (let wedge = 0; wedge < 6; wedge++) {
      ctx.fillStyle = wedge % 2 ? '#fff6e8' : c;
      ctx.beginPath();
      ctx.moveTo(item.x + 4 * s, item.y - 16 * s);
      ctx.arc(item.x + 4 * s, item.y - 16 * s, 30 * s, Math.PI + wedge * Math.PI / 6, Math.PI + (wedge + 1) * Math.PI / 6);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawStartGantry(ctx) {
  const left = trackPoint(0, TRACK_HALF_WIDTH + 26);
  const right = trackPoint(0, -(TRACK_HALF_WIDTH + 26));
  // Chequered start line across the asphalt.
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 12; col++) {
      const lateral = -TRACK_HALF_WIDTH + (col + 0.5) * (TRACK_HALF_WIDTH * 2 / 12);
      const p = trackPoint(row * 2.2 - 1.1, lateral);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = (row + col) % 2 ? '#20242c' : '#f8f5ee';
      ctx.fillRect(-7, -(TRACK_HALF_WIDTH / 12), 14, TRACK_HALF_WIDTH / 6);
      ctx.restore();
    }
  }
  // Grid slots behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const column = slot % 2 === 0 ? -42 : 42;
    const p = trackPoint(-14 - row * 17, column);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeRect(-30, -22, 60, 44);
    ctx.restore();
  }
  // Gantry posts and banner.
  for (const post of [left, right]) {
    ctx.fillStyle = '#37414f';
    ctx.beginPath(); ctx.arc(post.x, post.y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd93d';
    ctx.beginPath(); ctx.arc(post.x, post.y, 7, 0, Math.PI * 2); ctx.fill();
  }
  const mid = trackPoint(0, 0);
  ctx.save();
  ctx.translate(mid.x, mid.y);
  ctx.rotate(mid.angle + Math.PI / 2);
  const bannerW = (TRACK_HALF_WIDTH + 26) * 2;
  ctx.fillStyle = '#17384a';
  roundedRect(ctx, -bannerW / 2, -118, bannerW, 46, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd93d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★ LANTERN BAY ★', 0, -94);
  ctx.restore();
}

function drawGrandstand(ctx, rng) {
  const base = trackPoint(-38, -(TRACK_HALF_WIDTH + 118));
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(base.angle);
  ctx.fillStyle = 'rgba(20,40,55,0.3)';
  roundedRect(ctx, -196, -58, 400, 128, 14); ctx.fill();
  ctx.fillStyle = '#e8e0cf';
  roundedRect(ctx, -204, -68, 400, 128, 14); ctx.fill();
  const crowd = ['#ef476f', '#ffd93d', '#57c7e3', '#9bc53d', '#ff8c42', '#7b61c9', '#f6f1e7'];
  for (let row = 0; row < 5; row++) {
    for (let seat = 0; seat < 34; seat++) {
      ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-182 + seat * 11 + (row % 2) * 5, -44 + row * 19, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#d64550';
  ctx.beginPath();
  ctx.moveTo(-216, -66); ctx.lineTo(0, -118); ctx.lineTo(208, -66); ctx.lineTo(196, -48); ctx.lineTo(-204, -48);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff6e8';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LANTERN BAY CUP', 0, -72);
  ctx.restore();
}

function drawLighthouse(ctx) {
  const x = 205;
  const y = 300;
  ctx.fillStyle = 'rgba(255,214,120,0.20)';
  ctx.beginPath();
  ctx.moveTo(x, y - 118);
  ctx.lineTo(x + 430, y - 190);
  ctx.lineTo(x + 430, y - 30);
  ctx.closePath(); ctx.fill();
  for (let band = 0; band < 5; band++) {
    ctx.fillStyle = band % 2 ? '#f6f1e7' : '#d64550';
    const w = 46 - band * 4;
    ctx.fillRect(x - w / 2, y - band * 26 - 26, w, 26);
  }
  ctx.fillStyle = '#37414f';
  ctx.fillRect(x - 18, y - 152, 36, 24);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(x, y - 140, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d64550';
  ctx.beginPath(); ctx.moveTo(x - 24, y - 152); ctx.lineTo(x, y - 182); ctx.lineTo(x + 24, y - 152); ctx.closePath(); ctx.fill();
}

function drawBoats(ctx, rng) {
  const spots = [[420, 1765], [980, 1795], [1560, 1755], [2160, 1785], [2380, 240], [180, 90]];
  for (const [x, y] of spots) {
    const flip = rng() > 0.5 ? 1 : -1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(-38, 14, 44, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ['#d64550', '#2a9d8f', '#e9c46a'][Math.floor(rng() * 3)];
    ctx.beginPath();
    ctx.moveTo(-44, 0); ctx.lineTo(48, 0); ctx.lineTo(32, 20); ctx.lineTo(-30, 20);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -62); ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath(); ctx.moveTo(3, -60); ctx.lineTo(3, -6); ctx.lineTo(38, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd93d';
    ctx.beginPath(); ctx.moveTo(0, -62); ctx.lineTo(20, -56); ctx.lineTo(0, -50); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

// The gravel cut across the pine hollow: shorter, slower, worth trying.
function drawGravelCut(ctx) {
  const a = trackPoint(SAMPLE_COUNT * 0.505, 0);
  const b = trackPoint(SAMPLE_COUNT * 0.605, 0);
  const midX = (a.x + b.x) / 2 + 30;
  const midY = (a.y + b.y) / 2 + 120;
  ctx.strokeStyle = '#c9a876';
  ctx.lineWidth = 74;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(midX, midY, b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,90,55,0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 16]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(midX, midY, b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function renderBackdrop(seed) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(seed ^ 0xba7);

  // Sea, then the island: sand rim, grass heart.
  const sea = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sea.addColorStop(0, '#2b7fa3');
  sea.addColorStop(0.55, '#1f6f96');
  sea.addColorStop(1, '#2a8fb0');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 90; i++) {
    const x = rngRange(rng, 0, WORLD_W);
    const y = rngRange(rng, 0, WORLD_H);
    ctx.beginPath();
    ctx.arc(x, y, rngRange(rng, 16, 44), Math.PI * 1.08, Math.PI * 1.62);
    ctx.stroke();
  }
  ctx.fillStyle = '#ecd29b';
  roundedRect(ctx, 70, 60, WORLD_W - 140, WORLD_H - 210, 190); ctx.fill();
  const grass = ctx.createLinearGradient(0, 0, WORLD_W, WORLD_H);
  grass.addColorStop(0, '#5dbb63');
  grass.addColorStop(0.5, '#4cab58');
  grass.addColorStop(1, '#3f9e52');
  ctx.fillStyle = grass;
  roundedRect(ctx, 128, 112, WORLD_W - 256, WORLD_H - 310, 160); ctx.fill();
  // Mown stripes and texture flecks on the grass.
  ctx.save();
  roundedRect(ctx, 128, 112, WORLD_W - 256, WORLD_H - 310, 160);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = -WORLD_H; x < WORLD_W; x += 170) {
    ctx.beginPath();
    ctx.moveTo(x, WORLD_H);
    ctx.lineTo(x + 85, WORLD_H);
    ctx.lineTo(x + 85 + WORLD_H * 0.4, 0);
    ctx.lineTo(x + WORLD_H * 0.4, 0);
    ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,220,0.10)' : 'rgba(18,80,40,0.12)';
    ctx.fillRect(rngRange(rng, 110, WORLD_W - 110), rngRange(rng, 90, WORLD_H - 220), 4, 2.4);
  }
  ctx.restore();

  drawGravelCut(ctx);

  // Asphalt: kerbs, dark base, lighter racing surface, edge lines, dashes.
  drawKerbs(ctx);
  strokeCentreline(ctx, TRACK_HALF_WIDTH * 2 + 8, '#31363f');
  strokeCentreline(ctx, TRACK_HALF_WIDTH * 2, '#454e5c');
  strokeCentreline(ctx, TRACK_HALF_WIDTH * 2 - 46, '#4d5766');
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= SAMPLE_COUNT; i += 3) {
      const p = trackPoint(i % SAMPLE_COUNT, side * (TRACK_HALF_WIDTH - 9));
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  strokeCentreline(ctx, 5, 'rgba(255,233,168,0.75)', [34, 40]);

  const scenery = buildScenery(seed);
  for (const item of scenery) {
    if (item.kind !== 'lantern') drawSceneryItem(ctx, item, 0);
  }
  drawGrandstand(ctx, rng);
  drawLighthouse(ctx);
  drawBoats(ctx, rng);
  drawStartGantry(ctx);
  return { canvas, scenery };
}

// --- Per-frame world drawing ----------------------------------------------

export function cameraFor(kart, view, snap = false, previous = null) {
  const zoom = Math.min(view.w / 1420, view.h / 800) * 1.06;
  const lookX = kart.x + Math.cos(kart.angle) * 92;
  const lookY = kart.y + Math.sin(kart.angle) * 92;
  let x = lookX;
  let y = lookY;
  if (previous && !snap) {
    x = previous.x + (lookX - previous.x) * 0.09;
    y = previous.y + (lookY - previous.y) * 0.09;
  }
  const halfW = view.w / zoom / 2;
  const halfH = view.h / zoom / 2;
  x = Math.max(halfW - 130, Math.min(WORLD_W - halfW + 130, x));
  y = Math.max(halfH - 110, Math.min(WORLD_H - halfH + 110, y));
  return { x, y, zoom };
}

export function drawWorld(ctx, backdrop, race, camera, view, time) {
  ctx.fillStyle = '#1f6f96';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(backdrop.canvas, 0, 0);

  // Animated lanterns above the backdrop.
  for (const item of backdrop.scenery) {
    if (item.kind === 'lantern') drawLantern(ctx, item, time);
  }
  for (const pad of race.items.pads) drawBoostPad(ctx, pad, time);
  for (const slick of race.items.slicks) drawSlick(ctx, slick, time);
  for (const box of race.items.boxes) {
    if (box.taken <= 0) drawItemBox(ctx, box, time);
  }
  drawParticles(ctx, race.particles);
  for (const orb of race.items.orbs) drawOrb(ctx, orb, time);

  const ordered = race.karts.slice().sort((a, b) => a.y - b.y);
  for (const kart of ordered) drawKart(ctx, kart, time);
  ctx.restore();
}

function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(pad.angle);
  const pulse = 0.75 + 0.25 * Math.sin(time * 6 + pad.index);
  ctx.fillStyle = 'rgba(20,40,60,0.55)';
  roundedRect(ctx, -42, -30, 84, 60, 12); ctx.fill();
  ctx.strokeStyle = '#57c7e3';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = 'rgba(255,' + Math.floor(190 + 50 * pulse) + ',60,' + (0.55 + i * 0.2) + ')';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26 + i * 22, -19);
    ctx.lineTo(-8 + i * 22, 0);
    ctx.lineTo(-26 + i * 22, 19);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSlick(ctx, slick, time) {
  ctx.save();
  ctx.translate(slick.x, slick.y);
  ctx.fillStyle = 'rgba(38,84,44,0.78)';
  ctx.beginPath();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = slick.radius * (0.78 + 0.22 * Math.sin(a * 3 + slick.wobble));
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * 0.72;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(150,220,140,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, slick.radius * 0.45, time * 1.4 + slick.wobble, time * 1.4 + slick.wobble + 3.6);
  ctx.stroke();
  ctx.fillStyle = '#dff5d2';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('≋', 0, 1);
  ctx.restore();
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.2 + box.spin) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.fillStyle = 'rgba(10,30,45,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 24 - bob, 21, 8, 0, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  glow.addColorStop(0, 'rgba(255,220,120,0.65)');
  glow.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(box.spin) * 0.16);
  const face = ctx.createLinearGradient(-20, -20, 20, 20);
  face.addColorStop(0, '#ffe9a8');
  face.addColorStop(0.5, '#ffb84d');
  face.addColorStop(1, '#ff8c42');
  ctx.fillStyle = face;
  roundedRect(ctx, -21, -21, 42, 42, 10); ctx.fill();
  ctx.strokeStyle = '#fff6e8';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,70,10,0.55)';
  ctx.lineWidth = 2;
  roundedRect(ctx, -14, -14, 28, 28, 7); ctx.stroke();
  ctx.fillStyle = '#7a3c08';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

function drawOrb(ctx, orb, time) {
  orb.trail.forEach((point, i) => {
    const ratio = i / Math.max(1, orb.trail.length);
    ctx.fillStyle = 'rgba(255,' + Math.floor(90 + ratio * 90) + ',40,' + (ratio * 0.55) + ')';
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4 + ratio * 10, 0, Math.PI * 2);
    ctx.fill();
  });
  const glow = ctx.createRadialGradient(orb.x, orb.y, 2, orb.x, orb.y, 38);
  glow.addColorStop(0, 'rgba(255,240,190,0.95)');
  glow.addColorStop(0.4, 'rgba(255,130,50,0.8)');
  glow.addColorStop(1, 'rgba(255,80,30,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(orb.x, orb.y, 38, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.arc(orb.x, orb.y, 11 + Math.sin(time * 18) * 2, 0, Math.PI * 2); ctx.fill();
}

export function spawnParticle(race, particle) {
  if (race.particles.length > 420) race.particles.splice(0, 40);
  race.particles.push(particle);
}

export function stepParticles(race, dt) {
  for (const p of race.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(p.drag ?? 0.4, dt);
    p.vy *= Math.pow(p.drag ?? 0.4, dt);
    if (p.gravity) p.vy += p.gravity * dt;
    if (p.spin) p.rotation = (p.rotation || 0) + p.spin * dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const ratio = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.rotation) ctx.rotate(p.rotation);
    ctx.globalAlpha = Math.min(1, ratio * 1.6) * (p.alpha ?? 1);
    ctx.fillStyle = p.colour;
    if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    else if (p.shape === 'smoke') {
      ctx.beginPath(); ctx.arc(0, 0, p.size * (1.7 - ratio), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, p.size * (0.4 + ratio * 0.6), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function drawKart(ctx, kart, time) {
  const spin = kart.spinTimer > 0 ? kart.spinAngle : 0;
  ctx.save();
  ctx.translate(kart.x, kart.y);

  // Shadow and player marker stay unrotated.
  ctx.fillStyle = 'rgba(10,25,35,0.35)';
  ctx.beginPath(); ctx.ellipse(4, 9, 30, 17, kart.angle, 0, Math.PI * 2); ctx.fill();
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffd93d';
    ctx.strokeStyle = '#7a4a08';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -46 + bob);
    ctx.lineTo(-11, -62 + bob);
    ctx.lineTo(11, -62 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  ctx.rotate(kart.angle + spin);

  // Boost flames behind the exhausts.
  if (kart.boostTimer > 0 || kart.cometTimer > 0) {
    const flicker = 0.8 + Math.random() * 0.45;
    for (const side of [-1, 1]) {
      const flame = ctx.createLinearGradient(-26, side * 10, -26 - 52 * flicker, side * 10);
      flame.addColorStop(0, 'rgba(255,244,190,0.95)');
      flame.addColorStop(0.45, 'rgba(255,150,50,0.85)');
      flame.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-25, side * 10 - 7);
      ctx.lineTo(-26 - 54 * flicker, side * 10);
      ctx.lineTo(-25, side * 10 + 7);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels (front pair steers).
  const wheel = (x, y, steered) => {
    ctx.save();
    ctx.translate(x, y);
    if (steered) ctx.rotate(kart.steerVisual * 0.42);
    ctx.fillStyle = '#20242c';
    roundedRect(ctx, -11, -6.5, 22, 13, 5); ctx.fill();
    ctx.fillStyle = '#4a5462';
    roundedRect(ctx, -8, -4, 16, 8, 3); ctx.fill();
    ctx.strokeStyle = '#cfd8e3';
    ctx.lineWidth = 2;
    const spoke = kart.wheelSpin % Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(spoke) * -6, Math.sin(spoke) * -3.4);
    ctx.lineTo(Math.cos(spoke) * 6, Math.sin(spoke) * 3.4);
    ctx.stroke();
    ctx.restore();
  };
  wheel(17, -19, true);
  wheel(17, 19, true);
  wheel(-18, -20, false);
  wheel(-18, 20, false);

  // Chassis: nose, side pods, seat, rear wing.
  ctx.fillStyle = kart.trim;
  roundedRect(ctx, -30, -17, 16, 34, 6); ctx.fill();           // rear wing base
  ctx.fillStyle = kart.body;
  roundedRect(ctx, -24, -15, 44, 30, 11); ctx.fill();          // main tub
  ctx.beginPath();                                              // nose cone
  ctx.moveTo(16, -12);
  ctx.quadraticCurveTo(40, -7, 43, 0);
  ctx.quadraticCurveTo(40, 7, 16, 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = kart.trim;
  roundedRect(ctx, -6, -19, 24, 7, 3.5); ctx.fill();           // side pods
  roundedRect(ctx, -6, 12, 24, 7, 3.5); ctx.fill();
  ctx.fillRect(-33, -22, 8, 44);                               // wing plane
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(-33, -22, 8, 6);
  ctx.fillRect(-33, 16, 8, 6);
  // Racing stripe and number roundel.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  roundedRect(ctx, 2, -4.5, 34, 9, 4); ctx.fill();
  ctx.fillStyle = kart.trim;
  ctx.beginPath(); ctx.arc(24, 0, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 10px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.rosterIndex + 1), 24, 0.5);
  // Seat and driver.
  ctx.fillStyle = '#2b3038';
  roundedRect(ctx, -18, -11, 20, 22, 7); ctx.fill();
  ctx.fillStyle = kart.trim;
  ctx.beginPath(); ctx.ellipse(-6, 0, 10, 12, 0, 0, Math.PI * 2); ctx.fill(); // shoulders
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.body;
  ctx.beginPath(); ctx.arc(-4, 0, 10.5, -0.7, 0.7); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#22303e';
  roundedRect(ctx, 1, -7, 6, 14, 3); ctx.fill();               // visor
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-8, -5, 4.5, 2.6, -0.6, 0, Math.PI * 2); ctx.fill();

  ctx.restore();

  // Shield bubble / comet aura, drawn over the kart.
  if (kart.shieldTimer > 0) {
    const pulse = 1 + Math.sin(time * 6 + kart.rosterIndex) * 0.05;
    ctx.strokeStyle = 'rgba(120,220,255,0.9)';
    ctx.lineWidth = 3.4;
    ctx.fillStyle = 'rgba(120,220,255,0.16)';
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 40 * pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 34 * pulse, time * 2.2, time * 2.2 + 1.7); ctx.stroke();
  }
  if (kart.cometTimer > 0) {
    ctx.strokeStyle = 'rgba(255,217,61,0.95)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 42 + Math.sin(time * 9) * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd93d';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', kart.x, kart.y - 48);
  }
  if (kart.spinTimer > 0) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + i * (Math.PI * 2 / 3);
      ctx.fillText('✦', kart.x + Math.cos(a) * 26, kart.y - 30 + Math.sin(a) * 7);
    }
  }
  // Name plate for rivals (the player has the gold arrow instead).
  if (!kart.isPlayer) {
    ctx.font = '800 12px system-ui, sans-serif';
    const w = ctx.measureText(kart.name).width + 16;
    ctx.fillStyle = 'rgba(14,34,48,0.72)';
    roundedRect(ctx, kart.x - w / 2, kart.y - 52, w, 18, 9); ctx.fill();
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(kart.x - w / 2 + 10, kart.y - 43, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(kart.name, kart.x + 5, kart.y - 42.5);
  }
}
