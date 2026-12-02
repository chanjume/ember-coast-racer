// The screenshot scenes behind ?shot=start|play|drift|end. Each one plays the real rules
// forward from a fresh world, steered by the same autopilot the rivals use, so the frame is what
// a real race looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** Start: the grid under the countdown lights, just before GO. */
const START_SECONDS = 2.4;
/** Play (the cover): mid-race on lap 2, the pack bunched through the S-curves. */
const PLAY_SECONDS = 20;
/** Drift: run until the player's tyres are smoking through a corner, or give up after 2 minutes. */
const DRIFT_LIMIT_SECONDS = 120;
/** End: race the full 3 laps to the chequered flag and the results board. */
const END_LIMIT_SECONDS = 300;

function drive(world) {
  const drive = world.playerDrive();
  return world.step(STEP, drive.steer, drive.throttle);
}

/**
 * Set `world` to the named scene (start, play, drift or end; any other name is start) and
 * return the screen to draw over it and the best lap to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) drive(world);
    const playerLaps = world.state.cars[0].lapTimes;
    const playerBest = playerLaps.length > 0 ? Math.min(...playerLaps) * 1000 : 0;
    return { screen: SCREEN_PLAY, best: playerBest };
  }
  if (name === 'drift') {
    for (let index = 0; index < DRIFT_LIMIT_SECONDS / STEP; index += 1) {
      drive(world);
      // Wait for the player's own car to be sliding, with smoke in the air.
      const smoking = world.state.smoke.filter((p) => p.active && p.kind === 0).length;
      if (world.state.cars[0].drifting && smoking >= 10) break;
    }
    const playerLaps = world.state.cars[0].lapTimes;
    const playerBest = playerLaps.length > 0 ? Math.min(...playerLaps) * 1000 : 0;
    return { screen: SCREEN_PLAY, best: playerBest };
  }
  if (name === 'end') {
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      drive(world);
      if (world.state.cars[0].finished) break;
    }
    // Let the rest of the pack finish so the results board is full.
    for (let index = 0; index < 40 / STEP; index += 1) {
      if (world.state.phase === 'over') break;
      drive(world);
    }
    const playerLaps = world.state.cars[0].lapTimes;
    const playerBest = playerLaps.length > 0 ? Math.min(...playerLaps) * 1000 : 0;
    return { screen: SCREEN_OVER, best: playerBest };
  }
  // Start: hold the grid under the lights as the countdown runs.
  for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, 0, 0);
  return { screen: SCREEN_PLAY, best: 0 };
}
