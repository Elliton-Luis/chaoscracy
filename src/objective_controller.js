import { GUN_GAME_EXCLUDED_RULES, GUN_GAME_KNIFE, GunGameRound, gunGameWeaponAt } from './gun_game.js';
import { LeaderHuntRound } from './leader_hunt.js';
import { MSG } from './network/protocol.js';
import { createZoneRound, ZONE_INITIAL_STATE, ZoneObjective } from './zone_objective.js';
import { WEAPON_CATEGORIES } from './config.js';

const ROUND_BY_OBJECTIVE = {
  gungame: () => new GunGameRound(),
  leader_hunt: () => new LeaderHuntRound(),
  zone: createZoneRound,
};
const EXTRA_STATE_BY_OBJECTIVE = { zone: ZONE_INITIAL_STATE };
const KNIFE_SLOT = 3;

const scoreIn = (state, id) => state?.scores.find(([playerId]) => playerId === id)?.[1] ?? 0;

// Liga o jogo à rodada do Gun Game, da Caça ao Líder e da Zona Móvel.
export class ObjectiveController {
  constructor(game) {
    this.game = game;
    this.zone = new ZoneObjective(game, this);
  }

  get limitsWeapons() {
    return this.game.objectiveState?.objective === 'gungame';
  }

  start() {
    const { game } = this;
    const objective = game._matchObjective;
    const createRound = ROUND_BY_OBJECTIVE[objective];
    // Só a zona: o estado anterior pode ter deixado o anel no mesmo mapa.
    game.world?.updateZoneMarker?.(null);
    game.objectiveRound = createRound && game.isHost ? createRound(game) : null;
    game.objectiveState = createRound
      ? { objective, scores: [], leaderId: null, winnerId: null, ...EXTRA_STATE_BY_OBJECTIVE[objective] } : null;
    this.zone.stamp();
    game._ruleRound.excludedRules = new Set(objective === 'gungame' ? GUN_GAME_EXCLUDED_RULES : []);
    game.ui.setChaosWeaponRestriction(
      this.limitsWeapons || Boolean(game._chaosEffects.forcedWeapon), Boolean(game._chaosEffects.confiscate));
    if (!createRound) return;
    game._pendingWeaponChoice = null;
    this.enrollAll();
  }

  hideLeaderMarker() {
    this.game.world?.updateLeaderMarker(null, this.game._gameTimeMs);
  }

  hideMarkers() {
    this.hideLeaderMarker();
    this.game.world?.updateZoneMarker?.(null);
  }

  stop() {
    this.hideMarkers();
    this.game.objectiveRound = this.game.objectiveState = null;
    this.game._ruleRound.excludedRules = new Set();
  }

  // Entrada silenciosa: no início cada máquina cria o próprio estado.
  enrollAll() {
    if (!this.game.objectiveState) return;
    for (const player of this.game.players.values()) {
      this.game.objectiveRound?.addPlayer(player.id);
      this.equip(player);
    }
    this.refreshDisplay();
  }

  joinPlayer(id) {
    const player = this.game.players.get(id);
    if (!this.game.objectiveRound || !player) return;
    this.game.objectiveRound.addPlayer(id);
    this.equip(player);
    this.publish();
  }

  removePlayer(id) {
    if (!this.game.objectiveRound) return;
    this.game.objectiveRound.removePlayer(id);
    this.publish();
  }

  recordKill(kill) {
    const round = this.game.objectiveRound;
    if (!round || this.game._matchEnded || !round.recordKill(kill)) return;
    this.publish();
    if (this.game.objectiveState.winnerId !== null) this.game._hostEndMatch();
  }

  publish() {
    const state = this.game.objectiveRound.snapshot(this.game._gameTimeMs);
    this.game.net.broadcastEvent({ type: MSG.OBJECTIVE_STATE, mapId: this.game.mapData.id, state });
    this.apply(state);
  }

  receive(msg) {
    const { game } = this;
    if (game.isHost || !game.inMatch || !game.objectiveState || msg.mapId !== game.mapData.id) return;
    this.apply(msg.state);
  }

  // Quem entra no meio recebe os outros já com a arma certa; só a arma local muda.
  receiveWelcome(state) {
    if (!this.game.objectiveState || !state) return;
    this.game.objectiveState = state;
    this.zone.stamp();
    if (this.game.localPlayer) this.equip(this.game.localPlayer);
    this.refreshDisplay();
  }

  apply(state) {
    const previous = this.game.objectiveState;
    this.game.objectiveState = state;
    this.zone.stamp();
    if (this.limitsWeapons) {
      for (const player of this.game.players.values()) {
        if (scoreIn(previous, player.id) !== scoreIn(state, player.id)) this.rearm(player);
      }
    }
    this.refreshDisplay();
  }

  rearm(player) {
    this.game._hostAmmo.delete(player.id);
    this.game._hostLastShotTime.delete(player.id);
    player.limitedWeaponShots?.clear();
    this.equip(player);
  }

  currentWeapon(playerId) {
    return gunGameWeaponAt(scoreIn(this.game.objectiveState, playerId));
  }

  allowsWeapon(playerId, weaponId) {
    return !this.limitsWeapons || weaponId === GUN_GAME_KNIFE || weaponId === this.currentWeapon(playerId);
  }

  equip(player) {
    if (!this.limitsWeapons) return;
    const { game } = this;
    const weaponId = this.currentWeapon(player.id);
    if (player !== game.localPlayer) {
      if (player.weaponId !== weaponId) player.setWeaponModel(weaponId);
      return;
    }
    game.weapon.reset();
    // A faca pedida e ainda sem resposta do host fica na mão.
    if (game._pendingWeaponChoice?.weaponId === GUN_GAME_KNIFE) return;
    if (game.weapon.config.id !== weaponId || player.weaponId !== weaponId) game._switchLocalWeapon(weaponId);
    game.ui.updateWeapon(game.weapon.hudAmmo, false, 0, game.weapon.hudReserve);
  }

  selectSlot(slot) {
    if (slot > KNIFE_SLOT) return;
    this._request(slot === KNIFE_SLOT ? GUN_GAME_KNIFE : this.currentWeapon(this.game.localPlayer?.id));
  }

  toggleWeapon() {
    const holdsKnife = this.game.weapon.config.id === GUN_GAME_KNIFE;
    this._request(holdsKnife ? this.currentWeapon(this.game.localPlayer?.id) : GUN_GAME_KNIFE);
  }

  _request(weaponId) {
    const category = Object.keys(WEAPON_CATEGORIES).find((key) => WEAPON_CATEGORIES[key].includes(weaponId));
    this.game._requestWeaponSwitch(category, weaponId);
  }

  refreshDisplay() {
    const { game } = this;
    if (!game.objectiveState) return;
    this.updateHud();
    game._refreshScoreboard();
  }

  updateHud() {
    const { game } = this;
    const state = this.zone.hudState(game.objectiveState);
    game.ui.updateObjectiveHud(state, game.players, game.localPlayer?.id, game.teamState);
  }

  updateLeaderMarker() {
    const { game } = this;
    const leaderId = game.objectiveState?.leaderId;
    const visible = leaderId && leaderId !== game.localPlayer?.id;
    game.world.updateLeaderMarker(visible ? game.players.get(leaderId) : null, game._gameTimeMs);
  }
}
