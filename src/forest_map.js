// Peças novas do Acampamento Floresta: torre de vigia central, pontes para as guaritas e paliçadas altas.
import { makeBox, makeRamp } from './map_blocks.js';
import { makeLookoutTower, TOWER_LEVEL } from './lookout_tower.js';

const DECK = TOWER_LEVEL;
const GUARD_FLOOR = 3.2;
const UNDER = DECK - 0.3;
const RAIL = DECK + 1;

const deck = (x0, x1, z0, z1) => makeBox(x0, x1, UNDER, DECK, z0, z1, 'wood');
const rail = (x0, x1, z0, z1) => makeBox(x0, x1, DECK, RAIL, z0, z1, 'wood');
const post = (x, z) => makeBox(x, x + 0.4, 0, UNDER, z, z + 0.4, 'wood');

const slope = (x0, x1, yLow, z0, z1, dir) => makeRamp(x0, x1, yLow, yLow + 1.3, z0, z1, dir, 'wood');
// Do caminho elevado: o mirante fica 1,4 m acima da ponte.
const LOOKOUT_RAMP = makeRamp(16, 18.8, DECK, 5.9, -25.2, -22.8, '-x', 'wood');
const BRIDGE_RAMPS = [
  LOOKOUT_RAMP,
  slope(-21.6, -19.6, GUARD_FLOOR, -25.2, -22.8, '+x'),
  slope(2.4, 4, GUARD_FLOOR, 23.8, 26.2, '+x'),
];

// Porta leste da torre até o mirante do caminho elevado.
function makeEastBridge() {
  return [
    deck(6, 18.8, 1.3, 3.7), deck(18.8, 21.2, -25.2, 3.7),
    rail(8, 17, 1.3, 1.5), rail(8, 21.2, 3.5, 3.7),
    rail(18.8, 19, -19, -7), rail(21, 21.2, -20, 3.5),
    post(13, 1.3), post(13, 3.3), post(18.8, 3.3), post(20.8, -10), post(18.8, -18),
  ];
}

// Porta oeste até a guarita do noroeste.
function makeWestBridge() {
  return [
    deck(-17.2, -6, 1.3, 3.7), deck(-19.6, -17.2, -25.2, 3.7),
    rail(-16, -8, 1.3, 1.5), rail(-19.6, -8, 3.5, 3.7),
    rail(-17.4, -17.2, -20, 1.3), rail(-19.6, -19.4, -22, 3.5), rail(-19.6, -17.2, -25.2, -25),
    post(-14, 1.3), post(-14, 3.3), post(-19.6, 3.3), post(-19.6, -10), post(-17.6, -18),
  ];
}

// Porta sul até a guarita do sul, pelo lado leste dela.
function makeSouthBridge() {
  return [
    deck(-1.2, 1.2, 6, 13.2), deck(1.2, 4, 10.8, 13.2), deck(4, 6.4, 10.8, 26.2),
    rail(-1.2, -1, 8, 13), rail(-1, 4, 13, 13.2), rail(4, 4.2, 14, 23.6),
    rail(6.2, 6.4, 10.8, 26.2), rail(4, 6.2, 26, 26.2),
    post(-1.2, 7), post(0.8, 7), post(4, 17), post(6, 17), post(6, 25),
  ];
}

// [x, z, eixo, com janela]
const PALISADES = [
  [-12, 30, 'z', true], [24, 24, 'z', false], [-2, 32, 'x', true], [-36, 14, 'x', false],
  [36, -6, 'x', true], [-22, -32, 'z', false], [24, 32, 'z', true], [-26, 36, 'z', false],
  [32, -18, 'x', true], [-18, 24, 'z', false], [14, -36, 'z', true], [4, -16, 'z', false],
  [6, 32, 'x', true], [38, 6, 'x', false],
];

function makePalisade([x, z, axis, hasWindow]) {
  const along = axis === 'x' ? x : z;
  const across = axis === 'x' ? z : x;
  const piece = (from, to, bottom, top) => (axis === 'x'
    ? makeBox(from, to, bottom, top, across - 0.35, across + 0.35, 'wood')
    : makeBox(across - 0.35, across + 0.35, bottom, top, from, to, 'wood'));
  if (!hasWindow) return [piece(along - 3, along + 3, 0, 3.6)];
  return [
    piece(along - 3, along - 1, 0, 3.6), piece(along + 1, along + 3, 0, 3.6),
    piece(along - 1, along + 1, 0, 1.1), piece(along - 1, along + 1, 2.15, 3.6),
  ];
}

export function addForestPieces(map) {
  const tower = makeLookoutTower({
    x: 0, z: 0, levels: 3,
    doors: [['south', 'east', 'west'], ['south', 'east', 'west']],
    wallMat: 'wood', floorMat: 'wood', rampMat: 'wood', roofMat: 'rust',
  });
  // As pontes entram nas guaritas pelo lado leste, que perde o parapeito.
  const isBlockingParapet = (o) => o.w === 0.3 && o.h === 1.1
    && [[-21.8, -24], [2.2, 25]].some(([x, z]) => Math.abs(o.x - x) < 0.1 && Math.abs(o.z - z) < 0.1);
  map.obstacles = map.obstacles.filter((o) => !isBlockingParapet(o));
  map.obstacles.push(...tower.obstacles, ...makeSouthBridge(), ...makeEastBridge(), ...makeWestBridge(),
    ...PALISADES.flatMap(makePalisade));
  map.ramps.push(...tower.ramps, ...BRIDGE_RAMPS);
  map.wallHeight = 9.5;
  map.coupSites = [{ x: -29.5, y: 0, z: -34.5 }, { x: 20.5, y: 0, z: 38.5 }];
  map.summary = `${map.size}×${map.size} · Torre de vigia, pontes, paliçadas altas e chalés`;
}
