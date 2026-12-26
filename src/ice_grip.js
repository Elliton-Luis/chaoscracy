// Onde o chão do Lago Congelado não escorrega: faixas no nível do gelo e o topo de peças. Sem Three.js.
import { isOverZone } from './water.js';

const FLOOR_EPSILON = 0.05;
const SLIPPERY_MATERIALS = new Set(['ice', 'snow']);

const isUnderFeet = (box, state, radius) => {
  const dx = state.x - Math.max(box.minX, Math.min(box.maxX, state.x));
  const dz = state.z - Math.max(box.minZ, Math.min(box.maxZ, state.z));
  return dx * dx + dz * dz < radius * radius;
};

// No nível do gelo vale a faixa; acima ou abaixo dele vale o material em que a pessoa pisa.
export function hasGrip(state, gripZones, colliders, ramps, radius) {
  if (Math.abs(state.y) <= FLOOR_EPSILON) return gripZones.some((zone) => isOverZone(state, zone));
  const onBox = colliders.some((box) => !SLIPPERY_MATERIALS.has(box.mat) &&
    Math.abs(box.maxY - state.y) <= FLOOR_EPSILON && isUnderFeet(box, state, radius));
  return onBox || ramps.some((ramp) => !SLIPPERY_MATERIALS.has(ramp.mat) && isOverZone(state, ramp));
}
