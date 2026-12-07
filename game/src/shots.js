import { STAGES, makeKick } from './config.js';
import { resolveKick, windAt } from './physics.js';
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
  state.clock = 88 * 60 + 10;
  updateTrajectories(state);
  state.phase = 'aim';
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
