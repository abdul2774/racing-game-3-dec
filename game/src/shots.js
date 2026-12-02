// The screenshot scenes behind ?shot=cover|start|corner|end. Each one plays the real rules
// forward from a fresh race, the player car driven by the same autopilot the rivals use, so the
// frame is what a real race looks like and the same seed always gives the same frame. The cover
// is staged just past the start/finish line on lap 2: the gantry, the lap counter, the speed and
// the position tower are all in the frame at once.
import { STEP } from './config.js';
import { SAMPLE_COUNT } from './track.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY } from './render.js';

const MAX_STEPS = 60 * 180;

function raceSteps(world, count, until) {
  const state = world.state;
  for (let i = 0; i < count; i += 1) {
    world.step(STEP, world.autopilot(state.cars[0]), false);
    if (until && until(state)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best time to show.
 * Any other name is the cover.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'start') {
    world.startCountdown();
    state.countdown = 3.3;
    return { screen: SCREEN_COUNTDOWN, best: 0 };
  }
  world.startCountdown();
  state.phase = 'race';
  if (name === 'end') {
    raceSteps(world, MAX_STEPS, (s) => s.phase === 'over');
    return { screen: SCREEN_OVER, best: state.raceTime * 1000 };
  }
  if (name === 'corner') {
    raceSteps(world, 60 * 45);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // Cover: lap 2, just past the finish line on the main straight, at full speed.
  raceSteps(world, MAX_STEPS, (s) => s.cars[0].progress >= SAMPLE_COUNT + 25);
  return { screen: SCREEN_PLAY, best: 0 };
}
