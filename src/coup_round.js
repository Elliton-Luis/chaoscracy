// Regra do Golpe de Estado: fases, Interferidor e vitória. Sem rede, tela nem Three.js.
import { dropDevice, dropFromLifeless, pickUpDevice } from './coup_device.js';
import { isNear, REACH } from './coup_places.js';
import { snapshotRound } from './coup_snapshot.js';
import { ZONE_RADIUS } from './zone_spots.js';

export { pickCoupPlaces } from './coup_places.js';

export const COUP_TIMES = {
  prep: 10_000, live: 105_000, armed: 40_000, over: 5_000, plant: 3_000, disarm: 6_000,
};
export const COUP_WINS = 7;
export const COUP_SWAP_AFTER = 6;

const STILL_SPEED = 0.35;
const ACTION_BY_PHASE = { live: 'plant', armed: 'disarm' };

const isStill = (player) => (player.speed ?? 0) <= STILL_SPEED && player.onGround !== false;
const pointOf = ({ x, y, z }) => ({ x, y, z });

export class CoupRound {
  constructor({ sites, attackSpawn, teamOf, onRoundWon, random = Math.random }) {
    Object.assign(this, { sites, attackSpawn, teamOf, onRoundWon, random });
    this.phase = null;
    this.phaseEndsAt = 0;
    this.round = 0;
    this.attackTeam = 0;
    this.wins = [0, 0];
    this.isFinished = false;
    this.holding = new Set();
    this.changed = false;
    this._clearRound();
  }

  _clearRound() {
    this.carrierId = this.dropped = this.armedAt = this.action = this.lastResult = null;
    this.participants = { saboteur: [], clerk: [] };
  }

  sideOf(team) {
    if (team === null || team === undefined) return null;
    return team === this.attackTeam ? 'saboteur' : 'clerk';
  }

  startRound(players, now) {
    this.round += 1;
    this.attackTeam = this.round <= COUP_SWAP_AFTER ? 0 : 1;
    this._clearRound();
    this._enter('prep', now + COUP_TIMES.prep);
    this._drawCarrier(players);
    this.changed = false;
  }

  setHolding(id, holding) {
    if (holding) {
      this.holding.add(id);
      return;
    }
    this.holding.delete(id);
    this._cancelAction(id);
  }

  playerFired(id) {
    this._cancelAction(id);
  }

  playerDied(id, position) {
    this.setHolding(id, false);
    if (this.carrierId === id) dropDevice(this, position);
  }

  removePlayer(id, position) {
    this.playerDied(id, position);
  }

  step(players, now) {
    if (this.phase === 'prep') this._stepPrep(players, now);
    else if (this.phase === 'live' || this.phase === 'armed') this._stepFight(players, now);
    else if (this.phase === 'over') this._stepOver(now);
    const changed = this.changed;
    this.changed = false;
    return changed;
  }

  snapshot(now, viewerSide) {
    return snapshotRound(this, now, viewerSide);
  }

  _enter(phase, endsAt) {
    this.phase = phase;
    this.phaseEndsAt = endsAt;
    this.holding.clear();
    this.action = null;
    this.changed = true;
  }

  _idsOfSide(players, side) {
    return [...players.values()]
      .filter((player) => player.alive && this.sideOf(this.teamOf(player.id)) === side)
      .map((player) => player.id);
  }

  _drawCarrier(players) {
    const saboteurs = this._idsOfSide(players, 'saboteur');
    this.carrierId = saboteurs[Math.floor(this.random() * saboteurs.length)] ?? null;
  }

  _stepPrep(players, now) {
    if (now < this.phaseEndsAt) return;
    this.participants = { saboteur: this._idsOfSide(players, 'saboteur'), clerk: this._idsOfSide(players, 'clerk') };
    if (this.carrierId === null && !this.dropped) this._drawCarrier(players);
    this._enter('live', now + COUP_TIMES.live);
  }

  // A ordem vale: mortes, instalar ou desligar, tempo, eliminação dos Mesários e dos Sabotadores.
  _stepFight(players, now) {
    if (this.action && !players.get(this.action.playerId)?.alive) this._cancelAction(this.action.playerId);
    dropFromLifeless(this, players);
    if (this.dropped) pickUpDevice(this, this._idsOfSide(players, 'saboteur').map((id) => players.get(id)));
    this._updateAction(players, now);
    this._completeAction(players, now);
    if (this.phase === 'over') return;
    if (now >= this.phaseEndsAt) {
      if (this.phase === 'live') this._finish('clerk', 'timeout', now);
      else this._finish('saboteur', 'triggered', now);
    } else if (this._isEliminated('clerk', players)) this._finish('saboteur', 'eliminated', now);
    else if (this.phase === 'live' && this._isEliminated('saboteur', players)) this._finish('clerk', 'eliminated', now);
  }

  _stepOver(now) {
    if (this.isFinished || now < this.phaseEndsAt) return;
    if (Math.max(...this.wins) < COUP_WINS && this.wins[0] + this.wins[1] < COUP_SWAP_AFTER * 2) return;
    this.isFinished = true;
    this.changed = true;
  }

  _isEliminated(side, players) {
    const ids = this.participants[side];
    return ids.length > 0 && !ids.some((id) => players.get(id)?.alive);
  }

  _cancelAction(id) {
    if (this.action?.playerId !== id) return;
    this.action = null;
    this.changed = true;
  }

  _canAct(player) {
    if (!player?.alive || !isStill(player)) return false;
    if (this.phase === 'live') {
      return player.id === this.carrierId && this.sites.some((site) => isNear(player, site, ZONE_RADIUS));
    }
    return this.sideOf(this.teamOf(player.id)) === 'clerk' && isNear(player, this.armedAt, REACH);
  }

  // A ordem do Set guarda quem começou primeiro.
  _updateAction(players, now) {
    if (this.action && !this._canAct(players.get(this.action.playerId))) this._cancelAction(this.action.playerId);
    if (this.action) return;
    const playerId = [...this.holding].find((id) => this._canAct(players.get(id)));
    if (playerId === undefined) return;
    this.action = { kind: ACTION_BY_PHASE[this.phase], playerId, startedAt: now };
    this.changed = true;
  }

  _completeAction(players, now) {
    if (!this.action || now - this.action.startedAt < COUP_TIMES[this.action.kind]) return;
    if (this.action.kind === 'disarm') {
      this._finish('clerk', 'disarmed', now);
      return;
    }
    this.armedAt = pointOf(players.get(this.action.playerId));
    this.carrierId = null;
    this._enter('armed', now + COUP_TIMES.armed);
  }

  _finish(side, reason, now) {
    const team = side === 'saboteur' ? this.attackTeam : 1 - this.attackTeam;
    this.lastResult = { team, reason };
    this.wins[team] += 1;
    this._enter('over', now + COUP_TIMES.over);
    this.onRoundWon?.(team);
  }
}
