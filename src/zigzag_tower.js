// Torre de rampas em zigue-zague: duas faixas ao longo de z, com um patamar em cada ponta.
import { makeBox, makeRamp } from './map_blocks.js';

export const FLIGHT_RISE = 4;
const RUN = 7;
const LANE = 2.4;
const HALF_GAP = 0.1;
const LANDING = 2.2;
const SLAB = 0.3;
const RAIL = 1.1;
const POST = 0.5;
const EDGE = HALF_GAP + LANE;
const END = RUN / 2 + LANDING;

// Patamar das duas faixas na ponta `side` (+1 ou -1), com parapeito na borda de fora.
function makeLanding(x, z, level, side, mat, railMat) {
  const [near, far] = [z + side * RUN / 2, z + side * END].sort((a, b) => a - b);
  const rail = z + side * (END - 0.15);
  return [
    makeBox(x - EDGE, x + EDGE, level - SLAB, level, near, far, mat),
    makeBox(x - EDGE, x + EDGE, level, level + RAIL, rail - 0.15, rail + 0.15, railMat),
  ];
}

function makeFlight(x, z, floor, mat) {
  const goesForward = floor % 2 === 0;
  const [from, to] = goesForward ? [x - EDGE, x - HALF_GAP] : [x + HALF_GAP, x + EDGE];
  return makeRamp(from, to, floor * FLIGHT_RISE, (floor + 1) * FLIGHT_RISE,
    z - RUN / 2, z + RUN / 2, goesForward ? '+z' : '-z', mat);
}

// O número de lances é par: o último chega à ponta -z, e o deque do topo cobre a faixa oeste.
export function makeZigzagTower({ x, z, flights, mat, railMat, postMat }) {
  const top = flights * FLIGHT_RISE;
  const obstacles = [];
  const ramps = [];
  for (let floor = 0; floor < flights; floor++) {
    ramps.push(makeFlight(x, z, floor, mat));
    const side = floor % 2 === 0 ? 1 : -1;
    obstacles.push(...makeLanding(x, z, (floor + 1) * FLIGHT_RISE, side, mat, railMat));
  }
  obstacles.push(
    makeBox(x - EDGE, x - HALF_GAP, top - SLAB, top, z - RUN / 2, z + END, mat),
    makeBox(x - EDGE, x - EDGE + 0.3, top, top + RAIL, z - RUN / 2, z + END, railMat),
  );
  const reach = EDGE + 0.1 + POST / 2;
  for (const dx of [-reach, reach]) {
    for (const dz of [-END + POST / 2, END - POST / 2]) {
      obstacles.push(makeBox(x + dx - POST / 2, x + dx + POST / 2, 0, top, z + dz - POST / 2, z + dz + POST / 2, postMat));
    }
  }
  return { obstacles, ramps };
}
