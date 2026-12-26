// Cidadela Suspensa: liga o andar alto, a catedral, as torres, a praça e a cidade baixa ao mapa.
import { makeBox } from './map_blocks.js';
import { makeLookoutTower } from './lookout_tower.js';
import { makeCitadelRamparts } from './citadel_ramparts.js';
import { makeCathedral } from './citadel_cathedral.js';
import { createCityPlan, fillBlocks, fillStreetWalls } from './citadel_city.js';

const COUP_SITES = [{ x: 3.5, y: 0, z: 30 }, { x: 0, y: 0, z: -40 }];
const TOWERS = [{ x: -39, z: 63, doors: [['south', 'east', 'west']] },
  { x: -14, z: -62, doors: [['south', 'east', 'west']] }];
const MONUMENT = { x: 23, z: -17 };
// Torre da bandeira: a faixa que ela ocupa (rampa e saltos) fica sem peça nenhuma.
const FLAG_SPOT = { x: -1, y: 0, z: 9 };
const FLAG_LANE = [FLAG_SPOT.x - 2.8, FLAG_SPOT.x + 2.8, FLAG_SPOT.z - 10.5, FLAG_SPOT.z + 13];
const SQUARE_HALF = 9;
// [minX, maxX, minZ, maxZ]: parkour, praça e catedral ficam sem casas.
const OPEN_GROUND = [[-28, 0, 62, 72], [50.6, 62, 8, 34], [-37, -23, -1, 13], [-36, -10, -26, -1], [-9, 9, -26, 2]];
// Largos abertos, onde a zona de domínio e a bandeira cabem.
const PLAZAS = [[-30, -8, 45, 57], [30, 46, -64, -48], [52, 68, -22, -6], [-68, -52, -26, -10]];
const PAD_MARGIN = 1.8;
const HEADROOM = 9.5;

// Um quarto de volta: as rampas internas da torre passam a subir ao longo de z.
function turnQuarter({ obstacles, ramps }) {
  return {
    obstacles: obstacles.map((box) => ({ ...box, x: -box.z, z: box.x, w: box.d, d: box.w })),
    ramps: ramps.map((ramp) => ({ ...ramp, minX: -ramp.maxZ, maxX: -ramp.minZ, minZ: ramp.minX, maxZ: ramp.maxX,
      dir: ramp.dir === '+x' ? '+z' : '-z' })),
  };
}

function makeSquare({ x, z }) {
  const tier = (half, bottom, top, mat) => makeBox(x - half, x + half, bottom, top, z - half, z + half, mat);
  return [
    tier(3, 0, 1.2, 'darkStone'), tier(1.8, 1.2, 2.8, 'concrete'), tier(0.8, 2.8, 10, 'darkStone'),
    // Mureta do nascimento leste.
    makeBox(52, 52.8, 0, 2, -10, -6, 'concrete'),
  ];
}

function listReserved(map) {
  const disk = (point, half) => [point.x - half, point.x + half, point.z - half, point.z + half];
  const lowPads = map.skyRoute.pads.filter((pad) => pad.top < HEADROOM)
    .map((pad) => disk(pad, pad.size / 2 + PAD_MARGIN));
  return [...OPEN_GROUND, ...lowPads, ...map.spawns.map((spawn) => disk(spawn, 3)),
    ...COUP_SITES.map((site) => disk(site, 4)), disk(MONUMENT, SQUARE_HALF), ...PLAZAS, FLAG_LANE];
}

function makeLandmarks() {
  const towers = TOWERS.map(({ x, z, doors }) => turnQuarter(makeLookoutTower({
    x: z, z: -x, doors, levels: 3, wallMat: 'darkStone', floorMat: 'concrete', rampMat: 'concrete', roofMat: 'brick',
  })));
  const parts = [makeCitadelRamparts(), makeCathedral(), { obstacles: makeSquare(MONUMENT), ramps: [] }, ...towers];
  return {
    obstacles: parts.flatMap((part) => part.obstacles),
    ramps: parts.flatMap((part) => part.ramps),
  };
}

export function addCitadelStructures(map) {
  const landmarks = makeLandmarks();
  const plan = createCityPlan(map, landmarks, listReserved(map));
  const houses = fillBlocks(plan);
  map.obstacles.push(...landmarks.obstacles, ...houses, ...fillStreetWalls(plan));
  map.ramps.push(...landmarks.ramps);
  map.coupSites = COUP_SITES.map((site) => ({ ...site }));
  map.flagSpot = { ...FLAG_SPOT };
  map.summary = '144×144 · Cidade de pedra, catedral, adarves, pontes em arco e torres';
}
