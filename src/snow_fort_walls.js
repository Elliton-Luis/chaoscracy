// Muralha do forte central, com quatro portões, e o hangar da base na neve.
import { makeWallWithOpenings } from './castle_geometry.js';
import { makeBox } from './map_blocks.js';

const WALL_HEIGHT = 6.5;
const WALL_THICKNESS = 1.2;
const FORT = { minX: -13.6, maxX: 13.6, minZ: -11.8, maxZ: 16.8 };
const HANGAR = { minX: -36, maxX: -21, minZ: 33, maxZ: 43 };
const HANGAR_HEIGHT = 9;
const HANGAR_SHELL = 0.6;

const gate = (from, to) => ({ from, to, bottom: 0, top: 4 });
const slit = (from) => ({ from, to: from + 1.2, bottom: 1.1, top: 2 });

function makeFortWall(axis, from, to, start, openings) {
  const across = [start, start + WALL_THICKNESS];
  const cap = axis === 'x'
    ? makeBox(from, to, WALL_HEIGHT, WALL_HEIGHT + 0.35, across[0], across[1], 'ice')
    : makeBox(across[0], across[1], WALL_HEIGHT, WALL_HEIGHT + 0.35, from, to, 'ice');
  return [...makeWallWithOpenings({ axis, from, to, across, yMin: 0, yMax: WALL_HEIGHT, openings, mat: 'concrete' }), cap];
}

export function makeFortWalls() {
  const { minX, maxX, minZ, maxZ } = FORT;
  const inner = [minZ + WALL_THICKNESS, maxZ - WALL_THICKNESS];
  return [
    ...makeFortWall('x', minX, maxX, minZ, [slit(-6), slit(1), gate(6.5, 11.5)]),
    ...makeFortWall('x', minX, maxX, maxZ - WALL_THICKNESS, [gate(-9, -4.5), slit(5)]),
    ...makeFortWall('z', ...inner, minX, [slit(-4), gate(7, 11.5)]),
    ...makeFortWall('z', ...inner, maxX - WALL_THICKNESS, [slit(-6), gate(-2, 2.5), slit(8)]),
  ];
}

// Portões largos ao norte e a leste; o teto fecha o topo das paredes.
export function makeHangar() {
  const { minX, maxX, minZ, maxZ } = HANGAR;
  const door = (from, to) => ({ from, to, bottom: 0, top: 5 });
  const wall = (axis, from, to, across, openings) => makeWallWithOpenings(
    { axis, from, to, across, yMin: 0, yMax: HANGAR_HEIGHT, openings, mat: 'concrete' });
  const inner = [minZ + HANGAR_SHELL, maxZ - HANGAR_SHELL];
  return [
    ...wall('x', minX, maxX, [minZ, minZ + HANGAR_SHELL], [door(-31, -25)]),
    ...wall('x', minX, maxX, [maxZ - HANGAR_SHELL, maxZ], [{ from: -30, to: -27, bottom: 1.1, top: 2 }]),
    ...wall('z', ...inner, [minX, minX + HANGAR_SHELL], []),
    ...wall('z', ...inner, [maxX - HANGAR_SHELL, maxX], [door(35.5, 40.5)]),
    makeBox(minX - 0.3, maxX + 0.3, HANGAR_HEIGHT, HANGAR_HEIGHT + 0.5, minZ - 0.3, maxZ + 0.3, 'rust'),
    makeBox(minX + 2, maxX - 2, HANGAR_HEIGHT + 0.5, HANGAR_HEIGHT + 1, minZ + 2, maxZ - 2, 'snow'),
    makeBox(-34, -31.6, 0, 1.6, 39.5, 41.5, 'crate'),
    makeBox(-25, -23, 0, 1.2, 34.5, 36, 'crate'),
  ];
}
