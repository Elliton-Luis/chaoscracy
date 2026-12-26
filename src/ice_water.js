// Buracos no gelo do Lago Congelado: fosso com água e uma rampa de tábuas para sair.
import { makeBox, makeRamp } from './map_blocks.js';

const HALF_WIDTH = 4;
const HALF_DEPTH = 3.5;
const FLOOR_Y = -2.2;
const SURFACE_Y = -0.5;
// O topo da parede fica logo abaixo do gelo, para a pessoa não tropeçar nele.
const WALL_TOP = -0.05;
// Folga para a parede do fosso não encostar na rampa.
const PIT_GAP = 0.09;
const PIT_WALL = 0.6;
const RAMP_LENGTH = 4.6;
const RAMP_WIDTH = 2.4;
const HOLE_CENTERS = [[-17, -35], [17, -35], [-15, 35], [17, 35]];

function makeIceHole(x, z) {
  const zone = { minX: x - HALF_WIDTH, maxX: x + HALF_WIDTH, minZ: z - HALF_DEPTH, maxZ: z + HALF_DEPTH };
  const [inX, outX] = [HALF_WIDTH + PIT_GAP, HALF_WIDTH + PIT_GAP + PIT_WALL];
  const [inZ, outZ] = [HALF_DEPTH + PIT_GAP, HALF_DEPTH + PIT_GAP + PIT_WALL];
  const wall = (minX, maxX, minZ, maxZ) => makeBox(minX, maxX, FLOOR_Y, WALL_TOP, minZ, maxZ, 'darkStone');
  const obstacles = [
    makeBox(x - outX, x + outX, FLOOR_Y - 0.5, FLOOR_Y, z - outZ, z + outZ, 'darkStone'),
    wall(x - outX, x + outX, z - outZ, z - inZ),
    wall(x - outX, x + outX, z + inZ, z + outZ),
    wall(x - outX, x - inX, z - inZ, z + inZ),
    wall(x + inX, x + outX, z - inZ, z + inZ),
  ];
  // A rampa sobe para o lado de fora do mapa.
  const side = Math.sign(x);
  const rampX = side < 0 ? [zone.minX, zone.minX + RAMP_LENGTH] : [zone.maxX - RAMP_LENGTH, zone.maxX];
  const ramp = makeRamp(...rampX, FLOOR_Y, 0, zone.maxZ - RAMP_WIDTH, zone.maxZ, side < 0 ? '-x' : '+x', 'wood');
  return { obstacles, ramps: [ramp], groundHoles: [zone], waterZones: [{ ...zone, surfaceY: SURFACE_Y, floorY: FLOOR_Y }] };
}

export const makeIceHoles = () => HOLE_CENTERS.map(([x, z]) => makeIceHole(x, z));
