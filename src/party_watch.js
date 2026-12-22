// Vigia por jogador: quem se mexe no sinal vermelho e quem fica parado no Ônibus Sem Freio.

export const GREEN_MIN_MS = 6000;
export const GREEN_MAX_MS = 10000;
export const YELLOW_MS = 1000;
export const RED_MS = 2500;
export const RED_TOLERANCE_MS = 600;
const RED_HIT_INTERVAL_MS = 500;
const RED_MOVE_LIMIT = 0.5;
const RED_DAMAGE = 15;
const BRAKE_WINDOW_MS = 2000;
const BRAKE_MIN_DISTANCE = 1.5;
const BRAKE_HIT_INTERVAL_MS = 500;
const BRAKE_DAMAGE = 8;
const NEXT_PHASE = { green: 'yellow', yellow: 'red', red: 'green' };

export class RedLight {
  constructor(random, now) {
    this.random = random;
    this.phase = 'green';
    this.endsAt = now + this._durationOf('green');
    this.tracks = new Map();
  }

  // => true se a cor mudou.
  advance(now) {
    let changed = false;
    while (now >= this.endsAt) {
      const startedAt = this.endsAt;
      this.phase = NEXT_PHASE[this.phase];
      this.endsAt = startedAt + this._durationOf(this.phase);
      if (this.phase === 'red') this._startRed(startedAt);
      changed = true;
    }
    return changed;
  }

  // => dano do jogador neste passo (0 se nenhum).
  judge(now, player) {
    const track = this.tracks.get(player.id) ?? this.forgive(player.id, now);
    if (this.phase !== 'red' || now < track.graceUntil) return 0;
    if (!track.anchor) {
      track.anchor = { x: player.x, z: player.z };
      return 0;
    }
    if (now < track.nextHitAt || Math.hypot(player.x - track.anchor.x, player.z - track.anchor.z) <= RED_MOVE_LIMIT) return 0;
    track.anchor = { x: player.x, z: player.z };
    track.nextHitAt = now + RED_HIT_INTERVAL_MS;
    return RED_DAMAGE;
  }

  forgive(playerId, now) {
    const track = { graceUntil: now + RED_TOLERANCE_MS, anchor: null, nextHitAt: 0 };
    this.tracks.set(playerId, track);
    return track;
  }

  _startRed(startedAt) {
    for (const track of this.tracks.values()) {
      track.graceUntil = Math.max(track.graceUntil, startedAt + RED_TOLERANCE_MS);
      track.anchor = null;
      track.nextHitAt = 0;
    }
  }

  _durationOf(phase) {
    if (phase === 'yellow') return YELLOW_MS;
    if (phase === 'red') return RED_MS;
    return GREEN_MIN_MS + this.random() * (GREEN_MAX_MS - GREEN_MIN_MS);
  }
}

export class BrakeWatch {
  constructor() {
    this.paths = new Map();
  }

  // => dano do jogador neste passo (0 se nenhum).
  judge(now, player) {
    const path = this.paths.get(player.id) ?? this.forgive(player.id, now);
    this._record(path, now, player);
    if (now - path.since < BRAKE_WINDOW_MS) return 0;
    if (path.total >= BRAKE_MIN_DISTANCE) {
      path.nextHitAt = 0;
      return 0;
    }
    if (now < path.nextHitAt) return 0;
    path.nextHitAt = now + BRAKE_HIT_INTERVAL_MS;
    return BRAKE_DAMAGE;
  }

  forgive(playerId, now) {
    const path = { since: now, x: null, z: null, steps: [], total: 0, nextHitAt: 0 };
    this.paths.set(playerId, path);
    return path;
  }

  _record(path, now, { x, z }) {
    const distance = path.x === null ? 0 : Math.hypot(x - path.x, z - path.z);
    path.x = x;
    path.z = z;
    path.steps.push({ at: now, distance });
    path.total += distance;
    while (path.steps[0].at <= now - BRAKE_WINDOW_MS) path.total -= path.steps.shift().distance;
  }
}
