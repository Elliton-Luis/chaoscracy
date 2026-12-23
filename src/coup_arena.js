// Nascimentos por lado e limpeza do mapa entre as rodadas do Golpe de Estado.
import { PLAYER } from './config.js';
import { buildCollidersFromMap } from './physics.js';

const SPAWN_RADIUS = 6;
const ALLY_SPACINGS = [1.8, 1.2];
const SPACING_EPSILON = 1e-6;
const GRID_STEP = 0.6;
const STEP_HEIGHT = 0.42;
const LEVEL_EPSILON = 0.1;
const EDGE_MARGIN = 1;

const isInside = (x, z, rect, margin) =>
  x > rect.minX - margin && x < rect.maxX + margin && z > rect.minZ - margin && z < rect.maxZ + margin;

function makeFreeTest(mapData, center) {
  const boxes = buildCollidersFromMap(mapData);
  const walls = boxes.filter((box) => box.maxY > center.y + STEP_HEIGHT && box.minY < center.y + PLAYER.HEIGHT);
  const gaps = [...(mapData.groundHoles ?? []), ...(mapData.ramps ?? [])];
  const floors = boxes.filter((box) => Math.abs(box.maxY - center.y) <= LEVEL_EPSILON);
  const limit = mapData.size / 2 - EDGE_MARGIN;
  return (x, z) => Math.abs(x) <= limit && Math.abs(z) <= limit &&
    !walls.some((box) => isInside(x, z, box, PLAYER.RADIUS)) &&
    !gaps.some((gap) => isInside(x, z, gap, PLAYER.RADIUS)) &&
    (center.y <= LEVEL_EPSILON || floors.some((box) => isInside(x, z, box, 0)));
}

// Sem parede entre o extremo e o ponto: ninguém nasce do outro lado de um muro.
function isReachable(isFree, center, x, z) {
  const steps = Math.ceil(Math.hypot(x - center.x, z - center.z) / (GRID_STEP / 2));
  for (let i = 1; i <= steps; i++) {
    if (!isFree(center.x + (x - center.x) * i / steps, center.z + (z - center.z) * i / steps)) return false;
  }
  return true;
}

// Primeiro a linha do extremo, lado a lado; depois as fileiras de trás e, por último, as da frente.
function listCandidates(center, yaw) {
  const cells = Math.floor(SPAWN_RADIUS / GRID_STEP);
  const candidates = [];
  for (let side = -cells; side <= cells; side++) {
    for (let ahead = -cells; ahead <= cells; ahead++) {
      if (Math.hypot(side, ahead) * GRID_STEP > SPAWN_RADIUS) continue;
      const x = center.x + (side * Math.cos(yaw) - ahead * Math.sin(yaw)) * GRID_STEP;
      const z = center.z - (side * Math.sin(yaw) + ahead * Math.cos(yaw)) * GRID_STEP;
      candidates.push({ x, z, side, ahead });
    }
  }
  return candidates.sort((a, b) => Math.abs(a.ahead) - Math.abs(b.ahead) || a.ahead - b.ahead ||
    Math.abs(a.side) - Math.abs(b.side) || b.side - a.side);
}

// A distância menor entre aliados só vale quando a maior não deixa lugar para todos.
function pickSpaced(candidates, count, isUsable) {
  const chosen = [];
  for (const spacing of ALLY_SPACINGS) {
    for (const { x, z } of candidates) {
      if (chosen.length >= count) return chosen;
      const apart = chosen.every((spot) => Math.hypot(spot.x - x, spot.z - z) >= spacing - SPACING_EPSILON);
      if (apart && isUsable(x, z)) chosen.push({ x, z });
    }
  }
  return chosen;
}

export function findTeamSpawns(mapData, center, count, facing) {
  const isFree = makeFreeTest(mapData, center);
  const yaw = Math.atan2(center.x - facing.x, center.z - facing.z);
  const chosen = pickSpaced(listCandidates(center, yaw), count, (x, z) => isReachable(isFree, center, x, z));
  if (!chosen.length) chosen.push({ x: center.x, z: center.z });
  return Array.from({ length: count }, (_, i) => ({ ...chosen[i % chosen.length], y: center.y, yaw }));
}

export function resetArena(game) {
  const { world, weapon } = game;
  for (const id of [...(world?.rockets?.keys() ?? [])]) world.removeRocket(id);
  for (const id of [...(world?.grenades?.keys() ?? [])]) world.removeGrenade(id);
  game._firePatches?.clear();
  game._smokeClouds?.clear();
  game._pendingExplosions = [];
  game._pendingBurst = null;
  game._hostAmmo?.clear();
  game._hostLastShotTime?.clear();
  game._skillCooldowns?.clear();
  game._lastUtilityThrowAt?.clear();
  game._grenadeCooldowns = game._createEmptyUtilityCooldowns?.() ?? {};
  game._cloakReadyAt = 0;
  weapon?.reset();
  for (const player of game.players.values()) {
    player.weaponSwitchReadyAt = player.cloakUntil = player.cloakReadyAt = player.nextMolotovAt = 0;
    player.knifeThrowStarted = player.knifeThrowRelease = null;
    player.lastUtilityThrowAt?.clear();
    player.abilityReadyAt?.clear();
  }
}
