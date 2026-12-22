export const FLAG_RETURN_MS = 10_000;

export { normalizeMatchObjective, rankMatchPlayers } from './match_objectives.js';

export function addFlagTower(map) {
  const half = map.size / 2;
  const candidates = [];
  for (let x = -half + 5; x <= half - 5; x += 1.5) {
    for (let z = -half + 11; z <= half - 14; z += 1.5) candidates.push({ x, z });
  }
  candidates.unshift({ x: 0, z: 0 });
  candidates.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const obstructed = (x, z) => {
    const minX = x - 2.8, maxX = x + 2.8, minZ = z - 10.5, maxZ = z + 13;
    const overlaps = (ax, az, bx, bz) => ax < maxX && bx > minX && az < maxZ && bz > minZ;
    return (map.obstacles ?? []).some((o) => !o.noCollision && overlaps(o.x - o.w / 2, o.z - o.d / 2, o.x + o.w / 2, o.z + o.d / 2)) ||
      (map.ramps ?? []).some((r) => overlaps(r.minX, r.minZ, r.maxX, r.maxZ)) ||
      (map.groundHoles ?? []).some((h) => overlaps(h.minX, h.minZ, h.maxX, h.maxZ)) ||
      (map.trees ?? []).some((t) => overlaps(t.x - 1, t.z - 1, t.x + 1, t.z + 1)) ||
      (map.spawns ?? []).some((p) => overlaps(p.x - 1, p.z - 1, p.x + 1, p.z + 1));
  };
  const { x, z } = candidates.find((p) => !obstructed(p.x, p.z)) ?? { x: 0, z: 0 };
  const height = 4.7;
  const pad = (dz, top, size) => ({ x, z: z + dz, w: size, d: size, h: 0.6, y: top - 0.3, mat: 'rust' });
  return {
    ...map,
    flagTower: { x, y: height, z },
    obstacles: [...map.obstacles,
      { x, y: height / 2, z, w: 4, h: height, d: 4, mat: 'concrete' },
      pad(11.3, 1.05, 2.3), pad(7.7, 2.2, 2.35), pad(4.25, 3.45, 2.35)],
    ramps: [...(map.ramps ?? []), { minX: x - 1.08, maxX: x + 1.08, minZ: z - 10, maxZ: z - 2,
      yLow: 0, yHigh: height, dir: '+z', mat: 'rust' }],
  };
}

export class FlagRound {
  constructor(home, { onPoints } = {}) {
    this.onPoints = onPoints;
    this.home = { ...home };
    this.position = this.home;
    this.carrierId = null;
    this.returnAt = 0;
    this.nextPointAt = 0;
    this.scores = new Map();
  }

  take(player, now) {
    this.carrierId = player.id;
    this.nextPointAt = now + 1_000;
    this.returnAt = 0;
  }

  drop(player, now, getGround) {
    if (this.carrierId !== player.id) return false;
    this.carrierId = null;
    this.position = player.y < -7.5 ? this.home : getGround(player);
    this.returnAt = this.position === this.home ? 0 : now + FLAG_RETURN_MS;
    return true;
  }

  sendHome(playerId) {
    if (this.carrierId !== playerId) return false;
    this.carrierId = null;
    this.position = this.home;
    this.returnAt = 0;
    return true;
  }

  step(players, now, getGround) {
    if (this.carrierId) {
      const carrier = players.get(this.carrierId);
      if (!carrier) {
        this.carrierId = null;
        this.position = this.home;
        return true;
      }
      if (!carrier.alive || carrier.y < -7.5) return this.drop(carrier, now, getGround);
      if (now < this.nextPointAt) return false;
      const earned = 1 + Math.floor((now - this.nextPointAt) / 1000);
      this.scores.set(carrier.id, (this.scores.get(carrier.id) ?? 0) + earned);
      this.nextPointAt += earned * 1000;
      this.onPoints?.(carrier.id, earned);
      return true;
    }
    const returning = this.returnAt > 0 && now >= this.returnAt;
    if (returning) {
      this.position = this.home;
      this.returnAt = 0;
    }
    let nearest = null;
    let best = 1.15;
    for (const player of players.values()) {
      if (!player.alive || player.isDummy || Math.abs(player.y - this.position.y) > 0.65) continue;
      const distance = Math.hypot(player.x - this.position.x, player.z - this.position.z);
      if (distance < best) { best = distance; nearest = player; }
    }
    if (!nearest) return returning;
    this.take(nearest, now);
    return true;
  }

  snapshot() {
    return { carrierId: this.carrierId, position: this.position, dropped: this.returnAt > 0, scores: [...this.scores] };
  }
}
