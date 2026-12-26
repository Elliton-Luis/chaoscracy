// Salas a céu aberto: poço de luz com fonte, cisterna com água, ruína com raízes e a grande ruína.
import { roomRect } from './maze_layout.js';
import { COLORS, GLOWS, block, decoration, glow, stone, wood } from './maze_shapes.js';

const WATER_Y = 0.6;

const center = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });

// A fonte e as colunas ficam rentes aos lados: o meio dos pátios é da zona e da bandeira.
function makeFountain() {
  const x = roomRect('A').maxX - 2;
  const { z } = center(roomRect('A'));
  return [
    ...[[0, -1.6, 3.6, 0.4], [0, 1.6, 3.6, 0.4], [-1.6, 0, 0.4, 2.8], [1.6, 0, 0.4, 2.8]]
      .map(([dx, dz, w, d]) => stone(x + dx, 0, z + dz, w, 0.4, d, COLORS.cream)),
    stone(x, 0, z, 0.6, 2.4, 0.6, COLORS.cream),
    decoration(stone(x, 2.4, z, 1.4, 0.25, 1.4, COLORS.cream)),
    ...[[-0.85, 0], [0.85, 0]].map(([dx]) => glow(x + dx, 0.05, z, 1.1, 0.3, 2.8, GLOWS.water)),
    glow(x, 2.65, z, 0.3, 0.9, 0.3, GLOWS.water),
  ];
}

function makeCistern() {
  const r = roomRect('B');
  return [3, 9.5, 16.5].flatMap((dz) => [
    stone(r.maxX - 2, 0, r.minZ + dz, 1.1, 4.5, 1.1, COLORS.blue),
    decoration(stone(r.maxX - 2, 4.5, r.minZ + dz, 1.6, 0.4, 1.6, COLORS.blue)),
    glow(r.maxX - 2, 4.9, r.minZ + dz, 0.45, 0.6, 0.45, GLOWS.cyan),
  ]);
}

function makeRootTree(x, z) {
  return [
    block(x, 0, z, 0.9, 3.6, 0.9, 'wood', COLORS.darkWood),
    decoration(wood(x + 1.05, 0, z, 1.2, 0.35, 0.35, COLORS.darkWood)),
    decoration(wood(x, 0, z + 1.05, 0.35, 0.3, 1.2, COLORS.darkWood)),
    decoration(block(x, 3.6, z, 3.2, 1.4, 3.2, 'foliage', COLORS.leaves)),
    decoration(block(x, 5, z, 2, 0.9, 2, 'foliage', COLORS.leaves)),
  ];
}

function makeRootRuin() {
  const { x, z } = center(roomRect('C'));
  return [
    ...[[8, -6], [8, 3], [-7.5, 7.5]].flatMap(([dx, dz]) => makeRootTree(x + dx, z + dz)),
    stone(x + 8, 0, z - 1.5, 1, 0.9, 4, COLORS.sage),
    stone(x + 8.4, 0, z + 7.5, 1.2, 0.6, 1.2),
    stone(x - 8.5, 0, z - 8, 1.4, 1.5, 1.4, COLORS.sage),
  ];
}

// Colunas quebradas nos lados; o meio fica livre para a bandeira.
function makeGreatRuin() {
  const r = roomRect('D');
  const { x } = center(r);
  const columns = [[-8.8, 2, 5.5], [8.8, 4, 1.6], [8.8, 10, 4], [8.8, 16, 6], [8.8, 22, 3]]
    .flatMap(([dx, dz, height]) => [
      stone(x + dx, 0, r.minZ + dz, 1.8, 0.4, 1.8, COLORS.cream),
      stone(x + dx, 0.4, r.minZ + dz, 1.2, height, 1.2, COLORS.cream),
    ]);
  const rubble = [[-8, 26.8, 2.4, 1.1, 1.4], [6, 1, 2.2, 0.8, 1.4], [6, 27, 3.5, 0.7, 1]]
    .map(([dx, dz, w, h, d]) => stone(x + dx, 0, r.minZ + dz, w, h, d, COLORS.rose));
  const crystals = [[-9.6, 16], [9.6, 1], [9.6, 19]]
    .map(([dx, dz]) => glow(x + dx, 0, r.minZ + dz, 0.5, 1.4, 0.5, GLOWS.magenta));
  return [...columns, ...rubble, ...crystals];
}

export const listCisternWater = () => [{ ...roomRect('B'), surfaceY: WATER_Y, floorY: 0 }];

export const makeCourts = () => [...makeFountain(), ...makeCistern(), ...makeRootRuin(), ...makeGreatRuin()];
