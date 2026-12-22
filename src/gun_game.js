import { BAN_WEAPON, CHAOS_RULES } from './rule_vote.js';

export const GUN_GAME_WEAPONS = Object.freeze([
  'minigun', 'bazooka', 'railgun', 'sniper', 'ak47', 'm4a1', 'shotgun', 'crossbow',
  'flamethrower', 'smg', 'grenade_launcher', 'deagle', 'uzi', 'pistol9mm', 'knife',
]);
export const GUN_GAME_KNIFE = 'knife';

export const GUN_GAME_EXCLUDED_RULES = Object.freeze([...new Set([
  ...Object.keys(CHAOS_RULES).filter((id) => CHAOS_RULES[id].effects?.forcedWeapon),
  'random_weapon_kill',
  BAN_WEAPON,
])]);

export function gunGameWeaponAt(score) {
  return GUN_GAME_WEAPONS[Math.min(score, GUN_GAME_WEAPONS.length - 1)];
}

export class GunGameRound {
  constructor() {
    this.scores = new Map();
    this.winnerId = null;
    this._lastAdvanceStrike = new Map();
  }

  addPlayer(id) {
    if (!this.scores.has(id)) this.scores.set(id, 0);
  }

  removePlayer(id) {
    this.scores.delete(id);
    this._lastAdvanceStrike.delete(id);
  }

  score(id) {
    return this.scores.get(id) ?? 0;
  }

  weaponFor(id) {
    return gunGameWeaponAt(this.score(id));
  }

  recordKill({ attackerId, victimId, weaponId, strikeId }) {
    if (this.winnerId !== null || attackerId === victimId) return false;
    if (!this.scores.has(attackerId) || !this.scores.has(victimId)) return false;
    if (weaponId !== GUN_GAME_KNIFE && weaponId !== this.weaponFor(attackerId)) return false;
    // Um golpe que elimina várias pessoas avança uma arma só.
    const repeatedStrike = strikeId !== undefined && this._lastAdvanceStrike.get(attackerId) === strikeId;
    if (!repeatedStrike) this._advance(attackerId, weaponId, strikeId);
    const demoted = weaponId === GUN_GAME_KNIFE && this._demote(victimId);
    return !repeatedStrike || demoted;
  }

  _advance(id, weaponId, strikeId) {
    const score = this.score(id);
    const onLastWeapon = score === GUN_GAME_WEAPONS.length - 1;
    // Antes da última arma, weaponId é a arma atual ou a faca: as duas avançam só um passo.
    this.scores.set(id, score + 1);
    if (onLastWeapon && weaponId === GUN_GAME_KNIFE) this.winnerId = id;
    if (strikeId !== undefined) this._lastAdvanceStrike.set(id, strikeId);
  }

  _demote(id) {
    const score = this.score(id);
    if (score === 0) return false;
    this.scores.set(id, score - 1);
    return true;
  }

  snapshot() {
    return { objective: 'gungame', scores: [...this.scores], leaderId: null, winnerId: this.winnerId };
  }
}
