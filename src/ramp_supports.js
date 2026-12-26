// Como a rampa se liga ao mapa: apoios, escoras e a folga até o piso de destino.
import { getRampUndersideAt } from './ramp_solid.js';
import { getRampHeightAt, isOverHole } from './physics.js';

const MIN_SUPPORT_HEIGHT = 1.5;
const MAX_SUPPORT_HEIGHT = 9;
const TOUCHING_GAP = 0.02;
const MAX_CLOSED_GAP = 0.6;
const SEARCHED_GAP = 3;
// Degrau que ainda conta como encostado no piso de destino.
const LANDING_STEP = 0.3;

const overlaps = (area, box) => area.maxX > box.minX && area.minX < box.maxX &&
  area.maxZ > box.minZ && area.minZ < box.maxZ;

export function isAreaFree(area, minY, maxY, ramp, { colliders = [], ramps = [] } = {}) {
  return !colliders.some((box) => overlaps(area, box) && box.minY < maxY && box.maxY > minY) &&
    !ramps.some((other) => other !== ramp && overlaps(area, other) && other.yLow < maxY && other.yHigh > minY);
}

// `foot` é a área do apoio; devolve a altura da base, ou null quando o apoio não cabe.
export function findSupportBase(foot, ramp, { colliders = [], ramps = [], groundHoles } = {}) {
  const x = (foot.minX + foot.maxX) / 2;
  const z = (foot.minZ + foot.maxZ) / 2;
  const top = getRampUndersideAt(ramp, x, z);
  if (ramps.some((other) => other !== ramp && overlaps(foot, other) && other.yLow < top)) return null;
  let base = isOverHole(groundHoles, x, z) ? -Infinity : 0;
  for (const box of colliders) {
    if (!overlaps(foot, box) || box.minY >= top) continue;
    if (box.maxY > top - 0.05) return null;
    base = Math.max(base, box.maxY);
  }
  const height = top - base;
  return height > MIN_SUPPORT_HEIGHT && height <= MAX_SUPPORT_HEIGHT ? base : null;
}

function isLandingAt(area, height, ramp, { colliders = [], ramps = [], groundHoles }) {
  const x = (area.minX + area.maxX) / 2, z = (area.minZ + area.maxZ) / 2;
  if (Math.abs(height) < 0.05 && !isOverHole(groundHoles, x, z)) return true;
  if (colliders.some((box) => overlaps(area, box) && box.minY <= height && box.maxY >= height - LANDING_STEP)) return true;
  return ramps.some((other) => other !== ramp && overlaps(area, other) &&
    Math.abs(getRampHeightAt(other, x, z) - height) <= LANDING_STEP);
}

// Folga horizontal entre a ponta alta e o que ela deveria tocar.
export function findEndGap({ length, width, yHigh, area }, ramp, surroundings) {
  if (!surroundings) return { size: 0, canClose: false };
  for (let size = 0; size <= SEARCHED_GAP; size += 0.05) {
    if (isLandingAt(area(length - 0.1, length + size + 0.01, 0, width), yHigh, ramp, surroundings)) {
      return { size: size + 0.02, canClose: size > TOUCHING_GAP && size <= MAX_CLOSED_GAP };
    }
  }
  return { size: Infinity, canClose: false };
}
