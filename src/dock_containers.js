// Contêineres do porto: pilhas altas, contêineres abertos nas duas pontas e paredes em corredor.
import { makeBlock, makeBox } from './map_blocks.js';

export const CONTAINER_LENGTH = 9;
export const CONTAINER_WIDTH = 3.4;
const CONTAINER_HEIGHT = 3.4;
const SHELL = 0.25;
const COLORS = ['rust', 'crate', 'brick', 'concrete'];

const footprint = (axis) => (axis === 'x'
  ? [CONTAINER_LENGTH, CONTAINER_WIDTH] : [CONTAINER_WIDTH, CONTAINER_LENGTH]);

export function makeContainerStack([x, z, axis, levels], index) {
  const [w, d] = footprint(axis);
  return Array.from({ length: levels }, (_, level) =>
    makeBlock(x, level * CONTAINER_HEIGHT, z, w, CONTAINER_HEIGHT, d, COLORS[(index + level) % COLORS.length]));
}

// Passagem por dentro: duas paredes e o teto, sem piso.
export function makeOpenContainer([x, z, axis], index) {
  const mat = COLORS[index % COLORS.length];
  const halfLength = CONTAINER_LENGTH / 2;
  const halfWidth = CONTAINER_WIDTH / 2;
  const piece = (from, to, minY, maxY) => (axis === 'x'
    ? makeBox(x - halfLength, x + halfLength, minY, maxY, z + from, z + to, mat)
    : makeBox(x + from, x + to, minY, maxY, z - halfLength, z + halfLength, mat));
  return [
    piece(-halfWidth, -halfWidth + SHELL, 0, CONTAINER_HEIGHT - SHELL),
    piece(halfWidth - SHELL, halfWidth, 0, CONTAINER_HEIGHT - SHELL),
    piece(-halfWidth, halfWidth, CONTAINER_HEIGHT - SHELL, CONTAINER_HEIGHT),
  ];
}
