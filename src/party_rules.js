// Regra pura dos eventos de grupo: sinal, cadeiras, meteoro, parado e batata.
// O tempo (ms do jogo) e o sorteio vêm de fora.

import { PotatoRound } from './party_potato.js';
import { BrakeWatch, RedLight } from './party_watch.js';

export const CHAIRS_INTERVAL_MS = 20000;
export const METEOR_INTERVAL_MS = 2500;
export const METEOR_WARNING_MS = 1500;
const METEOR_SPREAD = 5;

export class PartyRules {
  constructor({ random = Math.random } = {}) {
    this.random = random;
    this.meteorSequence = 0;
    this.reset();
  }

  reset() {
    this.light = null;
    this.brakes = null;
    this.chairsAt = null;
    this.meteors = null;
    this.potato = null;
    this.changed = false;
  }

  sync(effects, now) {
    this._toggle('light', effects.redLight, () => new RedLight(this.random, now));
    this._toggle('brakes', effects.noBrakes, () => new BrakeWatch());
    this._toggle('chairsAt', effects.musicalChairs, () => now + CHAIRS_INTERVAL_MS);
    this._toggle('meteors', effects.meteorRain, () => ({ nextAt: now + METEOR_INTERVAL_MS, falling: [] }));
    this._toggle('potato', effects.hotPotato, () => new PotatoRound(this.random));
  }

  step(now, players) {
    const events = [];
    if (this.changed) events.push({ type: 'state' });
    this.changed = false;
    this._stepLight(now, players, events);
    this._stepChairs(now, players, events);
    this._stepMeteors(now, players, events);
    if (this.potato) events.push(...this.potato.step(now, players));
    this._stepBrakes(now, players, events);
    return events;
  }

  forgive(playerId, now) {
    this.light?.forgive(playerId, now);
    this.brakes?.forgive(playerId, now);
  }

  playerDied(id, killerId, now, players) {
    this.light?.tracks.delete(id);
    this.brakes?.paths.delete(id);
    return this.potato?.holderId === id ? this.potato.inherit(killerId, now, players) : [];
  }

  playerLeft(id, now, players) {
    return this.playerDied(id, null, now, players);
  }

  snapshot(now) {
    return {
      light: this.light && { phase: this.light.phase, remainingMs: Math.max(0, this.light.endsAt - now) },
      chairsInMs: this.chairsAt === null ? null : Math.max(0, this.chairsAt - now),
      potato: this.potato?.snapshot(now) ?? null,
    };
  }

  _toggle(key, active, create) {
    if (Boolean(active) === (this[key] !== null)) return;
    this[key] = active ? create() : null;
    this.changed = true;
  }

  _stepLight(now, players, events) {
    if (!this.light) return;
    if (this.light.advance(now)) {
      events.push({ type: 'state' });
      // Na volta do verde, o Ônibus recomeça com a janela vazia.
      if (this.light.phase === 'green') this.brakes?.paths.clear();
    }
    for (const player of players) {
      if (!player.alive) this.light.tracks.delete(player.id);
      else this._hurt(events, player, this.light.judge(now, player), 'Batatinha Frita');
    }
  }

  _stepBrakes(now, players, events) {
    if (!this.brakes || (this.light && this.light.phase !== 'green')) return;
    for (const player of players) {
      if (!player.alive) this.brakes.paths.delete(player.id);
      else if (!player.fixed) this._hurt(events, player, this.brakes.judge(now, player), 'Ônibus Sem Freio');
    }
  }

  _hurt(events, player, amount, cause) {
    if (amount && !player.protected) events.push({ type: 'damage', playerId: player.id, amount, cause });
  }

  _stepChairs(now, players, events) {
    if (this.chairsAt === null || now < this.chairsAt) return;
    this.chairsAt += CHAIRS_INTERVAL_MS;
    events.push({ type: 'state' });
    const ids = players.filter((player) => player.alive && player.y >= 0).map((player) => player.id);
    if (ids.length < 2) return;
    // Sorteio em um ciclo só: ninguém fica no próprio lugar.
    const places = [...ids];
    for (let i = places.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * i);
      [places[i], places[j]] = [places[j], places[i]];
    }
    for (const id of ids) this.forgive(id, now);
    events.push({ type: 'warp', moves: ids.map((playerId, i) => ({ playerId, toPlayerId: places[i] })) });
  }

  _stepMeteors(now, players, events) {
    if (!this.meteors) return;
    const living = players.filter((player) => player.alive);
    if (now >= this.meteors.nextAt) {
      this.meteors.nextAt += METEOR_INTERVAL_MS;
      if (living.length) events.push(this._dropMeteor(now, living));
    }
    const { falling } = this.meteors;
    while (falling.length && falling[0].at <= now) {
      const { id, x, z } = falling.shift();
      events.push({ type: 'meteor_impact', id, x, z });
    }
  }

  _dropMeteor(now, living) {
    const target = living[Math.floor(this.random() * living.length)];
    const angle = this.random() * Math.PI * 2;
    const distance = this.random() * METEOR_SPREAD;
    const meteor = { id: `meteor-${++this.meteorSequence}`,
      x: target.x + Math.cos(angle) * distance, z: target.z + Math.sin(angle) * distance };
    this.meteors.falling.push({ ...meteor, at: now + METEOR_WARNING_MS });
    return { type: 'meteor', ...meteor, delayMs: METEOR_WARNING_MS };
  }
}
