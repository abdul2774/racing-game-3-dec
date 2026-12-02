// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, countdown, race, paused and race over.
//
// ?seed=N fixes the race. ?shot=cover|start|corner|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DRIFT, EVENT_FINISH, EVENT_LAP, EVENT_SCRAPE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 1.2);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownWhole = 4;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.startCountdown();
    screen = SCREEN_COUNTDOWN;
    lastCountdownWhole = 4;
    announce('Race starting. Three, two, one.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const totalMs = Math.round(world.state.raceTime * 1000);
    if (totalMs > 0 && (best === 0 || totalMs < best)) {
      best = totalMs;
      saveBest(best);
    }
    audio.fanfare();
    const pos = world.state.playerPosition;
    announce(`Race over. You finished ${pos === 1 ? 'first' : pos === 2 ? 'second' : pos === 3 ? 'third' : 'fourth'} in ${totalMs / 1000} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) startRace();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { throttle: 0, steer: 0 }, false);
      return;
    }
    if (screen === SCREEN_PAUSED) return;
    const drive = { throttle: input.throttle(), steer: input.steer() };
    const events = world.step(STEP, drive, false);
    const state = world.state;
    if (state.phase === 'countdown') {
      const whole = Math.ceil(state.countdown);
      if (whole !== lastCountdownWhole) {
        lastCountdownWhole = whole;
        audio.countBeep(whole <= 1);
      }
    }
    if (state.phase === 'race' && screen === SCREEN_COUNTDOWN) {
      screen = SCREEN_PLAY;
      audio.countBeep(true);
      announce(`Go! Lap 1 of ${LAPS}.`);
    }
    if (events & EVENT_LAP) {
      const lap = state.playerLap;
      state.message = lap >= LAPS ? 'FINAL LAP' : `LAP ${lap}`;
      state.messageTime = 1.4;
      announce(state.message);
    }
    if (events & EVENT_SCRAPE) audio.scrape();
    if (events & EVENT_FINISH) endRace();
    audio.update(state.playerSpeedKmh, state.cars[0].drifting, state.phase === 'race');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP && screen !== SCREEN_PAUSED) {
      step();
      accumulator -= STEP;
      if (screen === SCREEN_OVER) break;
    }
    if (screen === SCREEN_PAUSED) accumulator = 0;
    const screenForDraw = screen === SCREEN_COUNTDOWN ? SCREEN_COUNTDOWN : screen;
    renderer.draw(world.state, screenForDraw, best, now / 1000);
  }

  // Leaving the tab pauses a running race rather than letting the rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Neon Apex Circuit. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
