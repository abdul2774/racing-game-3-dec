// The race itself, with no drawing and no browser in it: four cars on the circuit, arcade
// physics with a tail that steps out, lap and position tracking, three rivals who chase the
// racing line and stay close, countdown and finish, skid marks and sparks. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.
import { CAR, FIELD, KMH_PER_PXS, LAPS, PLAYER, RIVALS, STEP, TRACK_HALF } from './config.js';
import { curvatureAhead, nearest, sampleAt, SAMPLE_COUNT, trackOffset } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_SCRAPE = 4;
export const EVENT_DRIFT = 8;

const TWO_PI = Math.PI * 2;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TWO_PI;
  while (d < -Math.PI) d += TWO_PI;
  return d;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** Grid slots: two columns behind the start/finish line, player on pole. */
const GRID = [
  { back: 12, lane: -20 }, { back: 12, lane: 20 },
  { back: 30, lane: -20 }, { back: 30, lane: 20 },
];

function makeCar(spec, isPlayer, index) {
  return {
    name: spec.name, color: spec.color, dark: spec.dark, isPlayer,
    maxSpeed: spec.maxSpeed ?? CAR.maxSpeed, skill: spec.skill ?? 1,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    sample: 0, progress: 0, lap: 1, finished: false, finishTime: 0,
    lapTimes: [], lapStart: 0, bestLap: 0,
    lane: 0, offTrack: false, drifting: false, scrape: 0,
  };
}

export function createWorld(random) {
  const cars = [makeCar(PLAYER, true, 0)];
  for (let i = 0; i < RIVALS.length; i += 1) cars.push(makeCar(RIVALS[i], false, i + 1));

  const skids = [];
  const sparks = [];
  const state = {
    cars, skids, sparks,
    phase: 'title', // title | countdown | race | over
    countdown: 0, raceTime: 0, overTime: 0,
    playerLap: 1, playerPosition: 1, playerSpeedKmh: 0,
    message: '', messageTime: 0,
  };

  function placeOnGrid() {
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const slot = GRID[i];
      const s = sampleAt(-slot.back);
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      car.x = s.x + nx * slot.lane;
      car.y = s.y + ny * slot.lane;
      car.angle = s.angle;
      car.vx = 0; car.vy = 0;
      car.sample = SAMPLE_COUNT - slot.back;
      car.progress = -slot.back;
      car.lap = 1; car.finished = false; car.finishTime = 0;
      car.lapTimes = []; car.lapStart = 0; car.bestLap = 0;
      car.lane = slot.lane; car.offTrack = false; car.drifting = false; car.scrape = 0;
    }
    state.raceTime = 0;
    state.playerLap = 1;
    state.playerPosition = 1;
    state.playerSpeedKmh = 0;
    skids.length = 0;
    sparks.length = 0;
  }

  function reset() {
    placeOnGrid();
    state.phase = 'title';
    state.countdown = 0;
    state.overTime = 0;
    state.message = '';
    state.messageTime = 0;
  }

  function startCountdown() {
    placeOnGrid();
    state.phase = 'countdown';
    state.countdown = 3.6;
    state.message = '';
  }

  /** The autopilot: chase a point up the road, brake early for corners. Returns {throttle, steer}. */
  function autopilot(car) {
    const speed = Math.hypot(car.vx, car.vy);
    const look = Math.round(12 + speed * 0.045);
    const target = sampleAt(car.sample + look);
    const laneTarget = car.isPlayer ? 0 : car.lane * 0.6;
    const nx = -Math.sin(target.angle);
    const ny = Math.cos(target.angle);
    const tx = target.x + nx * laneTarget;
    const ty = target.y + ny * laneTarget;
    const want = Math.atan2(ty - car.y, tx - car.x);
    const diff = angleDiff(want, car.angle);
    const steer = clamp(diff * 2.4, -1, 1);
    const curve = Math.abs(curvatureAhead(car.sample, 26));
    let targetSpeed = car.maxSpeed * car.skill;
    if (curve > 0.55) targetSpeed = Math.min(targetSpeed, 205);
    else if (curve > 0.3) targetSpeed = Math.min(targetSpeed, 295);
    else if (curve > 0.15) targetSpeed = Math.min(targetSpeed, 355);
    const throttle = speed < targetSpeed ? 1 : -0.6;
    return { throttle, steer };
  }

  function driveCar(car, dt, throttle, steer, locked) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    let fSpeed = car.vx * fx + car.vy * fy;
    if (locked) { throttle = 0; steer = 0; }
    if (throttle > 0) fSpeed += CAR.accel * dt * throttle;
    else if (throttle < 0) {
      if (fSpeed > 30) fSpeed += CAR.brake * dt * throttle;
      else fSpeed = Math.max(-CAR.reverseMax, fSpeed + CAR.accel * 0.6 * dt * throttle);
    } else {
      fSpeed -= Math.sign(fSpeed) * 140 * dt;
      if (Math.abs(fSpeed) < 5) fSpeed = 0;
    }
    // Off the asphalt the car drags hard and never reaches top speed.
    const top = car.offTrack ? 150 : car.maxSpeed;
    if (fSpeed > top) fSpeed = Math.max(top, fSpeed - 500 * dt);
    if (fSpeed < -CAR.reverseMax) fSpeed = -CAR.reverseMax;

    // Steering bites harder the faster the car rolls, and less while reversing.
    const steerAuthority = clamp(Math.abs(fSpeed) / 120, 0, 1) * (fSpeed >= 0 ? 1 : -1);
    const oldAngle = car.angle;
    car.angle += steer * CAR.steerRate * steerAuthority * dt;

    // Grip: the velocity follows the nose, but the tail lags — at full lock and high speed the
    // lateral slide survives a while, which is the drift.
    const slip = Math.abs(steer) > 0.72 && Math.abs(fSpeed) > 260 ? CAR.driftGrip : CAR.grip;
    const nfx = Math.cos(car.angle);
    const nfy = Math.sin(car.angle);
    const nlx = -nfy;
    const nly = nfx;
    const vFwd = car.vx * nfx + car.vy * nfy;
    let vLat = car.vx * nlx + car.vy * nly;
    const keep = Math.exp(-slip * dt);
    vLat *= keep;
    car.vx = nfx * vFwd + nlx * vLat;
    car.vy = nfy * vFwd + nly * vLat;
    // Re-apply the throttle change along the new nose.
    car.vx += nfx * (fSpeed - vFwd);
    car.vy += nfy * (fSpeed - vFwd);

    const px = car.x;
    const py = car.y;
    car.x += car.vx * dt;
    car.y += car.vy * dt;

    // Track limits: off the asphalt, then the barrier.
    const off = trackOffset(car.x, car.y, car.sample);
    const edge = TRACK_HALF - CAR.width / 2 - 2;
    car.offTrack = Math.abs(off.lateral) > edge;
    if (Math.abs(off.lateral) > TRACK_HALF + 2) {
      const s = sampleAt(off.index);
      const nx2 = -Math.sin(s.angle);
      const ny2 = Math.cos(s.angle);
      const sign = off.lateral > 0 ? 1 : -1;
      car.x = s.x + nx2 * sign * (TRACK_HALF + 2);
      car.y = s.y + ny2 * sign * (TRACK_HALF + 2);
      // Kill the outward velocity, keep the rest, and lose speed to the scrape.
      const out = car.vx * nx2 * sign + car.vy * ny2 * sign;
      if (out > 0) { car.vx -= nx2 * sign * out * 1.4; car.vy -= ny2 * sign * out * 1.4; }
      car.vx *= 0.82; car.vy *= 0.82;
      if (Math.abs(out) > 60 && car.scrape <= 0) {
        car.scrape = 0.35;
        for (let i = 0; i < 6; i += 1) {
          sparks.push({ x: car.x, y: car.y, vx: (random() - 0.5) * 320, vy: (random() - 0.5) * 320, life: 0.4, color: '#ffd166' });
        }
      }
    }
    if (car.scrape > 0) car.scrape -= dt;

    // Skid marks from the rear wheels while the tail is out.
    const latSpeed = Math.abs(vLat);
    car.drifting = latSpeed > 70 && Math.abs(fSpeed) > 240 && !car.offTrack;
    if (car.drifting) {
      const rx = car.x - nfx * (CAR.length / 2);
      const ry = car.y - nfy * (CAR.length / 2);
      skids.push({ x1: rx + nlx * 7, y1: ry + nly * 7, x2: px - nfx * (CAR.length / 2) + nlx * 7, y2: py - nfy * (CAR.length / 2) + nly * 7 });
      skids.push({ x1: rx - nlx * 7, y1: ry - nly * 7, x2: px - nfx * (CAR.length / 2) - nlx * 7, y2: py - nfy * (CAR.length / 2) - nly * 7 });
      if (skids.length > 500) skids.splice(0, skids.length - 500);
    }

    // Lap progress: the sample index unwrapped, so crossing the line is one clean step.
    let delta = off.index - car.sample;
    if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
    if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
    car.sample = off.index;
    const before = car.progress;
    car.progress += delta;
    return { fSpeed, crossed: before, after: car.progress, angleDelta: angleDiff(car.angle, oldAngle) };
  }

  function separateCars() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 30;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
        }
      }
    }
  }

  function rankCars() {
    const order = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    for (let i = 0; i < order.length; i += 1) order[i].position = i + 1;
    return order;
  }

  function lapCrossings(car, before, after) {
    let events = 0;
    if (car.finished) return events;
    const lapLine = car.lap * SAMPLE_COUNT;
    if (before < lapLine && after >= lapLine) {
      const lapTime = state.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = state.raceTime;
      if (car.lap >= LAPS) {
        car.finished = true;
        car.finishTime = state.raceTime;
        if (car.isPlayer) events |= EVENT_FINISH;
      } else {
        car.lap += 1;
        if (car.isPlayer) events |= EVENT_LAP;
      }
    }
    return events;
  }

  /** One fixed step. `drive` gives the player's throttle/steer; rivals always autopilot. */
  function step(dt, drive, locked) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = 'race';
        state.message = 'GO!';
        state.messageTime = 0.9;
      }
      // Cars sit on the grid, engines revving: no movement.
      return events;
    }
    if (state.phase !== 'race' && state.phase !== 'title') return events;
    if (state.phase === 'race') state.raceTime += dt;
    if (state.messageTime > 0) {
      state.messageTime -= dt;
      if (state.messageTime <= 0) state.message = '';
    }

    const racing = state.phase === 'race';
    for (const car of cars) {
      let control;
      if (car.isPlayer && racing) control = drive;
      else control = autopilot(car);
      // Rubber-banding: a rival far behind the player finds a little extra pace, one far ahead
      // eases off, so the field stays close for a whole race.
      if (!car.isPlayer && racing) {
        const gap = cars[0].progress - car.progress;
        if (gap > 160) car.maxSpeed = (RIVALS[cars.indexOf(car) - 1].maxSpeed) * 1.07;
        else if (gap < -160) car.maxSpeed = (RIVALS[cars.indexOf(car) - 1].maxSpeed) * 0.95;
        else car.maxSpeed = RIVALS[cars.indexOf(car) - 1].maxSpeed;
      }
      const out = driveCar(car, dt, control.throttle, control.steer, locked || state.phase === 'title' && false);
      if (racing) events |= lapCrossings(car, out.crossed, out.after);
      if (car.isPlayer) {
        state.playerSpeedKmh = Math.round(Math.abs(out.fSpeed) * KMH_PER_PXS);
        state.playerLap = car.lap;
        if (car.scrape > 0.2) events |= EVENT_SCRAPE;
        if (car.drifting) events |= EVENT_DRIFT;
      }
    }
    separateCars();
    rankCars();
    state.playerPosition = cars[0].position;

    // Title screen: the cars cruise the circuit on autopilot behind the panel.
    if (state.phase === 'title') {
      for (const car of cars) {
        if (car.progress > SAMPLE_COUNT * 2) {
          car.progress -= SAMPLE_COUNT;
          car.sample = (car.sample - 0) % SAMPLE_COUNT;
        }
      }
    }

    if (state.phase === 'race' && cars[0].finished) {
      state.phase = 'over';
      state.overTime = 0;
    }
    if (state.phase === 'over') state.overTime += dt;

    // Sparks fade.
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const p = sparks[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) sparks.splice(i, 1);
    }
    return events;
  }

  reset();
  return { state, reset, startCountdown, step, autopilot, rankCars };
}
