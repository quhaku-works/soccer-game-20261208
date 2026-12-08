import { BALL_RADIUS, GOAL_HEIGHT, GOAL_WIDTH, WALL_DISTANCE, clamp, wallPositions } from './config.js';

const RAD = Math.PI / 180;
const STEP = 1 / 120;

export function windAt(stage, time, seed, kickIndex = 0) {
  const [low, high] = stage.band;
  const phase = time * (stage.number >= 6 ? 1.8 : 1.08) + seed * 1.73 + stage.number + kickIndex * .87;
  const speed = low + (high - low) * (.5 + .5 * Math.sin(phase));
  const longitudinal = stage.wind === 'headwind' ? -1 : stage.wind === 'tailwind' ? 1 : 0;
  if (longitudinal) return { x: 0, z: speed * longitudinal };
  if (stage.wind === 'storm') {
    const bearing = .3 * Math.sin(phase * .75);
    return { x: stage.direction * speed * Math.cos(bearing), z: speed * Math.sin(bearing) };
  }
  return { x: speed * stage.direction, z: 0 };
}

export function windArrow(wind) {
  if (Math.abs(wind.x) > Math.abs(wind.z) * .5) return wind.x < 0 ? '←' : '→';
  return wind.z < 0 ? '↓' : wind.z > 0 ? '↑' : '→';
}

export function formatWind(wind) {
  const vector = typeof wind === 'number' ? { x: wind, z: 0 } : wind;
  const speed = Math.hypot(vector?.x, vector?.z);
  return `${(Number.isFinite(speed) ? speed : 0).toFixed(1)} m/s ${windArrow(vector ?? { x: 0, z: 0 })}`;
}

export function formatSpin(value) {
  if (!Number.isFinite(value) || !value) return '0';
  return value < 0 ? `L${Math.abs(value)}` : `R+${value}`;
}

export function formatClearance(value) {
  return Number.isFinite(value) && value >= .05 ? `CLEAR +${value.toFixed(1)}m` : 'BLOCKED';
}

export function wallReach(kick, index, t) {
  if (kick.stage.number < 3) return 1.76;
  const offset = kick.stage.number === 7 ? index * .045 - .055
    : kick.stage.number === 8 ? ((kick.previousTarget?.side ?? 0) * (index - 2)) * .034 : 0;
  const center = WALL_DISTANCE / 24.5 + offset;
  const sinceApex = t - center;
  const lateDescent = Math.max(0, sinceApex - .08);
  const phase = sinceApex < 0 ? -sinceApex / .21 : (sinceApex - lateDescent * .4) / .43;
  const jump = clamp(1 - phase ** 2, 0, 1);
  return 1.76 + .49 * jump * (kick.wallJumpScale ?? 1);
}

export function simulateTrajectory(params) {
  const { distance, angle, spin, aim = 0, origin = 0, wind = { x: 0, z: 0 } } = params;
  const speed = 24.93 + (distance - 19) * .36 + (angle - 24) * .09 - Math.abs(spin) * .103;
  const radians = angle * RAD;
  const heading = Math.atan2(aim, distance);
  const forward = speed * Math.cos(radians) * Math.cos(heading);
  const sideways = forward * Math.tan(heading);
  const upward = speed * Math.sin(radians);
  const dip = Math.max(0, angle - 16) * .31 + Math.abs(spin) * .12;
  const position = (t, z) => {
    const magnus = spin * .340 * t ** 2 * (t * 1.65 - .65);
    const windDrift = wind.x * .253 * t ** 2;
    return {
      t, z, x: origin + sideways * t + magnus + windDrift,
      y: BALL_RADIUS + upward * t - 4.905 * t ** 2 - dip * t ** 2 * (1 + 2.6 * Math.exp(-t / .3)),
      magnus, windDrift,
    };
  };
  const atPlane = z => {
    const alongWind = wind.z * .23;
    const time = z === 0 ? 0 : 2 * z / (forward + Math.sqrt(forward ** 2 + 4 * alongWind * z));
    return position(time, z);
  };
  const wall = atPlane(WALL_DISTANCE);
  const goal = atPlane(distance);
  const points = [atPlane(0)];
  for (let t = STEP; t < goal.t; t += STEP) {
    const point = position(t, forward * t + wind.z * .23 * t ** 2);
    points.push(point);
  }
  points.push(wall, goal);
  points.sort((a, b) => a.t - b.t);
  const turf = points.find(point => point.t > 0 && point.y < BALL_RADIUS);
  return { points, wall, goal, turf, speed, atPlane };
}

export function keeperPosition(kick, trajectory, time) {
  const { stage, angle, aim, spin, previousTarget } = kick;
  const { keeper, number } = stage;
  let start = 0;
  let target = clamp(trajectory.goal.x, -3.3, 3.3);
  let step = 0;
  let height = 1.05 + clamp((trajectory.goal.y - 1.05) * .71, -.63, .69);
  if (number === 2) { start = 1.72; target = Math.max(-.7, target); }
  if (number === 3) height = 1.12;
  if (number === 4) { target = clamp(aim * 2.3, -3.35, 3.35); height = angle > 25 ? 1.66 : 1.2; }
  if (number === 5 && angle >= 23) { step = 1.9; target *= .66; }
  if (number === 6) { start = -1.58; target = Math.min(.8, target); }
  if (number === 7) { target = Math.sign(spin || aim) * 3.12; height = 1.36; }
  if (number === 8) {
    target = (previousTarget?.side ?? -1) * 2.85;
    height = previousTarget?.high === false ? .76 : 1.75;
  }
  if (kick.keeperBait) {
    start = clamp(start + kick.keeperBait, -2.7, 2.7);
    target = clamp(target + kick.keeperBait * .55, -3.35, 3.35);
  }
  const reactive = Math.max(0, time - keeper.delay);
  const travel = clamp(target - start, -reactive * keeper.pace, reactive * keeper.pace);
  return {
    x: start + travel, start, target, height,
    z: kick.distance - .27 - step * clamp(reactive * 2, 0, 1),
    dive: Math.sign(target - start) * clamp(reactive * 3.65, 0, 1),
  };
}

export function resolveKick(kick, trajectory = simulateTrajectory(kick)) {
  const { wall, goal, turf } = trajectory;
  const members = wallPositions(kick);
  const nearest = members.reduce((a, b) => Math.abs(a.x - wall.x) < Math.abs(b.x - wall.x) ? a : b);
  const clearance = wall.y - BALL_RADIUS - wallReach(kick, nearest.index, wall.t);
  const throughWall = Math.abs(nearest.x - wall.x) < .53;
  const keeper = keeperPosition(kick, trajectory, goal.t);
  const keeperPlane = trajectory.atPlane(keeper.z);
  const interception = keeperPosition(kick, trajectory, keeperPlane.t);
  const inside = Math.abs(goal.x) <= GOAL_WIDTH / 2 - BALL_RADIUS && goal.y >= BALL_RADIUS
    && goal.y <= GOAL_HEIGHT - BALL_RADIUS;
  const saved = Math.hypot((keeperPlane.x - interception.x) / (1.02 + .31 * Math.abs(interception.dive)),
    (keeperPlane.y - interception.height) / .72) < 1;
  let outcome = 'GOAL';
  let end = goal;
  if (turf && turf.t < wall.t) { outcome = 'SHORT'; end = turf; }
  else if (throughWall && clearance < .05) { outcome = 'BLOCKED'; end = wall; }
  else if (!inside || turf) { outcome = 'MISSED'; end = turf ?? goal; }
  else if (saved) { outcome = 'SAVED'; end = keeperPlane; }
  return {
    outcome, end, clearance, throughWall, inside, keeper,
    curve: Math.abs(end.magnus), drift: end.windDrift, speed: trajectory.speed * 3.6,
    target: { side: Math.sign(goal.x) || 1, high: goal.y >= 1.22 },
    top: outcome === 'GOAL' && Math.abs(goal.x) >= 2.15 && goal.y >= 1.72,
    reverse: outcome === 'GOAL' && Math.sign(kick.aim) !== Math.sign(kick.spin) && Math.abs(end.magnus) >= 1.8,
    stage: kick.stage.number,
  };
}
