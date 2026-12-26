// Peças novas do Porto de Contêineres: guindastes, pilhas altas, passagens e corredores.
import { makeContainerStack, makeOpenContainer } from './dock_containers.js';
import { makeCraneCabin, makeGantryCrane } from './dock_crane.js';
import { makeBox } from './map_blocks.js';

const CRANES = [
  { minX: 29, maxX: 48.5, minZ: 4, maxZ: 22, loadX: 41 },
  { minX: -49, maxX: -30, minZ: -6, maxZ: 8, loadX: -43 },
];
const CRANE_CABIN = { x: 34.5, z: 13 };
// Degrau entre as bases dos silos: quem cai ali volta a pé.
const SILO_STEP = makeBox(39.2, 42.8, 0, 0.35, -40.6, -36.7, 'concrete');
// [x, z, eixo, andares]
const TALL_STACKS = [
  [-12, -32, 'x', 4], [13, -33, 'x', 3], [20, 31, 'z', 4], [-24, 38, 'x', 3],
  [-43, -32, 'z', 4], [39, -19, 'z', 3], [-40, 33, 'z', 3], [44, 39, 'x', 3],
];
const OPEN_CONTAINERS = [
  [-21, -31, 'z'], [21, -11, 'x'], [-37, 20, 'x'], [9, 33, 'z'],
];
const CORRIDOR_WALLS = [
  [-37, -1, 'x', 2], [8, 14, 'z', 2], [-34, -41.5, 'z', 2], [29, -43, 'z', 2], [26, 42.5, 'z', 2],
  [32, -16, 'z', 2], [-44.5, -10, 'x', 2], [44, 26, 'x', 2], [-46, 26, 'z', 2], [47, -5.5, 'z', 2], [-25, -47.5, 'x', 2],
];

export function addDockStructures(map) {
  const cabin = makeCraneCabin(CRANE_CABIN);
  map.obstacles.push(
    ...CRANES.flatMap(makeGantryCrane),
    ...cabin.obstacles,
    SILO_STEP,
    ...TALL_STACKS.flatMap(makeContainerStack),
    ...OPEN_CONTAINERS.flatMap(makeOpenContainer),
    ...CORRIDOR_WALLS.flatMap(makeContainerStack),
  );
  map.coupSites = [{ x: -5, y: 0, z: -37 }, { x: 2, y: 0, z: 19 }];
  map.ramps.push(...cabin.ramps);
  map.summary = `${map.size}×${map.size} · Guindastes, pilhas de contêineres e corredores`;
}
