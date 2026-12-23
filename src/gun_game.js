import { BAN_WEAPON, CHAOS_RULES } from './rule_vote.js';

export const GUN_GAME_KNIFE = 'knife';

export const GUN_GAME_WEAPONS = Object.freeze([
  'minigun', 'bazooka', 'railgun', 'sniper', 'ak47', 'm4a1', 'shotgun', 'crossbow',
  'flamethrower', 'smg', 'grenade_launcher', 'deagle', 'uzi', 'pistol9mm', GUN_GAME_KNIFE,
]);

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

  weaponFor(id) {
    return gunGameWeaponAt(this.score(id));
  }

  // A arma muda a cada avanço: outra vítima do mesmo disparo não conta de novo.
  recordKill({ attackerId, victimId, weaponId }) {
    if (this.winnerId !== null || attackerId === victimId) return false;
    if (!this.scores.has(attackerId) || !this.scores.has(victimId)) return false;
    if (weaponId !== this.weaponFor(attackerId)) return false;
    this.scores.set(attackerId, this.score(attackerId) + 1);
    if (this.score(attackerId) === GUN_GAME_WEAPONS.length) this.winnerId = attackerId;
    return true;
  }

  snapshot() {
    return { objective: 'gungame', scores: [...this.scores], leaderId: null, winnerId: this.winnerId };
  }
}
