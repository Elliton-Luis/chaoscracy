// Liga os eventos de grupo ao jogo e à rede, no modelo de team_controller.js. Só o host decide.

import { MSG } from './network/protocol.js';
import { meteorHits, placeMeteor, potatoHits } from './party_blasts.js';
import { readPartyMessage } from './party_messages.js';
import { PartyRules } from './party_rules.js';
import { PartyView } from './party_view.js';

const PARTY_EFFECTS = ['redLight', 'musicalChairs', 'meteorRain', 'noBrakes', 'hotPotato'];
const STATE_INTERVAL_MS = 1000;
const HOLDER_SPEED = 1.2;
const WARP_COLOR = 0xc084fc;
const POTATO_NAME = 'Batata Quente';
const NO_EVENTS = Object.freeze({ light: null, chairsInMs: null, potato: null });

export class PartyController {
  constructor(game) {
    this.game = game;
    this.rules = new PartyRules({ random: () => Math.random() });
    this.view = new PartyView(game);
    this.meteors = new Map();
    this.warpSequence = 0;
    this.clear();
  }

  apply(effects) {
    this.active = PARTY_EFFECTS.some((name) => effects[name]);
    this.rules.sync(effects, this.game._gameTimeMs);
    if (!effects.meteorRain) {
      this.meteors.clear();
      this.view.clearMeteors();
    }
    if (!this.active) this.clear();
  }

  clear() {
    this.active = false;
    this.rules.reset();
    this.meteors.clear();
    this.state = NO_EVENTS;
    this.stateAt = 0;
    this.publishedAt = -Infinity;
    this.stale = false;
    this.view.clear();
  }

  step() {
    if (this.game._matchEnded) return;
    if (this.game.isHost && this.active) this._hostStep();
    this.view.update(this.state, this.game._gameTimeMs - this.stateAt);
  }

  receive(received) {
    const { game } = this;
    if (game.isHost || !game.inMatch) return;
    const msg = readPartyMessage(received);
    if (!msg) return;
    if (msg.type === MSG.PARTY_STATE) {
      this.state = msg.state;
      this.stateAt = game._gameTimeMs;
    } else if (msg.type === MSG.PARTY_WARP) {
      for (const move of msg.moves) game._applyBlinkWarp(msg.id, move, WARP_COLOR);
    } else if (msg.type === MSG.PARTY_METEOR) {
      this.view.showMeteor(msg);
    }
  }

  speedFactor(playerId) {
    return this.state.potato?.holderId === playerId ? HOLDER_SPEED : 1;
  }

  teleported(playerId) {
    if (this.game.isHost && this.active) this.rules.forgive(playerId, this.game._gameTimeMs);
  }

  // Recuo, dano ou empurrão. Fora do verde, para não dar folga de graça no Ônibus.
  shoved(playerId) {
    if (this._hurting || !this.state.light || this.state.light.phase === 'green') return;
    this.teleported(playerId);
  }

  playerDied(id, killerId) {
    if (!this.game.isHost || !this.active) return;
    this._run(this.rules.playerDied(id, killerId, this.game._gameTimeMs, this._roster()));
  }

  playerLeft(id) {
    if (!this.game.isHost || !this.active) return;
    this._run(this.rules.playerLeft(id, this.game._gameTimeMs, this._roster()));
  }

  showDeath(msg, victim) {
    if (msg.weaponName !== POTATO_NAME) return;
    this.view.showBlast({ x: victim.x, y: victim.y + 0.9, z: victim.z });
  }

  _hostStep() {
    const now = this.game._gameTimeMs;
    this._run(this.rules.step(now, this._roster()));
    // O dano dos eventos pode encerrar a regra ou a partida no mesmo passo.
    if (!this.active) return;
    this.state = this.rules.snapshot(now);
    this.stateAt = now;
    if (!this.stale && now - this.publishedAt < STATE_INTERVAL_MS) return;
    this.stale = false;
    this.publishedAt = now;
    this.game.net.broadcastEvent({ type: MSG.PARTY_STATE, state: this.state });
  }

  _roster() {
    return [...this.game.players.values()].map((p) => ({
      id: p.id, x: p.x, y: p.y, z: p.z, alive: p.alive,
      protected: p.spawnProtectionTimer > 0, fixed: Boolean(p.isDummy && !p.practiceBot),
    }));
  }

  _run(events) {
    for (const event of events) {
      if (event.type === 'damage') this._hurt(event);
      else if (event.type === 'warp') this._warp(event.moves);
      else if (event.type === 'meteor') this._launchMeteor(event);
      else if (event.type === 'meteor_impact') this._landMeteor(event);
      else if (event.type === 'potato_explode') this._explodePotato(event.holderId);
      else this.stale = true;
    }
  }

  _hurt({ playerId, amount, cause }) {
    const player = this.game.players.get(playerId);
    if (!player?.alive || player.spawnProtectionTimer > 0) return;
    // O próprio dano do evento não renova a tolerância.
    this._hurting = true;
    this.game._hostProcessHit(playerId, playerId, amount, false, true, null, cause);
    this._hurting = false;
  }

  _warp(drawn) {
    const { game } = this;
    const moves = this._keepLiving(drawn);
    if (moves.length < 2) return;
    const placeOf = (id) => {
      const { x, y, z } = game.players.get(id);
      return { x, y, z };
    };
    // Lê todas as posições antes de mover alguém.
    const planned = moves.map(({ playerId, toPlayerId }) =>
      ({ playerId, from: placeOf(playerId), landing: placeOf(toPlayerId) }));
    const id = `party-${++this.warpSequence}`;
    for (const move of planned) {
      if (game.flagRound?.sendHome(move.playerId)) game._publishFlag();
      game._applyBlinkWarp(id, move, WARP_COLOR);
    }
    game.net.broadcastEvent({ type: MSG.PARTY_WARP, id, moves: planned });
  }

  // Quem morreu neste mesmo passo sai do ciclo: o anterior herda o destino dele.
  _keepLiving(moves) {
    const destinations = new Map(moves.map((move) => [move.playerId, move.toPlayerId]));
    const isLiving = (id) => Boolean(this.game.players.get(id)?.alive);
    return moves.filter(({ playerId }) => isLiving(playerId)).map(({ playerId, toPlayerId }) => {
      let next = toPlayerId;
      while (!isLiving(next)) next = destinations.get(next);
      return { playerId, toPlayerId: next };
    });
  }

  _launchMeteor({ id, x, z, delayMs }) {
    const point = placeMeteor(this.game.world, this.game.mapData, x, z);
    this.meteors.set(id, point);
    const msg = { type: MSG.PARTY_METEOR, id, ...point, delayMs };
    this.view.showMeteor(msg);
    this.game.net.broadcastEvent(msg);
  }

  _landMeteor({ id }) {
    const point = this.meteors.get(id);
    if (!point) return;
    this.meteors.delete(id);
    for (const hit of meteorHits(this.game.players.values(), point, this.game.world.getColliders())) {
      this._hurt({ ...hit, cause: 'Meteoro' });
    }
  }

  _explodePotato(holderId) {
    const holder = this.game.players.get(holderId);
    if (!holder?.alive) return;
    const hits = potatoHits(this.game.players.values(), holder, this.game.world.getColliders());
    // Morte direta: ignora a Segunda Chance e o Presente de Despedida.
    this.game._hostKillPlayer(holder, holder, { weaponName: POTATO_NAME });
    for (const hit of hits) this._hurt({ ...hit, cause: POTATO_NAME });
  }
}
