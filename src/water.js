// Regra da água: onde a pessoa está dentro dela e o que muda no movimento. Sem Three.js.
export const WATER = {
  SPEED_MULTIPLIER: 0.55,
  GRAVITY_MULTIPLIER: 0.45,
  MAX_FALL_SPEED: 3, // m/s
  SUBMERGE_DEPTH: 0.5, // m abaixo da superfície para a água valer
};

export const isOverZone = (point, zone) =>
  point.x >= zone.minX && point.x <= zone.maxX && point.z >= zone.minZ && point.z <= zone.maxZ;

export function isInWater(state, waterZones) {
  return Boolean(waterZones?.some(
    (zone) => isOverZone(state, zone) && state.y < zone.surfaceY - WATER.SUBMERGE_DEPTH));
}
