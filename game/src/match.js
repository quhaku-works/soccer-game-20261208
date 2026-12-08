import { STAGES, makeKick } from './config.js';
import { resolveKick, simulateTrajectory, windAt } from './physics.js';
import { applyMoveToKick, createBuildUp } from './buildup.js';

const CLOCK_STARTS = [84 * 60 + 30, 86 * 60 + 20, 88 * 60];

export function cupStats(history, active = []) {
  const logs = [...history.filter(Boolean).map(match => match.log), active];
  const kicks = logs.flat();
  const goals = kicks.filter(kick => kick.outcome === 'GOAL');
  const badges = new Set();
  if (goals.length) badges.add('first');
  if (logs.some(log => log.filter(kick => kick.outcome === 'GOAL').length >= 2)) badges.add('brace');
  if (logs.some(log => log.length === 3 && log.every(kick => kick.outcome === 'GOAL'))) badges.add('clean');
  const top = goals.filter(kick => kick.top).length;
  if (top) badges.add('corner');
  if (goals.some(kick => kick.stage >= 3 && kick.throughWall && kick.clearance >= .25)) badges.add('wall');
  if (goals.some(kick => kick.speed >= 93.5 && kick.end.y >= 1.6)) badges.add('pace');
  if (goals.some(kick => Math.abs(kick.drift) >= 1.8)) badges.add('wind');
  if (goals.some(kick => kick.stage === 4 && kick.reverse)) badges.add('reverse');
  if (goals.some(kick => kick.stage >= 5 && kick.end.y <= .8)) badges.add('low');
  if (logs.some(log => log.some((kick, i) => kick.stage === 8 && i && kick.outcome === 'GOAL'
    && kick.target.side !== log[i - 1].target.side))) badges.add('switch');
  if (goals.some(kick => kick.stage === 8)) badges.add('storm');
  if (history.filter(Boolean).length === 8) badges.add('cup');
  return { accuracy: kicks.length ? Math.round(goals.length / kicks.length * 100) : 0, top, badges };
}

export function updateTrajectories(state) {
  const { kick } = state;
  state.trajectory = simulateTrajectory(kick);
  state.straight = simulateTrajectory({ ...kick, spin: 0, wind: { x: 0, z: 0 } });
  state.measurement = resolveKick(kick, state.trajectory);
}

export function beginKick(state, index) {
  state.kick = {
    ...makeKick(STAGES[state.stageIndex], index),
    previousTarget: state.log.at(-1)?.target ?? null,
  };
  state.elapsed = 0;
  state.flight = 0;
  state.resultTime = 0;
  state.ball = null;
  state.clock = Math.max(CLOCK_STARTS[index], state.clock);
  state.buildUp = createBuildUp(state.kick);
  state.phase = 'buildup';
  updateWind(state);
}

export function finishBuildUp(state) {
  state.kick = applyMoveToKick(state.kick, state.buildUp);
  state.phase = 'aim';
  state.elapsed = 0;
  updateWind(state);
}

export function beginMatch(state) {
  state.clock = 0;
  state.log = [];
  state.goals = 0;
  beginKick(state, 0);
}

export function updateWind(state) {
  state.kick.wind = windAt(state.kick.stage, state.elapsed, state.seed, state.kick.index);
  updateTrajectories(state);
}

export function createMatch(seed = 1) {
  const state = {
    seed, stageIndex: 0, history: [], muted: false, paused: false, presentation: null,
  };
  beginMatch(state);
  state.phase = 'title';
  return state;
}

export function ballAtTime(trajectory, time) {
  const next = trajectory.points.findIndex(point => point.t >= time);
  if (next <= 0) return trajectory.points[next === 0 ? 0 : trajectory.points.length - 1];
  const from = trajectory.points[next - 1];
  const to = trajectory.points[next];
  const t = (time - from.t) / (to.t - from.t);
  return {
    t: time, x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t,
  };
}

export function advanceClock(state, dt) {
  const next = CLOCK_STARTS[state.kick.index + 1] ?? 5400;
  state.clock = Math.min(next - 1, state.clock + dt * 3.5);
}

export function recordKick(state) {
  state.log.push({ ...state.measurement, move: state.kick.move });
  if (state.measurement.outcome === 'GOAL') state.goals++;
  state.ball = state.measurement.end;
  state.phase = 'kickResult';
  state.resultTime = 0;
}

export function finishMatch(state) {
  state.clock = 5400;
  state.phase = 'fulltime';
  state.resultTime = 0;
}
