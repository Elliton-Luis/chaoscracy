// Casas da cidade: fechadas (um bloco só) e abertas (com porta, janela e telhado).
import { makeWallWithOpenings } from './castle_geometry.js';
import { CITY_Y } from './maze_layout.js';
import { COLORS, GLOWS, block, decoration, glow, tinted } from './maze_shapes.js';

const WALL = 0.35;
const HEIGHT = 3.2;
const DOOR = { half: 0.9, top: 2.4 };
const WINDOW = { half: 0.8, bottom: 1.1, top: 2.2 };

// Telhado em três degraus, com beiral.
function makeRoof(x, z, w, d, base, color) {
  return [
    block(x, base, z, w + 0.6, 0.35, d + 0.6, 'brick', color),
    block(x, base + 0.35, z, w * 0.7, 0.45, d, 'brick', color),
    block(x, base + 0.8, z, w * 0.35, 0.45, d, 'brick', color),
  ];
}

// Janelas acesas e porta: enfeite raso nas faces.
function makeFacade(x, z, w, d, height) {
  const windows = [-1, 1].flatMap((side) => [-w / 4, w / 4].flatMap((dx) =>
    (height > 4 ? [1.2, 3.2] : [1.2]).map((base) =>
      glow(x + dx, CITY_Y + base, z + side * (d / 2 + 0.03), 0.8, 0.9, 0.06, GLOWS.window))));
  return [...windows, ...[-1, 1].map((side) =>
    decoration(block(x + side * (w / 2 + 0.03), CITY_Y, z, 0.06, 2.2, 1.2, 'wood', COLORS.darkWood)))];
}

export function makeSolidHouse({ x, z, w, d, height, wall, roof }) {
  return [block(x, CITY_Y, z, w, height, d, 'concrete', wall), ...makeRoof(x, z, w, d, CITY_Y + height, roof),
    ...makeFacade(x, z, w, d, height)];
}

function makeSide({ axis, from, to, across, opening, color }) {
  const middle = (from + to) / 2;
  const openings = [{ from: middle - opening.half, to: middle + opening.half,
    bottom: CITY_Y + (opening.bottom ?? 0), top: CITY_Y + opening.top }];
  return makeWallWithOpenings({ axis, from, to, across, yMin: CITY_Y, yMax: CITY_Y + HEIGHT, openings,
    mat: 'concrete' }).map((part) => ({ ...part, tint: color }));
}

// `doors` diz o eixo das duas portas; os outros dois lados têm janela.
export function makeOpenHouse({ x, z, w, d, doors, wall, roof }) {
  const [minX, maxX, minZ, maxZ] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
  const along = (axis) => (axis === doors ? DOOR : WINDOW);
  const northSouth = [[minZ, minZ + WALL], [maxZ - WALL, maxZ]].flatMap((across) => makeSide(
    { axis: 'x', from: minX, to: maxX, across, opening: along('z'), color: wall }));
  const eastWest = [[minX, minX + WALL], [maxX - WALL, maxX]].flatMap((across) => makeSide(
    { axis: 'z', from: minZ + WALL, to: maxZ - WALL, across, opening: along('x'), color: wall }));
  const floor = decoration(tinted(minX + WALL, maxX - WALL, CITY_Y, CITY_Y + 0.02, minZ + WALL, maxZ - WALL,
    'wood', COLORS.wood));
  return [...northSouth, ...eastWest, floor, ...makeRoof(x, z, w, d, CITY_Y + HEIGHT, roof),
    block(x - w / 4, CITY_Y + 0.02, z - d / 4, 1.4, 0.9, 0.9, 'wood', COLORS.darkWood)];
}
