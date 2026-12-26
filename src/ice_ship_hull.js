// Casco do quebra-gelo: porão com rombos, convés, proa que afina, amurada e pranchas de embarque.
import { makeWallWithOpenings } from './castle_geometry.js';
import { makeBox, makeRamp } from './map_blocks.js';

export const DECK_TOP = 3.1;
const HOLD_HEIGHT = 2.8;
const HALF_BEAM = 5.5;
const STERN_X = -20;
const BOW_X = 10;
const PLATE = 0.5;
const RAIL = 0.3;
const RAIL_TOP = DECK_TOP + 1;
const SHEER = 0.3;

// Trechos da proa: [x inicial, x final, meia largura].
const BOW_STEPS = [[BOW_X, 13.5, 4.8], [13.5, 16.5, 3.7], [16.5, 19, 2.4], [19, 20.5, 1.2]];
const BREACHES = [[-15, -12.4], [-1.8, 0.8], [5.5, 8.1]];

// Prancha de embarque: [x inicial, x final, lado]; lado +1 é o norte.
const GANGWAYS = [[-8.6, -6, 1], [1.8, 4.4, -1]];

const door = ([from, to]) => ({ from, to, bottom: 0, top: HOLD_HEIGHT });

function makeHold() {
  const side = (end) => makeWallWithOpenings({ axis: 'x', from: STERN_X, to: BOW_X,
    across: [end * HALF_BEAM, end * (HALF_BEAM - PLATE)].sort((a, b) => a - b),
    yMin: 0, yMax: HOLD_HEIGHT, openings: BREACHES.map(door), mat: 'rust' });
  const stern = makeWallWithOpenings({ axis: 'z', from: -HALF_BEAM + PLATE, to: HALF_BEAM - PLATE,
    across: [STERN_X, STERN_X + PLATE], yMin: 0, yMax: HOLD_HEIGHT, openings: [door([-1.3, 1.3])], mat: 'rust' });
  return [
    ...side(-1), ...side(1), ...stern,
    // Carga e anteparas do porão
    makeBox(-17.5, -15.8, 0, 1.6, 1.4, 3.6, 'crate'),
    makeBox(-10, -9.5, 0, HOLD_HEIGHT, -5, -1.4, 'darkStone'),
    makeBox(-4.5, -4, 0, HOLD_HEIGHT, 1.4, 5, 'darkStone'),
    makeBox(2.5, 4.2, 0, 1.7, -0.8, 1.2, 'crate'),
    makeBox(7.6, 9.4, 0, 1.3, -3.8, -1.8, 'crate'),
  ];
}

function makeBow() {
  return [
    ...BOW_STEPS.flatMap(([from, to, half], step) => [
      makeBox(from, to, 0, HOLD_HEIGHT, -half, half, 'rust'),
      makeBox(from, to, HOLD_HEIGHT, DECK_TOP, -half, half, 'wood'),
      // A amurada sobe até o bico da proa
      makeBox(from, to, DECK_TOP, RAIL_TOP + step * SHEER, half - RAIL, half, 'rust'),
      makeBox(from, to, DECK_TOP, RAIL_TOP + step * SHEER, -half, -half + RAIL, 'rust'),
    ]),
    // Roda de proa
    makeBox(20.5, 21.4, 0, RAIL_TOP + BOW_STEPS.length * SHEER, -0.5, 0.5, 'rust'),
    // Gelo rachado que o casco empurrou
    makeBox(21.4, 23.2, 0, 1.1, -2.6, -0.4, 'ice'),
    makeBox(20.6, 22.2, 0, 0.7, 1.6, 3.4, 'ice'),
    makeBox(14, 16.4, 0, 1.3, 4.9, 6.3, 'ice'),
    makeBox(11, 13, 0, 0.9, -6.6, -5.2, 'ice'),
  ];
}

// Amurada dos dois bordos, aberta onde cada prancha chega.
function makeRails() {
  const rail = (end) => makeWallWithOpenings({ axis: 'x', from: STERN_X, to: BOW_X,
    across: [end * HALF_BEAM, end * (HALF_BEAM - RAIL)].sort((a, b) => a - b),
    yMin: DECK_TOP, yMax: RAIL_TOP, mat: 'rust',
    openings: GANGWAYS.filter(([, , side]) => side === end)
      .map(([from, to]) => ({ from: from - 0.15, to: to + 0.15, bottom: DECK_TOP, top: RAIL_TOP })) });
  return [...rail(-1), ...rail(1), makeBox(STERN_X, STERN_X + RAIL, DECK_TOP, RAIL_TOP, -HALF_BEAM + RAIL, HALF_BEAM - RAIL, 'rust')];
}

export function makeShipHull() {
  const ramps = GANGWAYS.map(([minX, maxX, side]) => (side > 0
    ? makeRamp(minX, maxX, 0, DECK_TOP, HALF_BEAM, HALF_BEAM + 7.5, '-z', 'wood')
    : makeRamp(minX, maxX, 0, DECK_TOP, -HALF_BEAM - 7.5, -HALF_BEAM, '+z', 'wood')));
  const deck = makeBox(STERN_X, BOW_X, HOLD_HEIGHT, DECK_TOP, -HALF_BEAM, HALF_BEAM, 'wood');
  return { obstacles: [...makeHold(), deck, ...makeBow(), ...makeRails()], ramps };
}
