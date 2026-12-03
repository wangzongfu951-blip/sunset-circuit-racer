// Screenshot scenes behind ?shot=start|play|end. Each scene plays the
// real race forward with fixed steps: the rival driver pilots the
// player car, so the frame is a genuine moment of the game and the
// same seed always gives the same picture.

import { STEP } from './config.js';
import { SCREEN_FINISH, SCREEN_RACE } from './game.js';

const PLAY_SECONDS = 42;
const END_LIMIT_SECONDS = 600;

export function stageShot(name, game) {
  const { race, step, startRace } = game;
  if (name !== 'play' && name !== 'end') {
    // Title screen over the grid, camera settled on the player car.
    for (let i = 0; i < 30; i++) step(STEP, { throttle: 0, steer: 0, nitro: false });
    return;
  }
  race.autopilot = true;
  startRace();
  // Burn through the countdown.
  let guard = 0;
  while (race.screen !== SCREEN_RACE && guard++ < 600) step(STEP, { throttle: 0, steer: 0, nitro: false });
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const steps = Math.floor(limit / STEP);
  for (let i = 0; i < steps; i++) {
    // The autopilot driver boosts on straights when the tank allows.
    const input = { throttle: 0, steer: 0, nitro: race.nitro > 45 };
    step(STEP, input);
    if (race.screen === SCREEN_FINISH) break;
  }
  // Let the camera and particles settle for a clean frame.
  for (let i = 0; i < 20; i++) step(STEP, { throttle: 0, steer: 0, nitro: false });
}
