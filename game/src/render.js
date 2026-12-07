import { WIDTH, HEIGHT, GOAL_HEIGHT, GOAL_WIDTH, WALL_DISTANCE, clamp, wallPositions } from './config.js';
import { keeperPosition, wallReach } from './physics.js';

const AZURE = '#329aff';
const EMBER = '#ff5548';
const WHITE = '#edfff9';
const STAND_TOP = [[0, 283], [230, 272], [551, 261], [895, 229], [1117, 209], [1280, 215]];
const STAND_BASE = [[0, 435], [230, 396], [551, 372], [895, 319], [1117, 284], [1280, 285]];

function poly(ctx, vertices, fill, stroke, width = 1) {
  ctx.beginPath();
  vertices.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function ellipse(ctx, x, y, rx, ry, fill, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function line(ctx, points, stroke, width = 1) {
  poly(ctx, points, null, stroke, width);
}

const mix = (a, b, t) => a + (b - a) * t;
const hash = n => ((Math.imul(n + 73, 1597334677) ^ Math.imul(n + 29, 3812015801)) >>> 0) / 4294967296;

export function makeCamera(distance) {
  const start = 105 - distance;
  const planes = [
    [-4, 100, 442, 29], [0, 132, 452, 32], [52.5, 234, 528, 47],
    [start - 6, 318, 560, 63], [start, 376, 565, 72],
    [start + WALL_DISTANCE, 575, 545, 80], [105, 1062, 470, 84], [109, 1154, 456, 83],
  ];
  function world(x, y, z) {
    const i = Math.max(0, planes.findIndex((plane, i) => i < planes.length - 1 && z <= planes[i + 1][0]));
    const a = planes[z > 109 ? planes.length - 2 : i];
    const b = planes[z > 109 ? planes.length - 1 : i + 1];
    const t = (z - a[0]) / (b[0] - a[0]);
    const perspective = clamp(z / 105, 0, 1);
    const horizontal = z < 48 ? mix(-54, 13, z / 48) : mix(13, 193, (z - 48) / 57);
    const lateral = mix(x / 34, Math.tanh(x / 6.1), clamp((z - 21) / 24, 0, 1));
    return [mix(a[1], b[1], t) + horizontal * lateral,
      mix(a[2], b[2], t) + x * mix(3.6, 6.75, perspective) - y * mix(a[3], b[3], t)];
  }
  return {
    world,
    kick: (x, y, z) => world(x, y, start + z),
    scale: z => mix(.43, 1, clamp((start + z) / 104, 0, 1)),
  };
}

function groundCurve(camera, x, z, rx, rz, from = 0, to = Math.PI * 2) {
  return Array.from({ length: 50 }, (_, i) => {
    const angle = mix(from, to, i / 49);
    return camera.world(x + Math.cos(angle) * rx, 0, z + Math.sin(angle) * rz);
  });
}

function fieldStrip(camera, from, to, halfWidth = 34) {
  const segments = Math.max(2, Math.ceil((to - from) / 2));
  const edge = Array.from({ length: segments + 1 }, (_, i) => mix(from, to, i / segments));
  return [...edge.map(z => camera.world(-halfWidth, 0, z)),
    ...edge.reverse().map(z => camera.world(halfWidth, 0, z))];
}

function paintPenaltyArea(ctx, camera, goal, direction) {
  const width = direction === 1 ? 1.55 : 2.15;
  for (const [halfWidth, depth] of [[20.16, 16.5], [9.16, 5.5]]) {
    const edge = goal + depth * direction;
    const points = [
      camera.world(-halfWidth, 0, goal),
      ...[-halfWidth, -halfWidth / 2, 0, halfWidth / 2, halfWidth].map(x => camera.world(x, 0, edge)),
      camera.world(halfWidth, 0, goal),
    ];
    line(ctx, points, '#d0eee1ab', width);
  }
  const radius = 9.15;
  const offset = Math.asin((16.5 - 11) / radius);
  const inward = direction === -1 ? Math.PI : 0;
  const spot = goal + direction * 11;
  line(ctx, groundCurve(camera, 0, spot, radius, radius,
    inward + offset, inward + Math.PI - offset), '#d0eee199', width * .8);
  ellipse(ctx, ...camera.world(0, 0, spot), direction === 1 ? 2.1 : 3.3, 1.5, '#d6f8e6');
}

function paintFloodlights(ctx, x, y, width) {
  line(ctx, [[x, y + 5], [x - 18, 287]], '#25394c', 7);
  line(ctx, [[x + 24, y + 5], [x + 27, 283]], '#263d50', 3);
  const glow = ctx.createRadialGradient(x, y, 8, x, y, 115);
  glow.addColorStop(0, '#e4ffff45');
  glow.addColorStop(1, '#c9fbff00');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 115, y - 115, 230, 230);
  ctx.fillStyle = '#344757';
  ctx.fillRect(x - width / 2 - 4, y - 10, width + 8, 25);
  for (let col = 0; col < 7; col++) for (let row = 0; row < 2; row++) {
    const bx = x - width / 2 + col * width / 7;
    ctx.shadowColor = '#d8ffff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = row ? '#bbf7ff' : '#f4ffff';
    ctx.fillRect(bx, y - 6 + row * 10, width / 7 - 3, 5);
  }
  ctx.shadowBlur = 0;
}

function paintStadium(ctx, stage) {
  const sky = ctx.createLinearGradient(0, 0, 0, 380);
  sky.addColorStop(0, '#080f20');
  sky.addColorStop(.52, stage.sky);
  sky.addColorStop(1, stage.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (let i = 0; i < 80; i++) {
    const x = hash(i * 7) * WIDTH;
    const y = 77 + hash(i * 3 + 201) * 155;
    const brightness = hash(i + 900);
    ctx.fillStyle = brightness > .77 ? '#e7f8ef80' : '#92bbd02f';
    ctx.fillRect(x, y, brightness > .77 ? 2 : 1, 1);
  }
  for (let i = 0; i < 10; i++) {
    const x = i * 171 - 80;
    const haze = ctx.createRadialGradient(x, 214, 2, x, 214, 143);
    haze.addColorStop(0, i % 2 ? '#a9c8cc20' : '#f0d6ba27');
    haze.addColorStop(1, '#b9cdea00');
    ctx.fillStyle = haze;
    ctx.fillRect(x - 143, 71, 286, 286);
  }

  const upper = STAND_TOP;
  const lower = STAND_BASE;
  poly(ctx, [...upper, ...[...lower].reverse()], '#0b1b28');
  line(ctx, upper, '#5b7283', 3);
  poly(ctx, [[0, 263], [290, 251], [590, 246], [800, 223], [1140, 183], [1280, 191],
    ...[...upper].reverse()], '#101d31');
  line(ctx, [[0, 263], [290, 251], [590, 246], [800, 223], [1140, 183], [1280, 191]], '#344961', 2);
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    line(ctx, upper.map(([x, y], j) => [x, mix(y, lower[j][1], t)]), i % 3 ? '#263c4a' : '#4a5a63', i % 3 ? 2 : 4);
  }
  const seats = ['#3a606c', '#9cb4b7', '#4e8ab1', '#a15b58', '#64767e', '#bfa783'];
  for (let n = 0; n < 2050; n++) {
    const x = hash(n * 4) * WIDTH;
    const col = Math.min(4, Math.max(0, upper.findIndex(([edge]) => edge > x) - 1));
    const t = (x - upper[col][0]) / (upper[col + 1][0] - upper[col][0]);
    const row = (1 + Math.floor(hash(n * 11 + 1) * 10)) / 11;
    const y = mix(mix(upper[col][1], upper[col + 1][1], t), mix(lower[col][1], lower[col + 1][1], t), row);
    ctx.fillStyle = seats[Math.floor(hash(n * 13 + 5) * seats.length)];
    ctx.globalAlpha = .38 + hash(n + 10) * .45;
    ctx.fillRect(x, y, 1.1 + hash(n + 88) * 2.3, 1.4 + hash(n + 142) * 2.2);
  }
  ctx.globalAlpha = 1;
  for (const x of [48, 289, 530, 795, 1037, 1235]) {
    const y = 290 - x * .059;
    poly(ctx, [[x, y], [x + 7, y], [x + 28, y + 74], [x + 15, y + 77]], '#0a1724a8');
  }
  paintFloodlights(ctx, 206, 173, 67);
  paintFloodlights(ctx, 1124, 154, 88);
  line(ctx, lower, '#b1e4e2', 3);
  line(ctx, lower.map(([x, y]) => [x, y + 10]), '#2b6876', 7);
}

function paintPitch(ctx, camera, stage) {
  const grass = ctx.createLinearGradient(60, 315, 540, 795);
  grass.addColorStop(0, '#163f31');
  grass.addColorStop(.47, '#176345');
  grass.addColorStop(1, '#0c352d');
  const surround = [[0, 437], [264, 378], [563, 354], [863, 302], [1083, 286],
    [1280, 285], [1280, 800], [0, 800]];
  poly(ctx, surround, grass);
  const outer = fieldStrip(camera, 0, 105);
  poly(ctx, outer, '#195940');
  ctx.save();
  ctx.clip();
  for (let stripe = 0; stripe < 18; stripe++) {
    const tint = stripe % 2 ? '#114e39' : '#20664a';
    poly(ctx, fieldStrip(camera, stripe * 105 / 18, (stripe + 1) * 105 / 18), tint);
  }
  const lights = [[350, 483, 330, '#79c17b48'], [981, 475, 420, '#b4d89345']];
  for (const [x, y, radius, color] of lights) {
    const bloom = ctx.createRadialGradient(x, y, 10, x, y, radius);
    bloom.addColorStop(0, color);
    bloom.addColorStop(1, '#9deda100');
    ctx.fillStyle = bloom;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  for (let i = 0; i < 8600; i++) {
    const x = hash(i * 5 + 3000) * WIDTH;
    const y = 235 + hash(i * 7 + 3400) * 560;
    ctx.fillStyle = i % 3 ? '#b9f5af15' : '#061b182d';
    ctx.fillRect(x, y, 1 + (i % 4) * .55, 1);
  }
  ctx.restore();

  line(ctx, [...outer, outer[0]], '#ceeee0a8', 2.4);
  line(ctx, [-34, -20, 0, 20, 34].map(x => camera.world(x, 0, 52.5)), '#d0eee1a1', 2);
  line(ctx, groundCurve(camera, 0, 52.5, 9.15, 9.15), '#d0eee19b', 2);
  ellipse(ctx, ...camera.world(0, 0, 52.5), 2.5, 1.5, '#c4e7d4');
  paintPenaltyArea(ctx, camera, 0, 1);
  paintPenaltyArea(ctx, camera, 105, -1);

  for (const x of [-34, 34]) for (const z of [0, 105]) {
    const [px, py] = camera.world(x, 0, z);
    line(ctx, [[px, py], [px, py - 23]], '#e6f0cc', 1.5);
    poly(ctx, [[px, py - 23], [px + 11, py - 19], [px, py - 14]], '#eaff78');
  }
  if (stage.weather === 'MIST' || stage.weather === 'STORM' || stage.weather === 'RAIN') {
    const mist = ctx.createLinearGradient(0, 232, 0, 500);
    mist.addColorStop(0, '#cbe4ea00');
    mist.addColorStop(.35, stage.weather === 'MIST' ? '#d8eeed32' : '#b7d8ec1a');
    mist.addColorStop(1, '#cbe4ea00');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 230, WIDTH, 270);
  }
}

function goalFrame(ctx, camera, z, home) {
  const direction = home ? -1 : 1;
  const depth = home ? 2.3 : 2;
  const half = GOAL_WIDTH / 2;
  const project = (x, y, advance = 0) => camera.world(x, y, z + direction * advance);
  const corners = [project(-half, 0), project(-half, GOAL_HEIGHT),
    project(half, GOAL_HEIGHT), project(half, 0)];
  const back = [project(-half, 0, depth), project(-half, GOAL_HEIGHT * .81, depth),
    project(half, GOAL_HEIGHT * .81, depth), project(half, 0, depth)];
  poly(ctx, [corners[1], corners[2], back[2], back[3], back[0], back[1]], '#d5ffff17');
  poly(ctx, [corners[2], corners[3], back[3], back[2]], '#c9f6f91c');
  const net = home ? '#dafff477' : '#d7fff790';
  for (let i = 0; i <= 15; i++) {
    const x = mix(-half, half, i / 15);
    line(ctx, [project(x, GOAL_HEIGHT), project(x, GOAL_HEIGHT * .81, depth), project(x, 0, depth)], net, .7);
  }
  for (let i = 0; i <= 13; i++) {
    const fraction = i / 13;
    const y = fraction * GOAL_HEIGHT * .81;
    line(ctx, [project(-half, fraction * GOAL_HEIGHT), project(-half, y, depth),
      project(half, y, depth), project(half, fraction * GOAL_HEIGHT)], net, .75);
  }
  line(ctx, back, '#b1d8d5c0', home ? 1.8 : 2.5);
  line(ctx, [corners[0], back[0], back[3], corners[3]], '#d5eee5a5', 1.2);
  ctx.lineJoin = 'round';
  line(ctx, corners, '#c8eaf1', home ? 4 : 6);
  line(ctx, corners, WHITE, home ? 2 : 3);
}

let stadium;
let cacheKey = '';

function stadiumImage(kick, camera) {
  const key = `${kick.stage.number}:${kick.distance}`;
  if (cacheKey !== key) {
    stadium ??= document.createElement('canvas');
    stadium.width = WIDTH;
    stadium.height = HEIGHT;
    const ctx = stadium.getContext('2d');
    paintStadium(ctx, kick.stage);
    paintPitch(ctx, camera, kick.stage);
    goalFrame(ctx, camera, 0, true);
    goalFrame(ctx, camera, 105, false);
    cacheKey = key;
  }
  return stadium;
}

function paintPlayer(ctx, at, scale, kit, pose, { num = '', lift = 0, stride = 0, skin = '#d19470', facing = 1 } = {}) {
  const [x, y] = at;
  const airborne = pose === 'jump';
  ellipse(ctx, x + 8 * scale, y + 3 * scale, (airborne ? 15 : 23) * scale,
    (airborne ? 4 : 6) * scale, airborne ? '#031c187f' : '#031c18a6', -.09);
  ctx.save();
  ctx.translate(x, y - lift);
  ctx.scale(scale * facing, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const keep = pose === 'dive' || pose === 'ready';
  const dark = '#132139';
  const shirt = ctx.createLinearGradient(-15, -60, 23, -22);
  shirt.addColorStop(0, '#f5ffed');
  shirt.addColorStop(.23, kit);
  shirt.addColorStop(.74, kit);
  shirt.addColorStop(1, '#18213d');
  const limb = (points, color, width) => {
    line(ctx, points, '#101c2b', width + 3);
    line(ctx, points, color, width);
  };
  if (pose === 'dive') {
    ctx.translate(0, -18);
    ctx.rotate(-1.17);
  } else if (pose === 'kick') {
    ctx.rotate(-.16);
  } else if (pose === 'run') {
    ctx.rotate(.17);
  }
  const hip = -37;
  const leftLeg = pose === 'kick' ? [[-8, hip], [-19, -19], [-21, -2]] :
    airborne ? [[-8, hip], [-16, -22], [-5, -13]] :
    pose === 'run' ? [[-8, hip], [-10 + stride * 14, -22], [-5 + stride * 24, -4 - Math.max(0, -stride) * 9]] : [[-8, hip], [-13, -19], [-15, -2]];
  const rightLeg = pose === 'kick' ? [[6, hip], [26, -27], [43, -36]] :
    airborne ? [[7, hip], [18, -22], [10, -11]] :
    pose === 'run' ? [[7, hip], [11 - stride * 14, -22], [6 - stride * 24, -4 - Math.max(0, stride) * 9]] : [[7, hip], [14, -20], [15, -2]];
  for (const leg of [leftLeg, rightLeg]) {
    limb(leg, skin, 7);
    line(ctx, [leg[1], leg[2]], keep ? kit : kit === EMBER ? '#f46250' : '#52aaff', 7);
    limb([leg[2], [leg[2][0] + 8, leg[2][1] + 1]], keep ? '#d3ee58' : '#d9eee5', 5);
  }
  const leftArm = pose === 'dive' ? [[-12, -72], [-26, -88], [-33, -104]] :
    pose === 'jump' ? [[-12, -72], [-22, -57], [-9, -51]] :
    pose === 'kick' ? [[-12, -70], [-24, -64], [-33, -68]] :
    pose === 'run' ? [[-12, -70], [-24 - stride * 9, -56], [-16 - stride * 15, -56]] : [[-11, -70], [-22, -56], [-21, -46]];
  const rightArm = pose === 'dive' ? [[12, -71], [17, -94], [9, -111]] :
    pose === 'jump' ? [[12, -72], [22, -57], [8, -50]] :
    pose === 'kick' ? [[12, -70], [26, -62], [31, -53]] :
    pose === 'run' ? [[12, -70], [24 + stride * 9, -56], [18 + stride * 15, -56]] : [[12, -70], [21, -56], [23, -48]];
  for (const arm of [leftArm, rightArm]) {
    limb(arm, keep ? kit : skin, keep ? 8 : 6);
    limb(arm.slice(0, 2), kit, 9);
    if (keep) ellipse(ctx, ...arm[2], 6, 7, '#f3ffda', -.4);
  }
  poly(ctx, [[-13, -45], [14, -45], [16, -31], [3, -29], [-1, -35], [-5, -29], [-15, -31]], dark, '#11202c', 2);
  poly(ctx, [[-13, -76], [-6, -80], [6, -80], [15, -75], [11, -60], [13, -43],
    [-13, -43], [-10, -56]], shirt, '#142736', 2);
  line(ctx, [[-12, -72], [-6, -76], [7, -76], [13, -72]], '#e9fffa8c', 1.4);
  line(ctx, [[-12, -46], [12, -46]], '#0b1c4682', 2);
  if (num) {
    ctx.save();
    ctx.scale(facing, 1);
    ctx.fillStyle = keep ? '#24302e' : '#f8fffa';
    ctx.font = 'bold 15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(num, 0, -55);
    ctx.restore();
  }
  limb([[0, -77], [0, -84]], skin, 6);
  ellipse(ctx, 1, -91, 8.3, 9.4, '#17212a', -.16);
  ellipse(ctx, 2, -90, 6.8, 8.1, skin, -.16);
  poly(ctx, [[-5, -91], [-5, -97], [1, -101], [7, -98], [9, -92], [5, -94], [0, -94]], '#2a242b');
  line(ctx, [[3, -95], [6, -92]], '#f1b886', 1.3);
  ctx.restore();
}

function paintBall(ctx, camera, ball, shine) {
  const [x, y] = camera.kick(ball.x, ball.y, ball.z);
  const [gx, gy] = camera.kick(ball.x, 0, ball.z);
  const size = 9 + camera.scale(ball.z) * 4;
  ellipse(ctx, gx, gy, size * (1.15 + ball.y * .23), size * .33, ball.y > .4 ? '#041d1670' : '#041d16bb');
  ctx.save();
  if (shine) {
    ctx.shadowColor = '#ddffed';
    ctx.shadowBlur = 24;
    ctx.strokeStyle = '#f9f6ad78';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x, y, size * 1.43, 0, Math.PI * 2);
    ctx.stroke();
  }
  const fill = ctx.createRadialGradient(x - 4, y - 5, 2, x, y, size);
  fill.addColorStop(0, '#fffffb');
  fill.addColorStop(.66, '#f4fcf7');
  fill.addColorStop(1, '#739ca9');
  ellipse(ctx, x, y, size, size, fill);
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(x, y, size - .3, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(ball.t * 8 + .32);
  const patch = Array.from({ length: 5 }, (_, i) => [Math.cos(i * Math.PI * .4) * 4.5, Math.sin(i * Math.PI * .4) * 4.5]);
  poly(ctx, patch, '#192e43');
  for (let i = 0; i < 5; i++) {
    const [u, v] = patch[i];
    line(ctx, [[u, v], [u * 2.7, v * 2.7]], '#577283', .9);
    ellipse(ctx, u * 2.65, v * 2.65, 3.4, 2.5, '#26394a', i);
  }
  ctx.restore();
}

function paintFan(ctx, camera, pose, label, shorten) {
  const origin = camera.kick(pose.start, 0, pose.z);
  const target = shorten ? pose.target * .85 : pose.target;
  const spread = [[target - 2.7, pose.z - 4.6], [target - 1.4, pose.z - 6.1],
    [target + 1.2, pose.z - 6.2], [target + 2.3, pose.z - 4.8]];
  const edges = spread.map(([x, z]) => camera.kick(x, 0, z));
  poly(ctx, [origin, ...edges], '#e6ff6430', '#eaff7480', 1);
  for (const i of [0, 1, 2, 3]) line(ctx, [origin, edges[i]], '#e7ff6770', 1);
  const [x, y] = camera.kick(target, 0, pose.z - 5);
  ctx.save();
  ctx.translate(x + 24, y + 13);
  ctx.font = '800 13px system-ui';
  const width = ctx.measureText(label).width + 20;
  const left = clamp(-width / 2, 17 - x, 1210 - x - width);
  ctx.fillStyle = '#12231eec';
  ctx.fillRect(left, -13, width, 24);
  ctx.fillStyle = '#e8ff9e';
  ctx.textAlign = 'left';
  ctx.fillText(label, left + 10, 4);
  ctx.restore();
}

function trajectoryPass(ctx, camera, trajectory, limit, far, dashed) {
  const plane = far ? WALL_DISTANCE : 0;
  const last = far ? limit : Math.min(WALL_DISTANCE, limit);
  if (last <= plane) return;
  const points = [trajectory.atPlane(plane), ...trajectory.points.filter(point => point.z > plane && point.z < last),
    trajectory.atPlane(last)].map(point => camera.kick(point.x, Math.max(.03, point.y), point.z));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dashed) {
    ctx.setLineDash([8, 9]);
    line(ctx, points, '#e5f4f5aa', 2.4);
  } else {
    const gradient = ctx.createLinearGradient(365, 0, 1075, 0);
    gradient.addColorStop(0, '#44edff');
    gradient.addColorStop(.57, '#7bfff2');
    gradient.addColorStop(.77, '#e2ffa1');
    gradient.addColorStop(1, '#ffd768');
    line(ctx, points, '#60ffe226', 15);
    ctx.shadowColor = '#64ffe2';
    ctx.shadowBlur = 17;
    line(ctx, points, gradient, 5);
    ctx.shadowBlur = 0;
    line(ctx, points, '#effff5c2', 1.35);
  }
  ctx.restore();
}

function paintTarget(ctx, camera, state) {
  const { kick, trajectory } = state;
  const { goal } = trajectory;
  const [x, y] = camera.kick(clamp(goal.x, -3.3, 3.3), clamp(goal.y, .22, 2.22), kick.distance);
  ctx.save();
  ctx.shadowColor = '#d5ff89';
  ctx.shadowBlur = 11;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    line(ctx, [[x + sx * 8, y + sy * 16], [x + sx * 16, y + sy * 16], [x + sx * 16, y + sy * 8]], '#e0ff9a', 2);
  }
  ellipse(ctx, x, y, 2.5, 2.5, '#eeffac');
  ctx.restore();
}

function paintWeather(ctx, stage, time) {
  if (stage.number < 7) return;
  for (let i = 0; i < 130; i++) {
    const x = (hash(i + 2100) * WIDTH + time * 65) % WIDTH;
    const y = (hash(i + 2600) * HEIGHT + time * (185 + i % 40)) % HEIGHT;
    line(ctx, [[x, y], [x - 6, y + 13]], stage.number === 8 ? '#d7f7ff55' : '#d7f7ff30', .8);
  }
}

function paintDecoy(ctx, camera, x, z, dx, dz, time, offset, num, skin) {
  const phase = time * 1.45 + offset;
  const progress = (1 - Math.cos(phase)) / 2;
  const direction = Math.sin(phase) < 0 ? -1 : 1;
  const runnerX = x + dx * progress;
  const runnerZ = z + dz * progress;
  const at = camera.kick(runnerX, 0, runnerZ);
  const [nextX, nextY] = camera.kick(runnerX + dx * direction, 0, runnerZ + dz * direction);
  const length = Math.hypot(nextX - at[0], nextY - at[1]);
  const ux = (nextX - at[0]) / length;
  const uy = (nextY - at[1]) / length;
  const tip = [at[0] + ux * 44, at[1] + uy * 44];
  const tail = [at[0] + ux * 19, at[1] + uy * 19];
  const ink = '#8de7f0b0';
  line(ctx, [tail, tip], ink, 1.6);
  line(ctx, [[tip[0] - ux * 8 + uy * 5, tip[1] - uy * 8 - ux * 5], tip,
    [tip[0] - ux * 8 - uy * 5, tip[1] - uy * 8 + ux * 5]], ink, 1.6);
  paintPlayer(ctx, at, camera.scale(runnerZ) * .69, AZURE, 'run',
    { num, skin, facing: ux < 0 ? -1 : 1, stride: Math.sin(time * 16 + offset) });
}

function paintCrowdReaction(ctx, time) {
  const flash = clamp(1 - time / .72, 0, 1);
  const confetti = clamp(1 - time / 1.45, 0, 1);
  if (confetti === 0) return;
  if (flash > 0) {
    ctx.save();
    poly(ctx, [...STAND_TOP, ...[...STAND_BASE].reverse()], '#ffffff01');
    ctx.clip();
    const light = ctx.createLinearGradient(785, 0, WIDTH, 0);
    light.addColorStop(0, '#e1ffbf00');
    light.addColorStop(1, '#e1ffbf69');
    ctx.globalAlpha = flash;
    ctx.fillStyle = light;
    ctx.fillRect(785, 204, WIDTH - 785, 145);
    ctx.restore();
  }
  const colors = ['#e5ff8e', '#7af6ff', '#ffcf76', '#edfaff'];
  ctx.save();
  ctx.globalAlpha = confetti * .9;
  for (let i = 0; i < 46; i++) {
    const x = 875 + hash(i * 7 + 546) * 343 + time * (hash(i + 134) - .5) * 58;
    const y = 151 + hash(i * 5 + 281) * 95 + time * (26 + hash(i + 833) * 32);
    const radius = 1.2 + hash(i + 61) * 1.45;
    ellipse(ctx, x, y, radius, radius, colors[i % colors.length]);
  }
  ctx.restore();
}

export function drawScene(ctx, state) {
  const { kick, trajectory, straight, phase } = state;
  const camera = makeCamera(kick.distance);
  ctx.drawImage(stadiumImage(kick, camera), 0, 0);
  const aiming = phase === 'aim';
  const flying = phase === 'flight';
  const result = phase === 'kickResult';
  const time = flying ? state.ball.t : result || phase === 'fulltime' ? state.measurement.end.t : 0;
  const keeper = keeperPosition(kick, trajectory, time);
  if ((result || phase === 'fulltime') && state.measurement.outcome === 'GOAL') {
    paintCrowdReaction(ctx, state.presentation === 'fulltime' ? .16 : state.resultTime);
  }
  const limit = kick.distance * (state.presentation === 'cover' ? 1 : kick.stage.preview);
  const showRibbons = aiming || flying || result;
  if (aiming) paintFan(ctx, camera, keeper, kick.stage.keeper.fan, kick.stage.number !== 4);
  if (showRibbons) {
    trajectoryPass(ctx, camera, straight, limit, true, true);
    trajectoryPass(ctx, camera, trajectory, limit, true, false);
  }
  if (aiming) paintTarget(ctx, camera, state);

  const fieldPlayers = [
    [-10.7, -1.5, EMBER, '2', '#a9745b'], [12.7, 5.5, EMBER, '6', '#bb805d'],
  ];
  if (aiming) {
    const runTime = state.presentation === 'aim' ? .85 : state.elapsed;
    paintDecoy(ctx, camera, -14, -21, 1.8, 8, runTime, .4, '5', '#b98160');
    paintDecoy(ctx, camera, 12.5, .1, -4.6, -4.5, runTime, 1.3, '7', '#8e573f');
  } else {
    fieldPlayers.push([-14, -21, AZURE, '5', '#b98160'], [15, 1.4, AZURE, '7', '#8e573f']);
  }
  for (const [x, z, kit, num, skin] of fieldPlayers) {
    paintPlayer(ctx, camera.kick(x, 0, z), camera.scale(z) * .69, kit, 'stand', { num, skin, facing: kit === AZURE ? 1 : -1 });
  }
  const diving = Math.abs(keeper.dive) > .34;
  paintPlayer(ctx, camera.kick(keeper.x, 0, keeper.z), camera.scale(keeper.z) * 1.02,
    kick.stage.keeper.kit, diving ? 'dive' : 'ready',
    { num: '1', lift: diving ? keeper.height * .31 * 76 : 0, skin: '#cf9a79', facing: diving ? -Math.sign(keeper.dive) : 1 });
  const ball = state.ball ?? trajectory.points[0];
  if (ball.z > WALL_DISTANCE) paintBall(ctx, camera, ball, flying);
  const skins = ['#d29a71', '#986143', '#e5aa85', '#ab7155', '#d9ad7f'];
  const wall = wallPositions(kick);
  for (const member of wall) {
    const jump = wallReach(kick, member.index, time) - 1.76;
    const ground = camera.kick(member.x, 0, member.z);
    const [, altitude] = camera.kick(member.x, jump, member.z);
    paintPlayer(ctx, ground, .93, EMBER, jump > .10 ? 'jump' : 'stand',
      { num: String(4 + member.index), lift: ground[1] - altitude, skin: skins[member.index], facing: -1 });
  }
  if (showRibbons) {
    trajectoryPass(ctx, camera, straight, limit, false, true);
    trajectoryPass(ctx, camera, trajectory, limit, false, false);
  }
  paintPlayer(ctx, camera.kick(kick.origin - .9, 0, -.8), 1.16, AZURE,
    flying || result || phase === 'fulltime' ? 'kick' : 'stand', { num: '10', skin: '#cc9374' });
  if (ball.z <= WALL_DISTANCE) paintBall(ctx, camera, ball, flying);
  paintWeather(ctx, kick.stage, state.elapsed ?? 0);
  return camera;
}
