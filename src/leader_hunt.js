const KILL_POINTS = 1;
const LEADER_KILL_POINTS = 3;

export class LeaderHuntRound {
  constructor() {
    this.scores = new Map();
  }

  addPlayer(id) {
    if (!this.scores.has(id)) this.scores.set(id, 0);
  }

  removePlayer(id) {
    this.scores.delete(id);
  }

  score(id) {
    return this.scores.get(id) ?? 0;
  }

  get leaderId() {
    const top = Math.max(0, ...this.scores.values());
    if (top === 0) return null;
    const leaders = [...this.scores].filter(([, score]) => score === top);
    return leaders.length === 1 ? leaders[0][0] : null;
  }

  recordKill({ attackerId, victimId }) {
    if (attackerId === victimId || !this.scores.has(attackerId) || !this.scores.has(victimId)) return false;
    const points = victimId === this.leaderId ? LEADER_KILL_POINTS : KILL_POINTS;
    this.scores.set(attackerId, this.score(attackerId) + points);
    return true;
  }

  snapshot() {
    return { objective: 'leader_hunt', scores: [...this.scores], leaderId: this.leaderId, winnerId: null };
  }
}
