// Peças novas da Vila do Deserto: minarete, casas com terraço ligadas por passarelas e vielas muradas.
import { makeBox, makeRamp } from './map_blocks.js';
import { makeWallWithOpenings } from './castle_geometry.js';
import { makeLookoutTower, TOWER_LEVEL } from './lookout_tower.js';

const TERRACE = TOWER_LEVEL;
const UNDER = TERRACE - 0.3;
const UPPER_TOP = 9.2;
const WALL = 0.4;

const makeWindowGap = (from, to, base) => ({ from, to, bottom: base + 1.1, top: base + 2.2 });
const makeDoorGap = (from, to, base) => ({ from, to, bottom: base, top: base + 2.6 });

// Sala fechada: paredes norte e sul por inteiro, leste e oeste entre elas.
function makeRoom([x0, x1, z0, z1], yMin, yMax, openings, mat) {
  const sides = {
    north: ['x', x0, x1, [z0, z0 + WALL]],
    south: ['x', x0, x1, [z1 - WALL, z1]],
    west: ['z', z0 + WALL, z1 - WALL, [x0, x0 + WALL]],
    east: ['z', z0 + WALL, z1 - WALL, [x1 - WALL, x1]],
  };
  return Object.entries(sides).flatMap(([side, [axis, from, to, across]]) => makeWallWithOpenings({
    axis, from, to, across, yMin, yMax, mat, openings: openings[side] ?? [],
  }));
}

// Parapeito de 1 m numa borda do terraço, aberto nos vãos [de, até].
function makeParapet(axis, from, to, across, gaps) {
  return makeWallWithOpenings({
    axis, from, to, across, yMin: TERRACE, yMax: TERRACE + 1,
    openings: gaps.map(([start, end]) => ({ from: start, to: end, bottom: TERRACE, top: TERRACE + 1 })),
    mat: 'brick',
  });
}

// Casa de 10 m de largura com térreo entrável, terraço e sala alta com mais de 9 m no fundo.
// `front` é o lado de z menor e `back` o de z maior; a sala fica no fundo.
function makeTerraceHouse({ x, z0, z1, gaps = {}, upper = true }) {
  const [x0, x1, split] = [x - 5, x + 5, z1 - 3.6];
  const ground = makeRoom([x0, x1, z0, z1], 0, UNDER, {
    north: [makeWindowGap(x - 3.6, x - 2, 0), makeDoorGap(x - 1.3, x + 1.3, 0), makeWindowGap(x + 2, x + 3.6, 0)],
    south: [makeWindowGap(x - 1, x + 1, 0)],
    west: [makeDoorGap(z0 + 2.4, z0 + 5, 0)],
    east: [makeDoorGap(z0 + 2.4, z0 + 5, 0)],
  }, 'brick');
  const terraceEnd = upper ? split : z1;
  const parts = [
    ...ground,
    makeBox(x0, x1, UNDER, TERRACE, z0, z1, 'concrete'),
    ...makeParapet('x', x0, x1, [z0, z0 + WALL], gaps.north ?? []),
    ...makeParapet('z', z0 + WALL, terraceEnd, [x0, x0 + WALL], gaps.west ?? []),
    ...makeParapet('z', z0 + WALL, terraceEnd, [x1 - WALL, x1], gaps.east ?? []),
  ];
  if (!upper) return [...parts, ...makeParapet('x', x0 + WALL, x1 - WALL, [z1 - WALL, z1], [])];
  return [
    ...parts,
    ...makeRoom([x0, x1, split, z1], TERRACE, UPPER_TOP, {
      north: [makeWindowGap(x - 3.4, x - 1.8, TERRACE), makeDoorGap(x - 1.3, x + 1.3, TERRACE), makeWindowGap(x + 1.8, x + 3.4, TERRACE)],
      south: [makeWindowGap(x - 2.5, x - 0.9, TERRACE), makeWindowGap(x + 0.9, x + 2.5, TERRACE)],
      west: [makeWindowGap(split + 1, z1 - 1, TERRACE)],
      east: [makeWindowGap(split + 1, z1 - 1, TERRACE)],
    }, 'brick'),
    makeBox(x0 - 0.2, x1 + 0.2, UPPER_TOP, UPPER_TOP + 0.4, split - 0.2, z1 + 0.2, 'wood'),
  ];
}

// Passarela ao longo de x, com parapeito dos dois lados e um pilar no meio.
function makeWalkway(x0, x1, z0, z1) {
  const middle = (x0 + x1) / 2;
  return [
    makeBox(x0, x1, UNDER, TERRACE, z0, z1, 'wood'),
    makeBox(x0, x1, TERRACE, TERRACE + 1, z0, z0 + 0.2, 'brick'),
    makeBox(x0, x1, TERRACE, TERRACE + 1, z1 - 0.2, z1, 'brick'),
    makeBox(middle - 0.3, middle + 0.3, 0, UNDER, z0 + 0.9, z0 + 1.5, 'brick'),
  ];
}

function makeMinaretCrown(x, z) {
  return [
    makeBox(x - 2.2, x + 2.2, 17.4, 19, z - 2.2, z + 2.2, 'concrete'),
    makeBox(x - 0.7, x + 0.7, 19, 21, z - 0.7, z + 0.7, 'brick'),
  ];
}

// [x, z, eixo, com janela]
const ALLEY_WALLS = [
  [-8, 22, 'x', true], [-20, -34, 'z', false], [8, -28, 'x', true], [32, -6, 'x', false],
  [4, -8, 'z', true], [-36, -22, 'x', false], [40, -6, 'x', true], [6, -20, 'z', false],
  [-10, 28, 'z', true], [-10, 16, 'z', false], [-10, -8, 'z', true], [26, 12, 'z', false],
  [-34, 14, 'x', true], [16, -30, 'z', false], [36, -20, 'z', true], [-24, -12, 'z', false],
  [0, 4, 'x', true], [24, -12, 'z', false],
];

function makeAlleyWall([x, z, axis, hasWindow]) {
  const along = axis === 'x' ? x : z;
  const across = axis === 'x' ? z : x;
  return makeWallWithOpenings({
    axis, from: along - 3, to: along + 3, across: [across - 0.35, across + 0.35], yMin: 0, yMax: 3.4,
    openings: hasWindow ? [makeWindowGap(along - 1, along + 1, 0)] : [], mat: 'brick',
  });
}

export function addTownPieces(map) {
  const minaret = makeLookoutTower({
    x: 36, z: 36, levels: 3, doors: [['north', 'west', 'south'], ['west']],
    wallMat: 'concrete', floorMat: 'brick', rampMat: 'wood', roofMat: 'brick',
  });
  // Saem as colunas do sul e os dois caixotes de borda que ficavam onde estão os terraços,
  // e o caixote da praça que invadia a Seção.
  const isUnderTerraces = (o) => o.z > 38 && o.z < 46 && Math.abs(o.x) < 21;
  const isOnSite = (o) => o.x === 6.5 && o.z === -4.5;
  map.obstacles = map.obstacles.filter((o) => !isUnderTerraces(o) && !isOnSite(o));
  map.obstacles.push(
    ...minaret.obstacles, ...makeMinaretCrown(36, 36),
    ...makeTerraceHouse({ x: -20, z0: 36, z1: 44.4, gaps: { north: [[-22.4, -19.8]], east: [[37.3, 39.7]] } }),
    ...makeTerraceHouse({ x: 0, z0: 36, z1: 44.4, upper: false, gaps: { west: [[37.3, 39.7]], east: [[37.3, 39.7]] } }),
    ...makeTerraceHouse({ x: 20, z0: 36, z1: 44.4, gaps: { north: [[20.8, 23.4]], west: [[37.3, 39.7]], east: [[37.3, 39.7]] } }),
    ...makeTerraceHouse({ x: 26, z0: -44, z1: -34, gaps: { west: [[-39, -36.4]] } }),
    ...makeWalkway(-15, -5, 37.3, 39.7), ...makeWalkway(5, 15, 37.3, 39.7), ...makeWalkway(25, 30, 37.3, 39.7),
    ...ALLEY_WALLS.flatMap(makeAlleyWall),
  );
  map.ramps.push(
    ...minaret.ramps,
    makeRamp(-22.3, -19.9, 0, TERRACE, 28.5, 36, '+z', 'wood'),
    makeRamp(20.9, 23.3, 0, TERRACE, 28.5, 36, '+z', 'wood'),
    makeRamp(13.5, 21, 0, TERRACE, -38.9, -36.5, '+x', 'wood'),
  );
  map.wallHeight = 9;
  map.coupSites = [{ x: 9, y: 0, z: 0 }, { x: 41, y: 0, z: 0 }];
  map.summary = `${map.size}×${map.size} · Minarete, terraços ligados, vielas muradas e casas altas`;
}
