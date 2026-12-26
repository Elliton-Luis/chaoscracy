// Templo das Pirâmides: templo murado à beira de um oásis, com uma pirâmide ao norte.
import { ensureRampFrontClearance, makeSteppedPyramid } from './map_structures.js';
import { makeLake, makeMudHouse, makeStall, makeTemple } from './oasis_buildings.js';
import { makeRuinWalls, makeStatue } from './pyramid_parts.js';

// [x, z, eixo, trechos [comprimento, altura]]
const GARDEN_WALLS = [
  // Flancos das Seções A e B, do lado dos dois times
  [-24, -7.5, 'x', [[3, 3.4], [2, 0], [4, 4.2]]],
  [-23, 5.5, 'x', [[4, 4.2], [2, 0], [3, 2.8]]],
  [15, -7.5, 'x', [[4, 4.2], [2, 0], [3, 3.4]]],
  [14, 5.5, 'x', [[3, 2.8], [2, 0], [4, 4.2]]],
  // Muros do mercado
  [35.5, -15, 'z', [[6, 3.2], [3, 0], [6, 4.4], [3, 0], [6, 3.2], [3, 0], [4, 2.4]]],
  [45, -6, 'z', [[5, 3], [3, 0], [5, 2.2]]],
  // Jardins murados que cortam as linhas longas
  [27, -29, 'x', [[5, 4.6], [2, 2.4]]],
  [-31, -29, 'x', [[5, 3.2], [2, 5]]],
  [31, 23, 'z', [[5, 2.4], [2, 3.8]]],
  [-25, 23, 'z', [[5, 5], [2, 4.6]]],
  [-41, -29, 'x', [[5, 3.8], [2, 3.2]]],
  [37, -29, 'x', [[5, 4.6], [2, 2.4]]],
  [19, 13, 'z', [[5, 3.2], [2, 5]]],
  [17, -29, 'x', [[5, 2.4], [2, 3.8]]],
  [-29, 11, 'x', [[5, 5], [2, 4.6]]],
  [37, 29, 'x', [[5, 3.8], [2, 3.2]]],
  [11, -17, 'z', [[5, 4.6], [2, 2.4]]],
  [-39, 33, 'x', [[5, 3.2], [2, 5]]],
  [-27, -43, 'z', [[5, 2.4], [2, 3.8]]],
  [25, 33, 'x', [[5, 5], [2, 4.6]]],
  [-13, 11, 'z', [[5, 3.8], [2, 3.2]]],
  [-13, -19, 'z', [[5, 4.6], [2, 2.4]]],
  [31, -43, 'z', [[5, 3.2], [2, 5]]],
  [9, 13, 'z', [[5, 2.4], [2, 3.8]]],
  [31, -25, 'z', [[5, 4.6], [2, 2.4]]],
  [-27, -5, 'z', [[5, 3.2], [2, 5]]],
  [-29, 33, 'x', [[5, 2.4], [2, 3.8]]],
  [-21, -29, 'x', [[5, 5], [2, 4.6]]],
  [-49, -25, 'x', [[5, 3.8], [2, 3.2]]],
  [-49, 31, 'x', [[5, 4.6], [2, 2.4]]],
  [-29, -25, 'z', [[5, 3.2], [2, 5]]],
  [-3, -9, 'x', [[3, 2.4], [2, 3.8]]],
  [19, 23, 'z', [[5, 5], [2, 4.6]]],
  [-9, 19, 'z', [[5, 3.8], [2, 3.2]]],
];

const PALMS = [
  [-11.5, -8], [11.5, -8], [-11.5, 8], [11.5, 8], [-12, 0], [12, 0], [-5.5, -9], [5.5, -9], [-5.5, 9], [5.5, 9],
];
const CACTI = [
  [-48, -46, 1.2], [-35, -40, 1], [-20, -46, 0.9], [20, -46, 1.1], [46, -44, 1.2],
  [46, -20, 0.9], [-46, -16, 1], [-46, 24, 1.1], [46, 26, 1], [-46, 44, 1.2],
  [-26, 44, 0.9], [26, 44, 1], [46, 46, 1.1], [23, 15, 0.9],
];

const COUP_SITES = [{ x: -19, y: 0, z: -1 }, { x: 19, y: 0, z: -1 }];
const SPAWNS = [
  { x: 0, y: 0, z: 50.5, yaw: 0 },
  { x: 0, y: 0, z: -51, yaw: Math.PI },
  { x: -50, y: 0, z: 8, yaw: -Math.PI / 2 },
  { x: 50, y: 0, z: 8, yaw: Math.PI / 2 },
];

const toTree = (kind) => ([x, z, scale = 1]) => ({ x, z, scale, kind });

export function createPyramidOasisMap() {
  const structures = [
    makeSteppedPyramid({ x: 0, z: -33, baseSize: 24, tiers: 7, tierHeight: 2.0, mat: 'brick', stairMat: 'concrete', hollowCenter: true }),
    ...makeLake(),
    makeTemple(),
    makeMudHouse({ x: -37, z: -11 }),
    makeMudHouse({ x: -37, z: 15 }),
  ];
  const stalls = [-11, 1, 13].flatMap((z) => [30, 41].flatMap((x) => makeStall({ x, z })));
  const statues = [-5.5, 5.5].flatMap((x) => [13, 20, 27].flatMap((z) => makeStatue({ x, z })));
  const map = {
    id: 'pyramid_oasis',
    name: 'Templo das Pirâmides',
    summary: '108×108 · Oásis com lago, templo murado, vila de barro e mercado',
    size: 108,
    noAutoExpand: true,
    wallHeight: 8.5,
    wallThickness: 1.4,
    skyColor: 0x89bce0,
    fogColor: 0xe3cca6,
    floorMat: 'grass',
    perimeterMat: 'sandstoneWall',
    obstacles: [
      ...structures.flatMap((part) => part.obstacles),
      ...stalls,
      ...statues,
      ...makeRuinWalls(GARDEN_WALLS, ['concrete', 'wood', 'concrete']),
    ],
    ramps: structures.flatMap((part) => part.ramps ?? []),
    groundHoles: structures.flatMap((part) => part.groundHoles ?? []),
    waterZones: structures.flatMap((part) => part.waterZones ?? []),
    trees: [...PALMS.map(toTree('palm')), ...CACTI.map(toTree('cactus'))],
    coupSites: COUP_SITES,
    spawns: SPAWNS,
  };
  ensureRampFrontClearance(map);
  return map;
}
