import { WEAPONS } from './config.js';
import { gunGameWeaponAt, GUN_GAME_WEAPONS } from './gun_game.js';

export const MATCH_OBJECTIVES = {
  deathmatch: { label: 'Mata-mata', scoreLabel: '' },
  ctf: { label: 'CTF — Rei da Torre', scoreLabel: 'Bandeira' },
  gungame: { label: 'Gun Game', scoreLabel: 'Armas' },
  leader_hunt: { label: 'Caça ao Líder', scoreLabel: 'Pontos' },
};

export function normalizeMatchObjective(roomMode, objective) {
  if (objective === 'gungame' || objective === 'leader_hunt') return objective;
  return roomMode !== 'normal' && objective === 'ctf' ? 'ctf' : 'deathmatch';
}

export function rankMatchPlayers(entries, objective) {
  let key = null;
  if (objective === 'ctf') key = 'flagPoints';
  else if (objective === 'gungame' || objective === 'leader_hunt') key = 'objectiveScore';
  return [...entries].sort((a, b) =>
    (key ? (b[key] ?? 0) - (a[key] ?? 0) : 0) ||
    b.kills - a.kills || b.damageDealt - a.damageDealt || a.deaths - b.deaths);
}

export function describeObjectiveStatus(state, players, localId) {
  const scores = new Map(state.scores);
  const score = scores.get(localId) ?? 0;
  if (state.objective === 'gungame') {
    const position = Math.min(score + 1, GUN_GAME_WEAPONS.length);
    return `🔫 Arma ${position}/${GUN_GAME_WEAPONS.length} · ${WEAPONS[gunGameWeaponAt(score)].name}`;
  }
  if (state.leaderId === null) return `👑 Sem líder · Você: ${score} pts`;
  if (state.leaderId === localId) return `👑 Você é o líder · ${score} pts`;
  const name = players.get(state.leaderId)?.name ?? 'Jogador';
  return `👑 Líder: ${name} (${scores.get(state.leaderId) ?? 0}) · Você: ${score} pts`;
}
