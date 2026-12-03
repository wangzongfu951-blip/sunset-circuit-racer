// Heads-up display and screens, all drawn on the canvas so screenshots
// carry the lap counter, position, speed readout and race messages
// exactly as a player sees them.

import { COLORS, LAPS, SPEED_TO_KMH } from './config.js';
import { speedOf } from './cars.js';

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, alpha = 0.68) {
  ctx.fillStyle = `rgba(16,28,38,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
}

export function drawHud(ctx, view, race) {
  const { width, height } = view;
  const player = race.player;
  const kmh = Math.round(Math.abs(speedOf(player)) * SPEED_TO_KMH);

  panel(ctx, 16, 16, 196, 86);
  ctx.fillStyle = COLORS.paper;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('LAP', 30, 42);
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText(`${Math.min(player.lap, LAPS)}/${LAPS}`, 72, 46);
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('POS', 30, 80);
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillStyle = race.position === 1 ? '#ffd84d' : COLORS.paper;
  ctx.fillText(`${race.position}/${race.cars.length}`, 72, 84);

  panel(ctx, width / 2 - 104, 16, 208, 62);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.paper;
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText(formatTime(race.time), width / 2, 48);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(253,246,227,0.8)';
  ctx.fillText(`best lap ${formatTime(race.bestLap)}`, width / 2, 68);

  panel(ctx, width - 224, height - 118, 208, 102);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.paper;
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText(String(kmh), width - 86, height - 52);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('km/h', width - 32, height - 52);
  ctx.fillStyle = 'rgba(253,246,227,0.25)';
  ctx.fillRect(width - 208, height - 36, 176, 10);
  const speedFrac = Math.min(1, kmh / 340);
  ctx.fillStyle = race.boosting ? COLORS.nitro : COLORS.player;
  ctx.fillRect(width - 208, height - 36, 176 * speedFrac, 10);

  panel(ctx, 16, height - 92, 196, 76);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.paper;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('NITRO  [SPACE]', 30, height - 62);
  ctx.fillStyle = 'rgba(253,246,227,0.25)';
  ctx.fillRect(30, height - 50, 168, 14);
  ctx.fillStyle = COLORS.nitro;
  ctx.fillRect(30, height - 50, 168 * (race.nitro / 100), 14);

  if (race.message) {
    const age = race.messageAge;
    const scale = age < 0.18 ? 0.7 + (age / 0.18) * 0.3 : 1;
    ctx.save();
    ctx.translate(width / 2, height * 0.34);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(16,28,38,0.85)';
    ctx.strokeText(race.message, 0, 0);
    ctx.fillStyle = race.messageColor || COLORS.paper;
    ctx.fillText(race.message, 0, 0);
    ctx.restore();
  }
}

export function drawTitle(ctx, view, race) {
  const { width, height } = view;
  ctx.fillStyle = 'rgba(10,20,28,0.45)';
  ctx.fillRect(0, 0, width, height);
  const bw = Math.min(620, width - 48);
  const bx = (width - bw) / 2;
  const by = height * 0.16;
  panel(ctx, bx, by, bw, 300, 0.86);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.player;
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText('SUNSET CIRCUIT', width / 2, by + 76);
  ctx.fillStyle = COLORS.paper;
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('Three laps. Six cars. One coastal circuit at golden hour.', width / 2, by + 112);
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(253,246,227,0.88)';
  ctx.fillText('WASD / arrows to drive  -  SPACE for nitro  -  hold the mouse to steer', width / 2, by + 152);
  ctx.fillText('Grab the blue N cans to refill nitro. Grass is slow, gravel bites.', width / 2, by + 178);
  ctx.fillText('Cross the chequered line three times to finish.', width / 2, by + 204);
  const btn = race.startButton;
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#20140a';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('START RACE', width / 2, btn.y + 39);
  ctx.fillStyle = 'rgba(253,246,227,0.75)';
  ctx.font = '500 14px system-ui, sans-serif';
  ctx.fillText('or press ENTER', width / 2, btn.y + btn.h + 26);
}

export function drawFinish(ctx, view, race) {
  const { width, height } = view;
  ctx.fillStyle = 'rgba(10,20,28,0.5)';
  ctx.fillRect(0, 0, width, height);
  const bw = Math.min(560, width - 48);
  const bx = (width - bw) / 2;
  const by = height * 0.18;
  panel(ctx, bx, by, bw, 316, 0.88);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.paper;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(race.position === 1 ? 'YOU WIN!' : `FINISHED P${race.position}`, width / 2, by + 66);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText(`Race time  ${formatTime(race.finishTime)}`, width / 2, by + 112);
  ctx.fillText(`Best lap  ${formatTime(race.bestLap)}`, width / 2, by + 142);
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(253,246,227,0.88)';
  const verdict = race.position === 1
    ? 'Clean lines, brave braking. The sunset is yours.'
    : race.position <= 3
      ? 'On the podium. One cleaner lap takes the win.'
      : 'The pack got away. Brake later, boost earlier.';
  ctx.fillText(verdict, width / 2, by + 180);
  const btn = race.restartButton;
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.fillStyle = '#20140a';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('RACE AGAIN', width / 2, btn.y + 37);
  ctx.fillStyle = 'rgba(253,246,227,0.75)';
  ctx.font = '500 14px system-ui, sans-serif';
  ctx.fillText('or press R', width / 2, btn.y + btn.h + 26);
}

export function drawPaused(ctx, view) {
  ctx.fillStyle = 'rgba(10,20,28,0.55)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.paper;
  ctx.font = '900 48px system-ui, sans-serif';
  ctx.fillText('PAUSED', view.width / 2, view.height / 2);
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillText('Press P to keep racing', view.width / 2, view.height / 2 + 40);
}
