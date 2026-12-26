// Volume da prancha de uma rampa, para as regras. Sem dependência de Three.js.

export const RAMP_THICKNESS = 0.3;
const UNDER_TOLERANCE = 0.05;
// Olho ou alvo encostado na face de cima não conta como tapado.
const SIGHT_SKIN = 0.05;

// Fração percorrida no sentido da subida, sem limitar ao comprimento da rampa.
function climbFraction({ minX, maxX, minZ, maxZ, dir }, x, z) {
  if (dir === '+x') return (x - minX) / Math.max(0.001, maxX - minX);
  if (dir === '-x') return (maxX - x) / Math.max(0.001, maxX - minX);
  if (dir === '+z') return (z - minZ) / Math.max(0.001, maxZ - minZ);
  return (maxZ - z) / Math.max(0.001, maxZ - minZ);
}

const surfaceAt = (ramp, x, z) => ramp.yLow + (ramp.yHigh - ramp.yLow) * climbFraction(ramp, x, z);

export function getRampUndersideAt(ramp, x, z) {
  const inside = surfaceAt(ramp, Math.max(ramp.minX, Math.min(ramp.maxX, x)), Math.max(ramp.minZ, Math.min(ramp.maxZ, z)));
  return Math.max(ramp.yLow, inside - RAMP_THICKNESS);
}

// Cada plano devolve um valor positivo quando o ponto está fora da prancha.
const OUTSIDE_PLANES = [
  (r, x) => r.minX - x,
  (r, x) => x - r.maxX,
  (r, x, y, z) => r.minZ - z,
  (r, x, y, z) => z - r.maxZ,
  (r, x, y) => r.yLow - y,
  (r, x, y, z) => y - (surfaceAt(r, x, z) - SIGHT_SKIN),
  (r, x, y, z) => surfaceAt(r, x, z) - RAMP_THICKNESS - y,
];

export function doesSegmentCrossRamp(ax, ay, az, bx, by, bz, ramp) {
  // Descarte barato: a função roda muitas vezes por quadro.
  if ((ax < ramp.minX && bx < ramp.minX) || (ax > ramp.maxX && bx > ramp.maxX) ||
      (az < ramp.minZ && bz < ramp.minZ) || (az > ramp.maxZ && bz > ramp.maxZ) ||
      (ay < ramp.yLow && by < ramp.yLow) || (ay > ramp.yHigh && by > ramp.yHigh)) return false;
  let tMin = 0;
  let tMax = 1;
  for (const outside of OUTSIDE_PLANES) {
    const from = outside(ramp, ax, ay, az);
    const to = outside(ramp, bx, by, bz);
    if (from > 0 && to > 0) return false;
    if (from > 0) tMin = Math.max(tMin, from / (from - to));
    else if (to > 0) tMax = Math.min(tMax, from / (from - to));
    if (tMin > tMax) return false;
  }
  return tMax > 0.001 && tMin < 0.999;
}

// Uma esfera que estava abaixo da prancha e agora entraria nela: devolve a altura máxima do centro.
export function findRampCeiling(ramp, from, to, radius) {
  const touches = (p) => p.x + radius >= ramp.minX && p.x - radius <= ramp.maxX &&
    p.z + radius >= ramp.minZ && p.z - radius <= ramp.maxZ;
  if (!touches(to)) return null;
  const wasUnder = from.y + radius <= getRampUndersideAt(ramp, from.x, from.z) + UNDER_TOLERANCE;
  const ceiling = getRampUndersideAt(ramp, to.x, to.z);
  return wasUnder && to.y + radius > ceiling ? ceiling - radius : null;
}

// Posição do centro nos eixos da rampa: `along` cresce na subida, `lateral` é a distância para fora da largura.
function locateOnRamp(ramp, x, z) {
  const alongX = ramp.dir.endsWith('x');
  const length = alongX ? ramp.maxX - ramp.minX : ramp.maxZ - ramp.minZ;
  const across = alongX ? z : x;
  const min = alongX ? ramp.minZ : ramp.minX;
  const max = alongX ? ramp.maxZ : ramp.maxX;
  return { length, along: climbFraction(ramp, x, z) * length, lateral: Math.max(0, min - across, across - max) };
}

// Fundo mais baixo da prancha sobre um cilindro, ou null quando ele não está sob a rampa.
export function getRampCeilingOver(ramp, x, z, radius) {
  const { length, along, lateral } = locateOnRamp(ramp, x, z);
  if (lateral >= radius) return null;
  const reach = Math.sqrt(radius * radius - lateral * lateral);
  if (along + reach <= 0 || along - reach >= length) return null;
  const lowest = Math.max(0, along - reach) / Math.max(0.001, length);
  return Math.max(ramp.yLow, ramp.yLow + (ramp.yHigh - ramp.yLow) * lowest - RAMP_THICKNESS);
}

// Os pés abaixo do fundo da prancha: só quem está no vão fica assim.
export function isBelowRampSlab(ramp, x, y, z) {
  return y < getRampUndersideAt(ramp, x, z) - UNDER_TOLERANCE;
}

// Devolve quem veio por baixo na direção da ponta alta, só até a cabeça caber. Falso se não cabe.
export function retreatFromRampCeiling(state, ramp, radius, height) {
  const { length, along, lateral } = locateOnRamp(ramp, state.x, state.z);
  const fitsFrom = length * (state.y + height + RAMP_THICKNESS - ramp.yLow) / Math.max(0.001, ramp.yHigh - ramp.yLow);
  if (lateral >= radius || fitsFrom > length) return false;
  const move = fitsFrom + Math.sqrt(radius * radius - lateral * lateral) + 1e-4 - along;
  if (move <= 0) return true;
  const axis = ramp.dir.endsWith('x') ? 'x' : 'z';
  const sign = ramp.dir.startsWith('+') ? 1 : -1;
  state[axis] += sign * move;
  const speed = `v${axis}`;
  if (state[speed] * sign < 0) state[speed] = 0;
  return true;
}

// Os pés no vão e a cabeça dentro da prancha: ali não cabe um corpo.
export function isStuckUnderRamp(ramp, x, y, z, radius, height) {
  const ceiling = getRampCeilingOver(ramp, x, z, radius);
  return ceiling !== null && ceiling < y + height &&
    isBelowRampSlab(ramp, Math.max(ramp.minX, Math.min(ramp.maxX, x)), y, Math.max(ramp.minZ, Math.min(ramp.maxZ, z)));
}
