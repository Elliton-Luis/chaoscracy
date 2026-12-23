import { WEAPONS } from './config.js';
import { gunGameWeaponAt, GUN_GAME_WEAPONS } from './gun_game.js';
import { localTeamOf, teamName } from './team_view.js';

export const MATCH_OBJECTIVES = {
  deathmatch: { label: 'Mata-mata', scoreLabel: '' },
  ctf: { label: 'CTF — Rei da Torre', scoreLabel: 'Bandeira' },
  gungame: { label: 'Gun Game', scoreLabel: 'Armas' },
  leader_hunt: { label: 'Caça ao Líder', scoreLabel: 'Pontos' },
  zone: { label: 'Zona Móvel', scoreLabel: 'Pontos' },
  coup: { label: 'Golpe de Estado', scoreLabel: '' },
};

const EVERY_ROOM_OBJECTIVES = new Set(['gungame', 'leader_hunt', 'zone', 'coup']);

export function normalizeMatchObjective(roomMode, objective) {
  if (EVERY_ROOM_OBJECTIVES.has(objective)) return objective;
  return roomMode !== 'normal' && objective === 'ctf' ? 'ctf' : 'deathmatch';
}

export function rankMatchPlayers(entries, objective) {
  let key = null;
  if (objective === 'ctf') key = 'flagPoints';
  else if (EVERY_ROOM_OBJECTIVES.has(objective)) key = 'objectiveScore';
  return [...entries].sort((a, b) =>
    (key ? (b[key] ?? 0) - (a[key] ?? 0) : 0) ||
    b.kills - a.kills || b.damageDealt - a.damageDealt || a.deaths - b.deaths);
}

function describeZoneHolder({ holderId, holderTeam, contested }, players, teamState) {
  if (contested) return 'Zona disputada';
  if (teamState && holderTeam !== null) return `Time ${teamName(teamState, holderTeam)} domina`;
  if (!teamState && holderId !== null) return `${players.get(holderId)?.name ?? 'Jogador'} domina`;
  return 'Zona livre';
}

function describeZoneStatus(state, players, localId, score, teamState) {
  const seconds = Math.ceil(state.movesInMs / 1000);
  const { zone, holderId, holderTeam } = state;
  if (!zone) return `📍 Zona em ${seconds} s`;
  const localTeam = localTeamOf(teamState, localId);
  const points = teamState ? teamState.points[localTeam] ?? 0 : score;
  const tail = `muda em ${seconds} s · ${points} pts`;
  if (teamState && holderTeam !== null && holderTeam === localTeam) return `📍 Seu time domina · ${tail}`;
  if (!teamState && holderId !== null && holderId === localId) return `📍 Você domina · ${tail}`;
  const status = describeZoneHolder(state, players, teamState);
  const local = players.get(localId);
  const distance = local ? `${Math.round(Math.hypot(local.x - zone.x, local.z - zone.z))} m · ` : '';
  return `📍 ${status} · ${distance}${tail}`;
}

export function describeObjectiveStatus(state, players, localId, teamState = null) {
  const scores = new Map(state.scores);
  const score = scores.get(localId) ?? 0;
  if (state.objective === 'zone') return describeZoneStatus(state, players, localId, score, teamState);
  if (state.objective === 'gungame') {
    const position = Math.min(score + 1, GUN_GAME_WEAPONS.length);
    return `🔫 Arma ${position}/${GUN_GAME_WEAPONS.length} · ${WEAPONS[gunGameWeaponAt(score)].name}`;
  }
  if (state.leaderId === null) return `👑 Sem líder · Você: ${score} pts`;
  if (state.leaderId === localId) return `👑 Você é o líder · ${score} pts`;
  const name = players.get(state.leaderId)?.name ?? 'Jogador';
  return `👑 Líder: ${name} (${scores.get(state.leaderId) ?? 0}) · Você: ${score} pts`;
}
