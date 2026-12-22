import { findZoneSpots, ZONE_RADIUS } from './zone_spots.js';

export { findZoneSpots, ZONE_RADIUS };
export const ZONE_MOVE_MS = 45_000;
export const ZONE_WARNING_MS = 10_000;
export const ZONE_FIRST_MS = 5_000;

const POINT_MS = 1_000;
const BELOW_ZONE = 0.5;
const ABOVE_ZONE = 3;
const MIN_MOVE_DISTANCE = 20;

function isInside(player, zone) {
  const height = player.y - zone.y;
  return player.alive && !player.isDummy && height >= -BELOW_ZONE && height <= ABOVE_ZONE &&
    Math.hypot(player.x - zone.x, player.z - zone.z) <= ZONE_RADIUS;
}

export class ZoneRound {
  constructor(spots, random = Math.random, { teamOf, onPoints } = {}) {
    this.spots = spots;
    this.random = random;
    this.teamOf = teamOf;
    this.onPoints = onPoints;
    this.scores = new Map();
    this.enteredAt = new Map();
    this.zone = this.next = this.holderId = this.holderTeam = null;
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
    this.enteredAt.delete(id);
    if (this.holderId !== id) return;
    // Com times, o aliado que fica mantém o domínio e a fração de segundo.
    this.holderId = this._longestInside([...this.enteredAt.keys()].map((key) => ({ id: key })))?.id ?? null;
    if (this.holderId !== null) return;
    this.holderTeam = null;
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
    const occupied = this._updateOccupants(players, now);
    this.lastStepAt = now;
    return scored || moved || warned || occupied;
  }

  snapshot(now) {
    return {
      objective: 'zone', scores: [...this.scores], leaderId: null, winnerId: null,
      zone: this.zone && { ...this.zone }, next: this.next && { ...this.next },
      holderId: this.holderId, holderTeam: this.holderTeam, contested: this.contested,
      movesInMs: this.moveAt === null ? ZONE_FIRST_MS : Math.max(0, this.moveAt - now),
    };
  }

  _scoreHolder(players, until) {
    const scorers = this._scorers(players);
    if (!scorers.length) return false;
    this.heldMs += until - this.lastStepAt;
    const points = Math.floor(this.heldMs / POINT_MS);
    if (points <= 0) return false;
    this.heldMs -= points * POINT_MS;
    for (const player of scorers) this.scores.set(player.id, this.score(player.id) + points);
    this.onPoints?.(this._longestInside(scorers).id, points);
    return true;
  }

  _occupants(players) {
    if (!this.zone) return [];
    return [...players.values()].filter((player) =>
      isInside(player, this.zone) && (!this.teamOf || this.teamOf(player.id) !== null));
  }

  // Quem ganha o segundo: o dono sozinho ou, com times, os aliados sem nenhum rival.
  _scorers(players) {
    const inside = this._occupants(players);
    if (this.teamOf) return inside.every((player) => this.teamOf(player.id) === this.holderTeam) ? inside : [];
    return inside.length === 1 && inside[0].id === this.holderId ? inside : [];
  }

  // Empate no tempo de entrada: vale a ordem da lista.
  _longestInside(players) {
    const since = (player) => this.enteredAt.get(player.id) ?? Infinity;
    return players.reduce((best, player) => (best && since(best) <= since(player) ? best : player), null);
  }

  _moveZone(now) {
    const previous = this.zone;
    this.zone = this.next ?? this._pickSpot(previous);
    this.next = null;
    this.moveAt += ZONE_MOVE_MS;
    if (this.moveAt <= now) this.moveAt = now + ZONE_MOVE_MS;
    this.heldMs = 0;
    if (this.zone !== previous) this.enteredAt.clear();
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

  _updateOccupants(players, now) {
    const inside = this._occupants(players);
    const { holderId, holderTeam, contested } = this.teamOf ? this._teamHold(inside, now) : this._soloHold(inside);
    const changed = holderId !== this.holderId || holderTeam !== this.holderTeam || contested !== this.contested;
    const lostHold = this.teamOf ? holderTeam !== this.holderTeam : holderId !== this.holderId;
    if (lostHold) this.heldMs = 0;
    this.holderId = holderId;
    this.holderTeam = holderTeam;
    this.contested = contested;
    return changed;
  }

  _soloHold(inside) {
    return { holderId: inside.length === 1 ? inside[0].id : null, holderTeam: null, contested: inside.length > 1 };
  }

  _teamHold(inside, now) {
    const present = new Set(inside.map((player) => player.id));
    for (const id of this.enteredAt.keys()) {
      if (!present.has(id)) this.enteredAt.delete(id);
    }
    for (const id of present) {
      if (!this.enteredAt.has(id)) this.enteredAt.set(id, now);
    }
    const teams = new Set(inside.map((player) => this.teamOf(player.id)));
    const holderTeam = teams.size === 1 ? [...teams][0] : null;
    const holderId = holderTeam === null ? null : this._longestInside(inside).id;
    return { holderId, holderTeam, contested: teams.size > 1 };
  }
}
