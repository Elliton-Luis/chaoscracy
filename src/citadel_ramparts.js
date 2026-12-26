// Andar alto de pedra da Cidadela: adarves em volta, pontes em arco, ameias e as rampas do chão.
import { makeBox, makeRamp } from './map_blocks.js';
import { makeWallWithOpenings } from './castle_geometry.js';

export const WALK = 8;
const DECK = 0.4;
const RAIL = 0.3;
const RAIL_HEIGHT = 1;
const MERLON_STEP = 10;
const PIER = 1.2;
const FLOOR_MAT = 'concrete';
const WALL_MAT = 'concrete';

// [minX, maxX, minZ, maxZ]
const DECKS = [
  [-38, 38, -33, -29], [48, 50.6, -34, 40.4], [-50.6, -48, -34, 40.4],
  [50.6, 66.5, -34, -30.6], [-66.5, -50.6, -34, -30.6], [50.6, 66.5, 37, 40.4], [-66.5, -50.6, 37, 40.4],
  [11.8, 50.6, 40.4, 44], [-50.6, -11.8, 40.4, 44], [-26, -22.6, -29, -23],
];
// Bordas com guarda-corpo: [eixo, de, até, borda de fora, vãos]
const RAILS = [
  ['x', -38, 38, -33, [[-37.5, -34], [-17, -13.5], [12, 15.5], [33, 36.5]]],
  ['x', -38, 38, -29.3, [[-26, -22.6], [-2.35, 2.35], [9.5, 13]]],
  ['z', -30.6, 37, 50.3, []], ['z', -26, 37, 48, []],
  ['z', -30.6, 37, -50.6, []], ['z', -26, 37, -48.3, []],
  ['x', 50.6, 66.5, -34, [[63, 66.5]]], ['x', 50.6, 66.5, -30.9, [[63, 66.5]]],
  ['x', -66.5, -50.6, -34, [[-66.5, -63]]], ['x', -66.5, -50.6, -30.9, [[-66.5, -63]]],
  ['x', 50.6, 66.5, 37, [[63, 66.5]]], ['x', 50.6, 66.5, 40.1, [[63, 66.5]]],
  ['x', -66.5, -50.6, 37, [[-66.5, -63]]], ['x', -66.5, -50.6, 40.1, [[-66.5, -63]]],
  ['x', 11.8, 48, 40.4, [[26, 29.5]]], ['x', 11.8, 50.6, 43.7, [[16, 19.5], [35, 38.5]]],
  ['x', -48, -11.8, 40.4, [[-30, -26.5]]], ['x', -50.6, -11.8, 43.7, [[-30, -26.5]]],
  ['x', -11.8, 11.8, 39.6, [[-3.5, 0]]], ['x', -11.8, 11.8, 44.1, []],
  ['z', -29, -23, -26, []], ['z', -29, -23, -22.9, []],
];
// [minX, maxX, minZ, maxZ, pé, topo, sentido]
const RAMPS = [
  [63, 66.5, -52, -34, 0, WALK, '+z'], [-66.5, -63, -52, -34, 0, WALK, '+z'],
  [63, 66.5, 24, 37, 0, WALK, '+z'], [-66.5, -63, 24, 37, 0, WALK, '+z'],
  [63, 66.5, 40.4, 53.4, 0, WALK, '-z'], [-66.5, -63, 40.4, 53.4, 0, WALK, '-z'],
  [16, 19.5, 44, 57, 0, WALK, '-z'],
  [-17, -13.5, -50, -33, 0, WALK, '+z'], [12, 15.5, -51.5, -33, 0, WALK, '+z'],
  [-3.5, 0, 26.6, 39.6, 0, WALK, '+z'], [-30, -26.5, 27.4, 40.4, 0, WALK, '+z'], [26, 29.5, 28.5, 40.4, 0, WALK, '+z'],
  [-37.5, -34, -50.5, -33, 0, WALK, '+z'], [33, 36.5, -50, -33, 0, WALK, '+z'],
  [35, 38.5, 44, 57, 0, WALK, '-z'], [-30, -26.5, 44, 57, 0, WALK, '-z'],
  [9.5, 13, -29, -16, 0, WALK, '-z'],
  [63, 66.5, -30.6, -17.6, 0, WALK, '-z'],
  [-66.5, -63, -30.6, -17.6, 0, WALK, '-z'],
  [-2.2, 2.2, -29, -20, WALK, 12.4, '+z'],
];
// Pilares das pontes: [x, z, eixo do arco]
const PIERS = [
  ...[-33, -20, -8, 8, 20, 35].map((x) => [x, -31, 'x']),
  ...[-22, 3, 28].flatMap((z) => [[49.3, z, 'z'], [-49.3, z, 'z']]),
  [37, 42.2, 'x'], [-37, 42.2, 'x'],
  [58, -32.3, 'x'], [-58, -32.3, 'x'], [58, 38.7, 'x'], [-58, 38.7, 'x'],
];

// Pilares que sustentam a rampa do platô e abrigam quem sobe: [meio em z, topo]
const RAMP_PIERS = [[-26, 11.6], [-20.6, 13.6]];

const spanBox = (axis, from, to, bottom, top, across) => (axis === 'x'
  ? makeBox(from, to, bottom, top, across[0], across[1], WALL_MAT)
  : makeBox(across[0], across[1], bottom, top, from, to, WALL_MAT));

function makeMerlons(axis, from, to, edge, gaps) {
  const merlons = [];
  for (let at = from + 0.8; at + 1 < to; at += MERLON_STEP) {
    if (gaps.some(([start, end]) => at < end + 0.3 && at + 1 > start - 0.3)) continue;
    merlons.push(spanBox(axis, at, at + 1, WALK + RAIL_HEIGHT, WALK + RAIL_HEIGHT + 0.45, [edge, edge + RAIL]));
  }
  return merlons;
}

function makeRail([axis, from, to, edge, gaps]) {
  const openings = [...gaps].sort((a, b) => a[0] - b[0])
    .map(([start, end]) => ({ from: start, to: end, bottom: WALK, top: WALK + RAIL_HEIGHT }));
  return [
    ...makeWallWithOpenings({ axis, from, to, across: [edge, edge + RAIL], yMin: WALK, yMax: WALK + RAIL_HEIGHT,
      openings, mat: WALL_MAT }),
    ...makeMerlons(axis, from, to, edge, gaps),
  ];
}

// Pilar com um degrau de cada lado, que desenha o arco sob o piso.
function makePier([x, z, axis]) {
  const under = WALK - DECK;
  const center = axis === 'x' ? x : z;
  const cross = axis === 'x' ? z : x;
  const across = [cross - PIER / 2, cross + PIER / 2];
  const half = PIER / 2;
  return [
    spanBox(axis, center - half, center + half, 0, under, across),
    ...[-1, 1].map((side) => {
      const [from, to] = [center + side * half, center + side * (half + 1.6)].sort((a, b) => a - b);
      return spanBox(axis, from, to, under - 1.1, under, across);
    }),
  ];
}

export function makeCitadelRamparts() {
  return {
    obstacles: [
      ...DECKS.map(([x0, x1, z0, z1]) => makeBox(x0, x1, WALK - DECK, WALK, z0, z1, FLOOR_MAT)),
      ...RAILS.flatMap(makeRail),
      ...PIERS.flatMap(makePier),
      ...RAMP_PIERS.flatMap(([z, top]) => [[-3.35, -2.35], [2.35, 3.35]].map(
        ([from, to]) => makeBox(from, to, 0, top, z - 0.5, z + 0.5, WALL_MAT))),
    ],
    ramps: RAMPS.map(([x0, x1, z0, z1, low, high, dir]) => makeRamp(x0, x1, low, high, z0, z1, dir, FLOOR_MAT)),
  };
}
