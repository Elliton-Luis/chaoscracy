// Superestrutura do quebra-gelo: casaria, ponte de comando, chaminé e mastro.
import { makeWallWithOpenings } from './castle_geometry.js';
import { makeBox, makeRamp } from './map_blocks.js';
import { DECK_TOP } from './ice_ship_hull.js';

const ROOF_TOP = 5.9;
const BRIDGE_TOP = 8.6;
const BRIDGE_ROOF = 11;
const SLAB = 0.3;
const WALL = 0.35;

function makeDeckHouse() {
  const top = ROOF_TOP - SLAB;
  const gap = (from, to, bottom = DECK_TOP, height = top) => ({ from, to, bottom, top: height });
  const window = (from, to) => gap(from, to, DECK_TOP + 1.1, DECK_TOP + 1.9);
  const wall = (axis, from, to, across, openings) => makeWallWithOpenings(
    { axis, from, to, across, yMin: DECK_TOP, yMax: top, openings, mat: 'snow' });
  return [
    ...wall('x', -19, -10, [3.5 - WALL, 3.5], [window(-17.5, -16), gap(-14.5, -12.5)]),
    ...wall('x', -19, -10, [-3.5, -3.5 + WALL], [gap(-16.5, -14.5), window(-12.8, -11.3)]),
    ...wall('z', -3.5 + WALL, 3.5 - WALL, [-19, -19 + WALL], [window(-1, 1)]),
    ...wall('z', -3.5 + WALL, 3.5 - WALL, [-10 - WALL, -10], [gap(-1.6, 0.4)]),
    makeBox(-19, -10, top, ROOF_TOP, -3.5, 3.5, 'darkStone'),
    // Parapeito da cobertura, aberto onde a rampa chega
    makeBox(-15.4, -10, ROOF_TOP, ROOF_TOP + 1, 3.2, 3.5, 'snow'),
    makeBox(-10.3, -10, ROOF_TOP, ROOF_TOP + 1, -0.6, 0.8, 'snow'),
  ];
}

// Ponte de comando, mais larga que a casaria, com a faixa de janelas nos quatro lados.
function makeBridge() {
  const top = BRIDGE_ROOF;
  const band = (from, to) => ({ from, to, bottom: BRIDGE_TOP + 1, top: BRIDGE_TOP + 1.8 });
  const wall = (axis, from, to, across, openings) => makeWallWithOpenings(
    { axis, from, to, across, yMin: BRIDGE_TOP, yMax: top, openings, mat: 'snow' });
  const support = (minZ, maxZ) => makeBox(-19, -18.4, ROOF_TOP, BRIDGE_TOP - SLAB, minZ, maxZ, 'darkStone');
  return [
    support(-3.4, -2.6), support(2.6, 3.4),
    makeBox(-16.6, -16, ROOF_TOP, BRIDGE_TOP - SLAB, 2.6, 3.4, 'darkStone'),
    makeBox(-19, -15.5, BRIDGE_TOP - SLAB, BRIDGE_TOP, -5, 5, 'wood'),
    ...wall('x', -19, -15.5, [5 - WALL, 5], [band(-18.4, -16.1)]),
    ...wall('x', -19, -15.5, [-5, -5 + WALL], [band(-18.4, -16.1)]),
    ...wall('z', -5 + WALL, 5 - WALL, [-19, -19 + WALL], [band(-4, -0.6), band(0.6, 4)]),
    ...wall('z', -5 + WALL, 5 - WALL, [-15.5 - WALL, -15.5],
      [{ from: -3.6, to: -1.05, bottom: BRIDGE_TOP, top: BRIDGE_TOP + 2.1 }, band(0, 4)]),
    makeBox(-19.4, -15.1, top, top + 0.4, -5.4, 5.4, 'darkStone'),
  ];
}

function makeFunnelAndMast() {
  const mastX = 6;
  const yard = (y, half) => makeBox(mastX - 0.12, mastX + 0.12, y, y + 0.24, 0.3, half, 'wood');
  const mirrored = (box) => ({ ...box, z: -box.z });
  return [
    // Chaminé vermelha com faixa e boca escura
    makeBox(-18.4, -16.2, 11.4, 13.6, -1.3, 1.3, 'rust'),
    makeBox(-18.5, -16.1, 13.6, 14.3, -1.4, 1.4, 'snow'),
    makeBox(-18.4, -16.2, 14.3, 15.3, -1.3, 1.3, 'darkStone'),
    // Mastro de proa com vergas e cesto de vigia
    makeBox(mastX - 0.3, mastX + 0.3, DECK_TOP, 12, -0.3, 0.3, 'wood'),
    makeBox(mastX - 0.9, mastX + 0.9, 12, 12.8, -0.9, 0.9, 'darkStone'),
    makeBox(mastX - 0.18, mastX + 0.18, 12.8, 17, -0.18, 0.18, 'wood'),
    ...[yard(9.5, 3.6), yard(15, 2.2)].flatMap((box) => [box, mirrored(box)]),
    makeBox(mastX + 0.18, mastX + 1.9, 16.1, 16.9, -0.05, 0.05, 'rust'),
    // Guincho e escotilha do convés
    makeBox(11.2, 13, DECK_TOP, DECK_TOP + 1.2, -1.4, 1.4, 'darkStone'),
    makeBox(-1.6, 1.6, DECK_TOP, DECK_TOP + 1.7, -3.4, -1, 'crate'),
  ];
}

export function makeShipTower() {
  const ramps = [
    makeRamp(-10, -3.6, DECK_TOP, ROOF_TOP, 0.9, 3.1, '-x', 'wood'),
    makeRamp(-15.5, -11.2, ROOF_TOP, BRIDGE_TOP, -3.4, -1.2, '-x', 'wood'),
  ];
  return { obstacles: [...makeDeckHouse(), ...makeBridge(), ...makeFunnelAndMast()], ramps };
}
