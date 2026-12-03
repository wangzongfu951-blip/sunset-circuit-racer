// Race state: grid placement, countdown, lap and position tracking,
// nitro pickups, camera with trauma shake, and the finish. The game
// steps at a fixed rate so screenshot scenes are reproducible.

import { COLORS, LAPS, NITRO, RIVALS, STEP } from './config.js';
import { makeRandom, range } from './random.js';
import { buildTrack, pointAt, sDelta } from './track.js';
import { autopilotInput, collideCars, makeCar, rivalInput, speedOf, stepCar } from './cars.js';
import { drawCar, drawMinimap, drawPickup, makeParticles, prerenderWorld } from './render.js';
import { drawFinish, drawHud, drawPaused, drawTitle } from './hud.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISH = 'finish';

const RIVAL_NAMES = ['Vex', 'Mira', 'Otto', 'Sable', 'Rune'];

export function makeRace(seed, audio) {
  const track = buildTrack();
  const worldCanvas = prerenderWorld(track, seed);
  const particles = makeParticles();
  const next = makeRandom(seed * 31 + 7);

  const race = {
    seed, track, worldCanvas, particles, audio, next,
    screen: SCREEN_TITLE,
    paused: false,
    cars: [],
    player: null,
    pickups: [],
    time: 0,
    countdown: 0,
    countdownStep: -1,
    lapStart: 0,
    bestLap: Infinity,
    lastLap: Infinity,
    finishTime: 0,
    position: 1,
    nitro: NITRO.start,
    boosting: false,
    message: '',
    messageColor: '',
    messageAge: 0,
    messageUntil: 0,
    trauma: 0,
    hitStop: 0,
    camera: { x: 0, y: 0, zoom: 1 },
    startButton: { x: 0, y: 0, w: 280, h: 58 },
    restartButton: { x: 0, y: 0, w: 280, h: 58 },
    wrongWayTime: 0,
    autopilot: false,
  };

  function placeOnGrid() {
    race.cars = [];
    const slots = [];
    for (let i = 0; i < RIVALS + 1; i++) {
      const back = pointAt(track, -70 - Math.floor(i / 2) * 62);
      const lane = (i % 2 === 0 ? -1 : 1) * 34;
      slots.push({ x: back.x + back.nx * lane, y: back.y + back.ny * lane, angle: Math.atan2(back.ty, back.tx) });
    }
    // Player starts at the back of the grid: overtaking is the game.
    const playerSlot = slots[slots.length - 1];
    race.player = makeCar(playerSlot.x, playerSlot.y, playerSlot.angle, COLORS.player, 'You', true);
    race.cars.push(race.player);
    for (let i = 0; i < RIVALS; i++) {
      const slot = slots[i];
      const car = makeCar(slot.x, slot.y, slot.angle, COLORS.rivals[i], RIVAL_NAMES[i], false);
      car.skill = range(next, 0.9, 0.985);
      car.lane = range(next, -38, 38);
      race.cars.push(car);
    }
    for (const car of race.cars) {
      const near = pointAt(track, 0);
      car.sIndex = near.index;
      car.s = -70 - Math.floor(race.cars.indexOf(car) / 2) * 62;
      car.progress = car.s;
      car.lap = 1;
    }
    race.pickups = [];
    for (let i = 0; i < 8; i++) {
      const at = pointAt(track, (track.length / 8) * i + track.length / 16);
      const lane = (i % 2 === 0 ? -1 : 1) * 40;
      race.pickups.push({
        x: at.x + at.nx * lane, y: at.y + at.ny * lane,
        active: true, timer: 0, phase: i * 1.7,
      });
    }
  }

  function reset() {
    placeOnGrid();
    race.screen = SCREEN_TITLE;
    race.paused = false;
    race.time = 0;
    race.bestLap = Infinity;
    race.lastLap = Infinity;
    race.finishTime = 0;
    race.nitro = NITRO.start;
    race.boosting = false;
    race.trauma = 0;
    race.hitStop = 0;
    race.message = '';
    race.position = race.cars.length;
    const p = race.player;
    race.camera.x = p.x;
    race.camera.y = p.y;
    race.camera.zoom = 1;
  }

  function startRace() {
    placeOnGrid();
    race.screen = SCREEN_COUNTDOWN;
    race.countdown = 3.6;
    race.countdownStep = -1;
    race.time = 0;
    race.bestLap = Infinity;
    race.lastLap = Infinity;
    race.nitro = NITRO.start;
    race.message = '';
    race.trauma = 0;
  }

  function say(text, color, seconds) {
    race.message = text;
    race.messageColor = color || COLORS.paper;
    race.messageAge = 0;
    race.messageUntil = race.time + seconds;
  }

  function updateProgress(car, oldS) {
    // car.s was refreshed by stepCar via nearest(); unwrap it against
    // the position before the step to accumulate total progress.
    const delta = sDelta(track, oldS, car.s);
    car.progress += delta;
    const lapFloat = car.progress / track.length;
    const newLap = Math.floor(lapFloat) + 1;
    if (newLap > car.lap) {
      car.lap = newLap;
      if (car.isPlayer && race.screen === SCREEN_RACE) {
        const lapTime = race.time - race.lapStart;
        race.lapStart = race.time;
        if (lapTime > 5) {
          race.lastLap = lapTime;
          if (lapTime < race.bestLap) race.bestLap = lapTime;
        }
        if (car.lap === LAPS) { say('FINAL LAP', '#ffd84d', 2.2); audio.lap(); }
        else if (car.lap <= LAPS) { say(`LAP ${car.lap}`, COLORS.paper, 1.6); audio.lap(); }
      }
    }
    if (!car.finished && car.progress >= track.length * LAPS) {
      car.finished = true;
      car.finishTime = race.time;
      if (car.isPlayer) {
        race.finishTime = race.time;
        race.screen = SCREEN_FINISH;
        audio.finish();
        particles.burst(car.x, car.y, 46, '#ffd84d', 260, 1.1, 4, next);
        particles.burst(car.x, car.y, 30, COLORS.player, 200, 1.0, 4, next);
      }
    }
  }

  function rankCars() {
    const sorted = [...race.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    race.position = sorted.indexOf(race.player) + 1;
    return sorted;
  }

  function step(dt, playerInput) {
    const events = [];
    if (race.hitStop > 0) {
      race.hitStop -= dt;
      particles.step(dt);
      return;
    }
    if (race.screen === SCREEN_COUNTDOWN) {
      race.countdown -= dt;
      race.messageAge += dt;
      const stepIndex = Math.ceil(race.countdown);
      if (stepIndex !== race.countdownStep && stepIndex >= 1 && stepIndex <= 3) {
        race.countdownStep = stepIndex;
        say(String(stepIndex), COLORS.paper, 0.9);
        audio.beep(false);
      }
      if (race.countdown <= 0) {
        race.screen = SCREEN_RACE;
        race.lapStart = 0;
        say('GO!', '#7dff8a', 1.1);
        audio.beep(true);
      }
      // Cars sit on the grid during the countdown.
      for (const car of race.cars) stepCar(car, { throttle: 0, steer: 0, nitro: false }, dt, track, events);
      particles.step(dt);
      return;
    }
    if (race.screen !== SCREEN_RACE && race.screen !== SCREEN_FINISH) {
      particles.step(dt);
      return;
    }

    if (race.screen === SCREEN_RACE) race.time += dt;
    if (race.message && race.time > race.messageUntil) race.message = '';
    race.messageAge += dt;

    // Player.
    const p = race.player;
    let input = playerInput;
    if (race.autopilot) input = autopilotInput(p, track, race.cars);
    const wantsBoost = input.nitro && race.nitro > 0 && input.throttle > 0;
    race.boosting = wantsBoost;
    if (wantsBoost) race.nitro = Math.max(0, race.nitro - NITRO.drain * dt);
    const prevS = p.s;
    stepCar(p, { ...input, nitro: wantsBoost }, dt, track, events);
    updateProgress(p, prevS);

    // Rivals keep racing even after the player finishes, so the
    // finish screen sits over a living circuit.
    for (const car of race.cars) {
      if (car.isPlayer) continue;
      const rival = rivalInput(car, track, race.cars, p.progress);
      const oldS = car.s;
      stepCar(car, rival, dt, track, events);
      updateProgress(car, oldS);
    }

    for (let i = 0; i < race.cars.length; i++) {
      for (let j = i + 1; j < race.cars.length; j++) collideCars(race.cars[i], race.cars[j], events);
    }

    // Pickups.
    for (const pickup of race.pickups) {
      if (!pickup.active) {
        pickup.timer -= dt;
        if (pickup.timer <= 0) pickup.active = true;
        continue;
      }
      const dx = p.x - pickup.x;
      const dy = p.y - pickup.y;
      if (dx * dx + dy * dy < 30 * 30) {
        pickup.active = false;
        pickup.timer = NITRO.respawn;
        race.nitro = Math.min(NITRO.max, race.nitro + NITRO.pickup);
        audio.pickup();
        particles.burst(pickup.x, pickup.y, 16, COLORS.nitro, 150, 0.55, 3.4, next);
      }
    }

    // Dust and boost flames.
    if (p.offroad && speedOf(p) > 90 && next() < 0.7) {
      particles.emit(p.x, p.y, -p.vx * 0.2 + range(next, -30, 30), -p.vy * 0.2 + range(next, -30, 30), 0.5, 4.5, '#cbb98d', 2.5);
    }
    if (race.boosting) {
      const bx = p.x - Math.cos(p.angle) * 22;
      const by = p.y - Math.sin(p.angle) * 22;
      particles.emit(bx, by, -p.vx * 0.35, -p.vy * 0.35, 0.3, 4, COLORS.nitro, 3);
    }

    // Events -> juice and sound.
    for (const event of events) {
      if (event.type === 'barrier' && event.car.isPlayer) {
        race.trauma = Math.min(1, race.trauma + 0.25 + event.strength * 0.4);
        race.hitStop = Math.max(race.hitStop, 0.045);
        audio.bump(event.strength);
        particles.burst(event.car.x, event.car.y, 12, '#ffd84d', 190, 0.45, 3, next);
      } else if (event.type === 'bump') {
        const involvesPlayer = event.car.isPlayer || event.other.isPlayer;
        if (involvesPlayer) {
          race.trauma = Math.min(1, race.trauma + 0.2 + event.strength * 0.3);
          race.hitStop = Math.max(race.hitStop, 0.035);
          audio.bump(event.strength);
        }
        particles.burst((event.car.x + event.other.x) / 2, (event.car.y + event.other.y) / 2, 9, '#ffe9a8', 150, 0.4, 2.8, next);
      } else if (event.type === 'offroad' && event.car.isPlayer) {
        race.trauma = Math.min(1, race.trauma + 0.12);
      }
    }
    race.trauma = Math.max(0, race.trauma - dt * 1.7);

    // Wrong-way nudge: heading against the track direction at speed.
    const sm = track.samples[p.sIndex];
    const headingDot = Math.cos(p.angle) * sm.tx + Math.sin(p.angle) * sm.ty;
    if (headingDot < -0.55 && speedOf(p) > 110) {
      race.wrongWayTime += dt;
      if (race.wrongWayTime > 0.8 && race.message !== 'WRONG WAY') say('WRONG WAY', '#ff6b5e', 1.2);
    } else {
      race.wrongWayTime = 0;
    }

    rankCars();
    particles.step(dt);

    // Camera: smooth follow with velocity lookahead, speed zoom, shake.
    const cam = race.camera;
    const lookX = p.x + p.vx * 0.32;
    const lookY = p.y + p.vy * 0.32;
    const blend = Math.min(1, dt * 5.5);
    cam.x += (lookX - cam.x) * blend;
    cam.y += (lookY - cam.y) * blend;
    const targetZoom = 1 - Math.min(0.16, speedOf(p) / 540 * 0.16) - (race.boosting ? 0.03 : 0);
    cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 3);
  }

  function draw(ctx, view) {
    const { width, height } = view;
    const cam = race.camera;
    const shake = race.trauma * race.trauma;
    const t = race.time;
    const shakeX = shake * 16 * (Math.sin(t * 47.3) + Math.sin(t * 31.7) * 0.6);
    const shakeY = shake * 16 * (Math.cos(t * 41.9) + Math.sin(t * 27.3) * 0.6);

    ctx.fillStyle = '#245c3f';
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    ctx.drawImage(worldCanvas, 0, 0);
    for (const pickup of race.pickups) drawPickup(ctx, pickup, t);
    particles.draw(ctx);
    // Draw rivals first, player last so it stays readable in a pack.
    for (const car of race.cars) if (!car.isPlayer) drawCar(ctx, car, false);
    drawCar(ctx, race.player, race.boosting);
    ctx.restore();

    drawMinimap(ctx, track, race.cars, width - 248, 16, 232, 176);
    drawHud(ctx, view, race);
    if (race.screen === SCREEN_TITLE) drawTitle(ctx, view, race);
    if (race.screen === SCREEN_FINISH) drawFinish(ctx, view, race);
    if (race.paused) drawPaused(ctx, view);
  }

  function layoutButtons(view) {
    race.startButton.x = view.width / 2 - race.startButton.w / 2;
    race.startButton.y = view.height * 0.16 + 218;
    race.restartButton.x = view.width / 2 - race.restartButton.w / 2;
    race.restartButton.y = view.height * 0.18 + 216;
  }

  function inside(button, point) {
    return point && point.x >= button.x && point.x <= button.x + button.w && point.y >= button.y && point.y <= button.y + button.h;
  }

  reset();
  return { race, step, draw, reset, startRace, layoutButtons, inside, STEP };
}
