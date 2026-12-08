import { STAGES, clamp } from './config.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { bindInput } from './input.js';
import { makeAudio } from './audio.js';
import { makeShot } from './shots.js';
import { advancePass, choosePass, PASS_LANES } from './buildup.js';
import { advanceClock, ballAtTime, beginKick, beginMatch, createMatch, finishBuildUp, finishMatch, recordKick, updateTrajectories, updateWind } from './match.js';

const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d', { alpha: false });
const status = document.querySelector('#status');
const query = new URLSearchParams(location.search);
const seed = Number.parseInt(query.get('seed'), 10) || 1;
let state = makeShot(query.get('shot'), seed) ?? createMatch(seed);
const audio = makeAudio();

function strike() {
  updateTrajectories(state);
  state.phase = 'flight';
  state.flight = 0;
  state.ball = state.trajectory.points[0];
  audio.play('kick');
}

function nextResult() {
  if (state.log.length < 3) beginKick(state, state.log.length);
  else {
    finishMatch(state);
    audio.play('whistle');
  }
}

function advanceCup() {
  state.history[state.stageIndex] = { goals: state.goals, log: state.log };
  if (state.stageIndex === STAGES.length - 1) {
    state.phase = 'champion';
  } else {
    state.stageIndex++;
    beginMatch(state);
    state.phase = 'ladder';
  }
}

function enter() {
  if (state.phase === 'title') state.phase = 'ladder';
  else if (state.phase === 'ladder') beginMatch(state);
  else if (state.phase === 'aim') strike();
  else if (state.phase === 'kickResult') nextResult();
  else if (state.phase === 'fulltime') {
    if (state.goals >= 2) advanceCup();
    else beginMatch(state);
  } else if (state.phase === 'champion') resetCup();
}

function resetCup() {
  const { muted } = state;
  state = createMatch(seed);
  state.muted = muted;
  state.phase = 'ladder';
}

function useControl(action, value) {
  audio.unlock();
  if (action === 'mute') {
    state.muted = !state.muted;
    audio.mute(state.muted);
    status.textContent = state.muted ? 'Sound muted.' : 'Sound on.';
    return;
  }
  if (action === 'pause') {
    if (['buildup', 'aim', 'flight', 'kickResult'].includes(state.phase)) state.paused = !state.paused;
    audio.play('click');
    return;
  }
  if (state.paused) return;
  if (action === 'retry' && ['fulltime', 'champion'].includes(state.phase)) {
    if (state.phase === 'champion') state.history.length = state.stageIndex;
    state.presentation = null;
    beginMatch(state);
    audio.play('click');
    return;
  }
  if (state.phase === 'buildup') {
    const move = state.buildUp;
    if (move.status !== 'ready') return;
    if (action === 'turn') {
      move.selected = (move.selected + value + PASS_LANES.length) % PASS_LANES.length;
      audio.play('click');
      status.textContent = `${PASS_LANES[move.selected].label} selected. Space to pass.`;
    }
    const lane = action.startsWith('pass-') ? action.slice(5) : undefined;
    if (action === 'space' || action === 'enter' || lane) {
      if (choosePass(move, lane)) {
        state.presentation = null;
        audio.play('kick');
      }
    }
    return;
  }
  if (['enter', 'play', 'advance', 'continue', 'newCup', 'strike', 'space'].includes(action)) {
    if (state.phase === 'flight') return;
    state.presentation = null;
    if (state.phase !== 'aim') audio.play('click');
    enter();
    return;
  }
  if (state.phase !== 'aim') return;
  const { kick } = state;
  const minAngle = kick.minAngle ?? 14;
  const maxAngle = kick.maxAngle ?? 34;
  if (action === 'aim') {
    kick.aim = value.aim;
    kick.angle = clamp(value.angle, minAngle, maxAngle);
  } else if (action === 'angle') kick.angle = Math.round(minAngle + (maxAngle - minAngle) * value);
  else if (action === 'spin') kick.spin = Math.round((2 * value - 1) * kick.spinLimit);
  else if (action === 'raise') kick.angle = clamp(kick.angle + value, minAngle, maxAngle);
  else if (action === 'turn') kick.spin = clamp(kick.spin + value, -kick.spinLimit, kick.spinLimit);
  else if (action === 'bearing') kick.aim = clamp(kick.aim + value, -8, 8);
  else return;
  state.presentation = null;
  updateTrajectories(state);
  status.textContent = `Angle ${kick.angle} degrees. Spin ${kick.spin}. Aim ${kick.aim.toFixed(1)} metres.`;
}

bindInput(canvas, useControl);

function update(dt) {
  if (state.paused || state.presentation) return;
  if (state.phase === 'buildup') {
    advanceClock(state, dt);
    const wasTackled = state.buildUp.tackled;
    advancePass(state.buildUp, dt);
    if (!wasTackled && state.buildUp.tackled) status.textContent = 'Stolen! Restarting with a tighter shot angle.';
    if (state.buildUp.status === 'done') {
      finishBuildUp(state);
      status.textContent = `${state.kick.move.label}. Set the angle and spin, then strike.`;
    }
  }
  if (state.phase === 'aim') {
    state.elapsed += dt;
    advanceClock(state, dt);
    updateWind(state);
  }
  if (state.phase === 'flight') {
    state.elapsed += dt;
    advanceClock(state, dt);
    state.flight += dt * .75;
    const { measurement, trajectory } = state;
    if (state.flight >= measurement.end.t) {
      recordKick(state);
      status.textContent = `${measurement.outcome}. Azure ${state.goals}, Ember 1.`;
      audio.play(measurement.outcome === 'GOAL' ? 'goal' : 'save');
    } else state.ball = ballAtTime(trajectory, state.flight);
  }
  if (state.phase === 'kickResult') {
    state.resultTime += dt;
    if (state.log.length === 3 && state.resultTime > 1.3) nextResult();
  }
  if (state.phase === 'fulltime') state.resultTime += dt;
}

let prior;
function frame(now) {
  const dt = Math.min(.05, (now - (prior ?? now)) / 1000);
  prior = now;
  update(dt);
  const camera = drawScene(ctx, state);
  drawHud(ctx, state, camera);
  if (canvas.dataset.phase !== state.phase) {
    canvas.dataset.phase = state.phase;
    if (state.phase === 'fulltime') status.textContent = `Full time. Stage ${state.kick.stage.number} ${state.goals >= 2 ? 'won' : 'lost'}. Azure ${state.goals}, Ember 1.`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
