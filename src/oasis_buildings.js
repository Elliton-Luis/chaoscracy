// Peças do Templo das Pirâmides: lago com pontes e rampas, templo ao sul, casas de barro e mercado.
import { makeDoorWall, makeRampLanding } from './map_structures.js';
import { makeBlock, makeRuinWall } from './pyramid_parts.js';

const LAKE = { inner: 2, outer: 9, halfDepth: 6, floorY: -2.2, surfaceY: -0.5 };
const LAKE_RAMP = { length: 4.4, width: 2.2 };
// Folga para a parede do fosso não encostar na rampa.
const PIT_GAP = 0.09;
const PIT_WALL = 0.6;

// Uma das metades do lago; side -1 é a oeste e +1 a leste. O meio, |x| < 2, fica como ponte.
function makeLakeHalf(side) {
  const { inner, outer, halfDepth, floorY, surfaceY } = LAKE;
  const zone = {
    minX: Math.min(side * inner, side * outer), maxX: Math.max(side * inner, side * outer),
    minZ: -halfDepth, maxZ: halfDepth,
  };
  const center = (zone.minX + zone.maxX) / 2;
  const width = outer - inner + 2 * (PIT_GAP + PIT_WALL);
  const wallHeight = -floorY - 0.05;
  const edge = PIT_GAP + PIT_WALL / 2;
  const obstacles = [
    makeBlock(center, floorY - 0.5, 0, width, 0.5, 2 * (halfDepth + PIT_GAP + PIT_WALL), 'darkStone'),
    ...[-1, 1].map((end) => makeBlock(center, floorY, end * (halfDepth + edge), width, wallHeight, PIT_WALL, 'darkStone')),
    ...[zone.minX - edge, zone.maxX + edge].map((x) =>
      makeBlock(x, floorY, 0, PIT_WALL, wallHeight, 2 * (halfDepth + PIT_GAP), 'darkStone')),
  ];
  const rampX = side < 0 ? [zone.minX, zone.minX + LAKE_RAMP.length] : [zone.maxX - LAKE_RAMP.length, zone.maxX];
  const ramps = [[-halfDepth, -halfDepth + LAKE_RAMP.width], [halfDepth - LAKE_RAMP.width, halfDepth]]
    .map(([minZ, maxZ]) => ({
      minX: rampX[0], maxX: rampX[1], minZ, maxZ, yLow: floorY, yHigh: 0, dir: side < 0 ? '-x' : '+x', mat: 'concrete',
    }));
  return { obstacles, ramps, groundHoles: [zone], waterZones: [{ ...zone, surfaceY, floorY }] };
}

export const makeLake = () => [makeLakeHalf(-1), makeLakeHalf(1)];

// Muro de 7 m com portal entre duas torres e portas laterais.
function makeTempleShell() {
  const side = (x) => makeRuinWall([x, 33.2, 'z', [[1.8, 7], [3, 0], [15, 7]]], 'concrete')
    .map((block) => ({ ...block, w: 1 }));
  return [
    ...[-1, 1].flatMap((s) => [
      makeBlock(s * 13.95, 0, 32.6, 12.1, 7, 1.2, 'concrete'),
      makeBlock(s * 5.65, 0, 33.6, 4.5, 11, 4, 'concrete'),
      makeBlock(s * 5.65, 11, 33.6, 5.1, 0.6, 4.6, 'rust'),
      ...side(s * 19.5),
    ]),
    makeBlock(0, 6.2, 32.6, 6.8, 1.6, 1.2, 'rust'),
    makeBlock(0, 0, 53.5, 40, 7, 1, 'concrete'),
    // Parede da sala do fundo, com quatro portas
    ...makeRuinWall([-19, 47.4, 'x', [[0.5, 7], [3, 0], [4.5, 7], [3, 0], [16, 7], [3, 0], [4.5, 7], [3, 0], [0.5, 7]]], 'concrete'),
  ];
}

// Salão de colunas com teto a 4,4 m, que se alcança pelas duas rampas laterais.
function makeColumnHall() {
  const columns = [-11.3, -7.4, -2.8, 2.8, 7.4, 11.3].flatMap((x) =>
    [40.5, 44.5].map((z) => makeBlock(x, 0, z, 1.1, 4, 1.1, 'brick')));
  const obstacles = [
    ...columns,
    makeBlock(0, 4, 43, 24, 0.4, 8, 'concrete'),
    ...[-13.3, 13.3].map((x) => makeBlock(x, 4, 46.5, 2.6, 0.4, 1, 'concrete')),
    ...[-8, 0, 8].map((x) => makeBlock(x, 4.4, 39.2, 4, 1.1, 0.4, 'rust')),
    ...[-9, 9].map((x) => makeBlock(x, 0, 36, 1.8, 1.8, 1.8, 'darkStone')),
    makeBlock(-5, 0, 52.2, 4, 1.2, 1.4, 'darkStone'),
  ];
  const ramps = [[-14.5, -12.1], [12.1, 14.5]].map(([minX, maxX]) =>
    ({ minX, maxX, minZ: 37, maxZ: 46, yLow: 0, yHigh: 4.4, dir: '+z', mat: 'brick' }));
  return { obstacles, ramps };
}

export function makeTemple() {
  const hall = makeColumnHall();
  return { obstacles: [...makeTempleShell(), ...hall.obstacles], ramps: hall.ramps };
}

// Casa de barro com três portas, um cômodo dividido e rampa a oeste até o teto.
export function makeMudHouse({ x, z, w = 11, d = 10 }) {
  const height = 3.4;
  const thickness = 0.45;
  const roofTop = height + 0.36;
  const west = x - w / 2;
  const door = (options) => makeDoorWall({ height, thickness, mat: 'wood', doorWidth: 2.4, ...options });
  const obstacles = [
    ...door({ x, z: z - d / 2 + thickness / 2, length: w, doorOffset: -2 }),
    ...door({ x, z: z + d / 2 - thickness / 2, length: w, doorOffset: 2 }),
    ...door({ x: x + w / 2 - thickness / 2, z, length: d - 2 * thickness, axis: 'z' }),
    ...door({ x, z, length: d - 2 * thickness, axis: 'z', doorOffset: 1.5, mat: 'brick' }),
    makeBlock(west + thickness / 2, 0, z, thickness, height, d - 2 * thickness, 'wood'),
    makeBlock(x, height, z, w, 0.36, d, 'wood'),
    makeBlock(x, roofTop, z - d / 2 + 0.2, w * 0.6, 1, 0.36, 'brick'),
    makeBlock(x, roofTop, z + d / 2 - 0.2, w * 0.6, 1, 0.36, 'brick'),
    makeBlock(x + w / 2 - 0.2, roofTop, z, 0.36, 1, d * 0.5, 'brick'),
  ];
  const ramp = {
    minX: west - 2.3, maxX: west - 0.1, minZ: z - d / 2 - 4, maxZ: z + d / 2 - 3,
    yLow: 0, yHigh: roofTop, dir: '+z', mat: 'brick',
  };
  obstacles.push(...makeRampLanding({
    westX: ramp.minX, eastX: west, rampEndZ: ramp.maxZ, farZ: z + d / 2,
    top: roofTop, thickness: 0.36, mat: 'wood',
  }));
  return { obstacles, ramps: [ramp] };
}

// Banca: quatro postes, toldo verde e balcão do lado -z.
export function makeStall({ x, z }) {
  const posts = [-2.2, 2.2].flatMap((dx) => [-1.6, 1.6].map((dz) =>
    makeBlock(x + dx, 0, z + dz, 0.3, 2.6, 0.3, 'wood')));
  return [
    ...posts,
    makeBlock(x, 2.6, z, 5.2, 0.25, 4, 'rust'),
    makeBlock(x, 0, z - 1.6, 3.4, 1.15, 0.6, 'wood'),
    makeBlock(x + 1, 0, z + 0.6, 1.4, 1.9, 1.4, 'crate'),
  ];
}
