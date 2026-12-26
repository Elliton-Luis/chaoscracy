// Muros do labirinto, laje da cidade, rampas e as bordas dos vãos.
import { BRIDGE, CITY_Y, COUNT, HOLES, OPEN_SKY, SLAB_BOTTOM, hasSlab, listRampRuns, mergeTiles, tileAt,
  roomRect, tileRect } from './maze_layout.js';
import { makeRamp } from './map_blocks.js';
import { COLORS, decoration, tinted } from './maze_shapes.js';

const RIM = 0.3;
const RAMP_GAP = 0.2;
const RAIL_HEIGHT = 1;
// Borda só de enfeite: com colisão, ela segurava a granada que cai rente à boca do buraco.
const CURB_HEIGHT = 0.18;
const SIDES = [[0, -1], [0, 1], [-1, 0], [1, 0]];
const PLAZA = { min: 10, max: 14 };
const QUARTERS = ['stoneNorthWest', 'stoneNorthEast', 'stoneSouthWest', 'stoneSouthEast'];

const quarterColor = (col, row) => QUARTERS[(row < COUNT / 2 ? 0 : 2) + (col < COUNT / 2 ? 0 : 1)];

const makeWalls = () => QUARTERS.flatMap((quarter) =>
  mergeTiles((col, row) => tileAt(col, row) === '#' && quarterColor(col, row) === quarter)
    .map((r) => tinted(r.minX, r.maxX, 0, SLAB_BOTTOM, r.minZ, r.maxZ, 'darkStone', COLORS[quarter])));

const isPlaza = (col, row) => col >= PLAZA.min && col <= PLAZA.max && row >= PLAZA.min && row <= PLAZA.max;

const makeSlab = () => [false, true].flatMap((plaza) =>
  mergeTiles((col, row) => hasSlab(col, row) && isPlaza(col, row) === plaza).map((r) => tinted(
    r.minX, r.maxX, SLAB_BOTTOM, CITY_Y, r.minZ, r.maxZ, 'brick',
    plaza ? COLORS.plaza : COLORS.street)));

// Mureta sobre a laje, do lado de fora de uma borda do quadro. `span` é o trecho coberto da borda.
function makeEdge(col, row, [dx, dz], height, span) {
  const r = tileRect(col, row);
  if (dz) {
    const z = dz < 0 ? r.minZ - RIM : r.maxZ;
    return tinted(r.minX + span[0], r.minX + span[1], CITY_Y, CITY_Y + height, z, z + RIM, 'darkStone', COLORS.cream);
  }
  const x = dx < 0 ? r.minX - RIM : r.maxX;
  return tinted(x, x + RIM, CITY_Y, CITY_Y + height, r.minZ + span[0], r.minZ + span[1], 'darkStone', COLORS.cream);
}

const slabSides = (col, row) => SIDES.filter(([dx, dz]) => hasSlab(col + dx, row + dz));

const makeCurbs = () => HOLES.flatMap(([col, row]) =>
  slabSides(col, row).map((side) => decoration({ ...makeEdge(col, row, side, CURB_HEIGHT, [0, 4]), tint: COLORS.roofRed })));

// Na ponta de uma ponte o parapeito para antes da tábua: entra-se nela andando.
function railSpan(col, row, dz) {
  const letter = tileAt(col, row);
  if (!dz || !BRIDGE.rooms.includes(letter)) return [0.8, 3.2];
  const r = tileRect(col, row);
  const west = roomRect(letter).maxX - BRIDGE.fromEast;
  const crosses = west < r.maxX && west + BRIDGE.width > r.minX;
  return crosses ? [0, west - r.minX] : [0.8, 3.2];
}

// Parapeito nos pátios abertos, com passagem entre os trechos para quem quer descer.
function makeCourtRails() {
  const rails = [];
  for (let row = 0; row < COUNT; row++) {
    for (let col = 0; col < COUNT; col++) {
      if (!OPEN_SKY.includes(tileAt(col, row))) continue;
      rails.push(...slabSides(col, row).map((side) => makeEdge(col, row, side, RAIL_HEIGHT, railSpan(col, row, side[1]))));
    }
  }
  return rails;
}

// A boca da rampa fica aberta na laje; só o lado alto não tem mureta.
function makeRampRails({ tiles, step: [stepX] }) {
  const across = stepX ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
  return tiles.flatMap(([col, row]) => across.filter(([dx, dz]) => hasSlab(col + dx, row + dz))
    .map((side) => makeEdge(col, row, side, RAIL_HEIGHT, [0, 4])));
}

function makeRampShape({ dir, tiles }) {
  const rects = tiles.map(([col, row]) => tileRect(col, row));
  const [gapX, gapZ] = dir.endsWith('x') ? [0, RAMP_GAP] : [RAMP_GAP, 0];
  return makeRamp(Math.min(...rects.map((r) => r.minX)) + gapX, Math.max(...rects.map((r) => r.maxX)) - gapX, 0,
    CITY_Y, Math.min(...rects.map((r) => r.minZ)) + gapZ, Math.max(...rects.map((r) => r.maxZ)) - gapZ, dir, 'brick');
}

export function makeMazeShell() {
  const runs = listRampRuns();
  return {
    obstacles: [...makeWalls(), ...makeSlab(), ...makeCurbs(), ...makeCourtRails(), ...runs.flatMap(makeRampRails)],
    ramps: runs.map(makeRampShape),
  };
}
