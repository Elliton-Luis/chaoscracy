import { MSG } from './network/protocol.js';
import { NEXT_MATCH_SECONDS, NextMatchVote } from './next_match_vote.js';

const ALL_VOTED_WAIT_MS = 3000;
const CLOCK_STEP_MS = 200;

// Liga a votação da próxima partida à rede e ao tempo. Só o host tem a votação (vote).
export class NextMatchController {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    clearInterval(this.timer);
    this.timer = null;
    this.vote = null;
    this.matchEnd = null;
    this.state = null;
    this.choice = {};
    this.completeSince = null;
    this.game.ui.nextMatch?.clear();
  }

  hostLeft() {
    this.reset();
    this.game.ui.showHostLeft();
  }

  open(matchEnd) {
    const { game } = this;
    if (!game.isHost || game._isTestMode) return;
    this.reset();
    this.matchEnd = matchEnd;
    this.vote = new NextMatchVote({ objective: game._matchObjective, roomMode: game._roomMode });
    this.deadline = performance.now() + NEXT_MATCH_SECONDS * 1000;
    this._publish();
  }

  cast(choice) {
    if (!this.state) return;
    Object.assign(this.choice, choice);
    this._render();
    if (this.game.isHost) this.receiveCast(this.game.localPlayer?.id, this.choice);
    else this.game.net.broadcastEvent({ type: MSG.NEXT_MATCH_CAST, choice: this.choice });
  }

  playAgain() {
    this.cast({ map: 'same', objective: this.game._matchObjective, roomMode: this.game._roomMode });
  }

  receiveCast(playerId, choice) {
    if (!this.vote || !this._voterIds().includes(playerId)) return;
    this.vote.cast(playerId, choice);
    this._publish();
  }

  removePlayer(playerId) {
    if (!this.vote) return;
    this.vote.remove(playerId);
    this._publish();
  }

  welcome(peerId) {
    if (!this.vote) return;
    this.game.net.sendEvent(peerId, this.matchEnd);
    this._publish();
  }

  startNow() {
    if (!this.vote) return;
    const result = this.vote.result(this._voterIds().length);
    this.reset();
    this.game._hostPlayNextMatch(result);
  }

  receiveState(state) {
    if (!this.game._matchEnded) return;
    this.state = state;
    this.localDeadline = performance.now() + state.remainingMs;
    this.timer ??= setInterval(() => this._step(), CLOCK_STEP_MS);
    this._render();
  }

  _voterIds() {
    return [...this.game._ruleVoters()];
  }

  _publish() {
    const voters = this._voterIds();
    const now = performance.now();
    if (!this.vote.isComplete(voters)) this.completeSince = null;
    else this.completeSince ??= now;
    const endsAt = this.completeSince === null
      ? this.deadline : Math.min(this.deadline, this.completeSince + ALL_VOTED_WAIT_MS);
    this.endsAt = endsAt;
    const state = {
      type: MSG.NEXT_MATCH_STATE,
      counts: this.vote.counts(),
      previous: this.vote.previous,
      remainingMs: Math.max(0, endsAt - now),
      voted: this.vote.votedCount(voters),
      total: voters.length,
    };
    this.receiveState(state);
    this.game.net.broadcastEvent(state);
  }

  _step() {
    if (this.vote && performance.now() >= this.endsAt) this.startNow();
    else this._render();
  }

  _render() {
    const seconds = Math.ceil(Math.max(0, this.localDeadline - performance.now()) / 1000);
    this.game.ui.nextMatch?.render(this.state, this.choice, seconds);
  }
}
