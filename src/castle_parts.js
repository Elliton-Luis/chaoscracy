// Fosso, muralha e torres de canto do castelo. Cada função descreve um lado; as outras três são giros.
import { makeBox, makeRamp, makeWallWithOpenings, mergeStructures, repeatOnFourSides } from './castle_geometry.js';

const MOAT = { INNER: 28.5, OUTER: 33.5, BRIDGE_HALF: 2.5, SURFACE_Y: -0.7, FLOOR_Y: -2.8 };
export const RAMPART = { INNER: 23.4, OUTER: 26, HEIGHT: 7 };
const TOWER = { INNER: 21.4, OUTER: 27.4, DECK_Y: 13 };
const GATE_HALF = 2.5;
const RETAINING = 0.5;
// Folga sob o piso, para a parede do fosso não brigar com o plano do chão.
const FLOOR_GAP = 0.05;

function makeMoatQuarterWalls() {
  const { INNER, OUTER, BRIDGE_HALF, FLOOR_Y } = MOAT;
  const wall = (minX, maxX, minZ, maxZ) => makeBox(minX, maxX, FLOOR_Y, -FLOOR_GAP, minZ, maxZ, 'darkStone');
  return [
    makeBox(BRIDGE_HALF, OUTER, FLOOR_Y - 0.6, FLOOR_Y, -OUTER, -INNER, 'darkStone'),
    makeBox(INNER, OUTER, FLOOR_Y - 0.6, FLOOR_Y, -INNER, -BRIDGE_HALF, 'darkStone'),
    wall(BRIDGE_HALF, OUTER + RETAINING, -OUTER - RETAINING, -OUTER),
    wall(OUTER, OUTER + RETAINING, -OUTER, -BRIDGE_HALF),
    wall(BRIDGE_HALF, INNER, -INNER, -INNER + RETAINING),
    wall(INNER - RETAINING, INNER, -INNER + RETAINING, -BRIDGE_HALF),
    wall(BRIDGE_HALF - RETAINING, BRIDGE_HALF, -OUTER, -INNER),
    wall(INNER, OUTER, -BRIDGE_HALF, -BRIDGE_HALF + RETAINING),
    // Guardas na metade de dentro das pontes: a metade de fora é a saída das rampas.
    makeBox(BRIDGE_HALF - 0.35, BRIDGE_HALF, 0, 1.1, -30.8, -28.7, 'brick'),
    makeBox(28.7, 30.8, 0, 1.1, -BRIDGE_HALF, -BRIDGE_HALF + 0.35, 'brick'),
  ];
}

// O quarto nordeste do fosso, em L, com uma rampa de saída em cada ponta.
export function makeMoat() {
  const { INNER, OUTER, BRIDGE_HALF, SURFACE_Y, FLOOR_Y } = MOAT;
  const holes = [
    { minX: BRIDGE_HALF, maxX: OUTER, minZ: -OUTER, maxZ: -INNER },
    { minX: INNER, maxX: OUTER, minZ: -INNER, maxZ: -BRIDGE_HALF },
  ];
  return repeatOnFourSides({
    obstacles: makeMoatQuarterWalls(),
    ramps: [
      makeRamp(BRIDGE_HALF, 9.5, FLOOR_Y, 0, -OUTER + 0.1, -OUTER + 2.5, '-x', 'brick'),
      makeRamp(OUTER - 2.5, OUTER - 0.1, FLOOR_Y, 0, -9.5, -BRIDGE_HALF, '+z', 'brick'),
    ],
    groundHoles: holes,
    waterZones: holes.map((hole) => ({ ...hole, surfaceY: SURFACE_Y, floorY: FLOOR_Y })),
  });
}

function makeBattlements() {
  const { OUTER, HEIGHT } = RAMPART;
  const merlons = [];
  for (let x = -20.6; x < 20; x += 2.5) {
    merlons.push(makeBox(x, x + 1.3, HEIGHT, HEIGHT + 1.25, -OUTER, -OUTER + 0.5, 'darkStone'));
  }
  return merlons;
}

// Lado norte: muralha com portão, contrafortes e as subidas ao caminho de ronda e a uma torre.
function makeRampartSide() {
  const { INNER, OUTER, HEIGHT } = RAMPART;
  const obstacles = [
    ...makeWallWithOpenings({ axis: 'x', from: -TOWER.INNER, to: TOWER.INNER, across: [-OUTER, -INNER],
      yMin: 0, yMax: HEIGHT, openings: [{ from: -GATE_HALF, to: GATE_HALF, bottom: 0, top: 4.6 }], mat: 'brick' }),
    ...makeBattlements(),
    ...[-16.5, -8.5, 7.3, 15.3].map((x) => makeBox(x, x + 1.2, 0, 4.4, -OUTER - 1.2, -OUTER, 'darkStone')),
    makeBox(-3.6, -GATE_HALF, 0, 5.2, -OUTER - 0.8, -OUTER, 'darkStone'),
    makeBox(GATE_HALF, 3.6, 0, 5.2, -OUTER - 0.8, -OUTER, 'darkStone'),
    makeBox(-3.6, 3.6, 5.2, 6.4, -OUTER - 0.5, -OUTER, 'wood'),
    // Patamares das duas rampas, ao lado do caminho de ronda.
    makeBox(-10.4, -7.9, HEIGHT - 0.4, HEIGHT, -INNER, -21.1, 'wood'),
    makeBox(7.6, 10, HEIGHT - 0.4, HEIGHT, -INNER, -20.9, 'wood'),
  ];
  const ramps = [
    makeRamp(-TOWER.INNER, -10.4, HEIGHT, TOWER.DECK_Y, -INNER + 0.1, -21.1, '-x', 'wood'),
    makeRamp(10, 19.3, 0, HEIGHT, -INNER + 0.1, -20.9, '-x', 'brick'),
  ];
  return { obstacles, ramps };
}

// Sala no nível da ronda: porta para as duas muralhas vizinhas e seteiras para fora.
function makeTowerRoom() {
  const { INNER, OUTER, DECK_Y } = TOWER;
  const base = RAMPART.HEIGHT;
  const wall = (axis, from, to, across, openings) => makeWallWithOpenings({
    axis, from, to, across, yMin: base, yMax: DECK_Y - 0.4, openings, mat: 'brick' });
  const slit = { from: -25, to: -23.8, bottom: base + 1.1, top: base + 2.3 };
  const door = { from: -25.6, to: -23.6, bottom: base, top: base + 2.8 };
  return [
    ...wall('x', -OUTER, -INNER, [-OUTER, -OUTER + 0.6], [slit]),
    ...wall('z', -OUTER + 0.6, -INNER, [-OUTER, -OUTER + 0.6], [slit]),
    ...wall('z', -OUTER + 0.6, -INNER, [-INNER - 0.6, -INNER], [door]),
    ...wall('x', -OUTER + 0.6, -INNER - 0.6, [-INNER - 0.6, -INNER], [door]),
  ];
}

// Mirante coberto no alto: parapeito aberto no canto em que a rampa chega.
function makeTowerLookout() {
  const { INNER, OUTER, DECK_Y } = TOWER;
  const sill = DECK_Y + 1.1;
  const roof = DECK_Y + 2.6;
  const post = (x, z) => makeBox(x, x + 0.6, sill, roof, z, z + 0.6, 'darkStone');
  return [
    makeBox(-OUTER, -INNER, DECK_Y - 0.4, DECK_Y, -OUTER, -INNER, 'wood'),
    makeBox(-OUTER, -INNER, DECK_Y, sill, -OUTER, -OUTER + 0.4, 'darkStone'),
    makeBox(-OUTER, -OUTER + 0.4, DECK_Y, sill, -OUTER + 0.4, -INNER, 'darkStone'),
    makeBox(-INNER - 0.4, -INNER, DECK_Y, sill, -OUTER + 0.4, -23.8, 'darkStone'),
    makeBox(-OUTER + 0.4, -22.4, DECK_Y, sill, -INNER - 0.4, -INNER, 'darkStone'),
    post(-OUTER, -OUTER), post(-INNER - 0.6, -OUTER), post(-OUTER, -INNER - 0.6),
    makeBox(-OUTER, -INNER, roof, roof + 0.5, -OUTER, -INNER, 'brick'),
    makeBox(-25.6, -23.2, roof + 0.5, roof + 1.9, -25.6, -23.2, 'rust'),
    makeBox(-25, -23.8, roof + 1.9, roof + 3.2, -25, -23.8, 'rust'),
  ];
}

export function makeRampartsAndTowers() {
  const tower = {
    obstacles: [
      makeBox(-TOWER.OUTER, -TOWER.INNER, 0, RAMPART.HEIGHT, -TOWER.OUTER, -TOWER.INNER, 'brick'),
      ...makeTowerRoom(),
      ...makeTowerLookout(),
    ],
  };
  return repeatOnFourSides(mergeStructures(makeRampartSide(), tower));
}
