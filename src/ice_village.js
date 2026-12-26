// Vila de pesca do Lago Congelado: cabanas com telhado em duas águas e os varais de peixe.
import { makeWallWithOpenings } from './castle_geometry.js';
import { makeBox } from './map_blocks.js';

const WIDTH = 7;
const DEPTH = 6;
const HEIGHT = 3;
const WALL = 0.35;

// [x, z, eixo das duas portas]; o outro eixo tem janelas.
const CABINS = [
  [-44, 30, 'x'], [-44, 43, 'z'], [-26, 44, 'x'], [-25, 30, 'z'], [27, 45, 'x'], [44, -40, 'z'], [27, -20, 'x'],
];

function makeCabinWalls(x, z, doorAxis) {
  const [minX, maxX, minZ, maxZ] = [x - WIDTH / 2, x + WIDTH / 2, z - DEPTH / 2, z + DEPTH / 2];
  const opening = (axis, center) => (axis === doorAxis
    ? { from: center - 1.1, to: center + 1.1, bottom: 0, top: 2.3 }
    : { from: center - 0.9, to: center + 0.9, bottom: 1.1, top: 1.9 });
  // As portas saem nas paredes do eixo escolhido: as de eixo z fecham as pontas em x.
  const wall = (axis, from, to, across, center) => makeWallWithOpenings(
    { axis, from, to, across, yMin: 0, yMax: HEIGHT, openings: [opening(axis === 'x' ? 'z' : 'x', center)], mat: 'wood' });
  return [
    ...wall('x', minX, maxX, [minZ, minZ + WALL], x),
    ...wall('x', minX, maxX, [maxZ - WALL, maxZ], x),
    ...wall('z', minZ + WALL, maxZ - WALL, [minX, minX + WALL], z),
    ...wall('z', minZ + WALL, maxZ - WALL, [maxX - WALL, maxX], z),
  ];
}

function makeCabin([x, z, doorAxis]) {
  const roof = (base, half, rise, mat) =>
    makeBox(x - WIDTH / 2 - 0.3, x + WIDTH / 2 + 0.3, base, base + rise, z - half, z + half, mat);
  return [
    ...makeCabinWalls(x, z, doorAxis),
    roof(HEIGHT, DEPTH / 2 + 0.4, 0.35, 'rust'),
    roof(HEIGHT + 0.35, DEPTH / 2 - 0.7, 0.5, 'rust'),
    roof(HEIGHT + 0.85, DEPTH / 2 - 1.9, 0.5, 'snow'),
    makeBox(x + 1.6, x + 2.3, HEIGHT + 1.35, HEIGHT + 2.4, z - 0.35, z + 0.35, 'darkStone'),
  ];
}

// Varal de peixe: dois postes, a viga e os peixes pendurados.
function makeFishRack(x, z) {
  const post = (from) => makeBox(from, from + 0.2, 0, 2.4, z, z + 0.2, 'wood');
  return [
    post(x), post(x + 3.8),
    makeBox(x, x + 4, 2.4, 2.55, z, z + 0.2, 'wood'),
    ...[0.7, 1.5, 2.3, 3.1].map((dx) => makeBox(x + dx, x + dx + 0.25, 1.7, 2.4, z + 0.05, z + 0.15, 'concrete')),
  ];
}

const CARGO = [[-38.5, 36], [-31, 45], [-20, 47], [-46, 36.5], [22, 47]];

export function makeFishingVillage() {
  return [
    ...CABINS.flatMap(makeCabin),
    ...makeFishRack(-38, 27.5),
    ...makeFishRack(-37, 40),
    ...makeFishRack(-21, 40),
    ...CARGO.map(([x, z]) => makeBox(x, x + 1.4, 0, 1.6, z, z + 1.4, 'crate')),
  ];
}
