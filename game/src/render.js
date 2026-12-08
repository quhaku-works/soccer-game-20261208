import { WIDTH, HEIGHT, GOAL_HEIGHT, GOAL_WIDTH, WALL_DISTANCE, clamp, wallPositions } from './config.js';
import { keeperPosition, wallReach } from './physics.js';
import { passLanes, pressCountdown } from './buildup.js';

const AZURE = '#329aff';
const EMBER = '#ff5548';
const WHITE = '#edfff9';
const OUTFIELD_SCALE = 1.3;
const KEEPER_SCALE = 1.35;
const STAND_TOP = [[0, 168], [230, 168], [551, 168], [895, 168], [1117, 168], [1280, 168]];
const STAND_BASE = [[0, 250], [230, 250], [551, 250], [895, 250], [1117, 250], [1280, 250]];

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

export function makeCamera(distance, attackingThird = false) {
  const start = 105 - distance;
  const far = attackingThird ? { left: 40, right: 1085, y: 253 } : { left: 219, right: 1061, y: 269 };
  const near = attackingThird ? { left: -235, right: 1515, y: 677 } : { left: 72, right: 1208, y: 635 };
  const first = attackingThird ? 54 : 0;
  const span = attackingThird ? 57 : 105;
  const nearWeight = (far.right - far.left) / (near.right - near.left);
  const depth = x => mix(1, nearWeight, (x + 34) / 68);
  const heightScale = x => (attackingThird ? 30 : 17.4) / depth(x);

  function world(x, y, z) {
    const across = (x + 34) / 68;
    const weight = depth(x);
    // Interpolate homogeneous screen coordinates before dividing by depth.
    const left = mix(far.left, near.left * nearWeight, across);
    const ground = mix(far.y, near.y * nearWeight, across);
    return [(left + (far.right - far.left) * (z - first) / span) / weight,
      ground / weight - y * heightScale(x)];
  }
  return {
    world,
    kick: (x, y, z) => world(x, y, start + z),
    scale: x => heightScale(x) * .019,
    attackingThird,
  };
}

function groundCurve(camera, x, z, rx, rz, from = 0, to = Math.PI * 2) {
  return Array.from({ length: 50 }, (_, i) => {
    const angle = mix(from, to, i / 49);
    return camera.world(x + Math.cos(angle) * rx, 0, z + Math.sin(angle) * rz);
  });
}

function fieldStrip(camera, from, to, halfWidth = 34) {
  return [[-halfWidth, from], [-halfWidth, to], [halfWidth, to], [halfWidth, from]]
    .map(([x, z]) => camera.world(x, 0, z));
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
  poly(ctx, [[0, 154], [1280, 154], [1280, 168], [0, 168]], '#101d31');
  line(ctx, [[0, 154], [1280, 154]], '#344961', 2);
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
    poly(ctx, [[x, 170], [x + 7, 170], [x + 12, 248], [x + 2, 248]], '#0a1724a8');
  }
  paintFloodlights(ctx, 268, 130, 72);
  paintFloodlights(ctx, 1008, 130, 72);
  line(ctx, lower, '#b1e4e2', 3);
  line(ctx, lower.map(([x, y]) => [x, y + 10]), '#2b6876', 7);
}

function paintPitch(ctx, camera, stage) {
  const grass = ctx.createLinearGradient(60, 315, 540, 795);
  grass.addColorStop(0, '#163f31');
  grass.addColorStop(.47, '#176345');
  grass.addColorStop(1, '#0c352d');
  const surround = [[0, 257], [1280, 257], [1280, 800], [0, 800]];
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
    const inward = (z === 0 ? 0 : Math.PI) + (x * (z === 0 ? 1 : -1) > 0 ? Math.PI / 2 : 0);
    line(ctx, groundCurve(camera, x, z, 1.15, 1.15, inward, inward + Math.PI / 2), '#d0eee1ab', 1.35);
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

function paintTouchlineBoards(ctx, camera) {
  const [left, touchline] = camera.world(34, 0, 0);
  const [right] = camera.world(34, 0, 105);
  const top = touchline + 5;
  const bottom = touchline + 23;
  const strip = ctx.createLinearGradient(0, bottom, 0, HEIGHT);
  strip.addColorStop(0, '#102b29');
  strip.addColorStop(.44, '#12312e');
  strip.addColorStop(1, '#091d23');
  ctx.fillStyle = strip;
  ctx.fillRect(0, bottom, WIDTH, HEIGHT - bottom);
  for (const y of [bottom + 15, bottom + 47, bottom + 88]) {
    line(ctx, [[0, y], [WIDTH, y]], '#849e9a20');
  }

  const ads = [['AZURE', '#a5e6ff'], ['EMBER', '#ffc0ad'],
    ['FREE KICK CUP', '#f4ffe8'], ['WALL BENDER', '#e3ff91']];
  const width = (right - left) / 8;
  ctx.save();
  ctx.font = '800 13px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    const x = left + i * width + 2;
    const [label, color] = ads[i % ads.length];
    ctx.fillStyle = '#101e28';
    ctx.fillRect(x, top, width - 4, bottom - top);
    line(ctx, [[x, top], [x + width - 4, top]], color);
    line(ctx, [[x, bottom], [x + width - 4, bottom]], '#526b6f');
    ctx.fillStyle = color;
    ctx.fillText(label, x + (width - 4) / 2, (top + bottom) / 2);
  }
  ctx.restore();
}

function goalFrame(ctx, camera, z, home) {
  const direction = home ? -1 : 1;
  const depth = 4;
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
  line(ctx, corners, '#a6d4dd', 5.5);
  line(ctx, corners, WHITE, 3.25);
}

let stadium;
let cacheKey = '';

function stadiumImage(kick, camera) {
  const key = `${kick.stage.number}:${camera.attackingThird}`;
  if (cacheKey !== key) {
    stadium ??= document.createElement('canvas');
    stadium.width = WIDTH;
    stadium.height = HEIGHT;
    const ctx = stadium.getContext('2d');
    paintStadium(ctx, kick.stage);
    paintPitch(ctx, camera, kick.stage);
    paintTouchlineBoards(ctx, camera);
    goalFrame(ctx, camera, 0, true);
    goalFrame(ctx, camera, 105, false);
    cacheKey = key;
  }
  return stadium;
}

function paintPlayer(ctx, at, scale, kit, pose, { num = '', lift = 0, stride = 0, skin = '#d19470', facing = 1, obstacles } = {}) {
  const [x, y] = at;
  const airborne = pose === 'jump';
  ellipse(ctx, x + (airborne ? 0 : 8 * scale), y + 3 * scale, (airborne ? 15 : 23) * scale,
    (airborne ? 4 : 6) * scale, airborne ? '#031c187f' : '#031c18a6', -.09);
  ctx.save();
  ctx.translate(x, y - lift);
  ctx.scale(scale * facing, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const keep = pose === 'dive' || pose === 'ready';
  const lunge = pose === 'lunge';
  const fallen = pose === 'fallen';
  const running = pose === 'run' || lunge;
  const lean = fallen ? 1.32 : lunge ? .5 : running ? .17 : 0;
  if (obstacles) {
    // The build-up poses fit in these local sprite bounds, including the limb strokes.
    const minX = running ? -38 : -30;
    const maxX = lunge ? 47 : running ? 40 : 31;
    const corners = [minX, maxX].flatMap(u => [-106, 5].map(v => [
      x + (u * Math.cos(lean) - v * Math.sin(lean)) * scale * facing,
      y - lift + (u * Math.sin(lean) + v * Math.cos(lean) - (fallen ? 16 : 0)) * scale,
    ]));
    obstacles.push({
      left: Math.min(...corners.map(p => p[0])), right: Math.max(...corners.map(p => p[0])),
      top: Math.min(...corners.map(p => p[1])), bottom: Math.max(...corners.map(p => p[1])),
    });
  }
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
  } else if (lean) {
    if (fallen) ctx.translate(0, -16);
    ctx.rotate(lean);
  }
  const hip = -37;
  const leftLeg = pose === 'kick' ? [[-8, hip], [-19, -19], [-21, -2]] :
    airborne ? [[-8, hip], [-16, -22], [-5, -13]] :
    running ? [[-8, hip], [-10 + stride * 14, -22], [-5 + stride * 24, -4 - Math.max(0, -stride) * 9]] : [[-8, hip], [-13, -19], [-15, -2]];
  const rightLeg = pose === 'kick' ? [[6, hip], [26, -27], [43, -36]] :
    airborne ? [[7, hip], [18, -22], [10, -11]] :
    running ? [[7, hip], [11 - stride * 14, -22], [6 - stride * 24, -4 - Math.max(0, stride) * 9]] : [[7, hip], [14, -20], [15, -2]];
  for (const leg of [leftLeg, rightLeg]) {
    limb(leg, skin, 7);
    line(ctx, [leg[1], leg[2]], keep ? kit : kit === EMBER ? '#f46250' : '#52aaff', 7);
    limb([leg[2], [leg[2][0] + 8, leg[2][1] + 1]], keep ? '#d3ee58' : '#d9eee5', 5);
  }
  const leftArm = pose === 'dive' ? [[-12, -72], [-26, -88], [-33, -104]] :
    pose === 'jump' ? [[-12, -72], [-22, -57], [-9, -51]] :
    pose === 'kick' ? [[-12, -70], [-24, -64], [-33, -68]] :
    running ? [[-12, -70], [-24 - stride * 9, -56], [-16 - stride * 15, -56]] : [[-11, -70], [-22, -56], [-21, -46]];
  const rightArm = pose === 'dive' ? [[12, -71], [17, -94], [9, -111]] :
    pose === 'jump' ? [[12, -72], [22, -57], [8, -50]] :
    pose === 'kick' ? [[12, -70], [26, -62], [31, -53]] :
    lunge ? [[12, -71], [27, -59], [42, -56]] :
    running ? [[12, -70], [24 + stride * 9, -56], [18 + stride * 15, -56]] : [[12, -70], [21, -56], [23, -48]];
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
    ctx.font = 'bold 19px system-ui';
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
  const size = Math.max(camera.attackingThird ? 14.5 : 0, 10 + camera.scale(ball.x) * 5);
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
  const anchor = camera.kick(target, 0, pose.z - 6.2);
  const x = anchor[0] - 165;
  const y = anchor[1] + 138;
  line(ctx, [anchor, [anchor[0] - 34, y - 14], [x + 44, y]], '#eaff7460');
  paintPitchTag(ctx, label, x, y, '#e8ff9e');
}

function trajectoryPass(ctx, camera, trajectory, limit, far, dashed, bright = false) {
  const plane = far ? WALL_DISTANCE : 0;
  const last = far ? limit : Math.min(WALL_DISTANCE, limit);
  if (last <= plane) return;
  const points = [trajectory.atPlane(plane), ...trajectory.points.filter(point => point.z > plane && point.z < last),
    trajectory.atPlane(last)].map(point => camera.kick(point.x, Math.max(.03, point.y), point.z));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dashed) {
    ctx.setLineDash(bright ? [11, 8] : [8, 9]);
    if (bright) line(ctx, points, '#17313bcf', 7);
    line(ctx, points, bright ? '#ffffff' : '#e5f4f5aa', bright ? 4.5 : 2.4);
  } else {
    const start = trajectory.points[0];
    const origin = camera.kick(start.x, start.y, start.z);
    const target = camera.kick(trajectory.goal.x, trajectory.goal.y, trajectory.goal.z);
    const gradient = ctx.createLinearGradient(origin[0], 0, target[0], 0);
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

function decoyRun(x, z, dx, dz, time, offset, num, skin) {
  const phase = time * 1.45 + offset;
  const progress = (1 - Math.cos(phase)) / 2;
  const direction = Math.sin(phase) < 0 ? -1 : 1;
  return {
    x: x + dx * progress, z: z + dz * progress, dx: dx * direction, dz: dz * direction,
    num, skin, stride: Math.sin(time * 16 + offset),
  };
}

function paintTacticalArrow(ctx, from, toward, offset, range, ink) {
  const length = Math.hypot(toward[0] - from[0], toward[1] - from[1]);
  if (length < 1 || range <= offset) return;
  const ux = (toward[0] - from[0]) / length;
  const uy = (toward[1] - from[1]) / length;
  const tip = [from[0] + ux * range, from[1] + uy * range];
  const tail = [from[0] + ux * offset, from[1] + uy * offset];
  line(ctx, [tail, tip], ink, 1.6);
  line(ctx, [[tip[0] - ux * 6 + uy * 4, tip[1] - uy * 6 - ux * 4], tip,
    [tip[0] - ux * 6 - uy * 4, tip[1] - uy * 6 + ux * 4]], ink, 1.6);
}

function paintPitchTag(ctx, label, x, y, color, opaque = false, font = '800 13px system-ui', height = 20) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = ctx.measureText(label).width + 16;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, 5);
  ctx.fillStyle = opaque ? '#0e1d24' : '#0e1d24eb';
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
  ctx.restore();
}

function paintPassLane(ctx, camera, ball, runner, alpha, showTag) {
  const start = camera.kick(ball.x, 0, ball.z);
  const end = camera.kick(runner.x, 0, runner.z);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.setLineDash([6, 6]);
  line(ctx, [start, end], '#a5f4ffd9', 2);
  ctx.restore();
  if (showTag) paintPitchTag(ctx, 'PASS OPTION', mix(start[0], end[0], .51),
    mix(start[1], end[1], .51) + 16, '#a5f4ff');
}

function paintPressing(ctx, camera, pressers, showTag) {
  for (const { x, z, target, beaten } of pressers) {
    if (beaten) continue;
    const at = camera.world(x, 0, z);
    const end = camera.world(target.x, 0, target.z);
    paintTacticalArrow(ctx, at, end, 5, Math.min(26, Math.hypot(end[0] - at[0], end[1] - at[1]) - 3), '#ffa596df');
  }
  const closing = showTag && pressers.findLast(actor => !actor.beaten);
  if (closing) {
    const [px, py] = camera.world(closing.x, 0, closing.z);
    paintPitchTag(ctx, 'PRESS', px + 24, py + 18, '#ffa596');
  }
}

function paintTeamShape(ctx, camera, state, aiming, flying, time, obstacles) {
  const { kick, trajectory, presentation } = state;
  const build = state.phase === 'buildup' ? state.buildUp : null;
  const kickStart = 105 - kick.distance;
  const runTime = presentation === 'aim' ? .85 : state.elapsed;
  const decoys = [
    decoyRun(-14, -21, 1.8, 8, runTime, .4, '5', '#b98160'),
    decoyRun(12.5, .1, -4.6, -4.5, runTime, 1.3, '7', '#8e573f'),
  ];
  const advance = flying ? clamp(time / (trajectory.goal.t * .69), 0, 1) :
    aiming ? .09 + .08 * (1 - Math.cos(runTime * 1.45)) : 1;
  const runner = { x: mix(-12, -5.5, advance), z: mix(94, 102.5, advance) };
  const runnerView = presentation === 'cover' ? { x: -3.1, z: 96.85 } :
    build ? { x: build.players[2].x, z: build.players[2].z + kickStart } :
    flying ? { x: runner.x - 6.8 * advance, z: runner.z + 1.4 * advance } : runner;
  const edge = { x: 20, z: 83 };
  const defaultPress = [
    { x: mix(-18, -8, advance), z: mix(100, 103.5, advance), target: runnerView, num: '3' },
    { x: mix(25, 22.8, advance), z: mix(91, 85.5, advance), target: edge, num: '11' },
  ];
  const pressers = build ? build.pressers.map(actor => ({ ...actor, z: actor.z + kickStart })) : defaultPress;
  if ((aiming || flying) && kick.move?.pressesBeaten) {
    for (const [i, actor] of state.buildUp.pressers.entries()) {
      if (!actor.beaten) continue;
      pressers[i] = { ...pressers[i], beaten: true, x: actor.x,
        z: kickStart + (presentation === 'cover' ? Math.max(actor.z, -11) : actor.z) };
    }
  }
  const charging = build && (pressCountdown(build)?.presser ?? build.steal?.presser);
  const threatened = build && (build.steal?.holder ?? build.ball);

  const passAlpha = aiming ? 1 : flying ? clamp(1 - time / .48, 0, 1) : 0;
  if (passAlpha > 0) {
    const receiver = aiming ? decoys[0] : { x: -14, z: -21 };
    paintPassLane(ctx, camera, trajectory.points[0], receiver, passAlpha, aiming);
  }
  if (aiming || flying) paintPressing(ctx, camera, pressers, aiming);

  const players = [
    ...[
      [0, 2.7, '1'], [-21, 14, '2'], [14, 22, '3'], [-25, 34, '4'],
      build ? [build.midfielder.x, kickStart + build.midfielder.z, '6'] : [17, 51, '6'],
      [-20, 85, '8'], [edge.x, edge.z, '9'], [runnerView.x, runnerView.z, '11'],
    ].map(([x, z, num]) => ({ x, z, num, kit: num === '1' ? '#ec9dff' : AZURE,
      pose: num === '1' ? 'ready' : num === '11' && (aiming || flying || build) ? 'run' : 'stand' })),
    ...[
      [-10.7, kickStart - 1.5, '2'], [12.7, kickStart + 5.5, '6'], [-10, 44, '10'],
      ...[[4.8, 101, '9'], [-23, 59, '8'], [25, 37, '7']].slice(0, 5 - kick.stage.wall),
    ].map(([x, z, num]) => ({ x, z, num, kit: EMBER, pose: 'stand' })),
    ...pressers.map(player => {
      const lunging = charging && charging.num === player.num;
      return { ...player, kit: EMBER,
        pose: player.beaten ? 'fallen' : lunging ? 'lunge' : aiming || flying || build ? 'run' : 'stand',
        stride: lunging ? .95 : undefined,
        facing: lunging ? (camera.kick(threatened.x, 0, threatened.z)[0] < camera.world(player.x, 0, player.z)[0] ? -1 : 1) : undefined };
    }),
  ];
  if (build) {
    for (const actor of build.players.slice(0, 2)) {
      players.push({ ...actor, z: kickStart + actor.z, kit: AZURE, pose: 'run' });
    }
  } else if (aiming) {
    for (const player of decoys) {
      const { x, z, dx, dz } = player;
      const from = camera.kick(x, 0, z);
      const toward = camera.kick(x + dx, 0, z + dz);
      paintTacticalArrow(ctx, from, toward, 11, 29, '#8de7f0b0');
      players.push({ ...player, z: z + kickStart, kit: AZURE, pose: 'run',
        facing: toward[0] < from[0] ? -1 : 1 });
    }
  } else {
    players.push({ x: -14, z: kickStart - 21, num: '5', kit: AZURE, pose: 'stand' },
      { x: 15, z: kickStart + 1.4, num: '7', kit: AZURE, pose: 'stand' });
  }
  players.sort((a, b) => a.x - b.x);
  for (const { x, z, num, kit, pose, facing, stride, skin } of players) {
    const scale = camera.scale(x) * (pose === 'ready' ? KEEPER_SCALE : OUTFIELD_SCALE);
    paintPlayer(ctx, camera.world(x, 0, z), scale, kit, pose, {
      num, obstacles, facing: facing ?? (kit === EMBER ? -1 : 1),
      stride: stride ?? Math.sin((build?.elapsed ?? (aiming ? runTime : time)) * 12 + Number(num)),
      skin: skin ?? ['#ce9875', '#ad7054', '#e3a987'][Number(num) % 3],
    });
  }
  const beaten = presentation === 'cover' && pressers.find(actor => actor.beaten);
  if (beaten) {
    const [x, y] = camera.world(beaten.x, 0, beaten.z);
    paintPitchTag(ctx, 'PRESS BEATEN', x - 19, y + 20, '#b1f4ff', true);
  }
}

function paintBuildUpLanes(ctx, camera, move) {
  const lanes = passLanes(move);
  const from = camera.kick(move.ball.x, 0, move.ball.z);
  const tags = [];
  if (move.status === 'ready') {
    for (const [index, lane] of lanes.entries()) {
      const to = camera.kick(lane.target.x, 0, lane.target.z);
      const selected = move.selected === index;
      const color = selected ? '#dcff83' : '#aeedff';
      line(ctx, [from, to], selected ? '#bafa8346' : '#79d9ef26', 5 + lane.width * 2);
      ctx.save();
      ctx.setLineDash([9, 7]);
      line(ctx, [from, to], color, selected ? 3 : 2);
      ctx.restore();
      const labels = ['1 SAFE', '2 SWITCH', '3 THROUGH'];
      tags.push({ label: labels[index], from, to, color });
    }
  } else if (move.active?.lane) {
    const { from: start, to } = move.active;
    line(ctx, [camera.kick(start.x, 0, start.z), camera.kick(to.x, 0, to.z)], '#a9f1ff96', 2.5);
  }
  const clock = pressCountdown(move);
  const target = move.active?.to ?? (move.status === 'ready' && !clock ? lanes[move.selected].target : move.ball);
  for (const actor of move.pressers) {
    if (actor.beaten || move.tackled) continue;
    const center = camera.kick(actor.x, 0, actor.z);
    const circle = Array.from({ length: 26 }, (_, i) => {
      const angle = i * Math.PI * 2 / 25;
      return camera.kick(actor.x + Math.cos(angle) * move.radius, 0, actor.z + Math.sin(angle) * move.radius);
    });
    if (actor !== clock?.presser) poly(ctx, circle, '#ff664323', '#ff9c7bc0', 1.7);
    paintTacticalArrow(ctx, center, camera.kick(target.x, 0, target.z), 4, 24, '#ffc5a9');
  }
  return tags;
}

function paintPressureRing(ctx, camera, move, clock) {
  const [x, y] = camera.kick(move.ball.x, 0, move.ball.z);
  const radius = 18 + 28 * (clock.remaining / clock.duration);
  const height = radius * .53;
  ellipse(ctx, x, y, radius, height, '#a9232a38');
  ctx.strokeStyle = '#ff665b';
  ctx.lineWidth = 4;
  ctx.stroke();
  return { left: x - radius - 2, right: x + radius + 2, top: y - height - 2, bottom: y + height + 2 };
}

function tacklePitchTag(camera, clock) {
  const [x, y] = camera.kick(clock.presser.x, 0, clock.presser.z);
  const [left, top] = camera.world(-34, 0, 0);
  const [right] = camera.world(-34, 0, 105);
  const [, bottom] = camera.world(34, 0, 0);
  return {
    label: `TACKLE ${clock.remaining.toFixed(1)}s`, from: [x - 302, y - 46], to: [x - 46, y - 46],
    color: '#ff9b88', font: '900 36px ui-monospace, monospace', height: 54,
    bounds: { left, right, top, bottom },
  };
}

function paintBuildUpTags(ctx, tags, obstacles) {
  ctx.save();
  for (const { label, from, to, color, font = '800 13px system-ui', height = 20, bounds } of tags) {
    ctx.font = font;
    const x = mix(from[0], to[0], .5);
    const y = mix(from[1], to[1], .5);
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const half = (ctx.measureText(label).width + 16) / 2;
    const halfHeight = height / 2;
    const clearance = (px, py) => Math.min(...obstacles.map(box =>
      Math.hypot(px - (box.left + box.right) / 2, py - (box.top + box.bottom) / 2)));
    const side = clearance(x + nx * 26, y + ny * 26) >= clearance(x - nx * 26, y - ny * 26) ? 1 : -1;
    const candidates = [24, 35, 47, 62, 81, 105].flatMap(offset =>
      [side, -side].flatMap(sign => [0, .14, -.14, .26, -.26].map(along => [
        x + dx * along + nx * offset * sign, y + dy * along + ny * offset * sign,
      ])));
    const limits = bounds ?? { left: 18, right: WIDTH - 18, top: 164, bottom: 635 };
    const fits = ([px, py]) =>
      px - half > limits.left && px + half < limits.right &&
      py - halfHeight > limits.top && py + halfHeight < limits.bottom &&
      obstacles.every(box => px + half + 6 <= box.left || px - half - 6 >= box.right ||
        py + halfHeight + 6 <= box.top || py - halfHeight - 6 >= box.bottom);
    let best = candidates.find(fits);
    if (!best && bounds) {
      // The larger tackle pill can fall back to the nearest open space on the pitch.
      let nearest = Infinity;
      for (let py = bounds.top + halfHeight + 2; py + halfHeight < bounds.bottom; py += 12) {
        for (let px = bounds.left + half + 2; px + half < bounds.right; px += 12) {
          const distance = Math.hypot(px - x, py - y);
          if (distance >= nearest || !fits([px, py])) continue;
          nearest = distance;
          best = [px, py];
        }
      }
    }
    if (!best) continue;
    paintPitchTag(ctx, label, ...best, color, true, font, height);
    const [px, py] = best;
    obstacles.push({ left: px - half, right: px + half, top: py - halfHeight, bottom: py + halfHeight });
  }
  ctx.restore();
}

function paintStaminaBar(ctx, camera, actor, color, obstacles) {
  const [x, y] = camera.kick(actor.x, 0, actor.z);
  const scale = camera.scale(actor.x) * OUTFIELD_SCALE * (actor.num === '10' ? 1.16 : 1);
  const top = y - scale * 105 - 13;
  ctx.beginPath();
  ctx.roundRect(x - 19, top, 38, 10, 4);
  ctx.fillStyle = '#101b24';
  ctx.fill();
  ctx.strokeStyle = '#a8c8d080';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(x - 16, top + 3, 32 * actor.stamina / 100, 4);
  obstacles.push({ left: x - 19, right: x + 19, top, bottom: top + 10 });
}

function paintCompletedPassTrail(ctx, camera, move) {
  for (const [i, pass] of move.history.entries()) {
    if (!pass.completed) continue;
    const from = camera.kick(pass.from.x, 0, pass.from.z);
    const to = camera.kick(pass.to.x, 0, pass.to.z);
    line(ctx, [from, to], '#44d2f13b', 9);
    ctx.save();
    ctx.setLineDash([10, 8]);
    line(ctx, [from, to], '#a5f3ffce', 3);
    ctx.restore();
    paintPitchTag(ctx, `${i + 1} PASS`, clamp(to[0] - 28, 69, 1190), to[1] + 20, '#aff4ff');
  }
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
  for (let i = 0; i < 62; i++) {
    const x = 875 + hash(i * 7 + 546) * 343 + time * (hash(i + 134) - .5) * 58;
    const y = 151 + hash(i * 5 + 281) * 95 + time * (26 + hash(i + 833) * 32);
    const radius = 1.55 + hash(i + 61) * 2.15;
    ellipse(ctx, x, y, radius, radius, colors[i % colors.length]);
  }
  ctx.restore();
}

export function drawScene(ctx, state) {
  const { kick, trajectory, straight, phase } = state;
  const cover = state.presentation === 'cover';
  const camera = makeCamera(kick.distance, cover);
  ctx.drawImage(stadiumImage(kick, camera), 0, 0);
  const build = phase === 'buildup' ? state.buildUp : null;
  const aiming = phase === 'aim';
  const flying = phase === 'flight';
  const result = phase === 'kickResult';
  const time = flying ? state.ball.t : result || phase === 'fulltime' ? state.measurement.end.t : 0;
  const keeper = keeperPosition(kick, trajectory, time);
  if ((result || phase === 'fulltime') && state.measurement.outcome === 'GOAL') {
    paintCrowdReaction(ctx, state.presentation === 'fulltime' ? .16 : state.resultTime);
  }
  const limit = kick.distance * (cover ? 1 : kick.stage.preview);
  const straightLimit = cover ? limit + 5.75 : limit;
  const showRibbons = aiming || flying || result;
  const tags = build ? paintBuildUpLanes(ctx, camera, build) : null;
  const obstacles = build ? [] : undefined;
  const clock = build && pressCountdown(build);
  if (clock) {
    obstacles.push(paintPressureRing(ctx, camera, build, clock));
    tags.unshift(tacklePitchTag(camera, clock));
  }
  if (cover) paintCompletedPassTrail(ctx, camera, state.buildUp);
  if (aiming) paintFan(ctx, camera, keeper, kick.stage.keeper.fan, kick.stage.number !== 4);
  if (showRibbons) {
    trajectoryPass(ctx, camera, straight, straightLimit, true, true, flying);
    trajectoryPass(ctx, camera, trajectory, limit, true, false);
  }
  paintTeamShape(ctx, camera, state, aiming, flying, time, obstacles);
  const diving = Math.abs(keeper.dive) > .34;
  const keeperGround = camera.kick(keeper.x, 0, keeper.z);
  const keeperHeight = camera.kick(keeper.x, keeper.height * .31, keeper.z)[1];
  paintPlayer(ctx, keeperGround, camera.scale(keeper.x) * 1.12 * KEEPER_SCALE,
    kick.stage.keeper.kit, diving ? 'dive' : 'ready',
    { num: '1', obstacles, lift: diving ? keeperGround[1] - keeperHeight : 0, skin: '#cf9a79', facing: diving ? -Math.sign(keeper.dive) : 1 });
  if (aiming) paintTarget(ctx, camera, state);
  const passLift = build?.active?.lane ? Math.sin(Math.PI * build.active.age / build.active.time) * .34 : 0;
  const ball = build ? { ...build.ball, y: .11 + passLift, t: build.elapsed } :
    cover ? trajectory.goal : state.ball ?? trajectory.points[0];
  if (!build && !cover && ball.z > WALL_DISTANCE) paintBall(ctx, camera, ball, flying);
  const skins = ['#d29a71', '#986143', '#e5aa85', '#ab7155', '#d9ad7f'];
  const wall = wallPositions(kick);
  const middle = (wall.length - 1) / 2;
  const wallCenter = (wall[0].x + wall.at(-1).x) / 2;
  for (const member of wall) {
    const jump = wallReach(kick, member.index, time) - 1.76;
    const renderX = wallCenter + (member.x - wallCenter) * 2.65 + (cover ? 5.8 : 0);
    const renderZ = member.z + (member.index - middle) * .45;
    const ground = camera.kick(renderX, 0, renderZ);
    const [, altitude] = camera.kick(renderX, jump, renderZ);
    if (cover) ground[0] += (member.index - middle) * 14;
    paintPlayer(ctx, ground, camera.scale(renderX) * .92 * OUTFIELD_SCALE, EMBER, jump > .10 ? 'jump' : 'stand',
      { num: String(4 + member.index), obstacles, lift: ground[1] - altitude, skin: skins[member.index], facing: -1 });
  }
  if (showRibbons) {
    trajectoryPass(ctx, camera, straight, straightLimit, false, true, flying);
    trajectoryPass(ctx, camera, trajectory, limit, false, false);
  }
  const shooter = build?.kicker ?? { x: kick.origin - .9, z: -.8 };
  paintPlayer(ctx, camera.kick(shooter.x, 0, shooter.z), camera.scale(shooter.x) * 1.16 * OUTFIELD_SCALE, AZURE,
    flying || result || phase === 'fulltime' ? 'kick' : 'stand', { num: '10', obstacles, skin: '#cc9374' });
  if (build) {
    const runner = build.active?.lane?.player ?? passLanes(build)[build.selected].player;
    const nearest = clock?.presser ?? build.steal?.presser ?? build.pressers.filter(actor => !actor.beaten)
      .reduce((a, b) => !a || Math.hypot(b.x - runner.x, b.z - runner.z) < Math.hypot(a.x - runner.x, a.z - runner.z) ? b : a, null);
    paintStaminaBar(ctx, camera, runner, '#deff82', obstacles);
    if (nearest) paintStaminaBar(ctx, camera, nearest, '#ff9c76', obstacles);
    paintBall(ctx, camera, ball, false);
    const [x, y] = camera.kick(ball.x, ball.y, ball.z);
    obstacles.push({ left: x - 13, right: x + 13, top: y - 13, bottom: y + 13 });
  } else if (!cover && ball.z <= WALL_DISTANCE) paintBall(ctx, camera, ball, flying);
  paintWeather(ctx, kick.stage, state.elapsed ?? 0);
  if (tags?.length) paintBuildUpTags(ctx, tags, obstacles);
  if (build?.status === 'tackled') paintPitchTag(ctx, 'STOLEN!', 640, 215, '#ff9682', true, '900 30px system-ui', 46);
  if (cover) paintBall(ctx, camera, ball, flying);
  return camera;
}
