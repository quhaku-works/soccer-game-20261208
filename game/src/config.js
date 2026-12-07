export const WIDTH = 1280;
export const HEIGHT = 800;
export const WALL_DISTANCE = 9.15;
export const GOAL_WIDTH = 7.32;
export const GOAL_HEIGHT = 2.44;
export const BALL_RADIUS = 0.11;

export const KEEPER_HABITS = [
  { name: 'SLOW READ', fan: 'WAITS FOR THE WALL', kit: '#efff46', delay: .59, pace: 5.3,
    counter: 'Send a quick bend past the wall before the keeper reacts.' },
  { name: 'HUGS NEAR POST', fan: 'COVERS THE NEAR POST', kit: '#ffdb3a', delay: .47, pace: 5.2,
    counter: 'Shape the ball towards the open far corner.' },
  { name: 'LINE HUGGER', fan: 'HOLDS THE GOAL LINE', kit: '#8bff67', delay: .38, pace: 4.7,
    counter: 'Use more elevation to dip the ball under the crossbar.' },
  { name: 'EARLY DIVER', fan: 'BITES LAUNCH ANGLE', kit: '#e5ff55', delay: .15, pace: 6.3,
    counter: 'Curve back across his dive with reverse spin.' },
  { name: 'STEPS ON LOFT', fan: 'CHARGES HIGH BALLS', kit: '#ffd273', delay: .29, pace: 5.7,
    counter: 'Keep it low and quick when he expects a lofted ball.' },
  { name: 'CHEATS FAR POST', fan: 'LEANS TO THE FAR POST', kit: '#7dfbd2', delay: .41, pace: 5.4,
    counter: 'Pick the near top corner while he guards the far post.' },
  { name: 'READS SPIN DIR', fan: 'DIVES WITH THE SPIN', kit: '#fbd5ff', delay: .19, pace: 6.6,
    counter: 'Time the gust to send the ball away from the dive.' },
  { name: 'ADAPTS LAST SHOT', fan: 'REMEMBERS YOUR LAST TARGET', kit: '#a1deff', delay: .24, pace: 6.4,
    counter: 'Switch corners after each strike.' },
];

const conditions = [
  [2, [19, 21, 20], [.5, 2], 'cross', 1, 'DUSK', '#515372', '#e59064'],
  [3, [20, 22, 21], [3, 4.5], 'cross', -1, 'BLUE HOUR', '#283657', '#7d7d97'],
  [3, [22, 23, 25], [4, 5.5], 'headwind', 1, 'NIGHT', '#162740', '#6384a0'],
  [4, [23, 25, 24], [5, 6.2], 'cross', 1, 'FLOODLIT', '#172b48', '#52788e'],
  [4, [25, 24, 26], [5, 7], 'tailwind', 1, 'MIST', '#263a4a', '#a1b4ad'],
  [5, [26, 24, 27], [6, 8], 'pulsing cross', -1, 'LATE NIGHT', '#19233b', '#59688c'],
  [5, [25, 27, 28], [7, 9], 'strong cross', 1, 'RAIN', '#1b2e46', '#637f8d'],
  [5, [26, 28, 27], [8, 10], 'storm', -1, 'STORM', '#252f44', '#788eaa'],
];

export const STAGES = conditions.map(([wall, distances, band, wind, direction, weather, sky, horizon], index) => ({
  number: index + 1, wall, distances, band, wind, direction, weather, sky, horizon,
  preview: index < 2 ? 1 : index < 5 ? .7 : .55,
  keeper: KEEPER_HABITS[index],
}));

export const BADGES = [
  ['first', 'FIRST BEND'], ['brace', 'CUP BRACE'], ['clean', 'HAT-TRICK'],
  ['corner', 'TOP-90'], ['wall', 'WALL BREAKER'], ['pace', 'POWER DIP'],
  ['wind', 'GUST RIDER'], ['reverse', 'S-CURVE FAKE'], ['low', 'SKIMMER'],
  ['switch', 'CORNER SWITCH'], ['storm', 'STORM RIDER'], ['cup', 'CUP CHAMPION'],
];

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function makeKick(stage, index) {
  return {
    stage, index, distance: stage.distances[index],
    origin: [.8, -.65, .8][index],
    stamina: 100 - index * 15, spinLimit: 8 - index,
    angle: 24, spin: stage.direction * 3, aim: 0, previousTarget: null,
  };
}

export function wallPositions(kick) {
  const { stage, origin } = kick;
  const center = origin * (1 - WALL_DISTANCE / kick.distance);
  return Array.from({ length: stage.wall }, (_, index) => ({
    x: center + (index - (stage.wall - 1) / 2) * .91,
    z: WALL_DISTANCE, index,
  }));
}
