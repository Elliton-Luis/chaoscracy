// Onde o meteoro cai no mapa e quem as explosões dos eventos de grupo atingem.

import { hasLineOfSight } from './physics.js';

export const METEOR_RADIUS = 4;
export const POTATO_BLAST_RADIUS = 4;
const METEOR_CENTER_DAMAGE = 70;
const METEOR_EDGE_DAMAGE = 20;
const POTATO_BLAST_DAMAGE = 60;
const BODY_CENTER_HEIGHT = 0.9;
const METEOR_SIGHT_HEIGHT = 0.3;
const SEARCH_HEIGHT = 60;
const EDGE_MARGIN = 0.5;

// Dentro da arena, fora dos buracos e na superfície mais alta: o telhado protege quem está embaixo.
export function placeMeteor(world, mapData, x, z) {
  const limit = mapData.size / 2 - EDGE_MARGIN;
  const clamp = (value) => Math.max(-limit, Math.min(limit, value));
  const point = { x: clamp(x), z: clamp(z) };
  for (const hole of mapData.groundHoles ?? []) {
    if (point.x <= hole.minX || point.x >= hole.maxX || point.z <= hole.minZ || point.z >= hole.maxZ) continue;
    const exits = [['x', hole.minX - EDGE_MARGIN], ['x', hole.maxX + EDGE_MARGIN],
      ['z', hole.minZ - EDGE_MARGIN], ['z', hole.maxZ + EDGE_MARGIN]];
    const [axis, value] = exits.sort((a, b) => Math.abs(point[a[0]] - a[1]) - Math.abs(point[b[0]] - b[1]))[0];
    point[axis] = value;
  }
  return { x: point.x, y: world.getGroundBelow({ x: point.x, y: SEARCH_HEIGHT, z: point.z }).y, z: point.z };
}

function reachedPlayers(players, origin, sightY, radius, colliders) {
  const reached = [];
  for (const player of players) {
    if (!player.alive) continue;
    const centerY = player.y + BODY_CENTER_HEIGHT;
    const distance = Math.hypot(player.x - origin.x, centerY - origin.y, player.z - origin.z);
    if (distance > radius || !hasLineOfSight(origin.x, sightY, origin.z, player.x, centerY, player.z, colliders)) continue;
    reached.push({ player, distance });
  }
  return reached;
}

export function meteorHits(players, point, colliders) {
  return reachedPlayers(players, point, point.y + METEOR_SIGHT_HEIGHT, METEOR_RADIUS, colliders).map(({ player, distance }) => ({
    playerId: player.id,
    amount: Math.round(METEOR_CENTER_DAMAGE - (METEOR_CENTER_DAMAGE - METEOR_EDGE_DAMAGE) * (distance / METEOR_RADIUS)),
  }));
}

export function potatoHits(players, holder, colliders) {
  const center = { x: holder.x, y: holder.y + BODY_CENTER_HEIGHT, z: holder.z };
  return reachedPlayers(players, center, center.y, POTATO_BLAST_RADIUS, colliders)
    .filter(({ player }) => player.id !== holder.id)
    .map(({ player }) => ({ playerId: player.id, amount: POTATO_BLAST_DAMAGE }));
}
