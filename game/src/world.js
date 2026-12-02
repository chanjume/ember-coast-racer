// The race rules and state, with no drawing and no browser in it: the four cars, arcade
// drift physics (a velocity vector with strong grip that falls away when the wheel is hard over
// at speed, so braking early for a corner keeps the racing line), rubber-banded AI rivals that
// chase the centreline, lap counting off the track's samples, drift smoke, and the countdown.
// step() advances one fixed step and returns what happened as bit flags.
import { CAR, CARS, LAPS, RUBBER } from './config.js';
import { buildTrack, nearestSample } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_OFFTRACK = 4;

const COUNTDOWN_SECONDS = 3.6;
/** Grid slots behind the start line, in track samples, with a lateral offset each. */
const GRID = [
  { back: 10, side: -22 },
  { back: 10, side: 22 },
  { back: 26, side: -22 },
  { back: 26, side: 22 },
];

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createWorld(random) {
  const track = buildTrack();
  const { points, count } = track;
  const cars = CARS.map((spec, index) => ({
    spec,
    index,
    isPlayer: index === 0,
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    sample: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    totalTime: 0,
    finished: false,
    finishPlace: 0,
    progress: 0,
    offTrack: false,
    drifting: false,
    smokeTimer: 0,
  }));
  const smoke = [];
  for (let i = 0; i < 240; i += 1) {
    smoke.push({ active: false, x: 0, y: 0, life: 0, maxLife: 1, size: 6, kind: 0 });
  }
  const state = {
    track,
    cars,
    smoke,
    phase: 'countdown',
    countdown: COUNTDOWN_SECONDS,
    elapsed: 0,
    raceOver: false,
    finishOrder: [],
    bestLap: 0,
  };

  function placeOnGrid(car, slot) {
    const index = (count - slot.back + count) % count;
    const p = points[index];
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    car.x = p.x + nx * slot.side;
    car.y = p.y + ny * slot.side;
    car.angle = p.angle;
    car.vx = 0;
    car.vy = 0;
    car.speed = 0;
    car.sample = index;
    car.lap = 1;
    car.lapTimes = [];
    car.totalTime = 0;
    car.finished = false;
    car.finishPlace = 0;
    car.progress = -slot.back;
    car.halfway = false;
    car.offTrack = false;
    car.drifting = false;
  }

  function reset() {
    for (const s of smoke) s.active = false;
    // Player starts at the back of the grid: the race is won by passing, not by starting first.
    const order = [3, 1, 2, 0];
    for (let slot = 0; slot < 4; slot += 1) placeOnGrid(cars[order[slot]], GRID[slot]);
    state.phase = 'countdown';
    state.countdown = COUNTDOWN_SECONDS;
    state.elapsed = 0;
    state.raceOver = false;
    state.finishOrder = [];
    state.bestLap = 0;
  }

  function freeSmoke() {
    for (let i = 0; i < smoke.length; i += 1) if (!smoke[i].active) return smoke[i];
    return null;
  }

  function puff(x, y, kind) {
    const p = freeSmoke();
    if (p === null) return;
    p.active = true;
    p.x = x + (random() - 0.5) * 8;
    p.y = y + (random() - 0.5) * 8;
    p.life = 0;
    p.maxLife = 0.55 + random() * 0.45;
    p.size = 5 + random() * 7;
    p.kind = kind;
  }

  /** Target speed for a car looking ahead: slow for the hairpin, flat out on the straight. */
  function cornerSpeedAhead(car, ahead) {
    let worst = 0;
    for (let k = 4; k <= ahead; k += 4) {
      const c = points[(car.sample + k) % count].curve;
      if (c > worst) worst = c;
    }
    if (worst > 0.42) return 150;
    if (worst > 0.3) return 200;
    if (worst > 0.18) return 260;
    return CAR.maxSpeed;
  }

  /** Pure-pursuit steering toward a centreline sample `look` ahead, with a speed target. */
  function autopilot(car, look, skill) {
    const target = points[(car.sample + look) % count];
    const want = Math.atan2(target.y - car.y, target.x - car.x);
    const steer = Math.max(-1, Math.min(1, angleDiff(want, car.angle) * 2.2));
    let targetSpeed = cornerSpeedAhead(car, look + 16) * skill;
    // Rubber-banding: the pack stays a race, not a procession.
    const player = cars[0];
    if (!car.isPlayer) {
      const gap = player.progress - car.progress;
      if (gap > RUBBER.window) targetSpeed *= RUBBER.behindBoost;
      else if (gap < -RUBBER.window) targetSpeed *= RUBBER.aheadCut;
    }
    const throttle = car.speed < targetSpeed ? 1 : -0.6;
    return { steer, throttle };
  }

  function stepCar(car, dt, steer, throttle) {
    car.steer = steer;
    const forwardX = Math.cos(car.angle);
    const forwardY = Math.sin(car.angle);
    let vForward = car.vx * forwardX + car.vy * forwardY;
    let vLat = -car.vx * forwardY + car.vy * forwardX;

    const wantDrift = Math.abs(steer) > 0.7 && Math.abs(vForward) > CAR.driftSpeed;
    car.drifting = wantDrift && Math.abs(vForward) > 120;
    if (throttle > 0) vForward += CAR.accel * throttle * dt;
    else if (throttle < 0) {
      vForward += (vForward > 30 ? -CAR.brake : CAR.accel * 0.55) * dt;
      if (vForward < -CAR.reverseMax) vForward = -CAR.reverseMax;
    }
    // Rolling drag, and a hard cap.
    vForward -= vForward * 0.22 * dt;
    if (vForward > CAR.maxSpeed) vForward = CAR.maxSpeed;

    const grip = car.drifting ? CAR.driftGrip : CAR.grip;
    vLat *= Math.exp(-grip * dt);
    const speedFactor = Math.max(-1, Math.min(1, vForward / 170));
    car.angle += steer * CAR.steerRate * speedFactor * dt * (car.drifting ? 1.45 : 1);

    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    car.vx = fx * vForward - fy * vLat;
    car.vy = fy * vForward + fx * vLat;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = Math.hypot(car.vx, car.vy);

    // Off the asphalt: dragged down, dust kicked up, the racing line lost.
    const near = nearestSample(track, car.x, car.y, car.sample);
    car.sample = near.index;
    // Halfway round: only a car that has been round the far side of the circuit can cross the
    // line and count a lap, so the grid's start behind the line never counts as a lap.
    if (car.sample > count * 0.4 && car.sample < count * 0.6) car.halfway = true;
    const half = points[near.index].width / 2;
    car.offTrack = near.distance > half + 4;
    if (car.offTrack) {
      car.vx *= Math.exp(-CAR.offTrackDrag * dt);
      car.vy *= Math.exp(-CAR.offTrackDrag * dt);
      if (car.speed > CAR.offTrackMax) {
        const s = CAR.offTrackMax / car.speed;
        car.vx *= s;
        car.vy *= s;
      }
      car.smokeTimer -= dt;
      if (car.smokeTimer <= 0 && car.speed > 60) {
        puff(car.x - fx * 14, car.y - fy * 14, 1);
        car.smokeTimer = 0.05;
      }
    }
    if (car.drifting) {
      car.smokeTimer -= dt;
      if (car.smokeTimer <= 0) {
        const bx = car.x - fx * 16;
        const by = car.y - fy * 16;
        puff(bx, by, 0);
        puff(bx - fy * 6, by + fx * 6, 0);
        car.smokeTimer = 0.03;
      }
    }
  }

  /** Lap counting: progress wraps past the start line, and only while moving forward. */
  function updateProgress(car, prevSample) {
    const crossed = car.halfway && prevSample > count * 0.75 && car.sample < count * 0.25;
    if (!crossed || car.finished) return 0;
    car.halfway = false;
    let events = 0;
    const lapTime = state.elapsed - car.lapStart;
    car.lapTimes.push(lapTime);
    car.lapStart = state.elapsed;
    if (lapTime > 0 && (state.bestLap === 0 || lapTime < state.bestLap)) state.bestLap = lapTime;
    car.lap += 1;
    if (car.lap > LAPS) {
      car.finished = true;
      car.totalTime = state.elapsed;
      car.finishPlace = state.finishOrder.length + 1;
      state.finishOrder.push(car.index);
      events |= EVENT_FINISH;
      if (car.isPlayer) events |= EVENT_LAP;
    } else {
      events |= EVENT_LAP;
    }
    return events;
  }

  function separateCars() {
    for (let a = 0; a < cars.length; a += 1) {
      for (let b = a + 1; b < cars.length; b += 1) {
        const ca = cars[a];
        const cb = cars[b];
        const dx = cb.x - ca.x;
        const dy = cb.y - ca.y;
        const d = Math.hypot(dx, dy);
        const min = 30;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          ca.x -= ux * push;
          ca.y -= uy * push;
          cb.x += ux * push;
          cb.y += uy * push;
          const swap = 0.5;
          const tvx = ca.vx;
          const tvy = ca.vy;
          ca.vx = ca.vx * (1 - swap) + cb.vx * swap;
          ca.vy = ca.vy * (1 - swap) + cb.vy * swap;
          cb.vx = cb.vx * (1 - swap) + tvx * swap;
          cb.vy = cb.vy * (1 - swap) + tvy * swap;
        }
      }
    }
  }

  /**
   * One fixed step. `steer` is -1..1 and `throttle` -1..1 for the player; the rivals drive
   * themselves. During the countdown the cars hold still on the grid.
   */
  function step(dt, steer, throttle) {
    let events = 0;
    for (let i = 0; i < smoke.length; i += 1) {
      const p = smoke[i];
      if (!p.active) continue;
      p.life += dt;
      p.size += 14 * dt;
      if (p.life >= p.maxLife) p.active = false;
    }
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = 'race';
        for (const car of cars) car.lapStart = 0;
      }
      return events;
    }
    if (state.phase !== 'race') return events;
    state.elapsed += dt;
    const skills = [1, 0.985, 1.0, 0.965];
    const looks = [26, 24, 26, 22];
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (car.finished) continue;
      const prevSample = car.sample;
      if (car.isPlayer) stepCar(car, dt, steer, throttle);
      else {
        const drive = autopilot(car, looks[i], skills[i]);
        stepCar(car, dt, drive.steer, drive.throttle);
      }
      car.progress = (car.lap - 1) * count + (car.lap === 1 && car.sample > count * 0.75 ? car.sample - count : car.sample);
      events |= updateProgress(car, prevSample);
    }
    separateCars();
    // Live positions, by progress along the track.
    const ranked = [...cars].sort((a, b) => b.progress - a.progress);
    for (let i = 0; i < ranked.length; i += 1) ranked[i].place = i + 1;
    if (cars[0].finished && state.finishOrder.length === cars.length) {
      state.phase = 'over';
      state.raceOver = true;
    } else if (cars[0].finished && state.elapsed - cars[0].totalTime > 25) {
      state.phase = 'over';
      state.raceOver = true;
    }
    return events;
  }

  /** The autopilot's view of the player, for the screenshot scenes. */
  function playerDrive() {
    return autopilot(cars[0], 26, 1.0);
  }

  reset();
  return { state, cars, track, reset, step, playerDrive };
}
