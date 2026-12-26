// Guarda-corpos do andar alto e parapeitos das rampas do platô.
import { makeBox } from './map_blocks.js';
import { CATWALKS, CENTRAL_CLIMB, CLIMBS, GALLERIES, HIGH_FLOOR, OLD_DECKS, PLATEAU_RAMPS, RAIL_BLOCKERS }
  from './foundry_layout.js';

const RAIL_HEIGHT = 1.05;
export const RAIL_WIDTH = 0.15;
const RAIL_GAP = 0.15;
const MIN_RAIL = 0.4;
const PARAPET_GAP = 0.1;
const PARAPET_STEPS = 4;

const cutSpans = (spans, from, to) => spans.flatMap(([a, b]) => (to <= a || from >= b
  ? [[a, b]] : [[a, Math.min(b, from)], [Math.max(a, to), b]].filter(([x, y]) => y - x >= MIN_RAIL)));

// Uma borda do piso, menos os trechos em que outro piso ou uma rampa encosta nela.
function makeEdgeRail(deck, side, openings) {
  const axis = side.endsWith('Z') ? 'X' : 'Z';
  const across = axis === 'X' ? 'Z' : 'X';
  const inward = side.startsWith('min') ? RAIL_WIDTH : -RAIL_WIDTH;
  const [low, high] = [deck[side], deck[side] + inward].sort((a, b) => a - b);
  let spans = [[deck[`min${axis}`], deck[`max${axis}`]]];
  for (const other of openings) {
    if (other === deck || other[`max${across}`] < low - 0.01 || other[`min${across}`] > high + 0.01) continue;
    spans = cutSpans(spans, other[`min${axis}`] - RAIL_GAP, other[`max${axis}`] + RAIL_GAP);
  }
  return spans.map(([a, b]) => (axis === 'X'
    ? makeBox(a, b, HIGH_FLOOR, HIGH_FLOOR + RAIL_HEIGHT, low, high, 'rust')
    : makeBox(low, high, HIGH_FLOOR, HIGH_FLOOR + RAIL_HEIGHT, a, b, 'rust')));
}

// Ordem dos lados: os das pontas de x param antes dos cantos, para dois trechos não se cruzarem.
export function makeRails() {
  const decks = [...CATWALKS, ...GALLERIES, ...OLD_DECKS];
  const openings = [...decks, ...CLIMBS, CENTRAL_CLIMB, ...PLATEAU_RAMPS, ...RAIL_BLOCKERS];
  return decks.flatMap((deck) => {
    const inner = { ...deck, minZ: deck.minZ + RAIL_WIDTH, maxZ: deck.maxZ - RAIL_WIDTH };
    return [
      ...['minZ', 'maxZ'].flatMap((side) => makeEdgeRail(deck, side, openings)),
      ...['minX', 'maxX'].flatMap((side) => makeEdgeRail(inner, side, openings.filter((o) => o !== deck))),
    ];
  });
}

// Parapeito em degraus dos dois lados de uma rampa do platô, que cobre quem sobe.
export function makeRampParapet(ramp) {
  const axis = ramp.dir.endsWith('x') ? 'X' : 'Z';
  const across = axis === 'X' ? 'Z' : 'X';
  const step = (ramp[`max${axis}`] - ramp[`min${axis}`]) / PARAPET_STEPS;
  const rise = (ramp.yHigh - ramp.yLow) / PARAPET_STEPS;
  const sides = [ramp[`min${across}`] - PARAPET_GAP - RAIL_WIDTH, ramp[`max${across}`] + PARAPET_GAP];
  return Array.from({ length: PARAPET_STEPS }, (_, i) => {
    const from = ramp[`min${axis}`] + i * step;
    const base = ramp.yLow + rise * (ramp.dir.startsWith('+') ? i : PARAPET_STEPS - 1 - i);
    const top = base + rise + RAIL_HEIGHT;
    return sides.map((side) => (axis === 'X'
      ? makeBox(from, from + step, base, top, side, side + RAIL_WIDTH, 'darkStone')
      : makeBox(side, side + RAIL_WIDTH, base, top, from, from + step, 'darkStone')));
  }).flat();
}
