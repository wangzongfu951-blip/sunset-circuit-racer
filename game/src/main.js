// Entry point: wires the canvas, input and audio to the race, runs the
// fixed-step loop, and handles the screenshot scenes used to capture
// the entry's pictures (?shot=start|play|end&seed=N).

import { STEP } from './config.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { makeRace, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE, SCREEN_TITLE } from './game.js';
import { stageShot } from './shots.js';
import { speedOf } from './cars.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');

const audio = makeAudio();
const game = makeRace(seed, audio);
const { race } = game;

const input = makeInput(canvas, () => race.player.angle);

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function view() {
  return { width: canvas.width, height: canvas.height };
}

function handleButtons() {
  game.layoutButtons(view());
  const clicked = input.consume('clicked');
  if (race.screen === SCREEN_TITLE) {
    if (input.consume('startPressed') || game.inside(race.startButton, clicked)) {
      audio.unlock();
      game.startRace();
      status.textContent = 'Race starting';
    }
  } else if (race.screen === SCREEN_FINISH) {
    if (input.consume('restartPressed') || game.inside(race.restartButton, clicked)) {
      audio.unlock();
      game.startRace();
      status.textContent = 'Race restarting';
    }
  } else if (race.screen === SCREEN_RACE && input.consume('restartPressed')) {
    game.startRace();
  }
  if (input.consume('pausePressed') && (race.screen === SCREEN_RACE || race.screen === SCREEN_COUNTDOWN)) {
    race.paused = !race.paused;
  }
  if (input.consume('mutePressed')) {
    const muted = audio.toggleMute();
    status.textContent = muted ? 'Sound off' : 'Sound on';
  }
}

if (shot) {
  stageShot(shot, game);
  game.layoutButtons(view());
  game.draw(ctx, view());
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let elapsed = (now - last) / 1000;
    last = now;
    if (elapsed > 0.25) elapsed = 0.25;
    handleButtons();
    if (!race.paused) {
      accumulator += elapsed;
      const driving = input.read();
      let steps = 0;
      while (accumulator >= STEP && steps < 8) {
        game.step(STEP, driving);
        accumulator -= STEP;
        steps++;
      }
      if (steps === 8) accumulator = 0;
    }
    game.layoutButtons(view());
    game.draw(ctx, view());
    const running = race.screen === SCREEN_RACE;
    audio.setEngine(Math.min(1, speedOf(race.player) / 540), race.boosting, running && !race.paused);
    if (running) status.textContent = `Lap ${Math.min(race.player.lap, 3)} of 3, position ${race.position} of ${race.cars.length}`;
  }
  requestAnimationFrame(frame);
}
