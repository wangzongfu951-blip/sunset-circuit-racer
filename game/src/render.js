// Rendering: the static circuit is painted once onto an offscreen
// canvas (grass, pond, gravel, asphalt, kerbs, start line, trees,
// grandstand); each frame only blits the camera window and draws the
// moving parts: pickups, pooled particles and the cars.

import { CAR, COLORS, TRACK, WORLD } from './config.js';
import { makeRandom, range } from './random.js';
import { nearest, pointAt } from './track.js';

function traceCentreline(ctx, track) {
  const samples = track.samples;
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
}

function strokeTrack(ctx, track, width, style) {
  traceCentreline(ctx, track);
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawKerbs(ctx, track) {
  const samples = track.samples;
  const step = 4;
  for (let i = 0; i < samples.length; i += step) {
    const a = samples[i];
    const b = samples[(i + step) % samples.length];
    ctx.strokeStyle = (i / step) % 2 === 0 ? COLORS.kerbRed : COLORS.kerbWhite;
    ctx.lineWidth = 9;
    ctx.lineCap = 'butt';
    for (const side of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * side * (TRACK.halfWidth + 3), a.y + a.ny * side * (TRACK.halfWidth + 3));
      ctx.lineTo(b.x + b.nx * side * (TRACK.halfWidth + 3), b.y + b.ny * side * (TRACK.halfWidth + 3));
      ctx.stroke();
    }
  }
}

function drawStartLine(ctx, track) {
  const at = pointAt(track, 0);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(Math.atan2(at.ty, at.tx));
  const cols = 8;
  const rows = 2;
  const cellW = (TRACK.halfWidth * 2) / cols;
  const cellH = 11;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#15181d' : '#f5f2e8';
      ctx.fillRect(-cellH, -TRACK.halfWidth + c * cellW, cellH, cellW);
    }
  }
  ctx.restore();
  // Grid slots behind the line.
  ctx.strokeStyle = 'rgba(245,242,232,0.75)';
  ctx.lineWidth = 3;
  for (let slot = 0; slot < 6; slot++) {
    const back = pointAt(track, -70 - Math.floor(slot / 2) * 62);
    const lane = (slot % 2 === 0 ? -1 : 1) * 34;
    const cx = back.x + back.nx * lane;
    const cy = back.y + back.ny * lane;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(back.ty, back.tx));
    ctx.strokeRect(-24, -15, 48, 30);
    ctx.restore();
  }
}

function drawScenery(ctx, track, seed) {
  const next = makeRandom(seed * 7919 + 13);
  // Infield pond.
  ctx.fillStyle = COLORS.water;
  ctx.beginPath();
  ctx.ellipse(1240, 980, 330, 210, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.waterLight;
  ctx.beginPath();
  ctx.ellipse(1180, 940, 220, 120, 0.4, 0, Math.PI * 2);
  ctx.fill();
  // Sand patch outside the hairpin.
  ctx.fillStyle = COLORS.sand;
  ctx.beginPath();
  ctx.ellipse(300, 700, 190, 150, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Trees, kept clear of the racing surface.
  let placed = 0;
  let guard = 0;
  while (placed < 150 && guard++ < 3000) {
    const x = range(next, 40, WORLD.width - 40);
    const y = range(next, 40, WORLD.height - 40);
    // Cheap clearance: test against every 12th sample.
    let clear = true;
    for (let i = 0; i < track.samples.length; i += 12) {
      const dx = x - track.samples[i].x;
      const dy = y - track.samples[i].y;
      if (dx * dx + dy * dy < (TRACK.halfWidth + 95) ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    const r = range(next, 14, 30);
    ctx.fillStyle = 'rgba(20,60,38,0.35)';
    ctx.beginPath(); ctx.arc(x + 5, y + 7, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#256b45';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#31915f';
    ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.62, 0, Math.PI * 2); ctx.fill();
    placed++;
  }

  // Grandstand along the start straight.
  const at = pointAt(track, 260);
  const gx = at.x + at.nx * -(TRACK.halfWidth + 150);
  const gy = at.y + at.ny * -(TRACK.halfWidth + 150);
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(Math.atan2(at.ty, at.tx));
  ctx.fillStyle = '#8a93a3';
  ctx.fillRect(-170, -34, 340, 68);
  for (let row = 0; row < 4; row++) {
    ctx.fillStyle = row % 2 ? '#a7b0bf' : '#98a2b3';
    ctx.fillRect(-162, -28 + row * 15, 324, 9);
  }
  ctx.fillStyle = '#cf3f38';
  ctx.fillRect(-176, -44, 352, 12);
  ctx.fillStyle = '#fdf6e3';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNSET CIRCUIT', 0, -34 + 58);
  ctx.restore();

  // Tyre stacks at the outside of a few corners.
  for (const s of [700, 2100, 3400, 4700, 5900]) {
    const p = pointAt(track, s);
    const side = p.curve >= 0 ? -1 : 1;
    for (let k = 0; k < 5; k++) {
      const cx = p.x + p.nx * side * (TRACK.halfWidth + 42) + p.tx * (k - 2) * 26;
      const cy = p.y + p.ny * side * (TRACK.halfWidth + 42) + p.ty * (k - 2) * 26;
      ctx.fillStyle = k % 2 ? '#20242b' : '#e8e4d8';
      ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a3f47';
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function prerenderWorld(track, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  const ctx = canvas.getContext('2d');

  // Mown grass bands.
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.fillStyle = COLORS.grassDark;
  for (let x = 0; x < WORLD.width; x += 260) ctx.fillRect(x, 0, 130, WORLD.height);

  drawScenery(ctx, track, seed);

  // Gravel runoff, kerbs, asphalt, centre dashes.
  strokeTrack(ctx, track, (TRACK.halfWidth + TRACK.runoff) * 2, COLORS.gravel);
  drawKerbs(ctx, track);
  strokeTrack(ctx, track, TRACK.halfWidth * 2, COLORS.asphalt);
  strokeTrack(ctx, track, TRACK.halfWidth * 2 - 14, COLORS.asphaltLight);
  ctx.setLineDash([26, 30]);
  strokeTrack(ctx, track, 3, 'rgba(245,242,232,0.35)');
  ctx.setLineDash([]);
  drawStartLine(ctx, track);
  return canvas;
}

// ---- particles (pooled) ----

export function makeParticles(capacity = 420) {
  const pool = [];
  for (let i = 0; i < capacity; i++) pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff', drag: 1 });
  let cursor = 0;
  function emit(x, y, vx, vy, life, size, color, drag = 2) {
    const p = pool[cursor];
    cursor = (cursor + 1) % capacity;
    p.active = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.maxLife = life; p.size = size; p.color = color; p.drag = drag;
  }
  function burst(x, y, count, color, speed, life, size, next) {
    for (let i = 0; i < count; i++) {
      const a = next() * Math.PI * 2;
      const v = speed * (0.3 + next() * 0.7);
      emit(x, y, Math.cos(a) * v, Math.sin(a) * v, life * (0.6 + next() * 0.7), size * (0.6 + next() * 0.8), color);
    }
  }
  function step(dt) {
    for (const p of pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
  function draw(ctx) {
    for (const p of pool) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  return { emit, burst, step, draw };
}

// ---- cars ----

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawCar(ctx, car, boosting) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(10,20,16,0.35)';
  roundedRect(ctx, -CAR.length / 2 + 3, -CAR.width / 2 + 5, CAR.length, CAR.width, 7);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#14171c';
  const wx = CAR.length / 2 - 9;
  const wy = CAR.width / 2 - 1;
  for (const [x, y] of [[wx, -wy], [wx, wy], [-wx, -wy], [-wx, wy]]) {
    ctx.save();
    ctx.translate(x, y);
    if (x > 0) ctx.rotate(car.steerVis * 0.45);
    ctx.fillRect(-5, -3, 10, 6);
    ctx.restore();
  }
  // Body.
  ctx.fillStyle = car.color;
  roundedRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
  ctx.fill();
  // Racing stripe and cockpit.
  ctx.fillStyle = 'rgba(253,246,227,0.9)';
  ctx.fillRect(-CAR.length / 2 + 3, -2.5, CAR.length - 6, 5);
  ctx.fillStyle = '#1d2733';
  roundedRect(ctx, -7, -6.5, 15, 13, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,220,255,0.75)';
  ctx.fillRect(3, -5, 4, 10);
  // Spoiler.
  ctx.fillStyle = '#20242b';
  ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 1, 5, CAR.width + 2);
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(CAR.length / 2 - 3, -CAR.width / 2 + 2, 3, 4);
  ctx.fillRect(CAR.length / 2 - 3, CAR.width / 2 - 6, 3, 4);
  if (boosting) {
    ctx.fillStyle = COLORS.nitro;
    ctx.beginPath();
    ctx.moveTo(-CAR.length / 2 - 2, -4);
    ctx.lineTo(-CAR.length / 2 - 16 - Math.sin(car.wheelSpin * 7) * 4, 0);
    ctx.lineTo(-CAR.length / 2 - 2, 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (car.isPlayer) {
    // Marker so the player can always find their car.
    ctx.fillStyle = '#fdf6e3';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 34);
    ctx.lineTo(car.x - 7, car.y - 46);
    ctx.lineTo(car.x + 7, car.y - 46);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawPickup(ctx, pickup, time) {
  if (!pickup.active) return;
  const pulse = 1 + Math.sin(time * 5 + pickup.phase) * 0.12;
  ctx.save();
  ctx.translate(pickup.x, pickup.y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(55,224,255,0.25)';
  ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = COLORS.nitro;
  roundedRect(ctx, -7, -11, 14, 22, 4);
  ctx.fill();
  ctx.fillStyle = '#0b4a5c';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, 1);
  ctx.restore();
}

/** Minimap: whole circuit outline with a dot per car. */
export function drawMinimap(ctx, track, cars, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(16,28,38,0.72)';
  roundedRect(ctx, x, y, w, h, 10);
  ctx.fill();
  const scale = Math.min((w - 18) / WORLD.width, (h - 18) / WORLD.height);
  const ox = x + (w - WORLD.width * scale) / 2;
  const oy = y + (h - WORLD.height * scale) / 2;
  ctx.strokeStyle = '#e8e4d8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const samples = track.samples;
  ctx.moveTo(ox + samples[0].x * scale, oy + samples[0].y * scale);
  for (let i = 4; i < samples.length; i += 4) ctx.lineTo(ox + samples[i].x * scale, oy + samples[i].y * scale);
  ctx.closePath();
  ctx.stroke();
  // Start tick.
  ctx.fillStyle = '#cf3f38';
  ctx.fillRect(ox + samples[0].x * scale - 2, oy + samples[0].y * scale - 5, 4, 10);
  for (const car of cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = COLORS.player;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export { nearest };
