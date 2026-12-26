// Marcos da cidade: igreja com torre do relógio, monumento, mercado, pontes e árvores.
import { CITY_Y, SLAB_BOTTOM, roomRect, BRIDGE } from './maze_layout.js';
import { COLORS, GLOWS, block, decoration, glow, stone, tinted, wood } from './maze_shapes.js';
import { makeOpenHouse } from './maze_houses.js';

const TOWER_HEIGHT = 21;
const SPIRE = [[5.6, 0, 0.6], [4, 0.6, 1.4], [2.6, 2, 1.6], [1.2, 3.6, 2]];

export function makeChurch({ x, z }) {
  const nave = makeOpenHouse({ x: x - 4, z, w: 12, d: 9, doors: 'z', wall: COLORS.cream, roof: COLORS.roofPlum });
  const tx = x + 6;
  const clock = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dz]) => glow(tx + dx * 2.53, CITY_Y + 17, z + dz * 2.53,
    dx ? 0.06 : 2, 2, dz ? 0.06 : 2, GLOWS.window));
  const spire = SPIRE.map(([side, lift, height]) =>
    block(tx, CITY_Y + TOWER_HEIGHT + lift, z, side, height, side, 'brick', COLORS.roofTeal));
  return [...nave, stone(tx, CITY_Y, z, 5, TOWER_HEIGHT, 5, COLORS.cream), ...clock, ...spire];
}

export function makeMonument({ x, z }) {
  return [[3.2, 0, 0.8], [2.2, 0.8, 1], [1.1, 1.8, 5]].map(([side, base, height]) =>
    stone(x, CITY_Y + base, z, side, height, side, COLORS.cream))
    .concat(glow(x, CITY_Y + 6.8, z, 0.8, 0.8, 0.8, GLOWS.orange));
}

export function makeStall({ x, z, roof }) {
  return [
    ...[[-1.4, -1], [1.4, -1], [-1.4, 1], [1.4, 1]].map(([dx, dz]) => wood(x + dx, CITY_Y, z + dz, 0.18, 2.3, 0.18)),
    wood(x, CITY_Y, z + 0.5, 2.4, 1.1, 0.6, COLORS.darkWood),
    block(x, CITY_Y + 2.3, z, 3.4, 0.2, 2.6, 'brick', roof),
    block(x, CITY_Y + 2.5, z, 3.4, 0.25, 1.3, 'brick', COLORS.cream),
    decoration(wood(x - 0.6, CITY_Y + 1.1, z + 0.5, 0.5, 0.3, 0.4)),
  ];
}

export function makeTree({ x, z }) {
  return [
    wood(x, CITY_Y, z, 0.6, 2.2, 0.6, COLORS.darkWood),
    block(x, CITY_Y + 2.2, z, 2.4, 1.6, 2.4, 'foliage', COLORS.leaves),
    decoration(block(x, CITY_Y + 3.8, z, 1.5, 1.1, 1.5, 'foliage', COLORS.leaves)),
  ];
}

// Ponte de madeira sobre um pátio, com guarda-corpo em trechos e mãos-francesas nas pontas.
function makeBridge(room) {
  const { maxX, minZ, maxZ } = roomRect(room);
  const west = maxX - BRIDGE.fromEast;
  const east = west + BRIDGE.width;
  const rails = [[west, west + 0.25], [east - 0.25, east]].flatMap(([from, to]) => [0.5, 8, 15.5].map((start) =>
    tinted(from, to, CITY_Y, CITY_Y + 1, minZ + start, minZ + start + 4, 'wood', COLORS.darkWood)));
  const corbels = [minZ + 0.8, maxZ - 0.8].map((z) =>
    decoration(stone((west + east) / 2, SLAB_BOTTOM - 0.8, z, BRIDGE.width, 0.8, 1.6)));
  return [tinted(west, east, SLAB_BOTTOM, CITY_Y, minZ, maxZ, 'wood', COLORS.wood), ...rails, ...corbels];
}

export const makeBridges = () => [...BRIDGE.rooms].flatMap(makeBridge);
