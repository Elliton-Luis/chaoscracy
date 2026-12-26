import { MSG } from './network/protocol.js';
import { areAllies, normalizeTeamSettings, TEAM_ONLY_OBJECTIVES, TEAM_SIZES, TeamMatch } from './teams.js';

const LOCK_COUNTS_AT_SEC = 60;
const KILL_POINTS = 1;

// Liga a regra dos times ao jogo e à rede. Só o host tem a partida de times (match).
export class TeamController {
  constructor(game) {
    this.game = game;
    this.match = null;
  }

  create(objective, choice) {
    this.clear();
    const settings = normalizeTeamSettings(objective, choice);
    if (!settings) return;
    this.match = new TeamMatch(settings);
    this.apply(this.match.snapshot());
  }

  // Modo novo na mesma sala: os times ficam guardados enquanto o modo não os aceita.
  retarget(objective, playerIds) {
    const needsTeams = TEAM_ONLY_OBJECTIVES.includes(objective);
    let previous = this.match ?? this.benched;
    // Time que o Golpe criou numa sala livre acaba junto com o Golpe.
    if (previous?.madeForCoup && !needsTeams) previous = null;
    const size = TEAM_SIZES.find((option) => option >= (previous?.size ?? 0) && option * 2 >= playerIds.length);
    const settings = size && (previous || needsTeams)
      ? normalizeTeamSettings(objective, { size, colorId: previous?.colorId }) : null;
    if (!settings) {
      this.match = null;
      this.benched = previous;
      this.apply(null);
      return;
    }
    this.match = previous ?? Object.assign(new TeamMatch(settings), { madeForCoup: true });
    this.benched = null;
    this.match.size = settings.size;
    for (const id of [...this.match.members.keys()]) {
      if (!playerIds.includes(id)) this.match.leave(id);
    }
    for (const id of playerIds) this.match.join(id);
    this.publish();
  }

  clear() {
    this.benched = null;
    this.match = null;
    this.apply(null);
  }

  apply(state) {
    this.game.teamState = state ?? null;
    for (const player of this.game.players?.values() ?? []) this.applyTo(player);
    this.game._syncTeamViews?.();
  }

  applyTo(player) {
    player.teamId = this.game.teamState?.members.find(([id]) => id === player.id)?.[1] ?? null;
  }

  receive(state) {
    if (!this.game.isHost && this.game.inMatch) this.apply(state);
  }

  // Fora da partida, o estado segue nas mensagens do lobby.
  publish() {
    if (!this.match) return;
    const state = this.match.snapshot();
    this.apply(state);
    if (this.game.inMatch) this.game.net.broadcastEvent({ type: MSG.TEAM_STATE, state });
  }

  turnAway(peerId) {
    if (!this.match?.isFull || !this.isOutsider(peerId)) return false;
    this.game.net.sendEvent(peerId, { type: MSG.ROOM_FULL });
    return true;
  }

  leaveFullRoom() {
    this.game._leaveMatch();
    this.game.ui.setMenuBusy(false, 'Sala cheia.', true);
  }

  isOutsider(id) {
    return Boolean(this.match) && this.match.teamOf(id) === null;
  }

  join(id) {
    if (!this.match) return;
    this.match.join(id);
    this.publish();
  }

  leave(id) {
    if (!this.match) return;
    this.match.leave(id);
    this.publish();
  }

  balance(id) {
    if (this.match && this.match.balance(id) !== null) this.publish();
  }

  restart() {
    if (!this.match) return;
    this.match.restart();
    this.publish();
  }

  addPoints(playerId, points) {
    if (!this.match || this.game._matchEnded) return;
    if (this.match.addPoints(playerId, points)) this.publish();
  }

  recordKill(attacker, victim) {
    if (this.game._matchObjective !== 'deathmatch' || !attacker || attacker === victim) return;
    if (!areAllies(attacker, victim)) this.addPoints(attacker.id, KILL_POINTS);
  }

  stepClock() {
    const { isHost, _matchEnded: ended, _matchRemainingSec: remaining } = this.game;
    if (!isHost || ended || !this.match || this.match.lockedCounts || remaining > LOCK_COUNTS_AT_SEC) return;
    this.match.lockCounts();
    this.publish();
  }

  roundOptions() {
    if (!this.match) return {};
    return {
      teamOf: (id) => this.match?.teamOf(id) ?? null,
      onPoints: (id, points) => this.addPoints(id, points),
    };
  }
}
