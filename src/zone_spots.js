// Lugares em que a zona cabe: chão alcançável, a céu aberto e longe dos nascimentos.
import { PLAYER } from './config.js';
import { buildCollidersFromMap } from './physics.js';

export const ZONE_RADIUS = 3.5;

const MIN_SPAWN_DISTANCE = 8;
const SPOT_SPACING = 4;
const CELL_SIZE = 0.5;
// Altura que a física sobe sem pulo.
const STEP_HEIGHT = 0.42;
const GROUND_EPSILON = 0.05;

const distanceToRect = (x, z, rect) => Math.hypot(
  x - Math.max(rect.minX, Math.min(rect.maxX, x)), z - Math.max(rect.minZ, Math.min(rect.maxZ, z)));

// Grade do chão: marca as células em que o corpo de um jogador não cabe.
function buildGroundGrid(mapData, blockers) {
  const half = mapData.size / 2;
  const width = Math.ceil(mapData.size / CELL_SIZE);
  const blocked = new Uint8Array(width * width);
  const toIndex = (value) => Math.max(0, Math.min(width - 1, Math.floor((value + half) / CELL_SIZE)));
  const centerOf = (index) => (index + 0.5) * CELL_SIZE - half;
  for (const rect of blockers) {
    for (let col = toIndex(rect.minX - PLAYER.RADIUS); col <= toIndex(rect.maxX + PLAYER.RADIUS); col++) {
      for (let row = toIndex(rect.minZ - PLAYER.RADIUS); row <= toIndex(rect.maxZ + PLAYER.RADIUS); row++) {
        if (distanceToRect(centerOf(col), centerOf(row), rect) < PLAYER.RADIUS) blocked[row * width + col] = 1;
      }
    }
  }
  return { width, blocked, cellAt: (point) => toIndex(point.z) * width + toIndex(point.x) };
}

function floodFrom({ width, blocked }, start) {
  const reached = new Uint8Array(blocked.length);
  const queue = [start];
  reached[start] = 1;
  const visit = (cell) => {
    if (reached[cell] || blocked[cell]) return;
    reached[cell] = 1;
    queue.push(cell);
  };
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const col = cell % width;
    if (col > 0) visit(cell - 1);
    if (col < width - 1) visit(cell + 1);
    if (cell >= width) visit(cell - width);
    if (cell + width < blocked.length) visit(cell + width);
  }
  return reached;
}

export function findZoneSpots(mapData) {
  const spawns = mapData.spawns ?? [];
  const colliders = buildCollidersFromMap(mapData).filter((box) => box.maxY > GROUND_EPSILON);
  const floorGaps = [...(mapData.groundHoles ?? []), ...(mapData.ramps ?? [])];
  const walkBlockers = colliders.filter((box) => box.maxY > STEP_HEIGHT && box.minY < PLAYER.HEIGHT);
  const grid = buildGroundGrid(mapData, [...walkBlockers, ...floorGaps]);
  // O chão é de mão dupla: ligar cada nascimento ao primeiro liga todos entre si.
  const reached = spawns.length ? floodFrom(grid, grid.cellAt(spawns[0])) : null;
  if (!reached || !spawns.every((spawn) => reached[grid.cellAt(spawn)])) return [];

  // Telhados e passarelas também contam: a zona fica sempre a céu aberto.
  const obstacles = [...colliders, ...floorGaps];
  const limit = mapData.size / 2 - ZONE_RADIUS;
  const spots = [];
  for (let x = -limit; x <= limit; x += SPOT_SPACING) {
    for (let z = -limit; z <= limit; z += SPOT_SPACING) {
      const spot = { x, y: 0, z };
      if (reached[grid.cellAt(spot)] &&
          spawns.every((spawn) => Math.hypot(spawn.x - x, spawn.z - z) >= MIN_SPAWN_DISTANCE) &&
          obstacles.every((rect) => distanceToRect(x, z, rect) >= ZONE_RADIUS)) spots.push(spot);
    }
  }
  return spots;
}
