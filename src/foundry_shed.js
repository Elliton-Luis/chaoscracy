// Galpão com ponte rolante: portões no chão, porta para a passarela leste e plataforma interna a 8 m.
import { makeWallWithOpenings } from './castle_geometry.js';
import { makeBlock, makeBox } from './map_blocks.js';
import { DECK_SLAB, HIGH_FLOOR, SHED_DOOR } from './foundry_layout.js';

const SHED = { minX: 20, maxX: 35.7, minZ: 13.6, maxZ: 29 };
const HEIGHT = 11;
const SHELL = 0.4;
const LEDGE_X = 31;

function makeShell() {
  const { minX, maxX, minZ, maxZ } = SHED;
  const door = (from, to, bottom = 0, top = 4.5) => ({ from, to, bottom, top });
  const window = (from) => door(from, from + 2, 5.6, 7.2);
  const wall = (axis, from, to, across, openings) => makeWallWithOpenings(
    { axis, from, to, across, yMin: 0, yMax: HEIGHT, openings, mat: 'concrete' });
  const inner = [minZ + SHELL, maxZ - SHELL];
  return [
    ...wall('x', minX, maxX, [minZ, minZ + SHELL], [window(23), door(30.5, 34)]),
    ...wall('x', minX, maxX, [maxZ - SHELL, maxZ], [door(26, 31.4), window(32.5)]),
    ...wall('z', ...inner, [minX, minX + SHELL], [door(20.5, 25.5), door(26, 28, 5.6, 7.2)]),
    ...wall('z', ...inner, [maxX - SHELL, maxX],
      [door(SHED_DOOR.minZ, SHED_DOOR.maxZ, HIGH_FLOOR, HIGH_FLOOR + 2.6)]),
  ];
}

// Telhado em três faixas com claraboias entre elas.
function makeRoof() {
  const strips = [[19.7, 24], [26, 30], [32, 36.1]];
  return [
    ...strips.map(([a, b]) => makeBox(a, b, HEIGHT, HEIGHT + 0.35, SHED.minZ - 0.3, SHED.maxZ + 0.3, 'rust')),
    ...strips.map(([a, b]) => makeBox(a + 1.5, b - 1.5, HEIGHT + 0.35, HEIGHT + 0.9,
      SHED.minZ + 1, SHED.maxZ - 1, 'darkStone')),
  ];
}

function makeBridgeCrane() {
  const [minZ, maxZ] = [SHED.minZ + SHELL, SHED.maxZ - SHELL];
  const [inside, outside] = [SHED.minX + SHELL, SHED.maxX - SHELL];
  return [
    makeBox(inside, inside + 0.5, 9.9, 10.3, minZ, maxZ, 'darkStone'),
    makeBox(outside - 0.5, outside, 9.9, 10.3, minZ, maxZ, 'darkStone'),
    makeBox(inside, outside, 10.3, 10.9, 22, 23, 'rust'),
    makeBox(23.6, 25.8, 9.6, 10.3, 21.9, 23.1, 'darkStone'),
    makeBox(24.6, 24.8, 7.4, 9.6, 22.4, 22.6, 'darkStone'),
    makeBox(23.7, 25.7, 6, 7.4, 21.8, 23.2, 'crate'),
  ];
}

// Turbina em tambores de alturas diferentes, um encostado no outro.
function makeTurbine() {
  const z = 16.8;
  return [
    makeBlock(23.2, 0, z, 3.2, 5.6, 3.6, 'rust'),
    makeBlock(25.8, 0, z, 2, 4.2, 3, 'darkStone'),
    makeBlock(27.9, 0, z, 2.2, 3.2, 2.4, 'rust'),
    makeBlock(29.3, 0.8, z, 0.6, 1, 1, 'darkStone'),
    makeBlock(23.2, 5.6, z, 0.9, 1.4, 0.9, 'concrete'),
  ];
}

function makeLedge() {
  const { minZ, maxZ } = SHED;
  return [
    makeBox(LEDGE_X, SHED_DOOR.minX, HIGH_FLOOR - DECK_SLAB, HIGH_FLOOR, minZ + SHELL, maxZ - SHELL, 'rust'),
    makeBox(LEDGE_X, LEDGE_X + 0.15, HIGH_FLOOR, HIGH_FLOOR + 1.05, 19, maxZ - SHELL, 'darkStone'),
    makeBox(34.1, 35.3, HIGH_FLOOR, HIGH_FLOOR + 1.4, 25, 26.4, 'crate'),
  ];
}

export const makeShed = () => [...makeShell(), ...makeRoof(), ...makeBridgeCrane(), ...makeTurbine(), ...makeLedge()];
