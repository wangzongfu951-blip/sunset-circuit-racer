// Sunset Circuit: shared constants for the whole game.
// World units are pixels in a 2600x2000 top-down world. Speeds are px/s;
// the HUD converts them to km/h with SPEED_TO_KMH so the numbers read
// like a real dashboard while the physics stays in world units.

export const WORLD = { width: 2600, height: 2000 };
export const STEP = 1 / 60;
export const LAPS = 3;
export const RIVALS = 5;
export const SPEED_TO_KMH = 0.52;

export const CAR = {
  length: 38,
  width: 20,
  radius: 17,
  engine: 460,        // px/s^2 at full throttle
  brake: 620,         // px/s^2 braking / reversing
  reverseMax: 130,
  topSpeed: 540,      // px/s on asphalt
  offroadTop: 230,    // px/s cap on grass and sand
  nitroTopBonus: 150, // extra top speed while boosting
  nitroEngine: 340,   // extra acceleration while boosting
  gripRoad: 9.5,      // lateral velocity decay rate on asphalt
  gripOff: 3.2,       // lateral decay off track (slidey)
  drag: 0.55,         // quadratic-ish rolling drag coefficient
  steerRate: 2.9,     // rad/s at the sweet spot
};

export const TRACK = {
  halfWidth: 88,
  runoff: 58,         // gravel band beyond the asphalt before the barrier
  samples: 720,       // centreline samples around the whole lap
};

export const COLORS = {
  asphalt: '#3d434d',
  asphaltLight: '#474e59',
  kerbRed: '#cf3f38',
  kerbWhite: '#f2efe6',
  grass: '#2f7d57',
  grassDark: '#2a724f',
  sand: '#dfc68d',
  gravel: '#c9b183',
  water: '#1b6a86',
  waterLight: '#2b86a6',
  ink: '#14202b',
  paper: '#fdf6e3',
  player: '#ff7a1a',
  rivals: ['#2f7fe0', '#8b5cf6', '#22b573', '#e84a8a', '#f2c230'],
  nitro: '#37e0ff',
};

export const NITRO = {
  max: 100,
  start: 55,
  drain: 38,    // per second while boosting
  pickup: 42,   // gained from one can
  respawn: 18,  // seconds before a can comes back
};
