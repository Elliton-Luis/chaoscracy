// Torre principal: três andares ligados por rampas internas e um terraço com ameias.
import { makeBox, makeRamp, makeWallWithOpenings, repeatOnFourSides } from './castle_geometry.js';

const HALF = 7.5;
const INSIDE = 6.9;
const FLOOR_HEIGHT = 6;
const FLOORS = 3;
const SLAB = 0.4;
const RAMP_HALF_LENGTH = 4.75;
const RAMP_SIDE = { min: 4.4, max: 6.8 };
const WELL_EDGE = 4.3;

const makeWindow = (from, yBase) => ({ from, to: from + 1.6, bottom: yBase + 1.1, top: yBase + 2.6 });

function makeFloorWalls(floor) {
  const yBase = floor * FLOOR_HEIGHT;
  const entrance = { from: -1.7, to: 1.7, bottom: 0, top: 3.4 };
  const front = [makeWindow(-4.8, yBase), floor === 0 ? entrance : makeWindow(-0.8, yBase), makeWindow(3.2, yBase)];
  const flank = [makeWindow(-3.8, yBase), makeWindow(2.2, yBase)];
  const wall = (axis, from, to, across, openings) => makeWallWithOpenings({
    axis, from, to, across, yMin: yBase, yMax: yBase + FLOOR_HEIGHT, openings, mat: 'brick' });
  return [
    ...wall('x', -HALF, HALF, [-HALF, -INSIDE], front),
    ...wall('x', -HALF, HALF, [INSIDE, HALF], front),
    ...wall('z', -INSIDE, INSIDE, [-HALF, -INSIDE], flank),
    ...wall('z', -INSIDE, INSIDE, [INSIDE, HALF], flank),
  ];
}

// Laje com o vão da rampa que chega nela: `side` -1 é oeste, 1 é leste.
function makeSlab(level, side) {
  const piece = (nearX, farX, minZ, maxZ) => makeBox(
    Math.min(side * nearX, side * farX), Math.max(side * nearX, side * farX), level - SLAB, level, minZ, maxZ, 'wood');
  return [
    piece(-INSIDE, WELL_EDGE, -INSIDE, INSIDE),
    piece(WELL_EDGE, INSIDE, -INSIDE, -RAMP_HALF_LENGTH),
    piece(WELL_EDGE, INSIDE, RAMP_HALF_LENGTH, INSIDE),
  ];
}

function makeInnerRamp(floor) {
  const isWest = floor % 2 === 0;
  const [minX, maxX] = isWest ? [-RAMP_SIDE.max, -RAMP_SIDE.min] : [RAMP_SIDE.min, RAMP_SIDE.max];
  return makeRamp(minX, maxX, floor * FLOOR_HEIGHT, (floor + 1) * FLOOR_HEIGHT,
    -RAMP_HALF_LENGTH, RAMP_HALF_LENGTH, isWest ? '-z' : '+z', 'wood');
}

function makeTerraceCrown() {
  const top = FLOORS * FLOOR_HEIGHT;
  const merlons = [-4.8, -1.8, 1.2, 3.9].map((x) => makeBox(x, x + 1.2, top, top + 1.2, -HALF, -INSIDE, 'darkStone'));
  const turret = [
    makeBox(-HALF, -5.6, top, top + 3, -HALF, -5.6, 'darkStone'),
    makeBox(-7.2, -5.9, top + 3, top + 4.6, -7.2, -5.9, 'rust'),
  ];
  return repeatOnFourSides({ obstacles: [...merlons, ...turret] }).obstacles;
}

export function makeKeep() {
  const obstacles = [...makeTerraceCrown()];
  const ramps = [];
  for (let floor = 0; floor < FLOORS; floor++) {
    obstacles.push(...makeFloorWalls(floor));
    obstacles.push(...makeSlab((floor + 1) * FLOOR_HEIGHT, floor % 2 === 0 ? -1 : 1));
    ramps.push(makeInnerRamp(floor));
    // Pilar central: cobertura no andar e corte da linha reta entre as duas entradas.
    obstacles.push(makeBox(-1.3, 1.3, floor * FLOOR_HEIGHT, (floor + 1) * FLOOR_HEIGHT - SLAB, -1.3, 1.3, 'darkStone'));
  }
  obstacles.push(
    makeBox(2.2, 3.6, 0, 1.2, -5.8, -4.4, 'crate'),
    makeBox(-3.6, -2.2, 6, 7.2, 4.4, 5.8, 'crate'),
    makeBox(2.2, 3.6, 12, 13.2, 2.4, 3.8, 'crate'),
    makeBox(-2.6, -1.2, 18, 19.2, -3.4, -2, 'crate'),
    makeBox(1.6, 3, 18, 19.2, 2.2, 3.6, 'crate'),
  );
  return { obstacles, ramps };
}
