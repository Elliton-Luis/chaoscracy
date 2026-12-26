// Lugares em que a zona cabe: chão alcançável, a céu aberto e longe dos nascimentos.
import { PLAYER } from './config.js';
import { buildCollidersFromMap } from './physics.js';
import { listFloorBoxes } from './upper_floor.js';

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

// Células sem laje sob o centro: na cidade, os vãos bloqueiam como um muro.
function markUnsupported(grid, floors, size) {
  const half = size / 2;
  const supported = new Uint8Array(grid.blocked.length);
  for (const box of floors) {
    for (let row = 0; row < grid.width; row++) {
      const z = (row + 0.5) * CELL_SIZE - half;
      if (z < box.minZ || z > box.maxZ) continue;
      for (let col = 0; col < grid.width; col++) {
        const x = (col + 0.5) * CELL_SIZE - half;
        if (x >= box.minX && x <= box.maxX) supported[row * grid.width + col] = 1;
      }
    }
  }
  supported.forEach((value, cell) => { if (!value) grid.blocked[cell] = 1; });
  return supported;
}

// O círculo inteiro tem de estar sobre a laje.
function isCircleSupported(supported, { width, cellAt }, spot) {
  for (let dx = -ZONE_RADIUS; dx <= ZONE_RADIUS; dx += CELL_SIZE) {
    for (let dz = -ZONE_RADIUS; dz <= ZONE_RADIUS; dz += CELL_SIZE) {
      if (Math.hypot(dx, dz) <= ZONE_RADIUS && !supported[cellAt({ x: spot.x + dx, z: spot.z + dz })]) return false;
    }
  }
  return true;
}

function listFloorSpots(mapData, level, spawns) {
  const colliders = buildCollidersFromMap(mapData).filter((box) => box.maxY > level + GROUND_EPSILON);
  const floorGaps = level ? [] : [...(mapData.groundHoles ?? []), ...(mapData.ramps ?? [])];
  const walkBlockers = colliders.filter((box) => box.maxY > level + STEP_HEIGHT && box.minY < level + PLAYER.HEIGHT);
  const grid = buildGroundGrid(mapData, [...walkBlockers, ...floorGaps]);
  const supported = level && markUnsupported(grid, listFloorBoxes(buildCollidersFromMap(mapData), level), mapData.size);
  // O chão é de mão dupla: ligar cada nascimento ao primeiro liga todos entre si.
  const reached = spawns.length ? floodFrom(grid, grid.cellAt(spawns[0])) : null;
  if (!reached || !spawns.every((spawn) => reached[grid.cellAt(spawn)])) return [];

  // Telhados e passarelas também contam: a zona fica sempre a céu aberto.
  const obstacles = [...colliders, ...floorGaps];
  const limit = mapData.size / 2 - ZONE_RADIUS;
  const spots = [];
  for (let x = -limit; x <= limit; x += SPOT_SPACING) {
    for (let z = -limit; z <= limit; z += SPOT_SPACING) {
      const spot = { x, y: level, z };
      if (reached[grid.cellAt(spot)] && (!supported || isCircleSupported(supported, grid, spot)) &&
          mapData.spawns.every((spawn) => Math.hypot(spawn.x - x, spawn.z - z) >= MIN_SPAWN_DISTANCE) &&
          obstacles.every((rect) => distanceToRect(x, z, rect) >= ZONE_RADIUS)) spots.push(spot);
    }
  }
  return spots;
}

export function findZoneSpots(mapData) {
  const spawns = mapData.spawns ?? [];
  const { upperFloor } = mapData;
  if (!upperFloor) return listFloorSpots(mapData, 0, spawns);
  return [0, upperFloor].flatMap((level) =>
    listFloorSpots(mapData, level, spawns.filter((spawn) => Math.abs(spawn.y - level) < STEP_HEIGHT)));
}
