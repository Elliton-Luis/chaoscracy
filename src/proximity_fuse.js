// Espoleta de aproximação: o projétil explode quando para de se aproximar de um rival que está perto.
import { hasLineOfSight } from './physics.js';
import { areAllies } from './teams.js';

const PLAYER_CENTER_HEIGHT = 0.9;

export function shouldDetonateNear(rocket, players, colliders) {
  if (!rocket.proximityRadius) return false;
  rocket.approachedPlayerIds ??= new Set();
  const shooter = players.get(rocket.shooterId);

  for (const player of players.values()) {
    if (player.id === rocket.shooterId || !player.alive || player.spawnProtectionTimer > 0) continue;
    if (areAllies(shooter, player)) continue;
    const toX = player.x - rocket.x;
    const toY = player.y + PLAYER_CENTER_HEIGHT - rocket.y;
    const toZ = player.z - rocket.z;
    if (Math.hypot(toX, toY, toZ) > rocket.proximityRadius) {
      rocket.approachedPlayerIds.delete(player.id);
    } else if (rocket.dx * toX + rocket.dy * toY + rocket.dz * toZ > 0) {
      rocket.approachedPlayerIds.add(player.id);
    } else if (rocket.approachedPlayerIds.has(player.id) &&
        hasLineOfSight(rocket.x, rocket.y, rocket.z, player.x, player.y + PLAYER_CENTER_HEIGHT, player.z, colliders)) {
      return true;
    }
  }
  return false;
}
