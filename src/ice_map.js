// Lago Congelado: quebra-gelo preso no centro, icebergs, vila de pesca e buracos no gelo.
import { mergeStructures } from './castle_geometry.js';
import { makeBox } from './map_blocks.js';
import { makeIceScenery } from './ice_scenery.js';
import { makeShipHull } from './ice_ship_hull.js';
import { makeShipTower } from './ice_ship_tower.js';
import { makeFishingVillage } from './ice_village.js';
import { makeIceHoles } from './ice_water.js';

// Faixas de tábuas que ligam os lados do mapa; o gelo não escorrega sobre elas.
const GRIP_ZONES = [
  { minX: -50, maxX: 50, minZ: 17, maxZ: 25 },
  { minX: -50, maxX: 50, minZ: -25, maxZ: -17 },
  { minX: -38, maxX: -31, minZ: -50, maxZ: -25 },
  { minX: -38, maxX: -31, minZ: -17, maxZ: 17 },
  { minX: -38, maxX: -31, minZ: 25, maxZ: 50 },
  { minX: 31, maxX: 38, minZ: -50, maxZ: -25 },
  { minX: 31, maxX: 38, minZ: -17, maxZ: 17 },
  { minX: 31, maxX: 38, minZ: 25, maxZ: 50 },
];
const BOARD_LENGTH = 4;
const BOARD_GAP = 0.08;
// Fina o bastante para só desenhar: a pessoa pisa no chão do mapa.
const BOARD_HEIGHT = 0.02;

function makeBoards({ minX, maxX, minZ, maxZ }) {
  const alongX = maxX - minX > maxZ - minZ;
  const [start, end] = alongX ? [minX, maxX] : [minZ, maxZ];
  const boards = [];
  for (let from = start; from < end; from += BOARD_LENGTH) {
    const to = Math.min(end, from + BOARD_LENGTH) - BOARD_GAP;
    const board = alongX
      ? makeBox(from, to, 0, BOARD_HEIGHT, minZ, maxZ, 'wood')
      : makeBox(minX, maxX, 0, BOARD_HEIGHT, from, to, 'wood');
    boards.push({ ...board, noCollision: true });
  }
  return boards;
}

const TREES = [
  [-47, 22], [-47, 48], [-30, 38], [-20, 24], [47, 12], [47, -48], [-47, -30], [22, -47], [47, 27],
];

const SPAWNS = [
  { x: 0, y: 0, z: 45, yaw: 0 },
  { x: 0, y: 0, z: -45, yaw: Math.PI },
  { x: -45, y: 0, z: 0, yaw: -Math.PI / 2 },
  { x: 45, y: 0, z: 0, yaw: Math.PI / 2 },
];
const COUP_SITES = [{ x: -28, y: 0, z: 0 }, { x: 29, y: 0, z: 0 }];

export function createIceRinkMap() {
  const structures = mergeStructures(
    makeShipHull(), makeShipTower(), makeIceScenery(), { obstacles: makeFishingVillage() }, ...makeIceHoles(),
  );
  return {
    id: 'ice_rink',
    name: 'Lago Congelado',
    summary: '100×100 · Quebra-gelo preso no lago, icebergs, vila de pesca e buracos no gelo',
    size: 100,
    noAutoExpand: true,
    wallHeight: 8.5,
    wallThickness: 1.2,
    skyColor: 0xaad4f5,
    fogColor: 0xcce8fa,
    floorMat: 'ice',
    perimeterMat: 'snowWall',
    icePhysics: true,
    groundFriction: 0.065,
    gripZones: GRIP_ZONES,
    obstacles: [...structures.obstacles, ...GRIP_ZONES.flatMap(makeBoards)],
    ramps: structures.ramps,
    groundHoles: structures.groundHoles,
    waterZones: structures.waterZones,
    trees: TREES.map(([x, z]) => ({ x, z, scale: 1.15 })),
    coupSites: COUP_SITES,
    secretPortals: [{ ax: -44, ay: 0, az: 44.2, bx: 44, by: 0, bz: -40, radius: 0.95 }],
    spawns: SPAWNS,
  };
}
