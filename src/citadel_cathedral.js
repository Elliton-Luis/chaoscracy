// Catedral a oeste do platô: nave de 18 m em que se entra, galeria a 8 m, pináculos e arcobotantes.
import { makeBox, makeRamp } from './map_blocks.js';
import { makeWallWithOpenings } from './castle_geometry.js';
import { WALK } from './citadel_ramparts.js';

const [X0, X1, Z0, Z1] = [-34, -12, -23, -5];
const WALL = 0.8;
const HEIGHT = 18;
const GALLERY = 2.6;
const STONE = 'darkStone';

const door = (from, to, bottom = 0, height = 3.4) => ({ from, to, bottom, top: bottom + height });
const tallWindow = (from) => ({ from, to: from + 1.6, bottom: 11, top: 15.5 });
const lowWindow = (from) => ({ from, to: from + 1.6, bottom: 1.2, top: 3 });

function makeWalls() {
  const sides = [
    ['x', X0, X1, [Z0, Z0 + WALL], [lowWindow(-31), door(-25.8, -22.8, WALK, 3), door(-20.6, -17)]],
    ['x', X0, X1, [Z1 - WALL, Z1], [tallWindow(-31), door(-25, -21.6), tallWindow(-18)]],
    ['z', Z0 + WALL, Z1 - WALL, [X0, X0 + WALL], [tallWindow(-18), tallWindow(-11.5)]],
    ['z', Z0 + WALL, Z1 - WALL, [X1 - WALL, X1], [door(-15.6, -12, 0, 4.2)]],
  ];
  return sides.flatMap(([axis, from, to, across, openings]) => makeWallWithOpenings({
    axis, from, to, across, yMin: 0, yMax: HEIGHT, openings, mat: STONE,
  }));
}

// Galeria nos lados norte, sul e oeste, com parapeito para dentro e colunas embaixo.
function makeGallery() {
  const [west, east] = [X0 + WALL, X1 - WALL];
  const north = Z0 + WALL;
  const south = Z1 - WALL;
  const floor = (x0, x1, z0, z1) => makeBox(x0, x1, WALK - 0.4, WALK, z0, z1, 'concrete');
  const rail = (x0, x1, z0, z1) => makeBox(x0, x1, WALK, WALK + 1, z0, z1, STONE);
  const column = (x, z) => makeBox(x - 0.4, x + 0.4, 0, WALK - 0.4, z - 0.4, z + 0.4, 'concrete');
  return [
    floor(-28, east, north, north + GALLERY), floor(-28, east, south - GALLERY, south),
    floor(west, -28, north, south),
    rail(-28, -27, north + GALLERY - 0.3, north + GALLERY),
    rail(-24, east, north + GALLERY - 0.3, north + GALLERY), rail(-28, east, south - GALLERY, south - GALLERY + 0.3),
    rail(-28.3, -28, north + GALLERY, south - GALLERY),
    ...[-28, -22, -16].flatMap((x) => [column(x, north + GALLERY), column(x, -16)]),
  ];
}

// Arcobotante: contraforte solto e um braço em degraus até a parede.
function makeButtress(x, wall, side) {
  const span = (near, far, bottom, top) => {
    const [z0, z1] = [wall + side * near, wall + side * far].sort((a, b) => a - b);
    return makeBox(x - 0.5, x + 0.5, bottom, top, z0, z1, STONE);
  };
  return [span(2.2, 3.4, 0, 9.5), span(1.1, 2.2, 8.6, 10.6), span(0, 1.1, 9.8, 12)];
}

function makeRoof() {
  const spire = (x, z) => [
    makeBox(x - 1, x + 1, HEIGHT + 0.8, HEIGHT + 4, z - 1, z + 1, STONE),
    makeBox(x - 0.5, x + 0.5, HEIGHT + 4, HEIGHT + 7, z - 0.5, z + 0.5, 'brick'),
  ];
  return [
    makeBox(X0, X1, HEIGHT, HEIGHT + 0.8, Z0, Z1, STONE),
    makeBox(X0 + 1, X1 - 1, HEIGHT + 0.8, HEIGHT + 2, Z0 + 4, Z1 - 4, 'brick'),
    makeBox(X0 + 2, X1 - 2, HEIGHT + 2, HEIGHT + 3.2, Z0 + 7, Z1 - 7, 'brick'),
    ...[X0 + 1, X1 - 1].flatMap((x) => [Z0 + 1, Z1 - 1].flatMap((z) => spire(x, z))),
  ];
}

export function makeCathedral() {
  return {
    obstacles: [
      ...makeWalls(), ...makeGallery(), ...makeRoof(),
      ...[-32, -28, -14].flatMap((x) => makeButtress(x, Z1, 1)),
      ...[-14].flatMap((x) => makeButtress(x, Z0, -1)),
    ],
    ramps: [makeRamp(-27, -24, 0, WALK, -19.6, -8, '-z', 'concrete')],
  };
}
