import { PLAYER } from './config.js';
import { buildCollidersFromMap } from './physics.js';

export const ZONE_RADIUS = 3.5;
export const ZONE_MOVE_MS = 45_000;
export const ZONE_WARNING_MS = 10_000;
export const ZONE_FIRST_MS = 5_000;

const POINT_MS = 1_000;
const BELOW_ZONE = 0.5;
const ABOVE_ZONE = 3;
const MIN_MOVE_DISTANCE = 20;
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

function isInside(player, zone) {
  const height = player.y - zone.y;
  return player.alive && !player.isDummy && height >= -BELOW_ZONE && height <= ABOVE_ZONE &&
    Math.hypot(player.x - zone.x, player.z - zone.z) <= ZONE_RADIUS;
}

export class ZoneRound {
  constructor(spots, random = Math.random) {
    this.spots = spots;
    this.random = random;
    this.scores = new Map();
    this.zone = this.next = this.holderId = null;
    this.contested = false;
    this.heldMs = 0;
    this.lastStepAt = 0;
    this.moveAt = null;
  }

  addPlayer(id) {
    if (!this.scores.has(id)) this.scores.set(id, 0);
  }

  removePlayer(id) {
    this.scores.delete(id);
    if (this.holderId !== id) return;
    this.holderId = null;
    this.heldMs = 0;
  }

  score(id) {
    return this.scores.get(id) ?? 0;
  }

  recordKill() {
    return false;
  }

  step(players, now) {
    this.moveAt ??= now + ZONE_FIRST_MS;
    // O tempo até a mudança conta antes dela: o ponto completo entra.
    const scored = this._scoreHolder(players, Math.min(now, this.moveAt));
    const moved = now >= this.moveAt && this._moveZone(now);
    const warned = this._announceNext(now);
    const occupied = this._updateOccupants(players);
    this.lastStepAt = now;
    return scored || moved || warned || occupied;
  }

  snapshot(now) {
    return {
      objective: 'zone', scores: [...this.scores], leaderId: null, winnerId: null,
      zone: this.zone && { ...this.zone }, next: this.next && { ...this.next },
      holderId: this.holderId, contested: this.contested,
      movesInMs: this.moveAt === null ? ZONE_FIRST_MS : Math.max(0, this.moveAt - now),
    };
  }

  _scoreHolder(players, until) {
    const holder = players.get(this.holderId);
    if (!holder || !this.zone || !isInside(holder, this.zone)) return false;
    for (const player of players.values()) {
      if (player !== holder && isInside(player, this.zone)) return false;
    }
    this.heldMs += until - this.lastStepAt;
    const points = Math.floor(this.heldMs / POINT_MS);
    if (points <= 0) return false;
    this.heldMs -= points * POINT_MS;
    this.scores.set(this.holderId, this.score(this.holderId) + points);
    return true;
  }

  _moveZone(now) {
    const previous = this.zone;
    this.zone = this.next ?? this._pickSpot(previous);
    this.next = null;
    this.moveAt += ZONE_MOVE_MS;
    if (this.moveAt <= now) this.moveAt = now + ZONE_MOVE_MS;
    this.heldMs = 0;
    return this.zone !== previous;
  }

  _announceNext(now) {
    if (!this.zone || this.next || now < this.moveAt - ZONE_WARNING_MS) return false;
    this.next = this._pickSpot(this.zone);
    return this.next !== null;
  }

  _pickSpot(current) {
    const distance = (spot) => (current ? Math.hypot(spot.x - current.x, spot.z - current.z) : Infinity);
    let choices = this.spots.filter((spot) => distance(spot) >= MIN_MOVE_DISTANCE);
    if (!choices.length) {
      const farthest = Math.max(...this.spots.map(distance));
      choices = this.spots.filter((spot) => distance(spot) === farthest);
    }
    return choices[Math.floor(this.random() * choices.length)] ?? null;
  }

  _updateOccupants(players) {
    let count = 0;
    let onlyId = null;
    if (this.zone) {
      for (const player of players.values()) {
        if (!isInside(player, this.zone)) continue;
        count++;
        onlyId = player.id;
      }
    }
    const holderId = count === 1 ? onlyId : null;
    const contested = count > 1;
    const changed = holderId !== this.holderId || contested !== this.contested;
    if (holderId !== this.holderId) this.heldMs = 0;
    this.holderId = holderId;
    this.contested = contested;
    return changed;
  }
}
