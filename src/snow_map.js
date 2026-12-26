// Peças novas da Base na Neve: forte murado, torre de radar, hangar e trincheiras.
import { makeBlock, makeBox } from './map_blocks.js';
import { makeZigzagTower } from './zigzag_tower.js';
import { makeFortWalls, makeHangar } from './snow_fort_walls.js';

const RADAR = { x: -9, z: 0.5 };
const TRENCH_HEIGHT = 2.2;
const TRENCH_LENGTH = 7;
const TRENCH_THICKNESS = 1;
// [x, z, eixo]
const TRENCHES = [
  [7, 31, 'z'], [-35, -8, 'x'], [-8, 31, 'z'], [-8, -33.5, 'z'], [-27.5, 10, 'z'], [25, 7, 'x'], [8.5, -33.5, 'z'],
  [20.5, 41.5, 'z'], [-38, 13, 'x'], [-5, -42.5, 'z'], [-8, 23.5, 'x'], [37, 13, 'x'], [34, -17, 'x'], [-35, -23, 'x'],
  [-18, -19, 'x'], [-18, -24.5, 'z'], [-30, -34, 'x'],
  [18, -19, 'x'], [18, -24.5, 'z'], [30, -34, 'x'],
  [-18, 16, 'x'], [-21, 27, 'x'], [-36, 20, 'z'],
  [18, 16, 'x'], [17, 27, 'z'], [30, 30, 'x'],
];

function makeRadarTower({ x, z }) {
  const tower = makeZigzagTower({ x, z, flights: 4, mat: 'wood', railMat: 'rust', postMat: 'concrete' });
  tower.obstacles.push(
    makeBox(x - 2.1, x - 1.7, 16, 20, z + 3.5, z + 3.9, 'rust'),
    makeBox(x - 2.4, x - 1.4, 20, 22, z + 2.2, z + 5.2, 'ice'),
  );
  return tower;
}

function makeTrench([x, z, axis]) {
  const [w, d] = axis === 'x' ? [TRENCH_LENGTH, TRENCH_THICKNESS] : [TRENCH_THICKNESS, TRENCH_LENGTH];
  return makeBlock(x, 0, z, w, TRENCH_HEIGHT, d, 'snow');
}

export function addSnowStructures(map) {
  const radar = makeRadarTower(RADAR);
  map.obstacles.push(...makeFortWalls(), ...radar.obstacles, ...makeHangar(), ...TRENCHES.map(makeTrench));
  map.coupSites = [{ x: -29, y: 0, z: -4 }, { x: 29, y: 0, z: -4 }];
  map.ramps.push(...radar.ramps);
  map.summary = `${map.size}×${map.size} · Forte murado, torre de radar, hangar e trincheiras`;
}
