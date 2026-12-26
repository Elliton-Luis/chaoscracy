// Torre quadrada de 12 m: um piso a cada 4,5 m, rampas internas na metade norte e janelas nos quatro lados.
import { makeBox, makeRamp } from './map_blocks.js';
import { makeWallWithOpenings } from './castle_geometry.js';

export const TOWER_HALF = 6;
export const TOWER_LEVEL = 4.5;
const SLAB = 0.3;
const WALL = 0.4;
const RUN_HALF = 3.6;
const TOP_WALL = 2.6;
// As duas faixas se alternam de piso em piso, para a rampa de cima não bater na cabeça de quem sobe.
const STRIPS = [
  { hole: [-5.6, -3.15], ramp: [-5.48, -3.28], dir: '+x' },
  { hole: [-3.15, -0.65], ramp: [-3, -0.8], dir: '-x' },
];
const DOORS = { south: [-1.2, 1.2], west: [1.3, 3.7], east: [1.3, 3.7] };
const WINDOWS = [[-3.4, -1.6], [1.6, 3.4]];

const stripBelow = (level) => STRIPS[(level - 1) % STRIPS.length];

function makeFloor(x, z, level, mat) {
  const top = level * TOWER_LEVEL;
  const [from, to] = stripBelow(level).hole;
  const slab = (x0, x1, z0, z1) => makeBox(x + x0, x + x1, top - SLAB, top, z + z0, z + z1, mat);
  return [
    slab(-TOWER_HALF, -RUN_HALF, -TOWER_HALF, TOWER_HALF),
    slab(RUN_HALF, TOWER_HALF, -TOWER_HALF, TOWER_HALF),
    slab(-RUN_HALF, RUN_HALF, -TOWER_HALF, from),
    slab(-RUN_HALF, RUN_HALF, to, TOWER_HALF),
  ];
}

function listOpenings(side, hasDoor, center, base) {
  const door = hasDoor && DOORS[side];
  const gaps = WINDOWS.filter(([from, to]) => !door || to <= door[0] || from >= door[1])
    .map(([from, to]) => ({ from, to, bottom: base + 1.1, top: base + 2.2 }));
  if (door) gaps.push({ from: door[0], to: door[1], bottom: base, top: base + 2.6 });
  return gaps.sort((a, b) => a.from - b.from)
    .map((gap) => ({ ...gap, from: center + gap.from, to: center + gap.to }));
}

function makeStoreyWalls(x, z, base, height, doorSides, mat) {
  const inner = TOWER_HALF - WALL;
  const sides = {
    north: ['x', x, TOWER_HALF, [z - TOWER_HALF, z - inner]],
    south: ['x', x, TOWER_HALF, [z + inner, z + TOWER_HALF]],
    west: ['z', z, inner, [x - TOWER_HALF, x - inner]],
    east: ['z', z, inner, [x + inner, x + TOWER_HALF]],
  };
  return Object.entries(sides).flatMap(([side, [axis, center, reach, across]]) => makeWallWithOpenings({
    axis, from: center - reach, to: center + reach, across, yMin: base, yMax: base + height, mat,
    openings: listOpenings(side, doorSides.includes(side), center, base),
  }));
}

function makeRoof(x, z, top, mat, roofMat) {
  const posts = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => makeBox(
    x + sx * 5.8 - 0.2, x + sx * 5.8 + 0.2, top, top + 1, z + sz * 5.8 - 0.2, z + sz * 5.8 + 0.2, mat)));
  return [...posts, makeBox(x - 6.3, x + 6.3, top + 1, top + 1.3, z - 6.3, z + 6.3, roofMat)];
}

// `doors` lista, do térreo para cima, os lados com porta em cada andar.
export function makeLookoutTower({ x, z, levels, doors, wallMat, floorMat, rampMat, roofMat }) {
  const obstacles = [];
  const ramps = [];
  for (let level = 0; level <= levels; level++) {
    const base = level * TOWER_LEVEL;
    const height = level === levels ? TOP_WALL : TOWER_LEVEL - SLAB;
    if (level > 0) obstacles.push(...makeFloor(x, z, level, floorMat));
    obstacles.push(...makeStoreyWalls(x, z, base, height, doors[level] ?? [], wallMat));
    if (level === levels) break;
    const { ramp: [from, to], dir } = stripBelow(level + 1);
    ramps.push(makeRamp(x - RUN_HALF, x + RUN_HALF, base, base + TOWER_LEVEL, z + from, z + to, dir, rampMat));
  }
  obstacles.push(...makeRoof(x, z, levels * TOWER_LEVEL + TOP_WALL, wallMat, roofMat));
  return { obstacles, ramps };
}
