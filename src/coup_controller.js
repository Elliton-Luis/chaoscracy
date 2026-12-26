import { resetArena } from './coup_arena.js';
import { placeSpectatorCamera } from './coup_camera.js';
import { admitPlayer, readRoundPlayers, receiveWelcome, respawnTeam } from './coup_entry.js';
import { CoupRound, pickCoupPlaces } from './coup_round.js';
import { CoupView } from './coup_view.js';
import { sendRoundState, snapshotFor } from './coup_snapshot.js';
import { MSG } from './network/protocol.js';
import { findZoneSpots } from './zone_spots.js';
import { PLAYER } from './config.js';

const PUBLISH_MS = 1000;
const USE_KEY = 'KeyE';

// Os murinhos já estão no mapa: as Seções vêm dele, não de uma nova busca.
function readPlaces({ spawns, coupSites, ...mapData }) {
  if (!coupSites) return pickCoupPlaces(spawns, findZoneSpots({ spawns, ...mapData }));
  return { ...pickCoupPlaces(spawns, coupSites), sites: coupSites };
}

// Liga a regra do Golpe de Estado ao jogo e à rede. Só o host tem a rodada (round).
export class CoupController {
  constructor(game) {
    this.game = game;
    this.view = new CoupView(game, this);
    this.round = this.places = null;
    this.stampedAt = this.publishedAt = 0;
    this.sentHolding = false;
  }

  get active() {
    return this.game._matchObjective === 'coup' && !this.game._isTestMode;
  }

  get phase() {
    return this.active ? this.game.coupState?.phase ?? null : null;
  }

  get blocksMovement() {
    return this.phase === 'prep';
  }

  get blocksActions() {
    return this.phase === 'prep' || this.phase === 'over';
  }

  get blocksLoadout() {
    return this.active && this.phase !== 'prep';
  }

  start() {
    this.stop();
    if (!this.active) return;
    const { game } = this;
    this.places = readPlaces(game.mapData);
    if (game.isHost) this.round = this._createRound();
    game.coupState = {
      phase: 'prep', round: 0, attackTeam: 0, remainingMs: 0, sites: this.places.sites,
      carrierId: null, dropped: null, armedAt: null, action: null, lastResult: null,
    };
    this.stampedAt = game._gameTimeMs;
  }

  stop() {
    this.round = this.game.coupState = null;
    this.sentHolding = false;
    this.view.hide();
  }

  _createRound() {
    const { game } = this;
    return new CoupRound({
      sites: this.places.sites,
      attackSpawn: this.places.attack,
      teamOf: (id) => game.teams.match?.teamOf(id) ?? null,
      onRoundWon: (team) => {
        game.teams.match?.addTeamPoint(team);
        game.teams.publish();
      },
    });
  }

  // Todo passo fixo, em todas as máquinas.
  step() {
    if (!this.active || !this.game.coupState) return;
    this._readUseKey();
    if (this.round && !this.game._matchEnded) this._hostStep();
    this.view.update();
  }

  // Quem espera a próxima rodada assiste: true se a câmera já foi posta.
  watchAlly() {
    const local = this.game.localPlayer;
    if (!this.active || !local || local.alive) return false;
    placeSpectatorCamera(this.game, this.game.camera);
    return true;
  }

  _readUseKey() {
    const { game } = this;
    const local = game.localPlayer;
    const holding = Boolean(local?.alive && game.input?.isLocked && game.input.keys?.has(USE_KEY));
    if (this.round) this.round.setHolding(local.id, holding);
    else if (!game.isHost && holding !== this.sentHolding) {
      this.sentHolding = holding;
      game.net.broadcastEvent({ type: MSG.COUP_USE, holding });
    }
  }

  _hostStep() {
    const { game, round } = this;
    const now = game._gameTimeMs;
    if (round.phase === null) {
      this._startRound();
      return;
    }
    const changed = round.step(readRoundPlayers(this.game), now);
    if (round.isFinished) {
      this.publish();
      game._hostEndMatch();
      return;
    }
    if (round.phase === 'over' && now >= round.phaseEndsAt) this._startRound();
    else if (changed || now - this.publishedAt >= PUBLISH_MS) this.publish();
  }

  _startRound() {
    const { game, round } = this;
    game.teams.balance();
    const everyone = readRoundPlayers(this.game);
    for (const player of everyone.values()) player.alive = true;
    round.startRound(everyone, game._gameTimeMs);
    for (const team of [0, 1]) respawnTeam(this, team);
    this.publish();
  }

  publish() {
    this.publishedAt = this.game._gameTimeMs;
    this.apply(sendRoundState(this.game, this.round));
  }

  apply(state) {
    const previous = this.game.coupState;
    this.game.coupState = state;
    this.stampedAt = this.game._gameTimeMs;
    if (previous?.round !== state.round) resetArena(this.game);
    if (previous?.round !== state.round || previous?.phase !== state.phase) this._enterPhase(state);
    this.view.update();
  }

  _enterPhase({ phase, lastResult, armedAt }) {
    const { game } = this;
    this.sentHolding = false;
    if (phase === 'live') {
      for (const player of game.players.values()) player.spawnProtectionTimer = 0;
      game.ui.setSpawnProtection(false);
    }
    if (phase === 'over' && lastResult?.reason === 'triggered') this.view.showBlast(armedAt);
  }

  // Tempo desde a chegada do último estado: o relógio de cada máquina é diferente.
  get elapsedMs() {
    return this.game._gameTimeMs - this.stampedAt;
  }

  receive(msg) {
    const { game } = this;
    if (game.isHost || !game.inMatch || !this.active || msg.mapId !== game.mapData.id) return;
    this.apply(msg.state);
  }

  receiveUse(peerId, msg) {
    this.round?.setHolding(peerId, msg.holding === true);
  }

  welcomeState(id) {
    return this.round ? snapshotFor(this.game, this.round, id) : null;
  }

  admit(player) {
    admitPlayer(this, player);
  }

  receiveWelcome(state, players) {
    receiveWelcome(this, state, players);
  }

  playerFired(id) {
    this.round?.playerFired(id);
  }

  playerDied(player) {
    this.round?.playerDied(player.id, this._groundBelow(player));
  }

  removePlayer(player) {
    this.round?.removePlayer(player.id, this._groundBelow(player));
  }

  _groundBelow(player) {
    if (player.y <= PLAYER.VOID_DEATH_Y) return { x: player.x, y: player.y, z: player.z };
    return this.game.world?.getGroundBelow?.(player) ?? { x: player.x, y: player.y, z: player.z };
  }
}
