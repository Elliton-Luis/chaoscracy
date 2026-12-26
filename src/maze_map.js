// Cidade sobre o Labirinto: corredores de pedra no chão e, 7 m acima, ruas, praça, casas e pontes.
import { CITY_Y, MAZE_SIZE } from './maze_layout.js';
import { makeCity } from './maze_city.js';
import { listCisternWater, makeCourts } from './maze_courts.js';
import { listHunterNodes } from './maze_hunter.js';
import { makeSigns } from './maze_signs.js';
import { makeVaults } from './maze_vaults.js';
import { makeMazeShell } from './maze_walls.js';

const facingCenter = ([x, y, z]) => ({ x, y, z, yaw: Math.atan2(x, z) });

// Os dois primeiros são os mais afastados: os times nascem na cidade, ao norte e ao sul.
const SPAWNS = [
  [0, CITY_Y, -44], [0, CITY_Y, 44], [-43, CITY_Y, -8], [39, CITY_Y, 12], [-37, CITY_Y, 14],
  [0, 0, -30], [-8, 0, 36], [-32, 0, 4], [44, 0, -4],
];

export function createMazeCityMap() {
  const shell = makeMazeShell();
  const city = makeCity();
  return {
    id: 'maze_city',
    name: 'Cidade sobre o Labirinto',
    summary: '100×100 · Ruas, casas e pontes em cima; labirinto de pedra embaixo',
    size: MAZE_SIZE,
    wallHeight: 16,
    upperFloor: CITY_Y,
    wallThickness: 1.2,
    skyColor: 0xc97a5a,
    fogColor: 0xc99080,
    floorColor: 0xffffff,
    wallColor: 0xffffff,
    floorMat: 'darkStone',
    floorTint: 0x8490b4,
    noAutoExpand: true,
    obstacles: [...shell.obstacles, ...makeCourts(), ...makeVaults(), ...makeSigns(), ...city],
    hunterNodes: listHunterNodes(city),
    ramps: shell.ramps,
    waterZones: listCisternWater(),
    spawns: SPAWNS.map(facingCenter),
    coupSites: [{ x: 0, y: CITY_Y, z: 0 }, { x: -40, y: 0, z: -2 }],
    // Faixa livre na praça para a torre da bandeira, na altura da cidade.
    flagSpot: { x: 6, y: CITY_Y, z: 0 },
  };
}
