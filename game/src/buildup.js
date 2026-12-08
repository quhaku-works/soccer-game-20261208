import { clamp } from './config.js';

export const PASS_LANES = [
  { id: 'safe', label: 'SAFE', cost: 7 },
  { id: 'switch', label: 'SWITCH', cost: 12 },
  { id: 'through', label: 'THROUGH-BALL', cost: 18 },
];

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a, b, t) => a + (b - a) * t;
const point = (x, z) => ({ x, z });

export function createBuildUp(kick) {
  const jitter = ((kick.stage.number * 17 + kick.index * 13) % 9 - 4) * .22;
  return {
    origin: kick.origin, selected: 0, elapsed: 0, status: 'ready',
    ball: point(-3 + jitter, -34), midfielder: point(-3 + jitter, -34), players: [
      { x: -20, z: -24, runTo: -21, stamina: 100, num: '5' },
      { x: 19, z: -20, runTo: -17, stamina: 100, num: '7' },
      { x: -8, z: -7, runTo: -4, stamina: 100, num: '11' },
    ],
    pressers: [
      { x: -11 + jitter, z: -17, stamina: 100, num: '3' },
      { x: 10, z: -10 - jitter, stamina: 100, num: '11' },
    ],
    pace: 4.9 + kick.stage.number * .25, radius: 2.12 + kick.stage.number * .075,
    tackleDuration: 1.7 - kick.stage.number * .1, pressClock: null, steal: null,
    kicker: { x: kick.origin, z: 0, stamina: kick.stamina, num: '10' },
    history: [], active: null, holder: null, keeperBait: 0,
    wallStamina: 100, intercepted: false, tackled: false, pressure: 0,
  };
}

export function passLanes(move) {
  const second = move.history.length > 0;
  const receivers = move.holder === null ? move.players :
    [...move.players.filter((_, i) => i !== move.holder), move.kicker];
  return PASS_LANES.map((lane, i) => {
    const player = receivers[i];
    const progress = clamp(move.elapsed * .27, 0, 1);
    const final = second && lane.id === 'through';
    const x = final ? move.origin : player.x - (player.x - move.ball.x) * .08;
    const z = final ? 0 : player.z + (second ? 5 : 1) + progress * player.stamina * .025;
    return { ...lane, player, target: point(x, z), width: 1.1 + player.stamina * .018 };
  });
}

export function pressCountdown(move) {
  return move.status === 'ready' ? move.pressClock : null;
}

export function updatePressClock(move, dt) {
  if (move.status !== 'ready') return;
  const reach = move.radius;
  const inReach = move.pressers.filter(presser => !presser.beaten && distance(presser, move.ball) <= reach);
  if (move.pressClock && inReach.includes(move.pressClock.presser)) {
    move.pressClock.remaining = Math.max(0, move.pressClock.remaining - dt);
    if (move.pressClock.remaining <= 1e-9) tackleHolder(move, move.pressClock.presser);
  } else {
    const nearest = inReach.reduce((best, actor) =>
      !best || distance(actor, move.ball) < distance(best, move.ball) ? actor : best, null);
    move.pressClock = nearest ? { presser: nearest, remaining: move.tackleDuration, duration: move.tackleDuration } : null;
  }
}

export function tackleHolder(move, presser) {
  move.pressClock = null;
  move.tackled = true;
  move.status = 'tackled';
  move.steal = { presser, holder: { ...move.ball }, age: 0 };
  // The press unit carries its sprint fatigue into the restart and the keeper shades the ball side.
  move.wallStamina = Math.min(move.wallStamina, Math.max(54, presser.stamina));
  move.keeperBait = (Math.sign(move.ball.x) || -1) * 1.2;
  move.ball = point(presser.x, presser.z);
  move.pressure = 1;
  drainStamina(move.kicker, 16);
}

export function advancePass(move, dt) {
  if (move.status === 'done') return;
  move.elapsed += dt;
  if (move.status === 'tackled') {
    move.steal.age += dt;
    if (move.steal.age >= .82) {
      move.ball = point(move.origin, -1.25);
      move.status = 'done';
    }
    return;
  }
  updatePress(move, dt);
  updatePressClock(move, dt);
  const clock = pressCountdown(move);
  if (clock) move.pressure = Math.max(move.pressure, 1 - clock.remaining / clock.duration);
  if (move.status === 'tackled') return;
  const pass = move.active;
  for (const [i, player] of move.players.entries()) {
    if (i === move.holder || player === pass?.lane?.player || player.z >= player.runTo) continue;
    const step = Math.min(player.runTo - player.z, dt * (1 + player.stamina * .009));
    player.z += step;
    drainStamina(player, step * 3.5);
  }
  if (!pass) return;
  pass.age += dt;
  const t = clamp(pass.age / pass.time, 0, 1);
  move.ball = point(mix(pass.from.x, pass.to.x, t), mix(pass.from.z, pass.to.z, t));
  if (move.status === 'carrying') {
    const holder = move.players[move.holder];
    holder.x = move.ball.x;
    holder.z = move.ball.z;
    drainStamina(holder, dt * 14);
    if (t === 1) { move.status = 'done'; move.active = null; }
    return;
  }

  closeOn(pass.lane.player, pass.to, 3 + pass.lane.player.stamina * .06, dt);
  const reach = move.radius + (2.9 - pass.lane.width) * .65;
  const intercepted = t > (pass.beatPress ? .53 : .22) &&
    move.pressers.some(presser => !presser.beaten && distance(presser, move.ball) < reach);
  if (!intercepted && t < 1) return;
  move.history.push({ id: pass.lane.id, from: pass.from, to: { ...move.ball }, completed: !intercepted });
  move.active = null;
  if (intercepted) {
    move.intercepted = true;
    drainStamina(move.kicker, 16);
    // The interception sets the restart spot even when it happens on the first pass.
    move.ball = point(move.origin, -1.25);
    move.status = 'done';
    return;
  }
  pass.lane.player.x = pass.to.x;
  pass.lane.player.z = pass.to.z;
  move.holder = move.players.indexOf(pass.lane.player);
  if (pass.lane.id === 'through') {
    move.keeperBait = (Math.sign(pass.from.x) || -1) * 1.2;
    move.wallStamina = Math.max(54, move.wallStamina - 23);
  }
  if (move.history.length === 2) {
    if (distance(move.ball, point(move.origin, 0)) < .001) { move.status = 'done'; return; }
    move.active = { from: { ...move.ball }, to: point(move.origin, 0), time: .52, age: 0 };
    move.status = 'carrying';
  } else move.status = 'ready';
}

export function shotWindow(move) {
  const passes = move.history.filter(pass => pass.completed).length;
  const through = move.history.some(pass => pass.completed && pass.id === 'through');
  const pressesBeaten = move.pressers.filter(presser => presser.beaten).length;
  const lost = move.intercepted || move.tackled;
  return {
    passes, through, pressesBeaten, intercepted: move.intercepted, tackled: move.tackled,
    grade: lost ? 'C' : through && passes === 2 && pressesBeaten ? 'A' : 'B',
    label: move.tackled ? 'STOLEN · TIGHT ANGLE' : move.intercepted ? 'PRESSED · TIGHT ANGLE' :
      through ? 'THROUGH-BALL · WALL TIRED' : pressesBeaten ? 'PRESS BEATEN' : 'MOVE COMPLETE',
  };
}

export function drainStamina(actor, amount) {
  actor.stamina = clamp(actor.stamina - amount, 0, 100);
}

export function choosePass(move, laneId = PASS_LANES[move.selected].id) {
  if (move.status !== 'ready' || move.history.length >= 2) return false;
  const lane = passLanes(move).find(option => option.id === laneId);
  if (!lane) return false;
  const clock = pressCountdown(move);
  if (clock) {
    clock.presser.beaten = true;
    drainStamina(clock.presser, 25);
    move.wallStamina = Math.max(54, move.wallStamina - 18);
    move.pressClock = null;
  }
  move.selected = PASS_LANES.findIndex(option => option.id === laneId);
  const to = lane.target;
  const from = { ...move.ball };
  const time = distance(from, to) / (lane.id === 'safe' ? 35 : lane.id === 'through' ? 30 : 31);
  move.active = { lane, from, to, time: Math.max(.28, time), age: 0, beatPress: Boolean(clock) };
  move.status = 'passing';
  drainStamina(lane.player, lane.player === move.kicker ? lane.cost * .18 : lane.cost);
  drainStamina(move.kicker, lane.cost * .32);
  return true;
}

function closeOn(actor, target, speed, dt) {
  const gap = distance(actor, target);
  if (gap <= .001) return;
  const fraction = Math.min(1, speed * dt / gap);
  actor.x = mix(actor.x, target.x, fraction);
  actor.z = mix(actor.z, target.z, fraction);
}

function updatePress(move, dt) {
  const receiver = move.active?.to ?? move.ball;
  for (const [i, presser] of move.pressers.entries()) {
    if (presser.beaten) continue;
    const target = point(receiver.x + (i ? 1.8 : -.7), receiver.z + (i ? .6 : 0));
    const pace = move.pace * (.34 + presser.stamina * .0066);
    closeOn(presser, target, pace, dt);
    drainStamina(presser, dt * (distance(presser, target) > .4 ? 15 : 5));
  }
  const laneTarget = move.status === 'ready' ? passLanes(move)[move.selected].target : receiver;
  const gap = Math.min(...move.pressers.filter(presser => !presser.beaten).map(presser => distance(presser, laneTarget)));
  move.pressure = clamp(1 - gap / 25, 0, 1);
}

export function applyMoveToKick(kick, move) {
  const lost = move.intercepted || move.tackled;
  const spinLimit = Math.max(3, kick.spinLimit - (lost ? 2 : 0));
  return {
    ...kick, stamina: Math.round(move.kicker.stamina), spinLimit, spin: clamp(kick.spin, -spinLimit, spinLimit),
    distance: kick.distance + (lost ? 1.25 : 0),
    minAngle: lost ? 18 : 14, maxAngle: lost ? 30 : 34,
    wallJumpScale: move.wallStamina / 100, keeperBait: move.keeperBait, move: shotWindow(move),
  };
}
