// Pirâmides de Gizé: os monumentos, mais ruínas, esfinge e acampamento de escavação como cobertura.
import {
  makeMultiStoryHouse, makePillarColonnade, makePureParkourTower, makeStackedCrates,
  makeSteppedPyramid, makeUndergroundTunnel, ensureRampFrontClearance,
} from './map_structures.js';
import {
  makeBlock, makeFallenColumn, makeRuinWalls, makeScaffold, makeSphinx, makeTent,
} from './pyramid_parts.js';

// [x, z, eixo, trechos [comprimento, altura]]
const RUIN_WALLS = [
  // Flancos das Seções A e B
  [-5.8, -27.5, 'z', [[3, 3.6], [2, 0], [3.5, 2.6]]],
  [9.5, -27.5, 'z', [[4, 4.2], [1.6, 0], [3, 3]]],
  [-10.5, 16.8, 'z', [[3.5, 3.4], [2, 0], [3.5, 4.4]]],
  [3.5, 17, 'z', [[4, 3], [2, 0], [3, 4.8]]],
  // Diante das duas bocas do corredor da pirâmide
  [-21.4, -3.5, 'z', [[4, 3.6], [3, 2.4]]],
  [18.5, -4, 'z', [[3, 2.2], [5, 3.8]]],
  // Quarteirões em ruína que cortam as linhas longas
  [-23, 23, 'z', [[5, 4.6], [2, 2.4]]],
  [23, -35, 'z', [[5, 3.2], [2, 5]]],
  [-35, 23, 'x', [[5, 2.4], [2, 3.8]]],
  [23, -19, 'x', [[5, 5], [2, 4.6]]],
  [21, -45, 'z', [[5, 3.8], [2, 3.2]]],
  [-7, -39, 'x', [[5, 4.6], [2, 2.4]]],
  [-45, 23, 'x', [[5, 3.2], [2, 5]]],
  [-1, 29, 'x', [[5, 2.4], [2, 3.8]]],
  [-27, 19, 'x', [[3, 5], [2, 4.6]]],
  [-33, -17, 'z', [[5, 3.8], [2, 3.2]]],
  [-17, -27, 'x', [[5, 4.6], [2, 2.4]]],
  [-29, 35, 'z', [[5, 3.2], [2, 5]]],
  [9, 25, 'x', [[5, 2.4], [2, 3.8]]],
  // Restos baixos: cobrem quem agacha
  [-31, -10, 'x', [[3, 1.2], [1.5, 0], [2.5, 1.5]]],
  [27, -27, 'x', [[3.5, 1.3]]],
  [40, 16, 'x', [[3, 1.2], [1.5, 0], [2.5, 1.6]]],
  [-44, -40, 'z', [[3, 1.4]]],
];

const CACTI = [
  [-28, -46, 1.1], [-13, -47, 0.9], [14, -38, 1], [30, -44, 1.2], [46, -30, 1],
  [44, -21, 0.9], [-44, -6, 1.1], [-28, 12, 0.9], [31.5, 17, 1], [44, 40, 1.1],
  [28, 46, 0.9], [-44, 46, 1.2], [-4, 38, 0.9], [13, -24, 1], [-45, 10, 1],
];

const toCactus = ([x, z, scale]) => ({ x, z, scale, kind: 'cactus' });
const PINES = [
  [-46, -44, 1.1], [46, 44, 1.15], [-46, 18, 0.95], [46, -14, 1.0],
  [-46, -22, 1.05], [46, 18, 1.1], [-24, 46, 1.0], [24, -46, 1.05],
].map(([x, z, scale]) => ({ x, z, scale }));

const COUP_SITES = [{ x: 2, y: 0, z: -23 }, { x: -4, y: 0, z: 21.5 }];
const SPAWNS = [
  { x: 0, y: 0, z: 46, yaw: 0 },
  { x: 0, y: 0, z: -46, yaw: Math.PI },
  { x: -46, y: 0, z: -14, yaw: -Math.PI / 2 },
  { x: 46, y: 0, z: 0, yaw: Math.PI / 2 },
];

function makeMonuments() {
  const pyramid = (x, z) => makeSteppedPyramid({
    x, z, baseSize: 16, tiers: 5, tierHeight: 2.0, mat: 'brick', stairMat: 'wood', hollowCenter: false,
  });
  const tunnel = (z) => makeUndergroundTunnel({
    x: 0, z, axis: 'x', chamberLen: 20, rampLen: 7.5, width: 4.8, depth: 4.0, mat: 'brick', floorMat: 'concrete',
  });
  const house = (x, z, w, d) => makeMultiStoryHouse({
    x, z, w, d, floors: 2, wallMat: 'brick', interiorMat: 'concrete', floorMat: 'wood', roofMat: 'concrete',
  });
  const tower = (x, z, height) => makePureParkourTower({
    x, z, height, size: 5.8, mat: 'brick', trimMat: 'concrete', padMat: 'wood',
  });
  return [
    makeSteppedPyramid({ x: 0, z: 0, baseSize: 28, tiers: 7, tierHeight: 2.0, mat: 'brick', stairMat: 'concrete', hollowCenter: true }),
    pyramid(-34, -30), pyramid(34, 30),
    tunnel(34), tunnel(-34),
    tower(36, -32, 22), tower(-36, 32, 20),
    house(-36, 2, 12.5, 11.5), house(36, 4, 11.5, 10.5),
  ];
}

function makeOldCover() {
  const crates = (x, z, mat, altMat, variant) => makeStackedCrates({ x, z, mat, altMat, variant });
  // Ponte de parkour do topo da pirâmide central à torre nordeste
  const bridge = [[11, 14.5, -11], [15.5, 15.8, -15.5], [20, 17.1, -20], [24.5, 18.4, -24], [28.5, 19.7, -27.5]]
    .map(([x, y, z], i) => ({ x, y, z, w: i ? 2.5 : 2.6, h: 0.5, d: i ? 2.5 : 2.6, mat: 'concrete' }));
  return [
    ...makePillarColonnade({ x: 24, z: -2, count: 5, spacing: 4.8, axis: 'z', height: 7.5, width: 1.2, mat: 'brick', withBeam: true }),
    ...makePillarColonnade({ x: -16, z: -20, count: 4, spacing: 4.4, axis: 'x', height: 6.5, width: 1.15, mat: 'concrete', withBeam: true }),
    ...crates(20, 18, 'crate', 'wood', 0), ...crates(-18, 18, 'wood', 'crate', 1),
    ...crates(18, -18, 'crate', 'wood', 0), ...crates(-20, -44, 'wood', 'crate', 0),
    ...crates(20, 44, 'crate', 'wood', 1),
    ...bridge,
  ];
}

function makeExcavation() {
  const scaffold = makeScaffold({ x: -24, z: 41 });
  return {
    obstacles: [
      ...scaffold.obstacles,
      ...makeTent({ x: -9, z: 42 }),
      ...makeTent({ x: -10.5, z: 49 }),
      makeBlock(-15.5, 0, 50.5, 2, 1.8, 2, 'crate'),
      makeBlock(7, 0, 49, 1.8, 1.8, 1.8, 'crate'),
      makeBlock(-29, 0, 46.5, 2.2, 1.2, 2.2, 'wood'),
    ],
    ramps: scaffold.ramps,
  };
}

export function createPyramidRuinsMap() {
  const structures = [...makeMonuments(), makeExcavation()];
  const obstacles = [
    ...structures.flatMap((part) => part.obstacles),
    ...makeOldCover(),
    ...makeRuinWalls(RUIN_WALLS, ['brick', 'brick', 'concrete']),
    ...makeSphinx({ x: 35, z: -13 }),
    ...makeFallenColumn({ x: 6, z: -44 }),
    ...makeFallenColumn({ x: 8, z: 43 }),
    ...makeFallenColumn({ x: 28, z: 11, axis: 'z' }),
  ];
  const map = {
    id: 'pyramid_ruins',
    name: 'Pirâmides de Gizé',
    summary: '104×104 · Pirâmides, catacumbas, ruínas, esfinge e escavação',
    size: 104,
    noAutoExpand: true,
    wallHeight: 8.0,
    wallThickness: 1.4,
    skyColor: 0xd9a86c,
    fogColor: 0xe6c494,
    floorMat: 'sand',
    perimeterMat: 'sandstoneWall',
    obstacles,
    ramps: structures.flatMap((part) => part.ramps ?? []),
    groundHoles: structures.flatMap((part) => part.groundHoles ?? []),
    trees: [...PINES, ...CACTI.map(toCactus)],
    coupSites: COUP_SITES,
    spawns: SPAWNS,
  };
  // As casas antigas têm uma parede na frente da escada interna; ela sai aqui.
  ensureRampFrontClearance(map);
  return map;
}
