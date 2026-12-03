// Cars: arcade physics (forward/lateral velocity split with grip),
// off-track slowdown, barrier bounce, car-to-car bumps, and the rival
// driver that follows the centreline with curvature-based braking.

import { CAR, TRACK } from './config.js';
import { nearest, pointAt } from './track.js';

export function makeCar(x, y, angle, color, name, isPlayer) {
  return {
    x, y, angle,
    vx: 0, vy: 0,
    color, name, isPlayer,
    sIndex: 0, s: 0, lateral: 0, offroad: false,
    lap: 1, progress: 0, finished: false, finishTime: 0,
    steerVis: 0, wheelSpin: 0,
    skill: 1, lane: 0,
    bumpCooldown: 0,
  };
}

export function speedOf(car) {
  return Math.hypot(car.vx, car.vy);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * One physics step. `input` is {throttle: -1..1, steer: -1..1, nitro: bool}.
 * `events` collects {type:'barrier'|'offroad', car} for sound and juice.
 */
export function stepCar(car, input, dt, track, events) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const lx = -fy;
  const ly = fx;
  let forward = car.vx * fx + car.vy * fy;
  let lateral = car.vx * lx + car.vy * ly;

  const boosting = input.nitro && input.throttle > 0;
  const top = (car.offroad ? CAR.offroadTop : CAR.topSpeed) + (boosting ? CAR.nitroTopBonus : 0);

  if (input.throttle > 0) {
    const power = CAR.engine + (boosting ? CAR.nitroEngine : 0);
    forward += power * input.throttle * dt * (forward < top ? 1 : 0);
  } else if (input.throttle < 0) {
    if (forward > 8) forward -= CAR.brake * dt;
    else forward = Math.max(-CAR.reverseMax, forward + CAR.brake * 0.55 * input.throttle * dt);
  }

  // Steering bites hardest at moderate speed and fades at a standstill
  // and near top speed, so the car feels planted rather than twitchy.
  const speedFactor = Math.min(1, Math.abs(forward) / 140) * (1 - Math.min(0.45, Math.abs(forward) / CAR.topSpeed * 0.45));
  const direction = forward < -1 ? -1 : 1;
  car.angle += input.steer * CAR.steerRate * speedFactor * direction * dt;
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);

  // Grip kills sideways slide; off track the car keeps sliding.
  const grip = car.offroad ? CAR.gripOff : CAR.gripRoad;
  lateral *= Math.exp(-grip * dt);
  // Rolling drag, stronger off road.
  const drag = CAR.drag * (car.offroad ? 2.6 : 1);
  forward -= forward * drag * dt * (Math.abs(forward) / CAR.topSpeed + 0.25);
  if (forward > top) forward = Math.max(top, forward - 260 * dt);

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * forward + (-nfy) * lateral;
  car.vy = nfy * forward + nfx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.wheelSpin += forward * dt * 0.14;
  if (car.bumpCooldown > 0) car.bumpCooldown -= dt;

  // Where are we on the circuit?
  const near = nearest(track, car.x, car.y, car.sIndex);
  car.sIndex = near.index;
  car.s = near.s;
  car.lateral = near.lateral;
  const wasOff = car.offroad;
  car.offroad = Math.abs(near.lateral) > TRACK.halfWidth;
  if (car.offroad && !wasOff && speedOf(car) > 120) events.push({ type: 'offroad', car });

  // Barrier at the edge of the gravel: push back in and bounce.
  const limit = TRACK.halfWidth + TRACK.runoff;
  if (Math.abs(near.lateral) > limit) {
    const sm = track.samples[near.index];
    const sign = Math.sign(near.lateral);
    const along = (car.x - sm.x) * sm.tx + (car.y - sm.y) * sm.ty;
    car.x = sm.x + sm.nx * sign * limit + sm.tx * along;
    car.y = sm.y + sm.ny * sign * limit + sm.ty * along;
    const vn = car.vx * sm.nx + car.vy * sm.ny;
    if (vn * sign > 0) {
      car.vx -= sm.nx * vn * 1.45;
      car.vy -= sm.ny * vn * 1.45;
      car.vx *= 0.72;
      car.vy *= 0.72;
      if (car.bumpCooldown <= 0) {
        events.push({ type: 'barrier', car, strength: Math.min(1, Math.abs(vn) / 320) });
        car.bumpCooldown = 0.25;
      }
    }
  }
  return boosting;
}

/** Push two overlapping cars apart and trade a little momentum. */
export function collideCars(a, b, events) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const minDist = CAR.radius * 2;
  if (distSq === 0 || distSq >= minDist * minDist) return;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (minDist - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const impulse = -rel * 0.62;
    a.vx -= nx * impulse;
    a.vy -= ny * impulse;
    b.vx += nx * impulse;
    b.vy += ny * impulse;
    if (a.bumpCooldown <= 0 && b.bumpCooldown <= 0) {
      events.push({ type: 'bump', car: a, other: b, strength: Math.min(1, -rel / 300) });
      a.bumpCooldown = 0.3;
      b.bumpCooldown = 0.3;
    }
  }
}

/**
 * Rival driver: aim at a lookahead point on the centreline (shifted by
 * the car's lane), brake for the sharpest curvature ahead, and keep a
 * little distance from the car in front. Returns an input object.
 */
export function rivalInput(car, track, others, playerProgress) {
  const speed = speedOf(car);
  const lookahead = 90 + speed * 0.55;
  const target = pointAt(track, car.s + lookahead);
  const tx = target.x + target.nx * car.lane;
  const ty = target.y + target.ny * car.lane;
  const wanted = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(wanted - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Slow for corners: scan curvature over the next stretch.
  let sharpest = 0;
  for (let d = 60; d < 420; d += 60) {
    const c = Math.abs(pointAt(track, car.s + d).curve);
    if (c > sharpest) sharpest = c;
  }
  let skill = car.skill;
  // Gentle rubber-banding keeps the pack honest without feeling rigged.
  const gap = playerProgress - car.progress;
  if (gap > 700) skill += 0.045;
  else if (gap < -700) skill -= 0.04;
  const cornerSpeed = CAR.topSpeed * skill * (1 - Math.min(0.62, sharpest * 1.15));
  let throttle = speed < cornerSpeed ? 1 : (speed > cornerSpeed + 40 ? -0.6 : 0.15);

  // Lift off when right behind another car.
  for (const other of others) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const side = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
    if (ahead > 0 && ahead < 52 && side < 20 && speed > speedOf(other)) throttle = Math.min(throttle, 0.1);
  }
  return { throttle, steer, nitro: false };
}

/** The same driver, used to pilot the player car in screenshot scenes. */
export function autopilotInput(car, track, others) {
  return rivalInput(car, track, others, car.progress);
}
