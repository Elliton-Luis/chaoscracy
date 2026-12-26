// Passarelas da Fundição: piso, caixotes de cobertura e pernas.
import { makeBox } from './map_blocks.js';
import { CATWALKS, CENTRAL_HIGH_PART, CLIMBS, DECK_SLAB, GALLERIES, HIGH_FLOOR, OLD_DECKS, PLATEAU_RAMPS,
  PLATEAU_TOP, RAIL_BLOCKERS } from './foundry_layout.js';
import { fitsInFoundry } from './foundry_placement.js';
import { makeRails, makeRampParapet, RAIL_WIDTH } from './foundry_rails.js';

const COVER_SPACING = 9;
const COVER = { along: 1.3, across: 0.5, height: 1.4 };
const COVER_CLEARANCE = 1.8;
const LEG = 0.45;
const LEG_SPACING = 11;

const lengthAxis = (deck) => (deck.maxX - deck.minX >= deck.maxZ - deck.minZ ? 'X' : 'Z');

// Posições a cada `spacing`, no máximo, ao longo de um trecho.
function spread(from, to, spacing) {
  const count = Math.max(1, Math.ceil((to - from) / spacing));
  return Array.from({ length: count + 1 }, (_, i) => from + (to - from) * i / count);
}

// Caixote encostado no guarda-corpo, de um lado e do outro em sequência: o meio fica livre.
function makeCover(deck, along, index) {
  const axis = lengthAxis(deck);
  const across = axis === 'X' ? 'Z' : 'X';
  const edge = index % 2 === 0 ? deck[`min${across}`] + RAIL_WIDTH : deck[`max${across}`] - RAIL_WIDTH - COVER.across;
  const [a, b] = [along - COVER.along / 2, along + COVER.along / 2];
  const top = HIGH_FLOOR + COVER.height;
  return axis === 'X'
    ? makeBox(a, b, HIGH_FLOOR, top, edge, edge + COVER.across, 'crate')
    : makeBox(edge, edge + COVER.across, HIGH_FLOOR, top, a, b, 'crate');
}

const isNear = (box, area, reach) => box.x + box.w / 2 > area.minX - reach && box.x - box.w / 2 < area.maxX + reach &&
  box.z + box.d / 2 > area.minZ - reach && box.z - box.d / 2 < area.maxZ + reach;

function makeCovers(rails) {
  const decks = [...CATWALKS, OLD_DECKS[0]];
  const mouths = [...CLIMBS, ...PLATEAU_RAMPS];
  return decks.flatMap((deck) => {
    const axis = lengthAxis(deck);
    const stops = spread(deck[`min${axis}`] + 3, deck[`max${axis}`] - 3, COVER_SPACING);
    return stops.map((along, i) => makeCover(deck, along, i)).filter((box) =>
      !mouths.some((ramp) => isNear(box, ramp, COVER_CLEARANCE)) &&
      !RAIL_BLOCKERS.some((taken) => isNear(box, taken, 0.3)) &&
      !decks.some((other) => other !== deck && isNear(box, other, 0.5)) &&
      !rails.some((rail) => isNear(box, { minX: rail.x - rail.w / 2, maxX: rail.x + rail.w / 2,
        minZ: rail.z - rail.d / 2, maxZ: rail.z + rail.d / 2 }, -0.02)));
  });
}

// Caixotes na metade sul do platô.
const makePlateauCovers = () => [-4.9, 4.9].map((x) =>
  makeBox(x - 0.7, x + 0.7, PLATEAU_TOP, PLATEAU_TOP + COVER.height, -6.4, -5.2, 'crate'));

function makeLegs(map) {
  return CATWALKS.flatMap((deck) => {
    const axis = lengthAxis(deck);
    const across = axis === 'X' ? 'Z' : 'X';
    const sides = [deck[`min${across}`], deck[`max${across}`] - LEG];
    return spread(deck[`min${axis}`] + 0.4, deck[`max${axis}`] - 0.4 - LEG, LEG_SPACING).flatMap((along) =>
      sides.map((side) => (axis === 'X'
        ? makeBox(along, along + LEG, 0, HIGH_FLOOR - DECK_SLAB, side, side + LEG, 'darkStone')
        : makeBox(side, side + LEG, 0, HIGH_FLOOR - DECK_SLAB, along, along + LEG, 'darkStone'))))
      .filter((leg) => fitsInFoundry(leg, map));
  });
}

export function makeCatwalks(map) {
  const slabs = [...CATWALKS, ...GALLERIES].map((deck) => makeBox(
    deck.minX, deck.maxX, HIGH_FLOOR - DECK_SLAB, HIGH_FLOOR, deck.minZ, deck.maxZ, 'rust'));
  const rails = makeRails();
  const plateau = [...[...PLATEAU_RAMPS, CENTRAL_HIGH_PART].flatMap(makeRampParapet), ...makePlateauCovers()];
  return [...slabs, ...rails, ...plateau, ...makeCovers(rails), ...makeLegs(map)];
}
