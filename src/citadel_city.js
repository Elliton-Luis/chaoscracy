// Cidade baixa de pedra: quarteirões de casas encostadas, ruas de 4 m e muros com arcos nas sobras.
import { makeBox } from './map_blocks.js';
import { makeWallWithOpenings } from './castle_geometry.js';

const STREET = 1.8;
const LIMIT = 70.5;
const THICK = 0.4;
const WALL_HEIGHT = 4.4;
// Abaixo do piso dos adarves, para o telhado não virar andar alto.
const HOUSE_CEILING = 7.5;
const ROOF = 0.9;
// Um quarteirão tem 2 casas de frente por 2 de fundo; entre quarteirões fica a rua.
const HOUSE = { w: 6, d: 5.5 };
const BLOCK = { w: 12, d: 11 };
const ROAD = 4;
const HEIGHTS = [4.2, 5.6, 4.8, 6.4, 5];
const WALL_MATS = ['brick', 'concrete', 'brick', 'darkStone'];
const OPEN_EVERY = 11;
const OPEN_LIMIT = 6;

const door = (center) => ({ from: center - 1.1, to: center + 1.1, bottom: 0, top: 2.6 });

const overlaps = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2];

const toRect = (o) => [o.x - o.w / 2, o.x + o.w / 2, o.z - o.d / 2, o.z + o.d / 2];

function listRampClearings(ramp) {
  return ramp.dir.endsWith('x')
    ? [ramp.minX - 2.4, ramp.maxX + 2.4, ramp.minZ - 0.6, ramp.maxZ + 0.6]
    : [ramp.minX - 0.6, ramp.maxX + 0.6, ramp.minZ - 2.4, ramp.maxZ + 2.4];
}

// Guarda o que já ocupa o chão e aceita a peça nova só com uma rua livre em volta.
export function createCityPlan(map, parts, reserved) {
  const solids = [...map.obstacles, ...parts.obstacles].filter((o) => o.y + o.h / 2 > 0.1);
  const ramps = [...map.ramps, ...parts.ramps];
  const holes = (map.groundHoles ?? []).map((h) => [h.minX - 1, h.maxX + 1, h.minZ - 1, h.maxZ + 1]);
  const built = [];
  const isFree = (rect, height) => {
    const [x0, x1, z0, z1] = rect;
    const wide = [x0 - STREET, x1 + STREET, z0 - STREET, z1 + STREET];
    if (Math.max(-x0, x1, -z0, z1) > LIMIT) return false;
    const blocked = [...reserved, ...holes, ...ramps.filter((r) => r.yLow < height).map(listRampClearings)];
    return !blocked.some((other) => overlaps(rect, other)) &&
      !solids.some((o) => o.y - o.h / 2 < height && overlaps(wide, toRect(o))) &&
      !built.some((other) => overlaps(wide, other));
  };
  // As casas de um quarteirão só entram em `built` depois, para poderem se encostar.
  return { isFree, keep: (rects) => built.push(...rects) };
}

// Casa fechada: corpo cheio e telhado, 24 triângulos.
function makeSolidHouse([x0, x1, z0, z1], height, mat, roof) {
  return [
    makeBox(x0, x1, 0, height, z0, z1, mat),
    makeBox(x0 + 0.3, x1 - 0.3, height, height + ROOF, z0 + 1.2, z1 - 1.2, roof),
  ];
}

// Casa em que se entra: portas em dois lados opostos.
function makeOpenHouse([x0, x1, z0, z1], height, mat, roof) {
  const x = (x0 + x1) / 2;
  const sides = [
    ['x', x0, x1, [z0, z0 + THICK], [door(x - 0.8)]], ['x', x0, x1, [z1 - THICK, z1], [door(x + 0.8)]],
    ['z', z0 + THICK, z1 - THICK, [x0, x0 + THICK], []], ['z', z0 + THICK, z1 - THICK, [x1 - THICK, x1], []],
  ];
  return [
    ...sides.flatMap(([axis, from, to, across, openings]) => makeWallWithOpenings({
      axis, from, to, across, yMin: 0, yMax: height, openings, mat,
    })),
    makeBox(x0, x1, height, height + ROOF, z0, z1, roof),
  ];
}

const listLots = (x, z) => [0, 1].flatMap((col) => [0, 1].map((row) => [
  x + col * HOUSE.w, x + (col + 1) * HOUSE.w, z + row * HOUSE.d, z + (row + 1) * HOUSE.d,
]));

// Cada fileira de quarteirões desloca meia quadra, para nenhuma rua norte-sul atravessar a cidade.
export function fillBlocks(plan) {
  const houses = [];
  let count = 0;
  let open = 0;
  for (let row = 0, z = -70; z < 70; row++, z += BLOCK.d + ROAD) {
    for (let col = 0, x = -68 + (row % 2) * BLOCK.w / 2; x < 70; col++, x += BLOCK.w + ROAD) {
      const lots = listLots(x, z).filter((lot) => plan.isFree(lot, HOUSE_CEILING));
      plan.keep(lots);
      for (const lot of lots) {
        const height = HEIGHTS[count % HEIGHTS.length];
        const isOpen = count++ % OPEN_EVERY === 3 && open < OPEN_LIMIT;
        if (isOpen) open++;
        const build = isOpen ? makeOpenHouse : makeSolidHouse;
        houses.push(...build(lot, height, WALL_MATS[count % WALL_MATS.length], 'wood'));
      }
    }
  }
  return houses;
}

// Muro reto de 4,4 m, ou dois pés e uma verga quando é arco.
function makeStreetWall([x0, x1, z0, z1], arched) {
  const axis = x1 - x0 > z1 - z0 ? 'x' : 'z';
  const [from, to, across] = axis === 'x' ? [x0, x1, [z0, z1]] : [z0, z1, [x0, x1]];
  const middle = (from + to) / 2;
  const openings = arched ? [{ from: middle - 1, to: middle + 1, bottom: 0, top: 3 }] : [];
  return makeWallWithOpenings({ axis, from, to, across, yMin: 0, yMax: WALL_HEIGHT, openings, mat: 'brick' });
}

// Onde não cabe casa (sob as pontes e entre rampas), um muro quebra a linha de visão.
export function fillStreetWalls(plan) {
  const walls = [];
  let placed = 0;
  for (let row = 0, z = -68; z <= 68; row++, z += 9) {
    for (let col = 0, x = -68; x <= 68; col++, x += 9) {
      const [w, d] = (row + col) % 2 === 0 ? [7, 0.8] : [0.8, 7];
      const rect = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
      if (!plan.isFree(rect, WALL_HEIGHT)) continue;
      plan.keep([rect]);
      walls.push(...makeStreetWall(rect, placed++ % 4 === 0));
    }
  }
  return walls;
}
