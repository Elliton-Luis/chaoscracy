import { findZoneSpots, ZONE_FIRST_MS, ZoneRound } from './zone_round.js';

export const ZONE_INITIAL_STATE = { zone: null, next: null, holderId: null, holderTeam: null, contested: false, movesInMs: ZONE_FIRST_MS };

export const createZoneRound = (game) => new ZoneRound(findZoneSpots(game.mapData), Math.random, game.teams.roundOptions());

// Liga o relógio, a rede e a tela da Zona Móvel ao jogo.
export class ZoneObjective {
  constructor(game, controller) {
    this.game = game;
    this.controller = controller;
    this.stampedAt = 0;
    this.shownSeconds = null;
  }

  // Só o host: a zona é o único objetivo que avança com o tempo.
  step() {
    const { objectiveRound: round, players, _gameTimeMs: now, _matchEnded: ended } = this.game;
    if (!ended && round?.step?.(players, now)) this.controller.publish();
  }

  // Quem entra no meio precisa do tempo atual, não o da última publicação.
  welcomeState() {
    const { objectiveState: state, objectiveRound: round, _gameTimeMs: now } = this.game;
    return state?.objective === 'zone' && round ? round.snapshot(now) : state;
  }

  // O relógio de cada máquina é diferente: o tempo restante conta a partir da chegada.
  stamp() {
    this.stampedAt = this.game._gameTimeMs;
  }

  hudState(state) {
    if (state.objective !== 'zone') return state;
    const movesInMs = this._remainingMs();
    this.shownSeconds = Math.ceil(movesInMs / 1000);
    return { ...state, movesInMs };
  }

  updateView() {
    const { game } = this;
    const state = game.objectiveState;
    if (state?.objective !== 'zone') return;
    game.world.updateZoneMarker?.(state, game.localPlayer?.id, game.teamState, game._gameTimeMs);
    if (Math.ceil(this._remainingMs() / 1000) !== this.shownSeconds) this.controller.updateHud();
  }

  _remainingMs() {
    return Math.max(0, this.game.objectiveState.movesInMs - (this.game._gameTimeMs - this.stampedAt));
  }
}
