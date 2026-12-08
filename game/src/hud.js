import { BADGES, STAGES, clamp } from './config.js';
import { formatClearance, formatSpin, formatWind } from './physics.js';
import { cupStats } from './match.js';
import { PASS_LANES, passLanes } from './buildup.js';

const INK = '#f0f9ef';
const DIM = '#a9bfc7';
const ACCENT = '#ddff78';
const CYAN = '#63ebfa';
const RED = '#ff7667';
const NAVY = 'rgba(10,15,28,0.84)';
const BORDER = '#c3e5e753';
const FONT = 'system-ui, sans-serif';
const MONO = 'ui-monospace, monospace';

const hitAreas = [];
const textBounds = [];
const hover = { x: -1, y: -1 };

export function movePointer(x, y) {
  hover.x = x;
  hover.y = y;
}

export function controlAt(x, y) {
  return hitAreas.findLast(box => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h);
}

export function hudBounds() {
  return textBounds.map(box => ({ ...box }));
}

function panel(ctx, x, y, w, h, fill = NAVY, stroke = BORDER, radius = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function rule(ctx, x, y, w, color = BORDER) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, 1);
}

function text(ctx, value, x, y, { size = 18, weight = 750, color = INK, align = 'left', mono = false, italic = false } = {}) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${mono ? MONO : FONT}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = align;
  const m = ctx.measureText(value);
  ctx.fillText(value, x, y);
  textBounds.push({ value, left: x - m.actualBoundingBoxLeft, right: x + m.actualBoundingBoxRight,
    top: y - m.actualBoundingBoxAscent, bottom: y + m.actualBoundingBoxDescent });
}

function rect(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

function button(ctx, label, id, x, y, w, h, primary = false, key = '') {
  hitAreas.push({ id, x, y, w, h });
  const hot = controlAt(hover.x, hover.y)?.id === id;
  const fill = primary ? hot ? '#f1ff9a' : ACCENT : hot ? '#253b49' : '#142332';
  panel(ctx, x, y, w, h, fill, primary ? null : BORDER, 5);
  text(ctx, label, key ? x + 19 : x + w / 2, y + h / 2 + 7,
    { align: key ? 'left' : 'center', color: primary ? '#142519' : INK, size: 20, weight: 900 });
  if (key) {
    panel(ctx, x + w - 72, y + h / 2 - 12, 57, 24, primary ? '#17251f21' : '#0d1924', null, 3);
    text(ctx, key, x + w - 43.5, y + h / 2 + 4,
      { color: primary ? '#263823' : DIM, align: 'center', size: 11, mono: true });
  }
}

function clockText(seconds) {
  const minutes = Math.min(90, Math.floor(seconds / 60));
  return `${minutes}:${String(minutes === 90 ? 0 : Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function drawScoreboard(ctx, state) {
  const { kick, clock, goals } = state;
  const { stage } = kick;
  panel(ctx, 38, 29, 170, 54);
  text(ctx, `STAGE ${stage.number}/8`, 123, 63, { mono: true, color: ACCENT, align: 'center', size: 22, weight: 900 });

  panel(ctx, 399, 25, 482, 62, NAVY, '#d6f9ee69', 10);
  rect(ctx, 417, 44, 4, 23, '#55adff');
  text(ctx, 'AZURE', 434, 64, { color: '#a0d6ff', size: 25, weight: 950 });
  text(ctx, `${goals}–1`, 588, 65, { mono: true, align: 'center', size: 32, weight: 950 });
  text(ctx, 'EMBER', 646, 64, { color: '#ffa298', size: 25, weight: 950 });
  rect(ctx, 761, 40, 1, 32, BORDER);
  text(ctx, clockText(clock), 820, 64, { mono: true, align: 'center', size: 25, weight: 900 });

  panel(ctx, 978, 29, 264, 54);
  text(ctx, `GK: ${stage.keeper.name}`, 1110, 62, { align: 'center', size: stage.number === 8 ? 17 : 19 });
}

function flightLabels(ctx, state) {
  panel(ctx, 38, 103, 213, 39);
  text(ctx, `WIND ${formatWind(state.kick.wind)}`, 54, 129, { size: 18, color: CYAN, mono: true });
  panel(ctx, 1087, 103, 155, 39);
  text(ctx, `SPIN ${formatSpin(state.kick.spin)}`, 1164.5, 129, { size: 18, color: ACCENT, mono: true, align: 'center' });
}

function clearanceChip(ctx, state, camera) {
  if (state.ball.z < 9.15 || !state.measurement) return;
  const label = formatClearance(state.measurement.clearance);
  const [origin] = camera.kick(state.kick.origin, 0, 0);
  const [, y] = camera.kick(state.trajectory.wall.x, 2.85, 9.15);
  const x = origin - 122;
  const at = y - 52;
  panel(ctx, x - 95, at - 15, 190, 38, '#0b2026f3', '#dfff7dc0', 5);
  text(ctx, label, x, at + 11, { color: ACCENT, mono: true, align: 'center', size: 18 });
}

function slider(ctx, label, value, ratio, id, x, y, w, accent, center = false) {
  text(ctx, label, x, y, { size: 13, color: DIM, mono: true });
  text(ctx, value, x, y + 34, { size: 29, color: accent, mono: true, weight: 950 });
  const base = y + 56;
  rect(ctx, x, base, w, 3, '#536776');
  for (let i = 0; i <= 8; i++) rect(ctx, x + i * w / 8, base + 5, 1, 5, '#72909a9b');
  const travel = w * ratio;
  const start = center ? w / 2 : 0;
  rect(ctx, x + Math.min(start, travel), base, Math.abs(travel - start), 3, accent);
  panel(ctx, x + travel - 5, base - 5, 10, 13, accent, null, 3);
  hitAreas.push({ id, x: x - 10, y: y + 11, w: w + 20, h: 64, track: x, length: w });
}

function drawBuildUpDock(ctx, move) {
  panel(ctx, 37, 660, 1206, 118, '#0a1422f5', '#b2d2d87d', 10);
  const active = move.status === 'passing' || move.status === 'carrying';
  text(ctx, move.status === 'carrying' ? 'CONTROLLED · SETTING THE SHOT' : `PASS ${Math.min(2, move.history.length + 1)}/2`,
    61, 688, { mono: true, color: CYAN, size: 16 });
  text(ctx, active ? 'BALL IN PLAY' : '← → SELECT   SPACE PASS', 653, 688,
    { mono: true, color: DIM, size: 12, align: 'right' });
  for (const [i, lane] of PASS_LANES.entries()) {
    button(ctx, `${i + 1}  ${lane.label}`, `pass-${lane.id}`, 60 + i * 200, 700, 193, 52, move.selected === i);
  }
  const runner = move.active?.lane?.player ?? passLanes(move)[move.selected].player;
  const presser = Math.min(...move.pressers.map(actor => actor.stamina));
  for (const [i, [label, fraction, color]] of [
    [`STAMINA ${Math.round(move.kicker.stamina)}%`, move.kicker.stamina / 100, ACCENT],
    [`PRESS ${Math.round(move.pressure * 100)}%`, move.pressure, RED],
  ].entries()) {
    const x = 714 + i * 261;
    text(ctx, label, x, 711, { mono: true, color, size: 19 });
    rect(ctx, x, 729, 218, 5, '#425665');
    rect(ctx, x, 729, 218 * fraction, 5, color);
  }
  text(ctx, `RUNNER ${Math.round(runner.stamina)}%`, 714, 755, { mono: true, color: DIM, size: 13 });
  text(ctx, `PRESSER STAMINA ${Math.round(presser)}%`, 975, 755, { mono: true, color: DIM, size: 13 });
}

function drawDock(ctx, state) {
  const { kick, trajectory } = state;
  const minAngle = kick.minAngle ?? 14;
  const maxAngle = kick.maxAngle ?? 34;
  panel(ctx, 37, 660, 1206, 118, '#0a1422f5', '#b2d2d87d', 10);
  rect(ctx, 57, 660, 109, 3, CYAN);
  rect(ctx, 353, 660, 109, 3, ACCENT);
  rect(ctx, 649, 660, 109, 3, '#f3cf76');
  for (const x of [327, 623, 923]) rect(ctx, x, 678, 1, 82, BORDER);
  slider(ctx, 'ANGLE', `${kick.angle}°`, (kick.angle - minAngle) / (maxAngle - minAngle), 'angle', 62, 690, 225, CYAN);
  slider(ctx, 'SPIN', formatSpin(kick.spin), (kick.spin / kick.spinLimit + 1) / 2, 'spin', 356, 690, 225, ACCENT, true);
  text(ctx, `STAMINA ${kick.stamina}%`, 581, 690, { size: 13, color: ACCENT, mono: true, align: 'right' });
  text(ctx, 'WIND', 652, 690, { size: 13, color: DIM, mono: true });
  text(ctx, formatWind(kick.wind), 652, 724, { size: 27, color: '#f8db89', mono: true, weight: 900 });
  const drift = Math.abs(trajectory.goal.windDrift) < .05 ? 0 : trajectory.goal.windDrift;
  text(ctx, `DRIFT ${drift < 0 ? '−' : drift > 0 ? '+' : ''}${Math.abs(drift).toFixed(1)}m`, 652, 751, { size: 16, color: DIM, mono: true });
  button(ctx, 'STRIKE', 'strike', 953, 681, 266, 61, true, 'SPACE');
  text(ctx, `KICK ${kick.index + 1}/3`, 1086, 763, { align: 'center', size: 13, color: DIM, mono: true });
  if (kick.move) text(ctx, `MOVE: ${kick.move.label}`, 62, 770, { size: 12, color: CYAN, mono: true });
}

function shade(ctx, color) {
  rect(ctx, 0, 0, 1280, 800, color);
}

function heading(ctx, headline, sub, x, y) {
  text(ctx, sub, x, y, { mono: true, color: ACCENT, size: 20, weight: 800 });
  text(ctx, headline, x, y + 64, { size: 62, weight: 950, italic: true });
}

function drawTitle(ctx) {
  const tint = ctx.createLinearGradient(0, 0, 1100, 0);
  tint.addColorStop(0, '#07131dfc');
  tint.addColorStop(.54, '#07131df0');
  tint.addColorStop(1, '#07131d34');
  shade(ctx, tint);
  rect(ctx, 66, 97, 62, 4, ACCENT);
  text(ctx, 'FREE KICK CUP', 67, 140, { size: 25, color: ACCENT, mono: true });
  text(ctx, 'WALL', 58, 304, { size: 170, weight: 950, italic: true });
  text(ctx, 'BENDER', 58, 452, { size: 150, weight: 950, italic: true, color: '#b9e9ff' });
  rule(ctx, 68, 493, 618, '#a6c9d66b');
  text(ctx, 'Win eight matches. Score twice in three kicks to advance.', 68, 533, { size: 23 });
  text(ctx, '↑ ↓  Elevation    A D  Direction    ← →  Spin', 69, 576, { size: 18, color: DIM, mono: true });
  text(ctx, 'Drag the goal to aim. Time your strike with the wind.', 69, 607, { size: 18, color: DIM });
  button(ctx, 'ENTER THE CUP', 'enter', 68, 652, 317, 67, true, 'ENTER');
  text(ctx, 'P  PAUSE     M  MUTE', 70, 758, { size: 14, color: DIM, mono: true });
}

function trophyMark(ctx, x, y, color, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-15, -14); ctx.lineTo(-13, -2); ctx.quadraticCurveTo(-8, 5, 0, 6);
  ctx.quadraticCurveTo(8, 5, 13, -2); ctx.lineTo(15, -14); ctx.closePath();
  ctx.moveTo(-15, -11); ctx.lineTo(-22, -11); ctx.quadraticCurveTo(-20, 0, -11, 0);
  ctx.moveTo(15, -11); ctx.lineTo(22, -11); ctx.quadraticCurveTo(20, 0, 11, 0);
  ctx.moveTo(0, 6); ctx.lineTo(0, 15); ctx.moveTo(-10, 15); ctx.lineTo(10, 15);
  ctx.stroke();
  ctx.restore();
}

function drawScout(ctx, stage) {
  const x = 785;
  panel(ctx, x, 185, 439, 448, '#131f2d', '#c0dbde64', 8);
  rect(ctx, x + 22, 185, 93, 3, ACCENT);
  text(ctx, 'KEEPER SCOUT', x + 25, 221, { color: ACCENT, size: 15, mono: true });
  text(ctx, stage.keeper.name, x + 25, 266, { size: stage.number === 8 ? 30 : 36, italic: true, weight: 950 });
  rule(ctx, x + 25, 288, 389);
  const imageX = x + 213;
  const y = 379;
  ctx.strokeStyle = '#7799a85f';
  ctx.lineWidth = 1;
  for (const r of [31, 57, 76]) {
    ctx.beginPath();
    ctx.ellipse(imageX, y, r * 1.55, r * .71, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#d9fc6833';
  ctx.beginPath(); ctx.moveTo(imageX, y);
  ctx.lineTo(imageX - 111, y + 26); ctx.lineTo(imageX - 75, y + 49);
  ctx.lineTo(imageX - 30, y + 46); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = stage.keeper.kit;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(imageX - 82, y - 36); ctx.lineTo(imageX + 81, y - 36);
  ctx.lineTo(imageX + 81, y + 27); ctx.moveTo(imageX - 82, y - 36); ctx.lineTo(imageX - 82, y + 27);
  ctx.stroke();
  ctx.fillStyle = stage.keeper.kit;
  ctx.beginPath(); ctx.arc(imageX, y - 14, 8, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(imageX - 24, y + 15); ctx.lineTo(imageX - 10, y + 3);
  ctx.lineTo(imageX + 9, y + 3); ctx.lineTo(imageX + 24, y + 15);
  ctx.moveTo(imageX, y + 4); ctx.lineTo(imageX, y + 24);
  ctx.lineTo(imageX - 13, y + 38); ctx.moveTo(imageX, y + 24); ctx.lineTo(imageX + 13, y + 38); ctx.stroke();
  const [low, high] = stage.band;
  const range = Math.min(...stage.distances) + '–' + Math.max(...stage.distances);
  const values = [`${stage.wall} PLAYERS`, `${range} m`, `${low.toFixed(1)}–${high.toFixed(1)}`];
  ['WALL', 'DISTANCE', 'WIND m/s'].forEach((label, i) => {
    const col = x + 26 + i * 132;
    text(ctx, label, col, 468, { mono: true, size: 13, color: DIM });
    text(ctx, values[i], col, 496, { mono: true, size: 19 });
  });
  rule(ctx, x + 25, 515, 389);
  text(ctx, 'COUNTER', x + 25, 540, { mono: true, size: 13, color: ACCENT });
  text(ctx, stage.keeper.counter, x + 25, 565, { color: INK, size: 13, weight: 650 });
  button(ctx, 'PLAY MATCH', 'play', x + 25, 579, 389, 42, true, 'ENTER');
}

function drawLadder(ctx, state) {
  shade(ctx, '#081522ed');
  heading(ctx, 'CUP LADDER', 'WALL BENDER  /  FREE KICK CUP', 57, 66);
  text(ctx, 'MATCH', 80, 168, { mono: true, size: 14, color: DIM });
  text(ctx, 'GOALKEEPER HABIT', 239, 168, { mono: true, size: 14, color: DIM });
  text(ctx, 'RESULT', 710, 168, { mono: true, size: 14, color: DIM, align: 'right' });
  for (const stage of STAGES) {
    const i = stage.number - 1;
    const y = 185 + i * 56;
    const active = i === state.stageIndex;
    const complete = state.history[i];
    panel(ctx, 57, y, 683, 49, active ? '#c7fd7020' : complete ? '#172a38' : '#102131',
      active ? ACCENT : '#a1c2ca24', 4);
    rect(ctx, 57, y + 1, 4, 47, active ? ACCENT : complete ? '#5fe9ee' : '#263d4e');
    text(ctx, `MATCH ${stage.number}`, 81, y + 31, { mono: true, size: 18, color: active ? ACCENT : complete ? INK : DIM });
    if (complete) text(ctx, '✓', 201, y + 31, { size: 19, color: CYAN });
    else if (!active) {
      ctx.fillStyle = '#688391';
      ctx.beginPath(); ctx.arc(207, y + 19, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.roundRect(201, y + 24, 12, 9, 3); ctx.fill();
    }
    text(ctx, stage.keeper.name, 239, y + 31, { size: 20, color: active ? INK : DIM, weight: active ? 900 : 700 });
    text(ctx, complete ? `${complete.goals}–1` : active ? 'UP NEXT' : '—', 710, y + 31,
      { align: 'right', mono: true, size: 17, color: active ? ACCENT : complete ? CYAN : DIM });
  }
  drawScout(ctx, STAGES[state.stageIndex]);
  const stats = cupStats(state.history);
  panel(ctx, 57, 670, 1167, 74, '#091421', '#bbd6dc4f', 5);
  const values = [`STAGES ${state.stageIndex + 1}/8`, `ACCURACY ${stats.accuracy}%`, `TOP-90: ${stats.top}`, `BADGES ${stats.badges.size}/12`];
  values.forEach((value, i) => {
    if (i > 0) rect(ctx, 57 + i * 291.75, 687, 1, 42, BORDER);
    text(ctx, value, 203 + i * 291.75, 716, { mono: true, align: 'center', color: i === 0 ? ACCENT : INK, size: 21 });
  });
}

function drawKickResult(ctx, state) {
  flightLabels(ctx, state);
  const won = state.measurement.outcome === 'GOAL';
  panel(ctx, 401, 610, 478, 155, '#0c1928f3', won ? ACCENT : RED, 8);
  text(ctx, state.measurement.outcome, 640, 656, { align: 'center', size: 43, weight: 950, italic: true, color: won ? ACCENT : RED });
  text(ctx, `${formatClearance(state.measurement.clearance)}   /   ${Math.round(state.measurement.speed)} km/h`,
    640, 683, { align: 'center', mono: true, color: DIM, size: 16 });
  button(ctx, state.log.length === 3 ? 'FULL TIME' : 'NEXT KICK', 'continue', 478, 701, 324, 46, true, 'ENTER');
}

function drawFullTime(ctx, state, champion) {
  const won = state.goals >= 2;
  const stats = cupStats(state.history, champion ? [] : state.log);
  const { stage } = state.kick;
  const record = state.log.at(-1);
  shade(ctx, '#07101d45');
  drawScoreboard(ctx, state);
  const banner = champion ? { x: 301, y: 111, w: 678, h: 270 } : { x: 293, y: 101, w: 540, h: 220 };
  const center = banner.x + banner.w / 2;
  panel(ctx, banner.x, banner.y, banner.w, banner.h, '#0b1522ed', '#b3ebee73', 8);
  rect(ctx, banner.x + 1, banner.y + 1, banner.w - 2, 3, won ? ACCENT : RED);
  text(ctx, 'WALL BENDER', center, champion ? 150 : 134, { align: 'center', mono: true, color: CYAN, size: 21, weight: 900 });
  if (champion) trophyMark(ctx, 640, 177, ACCENT, .75);
  text(ctx, champion ? 'CUP CHAMPION' : 'FULL TIME', center, champion ? 247 : 204, { align: 'center', italic: true, size: champion ? 62 : 73, weight: 950 });
  text(ctx, champion ? '8 MATCHES WON' : `STAGE ${stage.number} ${won ? 'WON' : 'LOST'}`, center, champion ? 280 : 239,
    { align: 'center', mono: true, size: 21, color: won ? ACCENT : RED });
  text(ctx, `AZURE ${state.goals}–1 EMBER`, center, champion ? 329 : 283, { align: 'center', mono: true, size: champion ? 39 : 34, weight: 950 });
  text(ctx, `${state.goals}/${state.log.length} KICKS SCORED`, center, champion ? 357 : 306, { align: 'center', mono: true, size: 16, color: DIM });

  panel(ctx, 83, 630, 1114, 138, '#091522f7', '#c0e2e96b', 8);
  const values = record ? [
    ['CURVE', `${record.curve.toFixed(1)}m`],
    ['WALL', formatClearance(record.clearance)],
    ['BALL SPEED', `${Math.round(record.speed)} km/h`],
    ['ACCURACY', `${state.log.length ? Math.round(state.goals / state.log.length * 100) : 0}%`],
  ] : [['ACCURACY', '0%']];
  for (const [i, [label, value]] of values.entries()) {
    const x = 108 + i * 187;
    text(ctx, label, x, 666, { mono: true, size: 13, color: DIM });
    text(ctx, value, x, 699, { mono: true, size: i === 1 ? 21 : 27, weight: 900 });
  }
  const badge = record?.reverse ? BADGES.find(([id]) => id === 'reverse')?.[1]
    : record?.top ? 'TOP-90' : won ? 'CUP BRACE' : '';
  if (badge) {
    text(ctx, 'BADGE', 108, 740, { size: 14, color: DIM, mono: true });
    text(ctx, badge, 174, 740, { size: 17, color: ACCENT, mono: true });
  }
  if (record?.move) {
    const move = record.move;
    const press = move.tackled ? 'STOLEN' : move.intercepted ? 'PRESSED' : move.pressesBeaten ? 'PRESS BEATEN' : 'MOVE COMPLETE';
    text(ctx, `PASSES ${move.passes}/2  ·  ${press}  ·  MOVE GRADE ${move.grade}`,
      108, 721, { size: 14, color: CYAN, mono: true });
  }
  if (champion) text(ctx, `BADGES ${stats.badges.size}/12`, 625, 740, { size: 17, color: ACCENT, mono: true });
  const label = champion ? 'PLAY AGAIN' : !won ? 'RETRY MATCH' : stage.number === 8 ? 'LIFT THE CUP' : `NEXT MATCH ${stage.number + 1}/8`;
  button(ctx, label, champion ? 'newCup' : won ? 'advance' : 'retry', 876, 660, 295, 56, true, 'ENTER');
  if (!champion) text(ctx, 'R  RESTART MATCH', 1024, 744, { align: 'center', size: 13, color: DIM, mono: true });
}

function drawPause(ctx, state) {
  hitAreas.length = 0;
  textBounds.length = 0;
  shade(ctx, '#08111dcc');
  panel(ctx, 410, 260, 460, 268, '#111d2a', '#c8ede877');
  text(ctx, 'PAUSED', 640, 343, { align: 'center', size: 55, italic: true, weight: 950 });
  button(ctx, 'RESUME', 'pause', 479, 374, 322, 53, true, 'P');
  button(ctx, state.muted ? 'SOUND OFF' : 'SOUND ON', 'mute', 479, 445, 322, 48, false, 'M');
}

export function drawHud(ctx, state, camera) {
  hitAreas.length = 0;
  textBounds.length = 0;
  const { phase } = state;
  if (phase === 'title') drawTitle(ctx);
  else if (phase === 'ladder') drawLadder(ctx, state);
  else if (phase === 'fulltime' || phase === 'champion') drawFullTime(ctx, state, phase === 'champion');
  else {
    drawScoreboard(ctx, state);
    if (phase === 'buildup') drawBuildUpDock(ctx, state.buildUp);
    if (phase === 'aim') drawDock(ctx, state);
    if (phase === 'flight') {
      flightLabels(ctx, state);
      clearanceChip(ctx, state, camera);
    }
    if (phase === 'kickResult') drawKickResult(ctx, state);
  }
  if (state.paused) drawPause(ctx, state);
}

export function sliderValue(area, x) {
  return clamp((x - area.track) / area.length, 0, 1);
}
