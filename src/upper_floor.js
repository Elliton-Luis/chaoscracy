// Regras dos mapas de dois andares (`upperFloor`): apoio na laje, nascimento sorteado e olho do furacão.
import { PLAYER } from './config.js';

const LEVEL_EPSILON = 0.05;
// Folga da borda: o corpo inteiro e um passo de sobra ficam sobre a laje.
const EDGE_MARGIN = 1.2;
const ATTEMPTS = 48;
const WANTED = 10;
// A altura pesa na distância: um rival no outro andar conta como bem mais longe.
const HEIGHT_WEIGHT = 4;
const EYE_HALF = 0.8;
const EYE_HEIGHT = 3;
// Abaixo da face de baixo da laje o vento não chega.
export const SHELTER_DEPTH = 0.5;

const touches = (box, x, z, half) => x + half > box.minX && x - half < box.maxX &&
  z + half > box.minZ && z - half < box.maxZ;

// O centro e oito pontos em volta têm um bloco com o topo na altura do andar.
export function isOverFloor(floors, x, z, margin) {
  return [-margin, 0, margin].every((dx) => [-margin, 0, margin].every((dz) => floors.some((box) =>
    x + dx >= box.minX && x + dx <= box.maxX && z + dz >= box.minZ && z + dz <= box.maxZ)));
}

export const listFloorBoxes = (colliders, level) => colliders.filter((box) => Math.abs(box.maxY - level) < LEVEL_EPSILON);

function makeStandTest({ colliders, ramps }, level, radius) {
  const floors = level ? listFloorBoxes(colliders, level) : null;
  const solid = colliders.filter((box) => box.maxY > level + LEVEL_EPSILON && box.minY < level + PLAYER.HEIGHT + 0.1);
  return (x, z) => !solid.some((box) => touches(box, x, z, radius)) &&
    !ramps.some((ramp) => touches(ramp, x, z, radius)) && (!floors || isOverFloor(floors, x, z, EDGE_MARGIN));
}

// Sorteia o andar em partes iguais e, nele, um dos pontos mais longe dos rivais.
export function pickTwoFloorSpawn(world, rivals, span, radius, random) {
  const level = random() < 0.5 ? 0 : world.mapData.upperFloor;
  const canStand = makeStandTest(world, level, radius);
  const valid = [];
  for (let attempt = 0; attempt < ATTEMPTS && valid.length < WANTED; attempt++) {
    const x = Math.round((random() * 2 - 1) * span * 100) / 100;
    const z = Math.round((random() * 2 - 1) * span * 100) / 100;
    if (canStand(x, z)) valid.push({ x, y: level, z, yaw: Math.atan2(x, z) });
  }
  const nearest = (p) => Math.min(...rivals.map((r) => Math.hypot(r.x - p.x, (r.y - p.y) * HEIGHT_WEIGHT, r.z - p.z)));
  if (rivals.length) valid.sort((a, b) => nearest(b) - nearest(a));
  const pool = rivals.length ? valid.slice(0, 3) : valid;
  const fallback = world.mapData.spawns.filter((spawn) => spawn.y === level);
  const list = pool.length ? pool : fallback;
  return { ...list[Math.floor(random() * list.length)] };
}

// Primeiro candidato sobre a laje e sem nada em volta.
export function findUpperEye(colliders, level, candidates) {
  const floors = listFloorBoxes(colliders, level);
  return candidates.find(([x, z]) => isOverFloor(floors, x, z, EYE_HALF) && !colliders.some((box) =>
    box.maxY > level + 0.25 && box.minY < level + EYE_HEIGHT && touches(box, x, z, EYE_HALF))) ?? candidates[0];
}
