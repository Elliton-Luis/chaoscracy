// Buracos do chão (fosso, lago, túnel) vistos pelo caminho do Caçador. Só vale em mapa com buraco.
import { getRampHeightAt } from './physics.js';

const RIM_OFFSET = 0.7;
const HOLE_MARGIN = 0.2;
const STEP_HEIGHT = 0.42;
const SAMPLE_SPACING = 0.4;
const SAMPLE_WORK = 20;

export const isOverHole = (holes, x, z) => holes.some((hole) =>
  x > hole.minX - HOLE_MARGIN && x < hole.maxX + HOLE_MARGIN && z > hole.minZ - HOLE_MARGIN && z < hole.maxZ + HOLE_MARGIN);

const listCorners = (rect, offset, y) => [rect.minX - offset, rect.maxX + offset]
  .flatMap((x) => [rect.minZ - offset, rect.maxZ + offset].map((z) => ({ x, y, z })));

// Pontos ao lado da boca de baixo de uma rampa, para contorná-la dentro do buraco.
function listRampFoot(ramp) {
  const onX = ramp.dir.endsWith('x');
  const positive = ramp.dir.startsWith('+');
  const low = onX ? (positive ? ramp.minX : ramp.maxX) : (positive ? ramp.minZ : ramp.maxZ);
  const along = low + (positive ? -RIM_OFFSET : RIM_OFFSET);
  const sides = onX ? [ramp.minZ, ramp.maxZ] : [ramp.minX, ramp.maxX];
  const middle = (sides[0] + sides[1]) / 2;
  return [sides[0] - RIM_OFFSET, middle, sides[1] + RIM_OFFSET]
    .map((side) => (onX ? { x: along, y: ramp.yLow, z: side } : { x: side, y: ramp.yLow, z: along }));
}

const standsOnCollider = (colliders, p) => colliders.some((box) => Math.abs(box.maxY - p.y) < 0.1 &&
  p.x >= box.minX && p.x <= box.maxX && p.z >= box.minZ && p.z <= box.maxZ);

// Bordas dos buracos no chão, bocas das rampas e quinas do que está no fundo.
export function listPitNodes({ colliders, expanded, ramps, holes, half }) {
  const rim = holes.flatMap((hole) => listCorners(hole, RIM_OFFSET, 0)).filter((p) => !isOverHole(holes, p.x, p.z));
  const sunken = ramps.filter((ramp) => ramp.yLow < -STEP_HEIGHT);
  const floors = [...new Set(sunken.map((ramp) => ramp.yLow))];
  const corners = floors.flatMap((floor) => colliders.flatMap((box, i) =>
    Math.abs(box.minY - floor) < 0.1 && box.maxY > floor + STEP_HEIGHT ? listCorners(expanded[i], 0.09, floor) : []));
  const bottom = [...sunken.flatMap(listRampFoot), ...corners].filter((p) => standsOnCollider(colliders, p));
  return [...rim, ...bottom].filter((p) => Math.abs(p.x) < half && Math.abs(p.z) < half);
}

function hasFooting({ holes }, { colliders, ramps }, x, y, z) {
  if (Math.abs(y) <= 0.38 && !isOverHole(holes, x, z)) return true;
  if (colliders.some((p) => Math.abs(p.maxY - y) < 0.38 && x >= p.minX - 0.2 && x <= p.maxX + 0.2 &&
      z >= p.minZ - 0.2 && z <= p.maxZ + 0.2)) return true;
  return ramps.some((r) => x >= r.minX - 0.2 && x <= r.maxX + 0.2 && z >= r.minZ - 0.2 && z <= r.maxZ + 0.2 &&
    Math.abs(getRampHeightAt(r, x, z) - y) < 0.43);
}

// A lateral de uma rampa é parede para quem está abaixo da superfície dela.
const isInsideRamp = (ramps, x, y, z, radius) => ramps.some((r) =>
  x > r.minX - radius && x < r.maxX + radius && z > r.minZ - radius && z < r.maxZ + radius &&
  r.yLow < y + STEP_HEIGHT && getRampHeightAt(r, x, z) > y + STEP_HEIGHT);

// Confere se dá para andar em linha reta de a até b sem pisar no ar nem bater numa rampa.
export function canWalkStraight(terrain, a, b, radius) {
  const isNear = (rect) => rect.minX - radius < Math.max(a.x, b.x) && rect.maxX + radius > Math.min(a.x, b.x) &&
    rect.minZ - radius < Math.max(a.z, b.z) && rect.maxZ + radius > Math.min(a.z, b.z);
  const ramps = terrain.ramps.filter(isNear);
  const onGround = Math.abs(a.y) <= 0.38 && Math.abs(b.y) <= 0.38;
  // Trecho no chão, longe de buraco e de rampa, não precisa de amostras.
  if (onGround && !ramps.length && !terrain.holes.some(isNear)) return true;
  // Só os blocos perto do trecho entram nas amostras.
  const near = { ramps, colliders: terrain.colliders.filter(isNear) };
  terrain.work += terrain.colliders.length;
  const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / SAMPLE_SPACING));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const z = a.z + (b.z - a.z) * t;
    terrain.work += SAMPLE_WORK + near.colliders.length;
    if (i < steps && !hasFooting(terrain, near, x, y, z)) return false;
    if (isInsideRamp(ramps, x, y, z, radius)) return false;
  }
  return true;
}
