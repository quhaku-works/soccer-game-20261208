import { STAGES, makeKick } from './config.js';
import { resolveKick, windAt } from './physics.js';
import { advancePass, applyMoveToKick, choosePass, createBuildUp, pressCountdown } from './buildup.js';
import { ballAtTime, createMatch, finishMatch, recordKick, updateTrajectories } from './match.js';

export function coverKick() {
  return { ...makeKick(STAGES[3], 2), angle: 24, spin: 6, aim: -1.7, wind: { x: 5.4, z: 0 } };
}

const historicalShots = [
  [[20, -3, -3.5], [20, -5, 5], [14, 0, 8]],
  [[20, 3, -4], [19, 3, -2.5], [14, 0, -8]],
  [[23, 4, -4], [22, -6, 1], [23, -4, 4]],
  [[24, 5, -7.5], [24, -6, 4.5]],
];

function replayMatch(stage, samples) {
  return samples.map(([angle, spin, aim], index) => resolveKick({
    ...makeKick(stage, index), angle, spin, aim, wind: windAt(stage, 1.2, 1, index),
  }));
}

function showLivePress(move, remaining) {
  for (let step = 0; step < 1200 && (pressCountdown(move)?.remaining ?? Infinity) > remaining; step++) {
    advancePass(move, 1 / 120);
  }
}

function replayBuildUp(kick) {
  const move = createBuildUp(kick);
  showLivePress(move, move.tackleDuration / 2);
  for (let pass = 0; pass < 2; pass++) {
    if (!choosePass(move, 'through')) break;
    for (let step = 0; step < 240 && ['passing', 'carrying'].includes(move.status); step++) {
      advancePass(move, 1 / 120);
    }
  }
  return move;
}

export function makeShot(name, seed) {
  if (!['cover', 'aim', 'ladder', 'fulltime'].includes(name)) return null;
  const state = createMatch(seed);
  state.stageIndex = 3;
  state.presentation = name;
  state.history = historicalShots.slice(0, 3).map((samples, index) => {
    const log = replayMatch(STAGES[index], samples);
    return { log, goals: log.filter(kick => kick.outcome === 'GOAL').length };
  });
  state.log = replayMatch(STAGES[3], historicalShots[3]);
  state.goals = state.log.filter(kick => kick.outcome === 'GOAL').length;
  state.kick = coverKick();
  state.kick.previousTarget = state.log.at(-1).target;
  state.buildUp = name === 'cover' || name === 'fulltime' ? replayBuildUp(state.kick) : createBuildUp(state.kick);
  if (name === 'cover' || name === 'fulltime') state.kick = applyMoveToKick(state.kick, state.buildUp);
  state.clock = 88 * 60 + 10;
  updateTrajectories(state);
  state.phase = 'buildup';
  if (name === 'aim') {
    state.buildUp.selected = 2;
    showLivePress(state.buildUp, .6);
  }
  if (name === 'cover') {
    state.phase = 'flight';
    state.flight = state.trajectory.atPlane(16.85).t;
    state.ball = ballAtTime(state.trajectory, state.flight);
  }
  if (name === 'ladder') state.phase = 'ladder';
  if (name === 'fulltime') {
    recordKick(state);
    finishMatch(state);
  }
  return state;
}
