import { PLAYER } from './config.js';
import { hasLineOfSight } from './physics.js';
import { areAllies } from './teams.js';

const BODY_LINE_BOTTOM = 0.3;
const BODY_LINE_TOP = 1.5;
const BODY_CENTER_HEIGHT = (BODY_LINE_BOTTOM + BODY_LINE_TOP) / 2;

const clamp01 = (value) => Math.min(1, Math.max(0, value));

// Pontos mais próximos entre o segmento do tiro e a linha vertical do corpo.
function findClosestPoints(origin, shot, player) {
  const bottomY = player.y + BODY_LINE_BOTTOM;
  const height = BODY_LINE_TOP - BODY_LINE_BOTTOM;
  const toOrigin = { x: origin.x - player.x, y: origin.y - bottomY, z: origin.z - player.z };
  const shotLengthSq = shot.x * shot.x + shot.y * shot.y + shot.z * shot.z;
  const shotDotOrigin = shot.x * toOrigin.x + shot.y * toOrigin.y + shot.z * toOrigin.z;
  const denominator = shotLengthSq - shot.y * shot.y;
  // Tiro vertical é paralelo ao corpo: qualquer ponto de partida serve.
  let along = denominator > 1e-9 ? clamp01((shot.y * toOrigin.y - shotDotOrigin) / denominator) : 0;
  let up = (shot.y * along + toOrigin.y) / height;
  if (up < 0 || up > 1 || denominator <= 1e-9) {
    up = clamp01(up);
    along = clamp01((up * height * shot.y - shotDotOrigin) / shotLengthSq);
  }
  const bodyPoint = { x: player.x, y: bottomY + up * height, z: player.z };
  const gap = Math.hypot(
    origin.x + shot.x * along - bodyPoint.x,
    origin.y + shot.y * along - bodyPoint.y,
    origin.z + shot.z * along - bodyPoint.z,
  );
  return { along, bodyPoint, distanceToBody: gap - PLAYER.RADIUS };
}

export function applyNearMiss(pellet, { origin, shooter, players, colliders, nearMissRadius }) {
  if (!nearMissRadius || pellet.hitPlayerId || pellet.hitRocketId || pellet.bouncePoints?.length) return pellet;
  const end = pellet.hitPoint;
  const shot = { x: end.x - origin.x, y: end.y - origin.y, z: end.z - origin.z };
  if (!(shot.x || shot.y || shot.z)) return pellet;

  let nearest = null;
  for (const player of players.values()) {
    if (player.id === shooter.id || !player.alive || areAllies(shooter, player)) continue;
    const closest = findClosestPoints(origin, shot, player);
    // along 0 é o rival atrás da origem.
    if (closest.along <= 0 || closest.distanceToBody > nearMissRadius) continue;
    if (nearest && closest.along >= nearest.along) continue;
    if (!hasLineOfSight(origin.x, origin.y, origin.z, player.x, player.y + BODY_CENTER_HEIGHT, player.z, colliders)) continue;
    nearest = { ...closest, playerId: player.id };
  }
  if (!nearest) return pellet;

  const { bodyPoint } = nearest;
  return {
    ...pellet,
    hitPlayerId: nearest.playerId,
    hitRocketId: null,
    isHead: false,
    hitZone: 'body',
    hitNormal: null,
    hitPoint: bodyPoint,
    distance: Math.hypot(bodyPoint.x - origin.x, bodyPoint.y - origin.y, bodyPoint.z - origin.z),
  };
}
