// Guindastes de pórtico do porto e a cabine que se alcança pelas rampas.
import { makeBox } from './map_blocks.js';
import { FLIGHT_RISE, makeZigzagTower } from './zigzag_tower.js';

const LEG = 1;
const BEAM_BOTTOM = 19;
const BEAM_TOP = 20.2;
const CABIN_FLIGHTS = 4;
const CABIN_ROOF = CABIN_FLIGHTS * FLIGHT_RISE + 2.6;

// Quatro pernas, duas vigas ao longo de x, o carro e um contêiner pendurado.
export function makeGantryCrane({ minX, maxX, minZ, maxZ, loadX }) {
  const legs = [minX, maxX - LEG].flatMap((x) => [minZ, maxZ - LEG].map((z) =>
    makeBox(x, x + LEG, 0, BEAM_BOTTOM, z, z + LEG, 'rust')));
  const beams = [minZ, maxZ - LEG].map((z) => makeBox(minX, maxX, BEAM_BOTTOM, BEAM_TOP, z, z + LEG, 'rust'));
  const middle = (minZ + maxZ) / 2;
  return [
    ...legs,
    ...beams,
    makeBox(loadX - 1.5, loadX + 1.5, BEAM_TOP, BEAM_TOP + 1.2, minZ, maxZ, 'concrete'),
    makeBox(loadX - 0.15, loadX + 0.15, 13.4, BEAM_TOP, middle - 0.15, middle + 0.15, 'concrete'),
    makeBox(loadX - 1.7, loadX + 1.7, 10, 13.4, middle - 1.7, middle + 1.7, 'crate'),
  ];
}

// Cabine no topo da torre de rampas, com o teto sobre o deque.
export function makeCraneCabin({ x, z }) {
  const tower = makeZigzagTower({ x, z, flights: CABIN_FLIGHTS, mat: 'rust', railMat: 'crate', postMat: 'concrete' });
  const top = CABIN_FLIGHTS * FLIGHT_RISE;
  tower.obstacles.push(
    makeBox(x - 2.5, x - 2.2, top + 2, CABIN_ROOF, z - 3.5, z + 5.7, 'concrete'),
    makeBox(x - 2.5, x - 0.1, CABIN_ROOF, CABIN_ROOF + 0.3, z - 3.5, z + 5.7, 'rust'),
  );
  return tower;
}
