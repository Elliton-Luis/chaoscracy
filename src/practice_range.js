// Mapa de teste: praça central, raias de tiro ao norte e percursos de parkour ao sul.
import { makeBlock, makeBox } from './map_blocks.js';
import { PRACTICE_COURSES, PRACTICE_VOID, practiceCourseObstacles } from './practice_challenges.js';

const RANGE_PAINT = 0xef4444;
const PARKOUR_PAINT = 0x2563eb;
const LINE_PAINT = 0xf8fafc;
const PLAZA = { x: -30, z: 13 };
const FIRING_LINE_Z = 4;
const LANE_EDGES = [-39, -33, -27, -21, -15];
const LANE_CENTERS = [-36, -30, -24, -18];
const TARGET_DISTANCES = [10, 20, 30, 40];

const paintBlock = (x, base, z, w, h, d, paint) => ({ ...makeBlock(x, base, z, w, h, d, 'concrete'), paint });
const floorMark = (x, z, w, d, paint) => ({ ...paintBlock(x, 0.01, z, w, 0.03, d, paint), noCollision: true });

// Seta no chão que aponta para -z (direction = -1) ou +z (direction = 1).
function floorArrow(x, z, direction, paint) {
  const head = [2.6, 1.8, 1, 0.3].map((width, i) => floorMark(x, z + direction * (1.2 + i * 0.4), width, 0.4, paint));
  return [floorMark(x, z - direction * 0.2, 0.8, 2.4, paint), ...head];
}

function portal(z, paint) {
  return [-1, 1].map((side) => paintBlock(PLAZA.x + side * 3.4, 0, z, 0.9, 3.6, 0.9, paint))
    .concat(paintBlock(PLAZA.x, 3.6, z, 7.7, 0.8, 0.9, paint));
}

// Alvo no alto do pórtico do tiro e escada de três cores no pórtico do parkour.
function portalSymbols(rangeZ, parkourZ) {
  const target = [[2.4, RANGE_PAINT], [1.6, LINE_PAINT], [0.8, RANGE_PAINT]].map(([size, paint], i) =>
    paintBlock(PLAZA.x, 5.6 - size / 2, rangeZ + i * 0.1, size, size, 0.2, paint));
  const stairs = PRACTICE_COURSES.map(({ color }, i) =>
    paintBlock(PLAZA.x + 1.8 - i * 1.8, 4.4, parkourZ, 1.6, 0.6 + i * 0.6, 0.6, color));
  return [...target, ...stairs];
}

function plazaPieces() {
  const rangeZ = FIRING_LINE_Z + 2;
  const parkourZ = 20;
  return [
    floorMark(PLAZA.x, PLAZA.z, 3, 3, LINE_PAINT),
    ...floorArrow(PLAZA.x, PLAZA.z - 3.8, -1, RANGE_PAINT),
    ...floorArrow(PLAZA.x, PLAZA.z + 3.8, 1, PARKOUR_PAINT),
    ...portal(rangeZ, RANGE_PAINT),
    ...portal(parkourZ, PARKOUR_PAINT),
    ...portalSymbols(rangeZ, parkourZ),
    // Faixa no chão leva do pórtico azul às três largadas.
    floorMark(-2.5, 15, 48, 0.6, PARKOUR_PAINT),
    ...PRACTICE_COURSES.map(({ color, pads }) => floorMark(pads[0][0], 17.2, 2.8, 3.8, color)),
  ];
}

function rangePieces() {
  const [left, right] = [LANE_EDGES[0], LANE_EDGES.at(-1)];
  const width = right - left;
  const middle = (left + right) / 2;
  const distanceMarks = TARGET_DISTANCES.flatMap((distance) => {
    const z = FIRING_LINE_Z - distance;
    return [
      floorMark(middle, z + 0.9, width, 0.25, LINE_PAINT),
      // Poste mais alto a cada 10 m, para ler a distância de longe.
      paintBlock(right + 0.8, 0, z, 0.5, 0.5 + distance / 10 * 0.6, 0.5, RANGE_PAINT),
    ];
  });
  return [
    floorMark(middle, FIRING_LINE_Z, width, 0.5, RANGE_PAINT),
    ...LANE_EDGES.map((x) => paintBlock(x, 0, -18, 0.4, 0.9, 40, RANGE_PAINT)),
    ...distanceMarks,
    // Parede de marcas de tiro e explosões, no fundo das raias.
    makeBox(left - 1, right + 1, 0, 3.8, -40.6, -39.4, 'concrete'),
  ];
}

// Cobertura solta a leste, para explosões, ricochetes e regras do caos.
function yardPieces() {
  return [
    makeBlock(-6, 0, 10, 2.4, 3, 2.4, 'crate'), makeBlock(4, 0, 2, 3, 2.4, 2, 'rust'),
    makeBlock(-4, 0, -12, 3, 1.2, 3, 'crate'), makeBlock(10, 0, -18, 1.2, 3.6, 10, 'concrete'),
    makeBlock(14, 0, 8, 6, 3.6, 1.2, 'concrete'), makeBlock(24, 0, -6, 2.4, 2.4, 2.4, 'rust'),
  ];
}

// Trave plana entre as bordas de duas lajes da mesma altura, alinhadas em x.
function beam([x1, top, z, size1], [x2, , , size2], width, paint) {
  const from = x1 + size1 / 2;
  const to = x2 - size2 / 2;
  return paintBlock((from + to) / 2, top - 0.3, z, to - from, 0.3, width, paint);
}

// Pilar quase no meio do salto: obriga a contornar pelo lado.
function detourPillar([x1, top1, z1], [x2, top2, z2]) {
  const length = Math.hypot(x2 - x1, z2 - z1);
  const x = (x1 + x2) / 2 + (z2 - z1) / length * 0.4;
  const z = (z1 + z2) / 2 - (x2 - x1) / length * 0.4;
  return makeBlock(x, 0, z, 0.6, Math.max(top1, top2) + 2, 0.6, 'darkStone');
}

const column = ([x, top, z], width) => makeBlock(x, 0, z, width, top - 0.4, width, 'darkStone');

function harborPieces({ pads, color }) {
  const [x, top, z, size] = pads.at(-1);
  const side = size / 2 - 0.2;
  return [
    beam(pads[6], pads[7], 0.8, color),
    ...[-side, side].map((offset) => makeBlock(x - side, top, z + offset, 0.4, 2.8, 0.4, 'wood')),
    paintBlock(x - side, top + 2.8, z, 0.4, 0.5, size, color),
  ];
}

// O pilar central sobe até a laje do topo e tem anéis claros para ler a altura.
function towerPieces({ pads }) {
  const goal = pads.at(-1);
  const [x, top, z] = goal;
  const rings = [1.5, 3, 4.5].map((base) => paintBlock(x, base, z, 2.6, 0.2, 2.6, LINE_PAINT));
  return [column(goal, 2.2), ...rings, paintBlock(x, top + 3, z, 0.8, 0.8, 0.8, RANGE_PAINT),
    makeBlock(x, top, z, 0.2, 3, 0.2, 'wood')];
}

// Guarda-corpo do mirante em +x e -z; a chegada fica aberta.
function canyonPieces({ pads, color }) {
  const goal = pads.at(-1);
  const [x, top, z, size] = goal;
  const edge = size / 2 - 0.15;
  return [
    beam(pads[6], pads[7], 0.5, color),
    detourPillar(pads[4], pads[5]),
    detourPillar(pads[13], pads[14]),
    column(goal, 1.2),
    makeBlock(x + edge, top, z, 0.3, 0.9, size, 'wood'),
    makeBlock(x, top, z - edge, size, 0.9, 0.3, 'wood'),
  ];
}

function coursePieces() {
  const [harbor, tower, canyon] = PRACTICE_COURSES;
  return [...harborPieces(harbor), ...towerPieces(tower), ...canyonPieces(canyon)];
}

function standingTargets() {
  const targets = [
    ['dummy-10m', 'casual', 'smg'], ['dummy-20m', 'urbano', 'ak47'],
    ['dummy-30m', 'casual', 'sniper'], ['dummy-40m', 'urbano', 'smg'],
  ];
  return targets.map(([id, skinId, weaponId], i) => ({
    id, name: `Boneco ${TARGET_DISTANCES[i]} m`, skinId, weaponId,
    x: LANE_CENTERS[i], y: 0, z: FIRING_LINE_Z - TARGET_DISTANCES[i], yaw: Math.PI,
  }));
}

// Cada bot anda de um lado a outro dentro da sua raia.
function movingTargets() {
  const bots = [
    { id: 'bot-patrulha', name: 'Bot Patrulheiro', skinId: 'urbano', weaponId: 'smg', lane: 0, z: -21, speed: 0.55, jumpEvery: 4.2 },
    { id: 'bot-salto', name: 'Bot Saltador', skinId: 'casual', weaponId: 'pistol9mm', lane: 1, z: -29, speed: 0.7, jumpEvery: 1.65 },
    { id: 'bot-ziguezague', name: 'Bot Zigue-Zague', skinId: 'urbano', weaponId: 'ak47', lane: 2, z: -20, speed: 0.95, jumpEvery: 2.7 },
    { id: 'bot-distante', name: 'Bot Distante', skinId: 'casual', weaponId: 'sniper', lane: 3, z: -33, speed: 0.6, jumpEvery: 5 },
  ];
  return bots.map(({ lane, z, ...bot }) => {
    const x = LANE_CENTERS[lane];
    return { ...bot, x, y: 0, z, yaw: 0, route: [{ x: x + 2, z }, { x: x - 2, z: z - 2 }] };
  });
}

export function createPracticeRange() {
  return {
    id: 'shooting_range',
    name: 'Estande de Tiro (Teste)',
    size: 100,
    wallHeight: 4.4,
    wallThickness: 1,
    skyColor: 0x8fb5d6,
    fogColor: 0xa8c6df,
    floorColor: 0xffffff,
    wallColor: 0xffffff,
    obstacles: [
      ...plazaPieces(), ...rangePieces(), ...yardPieces(), ...coursePieces(), ...practiceCourseObstacles(),
    ],
    practiceCourses: PRACTICE_COURSES,
    groundHoles: PRACTICE_VOID,
    spawns: [{ x: PLAZA.x - 6, y: 0, z: PLAZA.z, yaw: -Math.PI / 2 }],
    dummies: standingTargets(),
    practiceBots: movingTargets(),
  };
}
