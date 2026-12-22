// Regra pura da Batata Quente: quem está com a bomba, o passe, a herança e a explosão.

export const POTATO_FUSE_MS = 15000;
const POTATO_RESPAWN_MS = 3000;
const POTATO_INHERIT_MIN_MS = 5000;
const POTATO_PASS_DISTANCE = 1.8;
const POTATO_PASS_BACK_MS = 1500;
const STATE_CHANGED = { type: 'state' };

const isCandidate = (player) => player.alive && !player.protected;
const distanceBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class PotatoRound {
  constructor(random) {
    this.random = random;
    this.holderId = null;
    this.until = 0;
    // null: espera haver 2 candidatos para contar o intervalo.
    this.nextAt = 0;
    this.lastHolderId = null;
    this.blocked = null;
  }

  step(now, players) {
    if (this.holderId === null) return this._hand(now, players);
    const holder = players.find((player) => player.id === this.holderId && player.alive);
    if (!holder) return this.inherit(null, now, players);
    if (players.filter((player) => player.alive).length < 2) return this._vanish();
    if (now >= this.until) return this._explode(now);
    return this._pass(now, holder, players);
  }

  // O portador morreu ou saiu: a batata vai para o matador ou para um sorteado.
  inherit(killerId, now, players) {
    const candidates = players.filter((player) => isCandidate(player) && player.id !== this.holderId);
    if (!candidates.length) return this._vanish();
    const heir = candidates.find((player) => player.id === killerId) ?? this._draw(candidates);
    this.holderId = heir.id;
    this.until = Math.max(this.until, now + POTATO_INHERIT_MIN_MS);
    this.blocked = null;
    return [STATE_CHANGED];
  }

  snapshot(now) {
    return this.holderId === null ? null : { holderId: this.holderId, remainingMs: Math.max(0, this.until - now) };
  }

  _hand(now, players) {
    const candidates = players.filter(isCandidate);
    if (this.nextAt === null) {
      if (candidates.length >= 2) this.nextAt = now + POTATO_RESPAWN_MS;
      return [];
    }
    if (now < this.nextAt || !candidates.length || players.filter((player) => player.alive).length < 2) return [];
    const others = candidates.filter((player) => player.id !== this.lastHolderId);
    this.holderId = this._draw(others.length ? others : candidates).id;
    this.until = now + POTATO_FUSE_MS;
    this.blocked = null;
    return [STATE_CHANGED];
  }

  _pass(now, holder, players) {
    const blockedId = this.blocked && now < this.blocked.until ? this.blocked.id : null;
    let target = null;
    let best = POTATO_PASS_DISTANCE;
    for (const player of players) {
      if (!isCandidate(player) || player.id === holder.id || player.id === blockedId) continue;
      const distance = distanceBetween(holder, player);
      if (distance <= best) { best = distance; target = player; }
    }
    if (!target) return [];
    this.holderId = target.id;
    this.blocked = { id: holder.id, until: now + POTATO_PASS_BACK_MS };
    return [STATE_CHANGED];
  }

  _explode(now) {
    const holderId = this.holderId;
    this.holderId = null;
    this.lastHolderId = holderId;
    this.nextAt = now + POTATO_RESPAWN_MS;
    return [{ type: 'potato_explode', holderId }, STATE_CHANGED];
  }

  _vanish() {
    this.holderId = null;
    this.nextAt = null;
    return [STATE_CHANGED];
  }

  _draw(players) {
    return players[Math.floor(this.random() * players.length)];
  }
}
