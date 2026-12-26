import { MATCH_OBJECTIVES, normalizeMatchObjective } from './match_objectives.js';
import { ROOM_MODES } from './network/protocol.js';
import { TEAM_ONLY_OBJECTIVES, TEAM_SIZES } from './teams.js';

// Regra da votação da próxima partida: sem DOM nem rede.
export const NEXT_MATCH_SECONDS = 25;
export const ANY_CHOICE = 'any';
export const NEXT_MATCH_OPTIONS = {
  map: ['same', 'other', ANY_CHOICE],
  objective: [...Object.keys(MATCH_OBJECTIVES), ANY_CHOICE],
  roomMode: [...Object.keys(ROOM_MODES), ANY_CHOICE],
};
const LINES = Object.keys(NEXT_MATCH_OPTIONS);
const MOST_PLAYERS_IN_TEAMS = 2 * TEAM_SIZES.at(-1);

function leadingOptions(lineCounts) {
  const named = Object.entries(lineCounts).filter(([option, votes]) => option !== ANY_CHOICE && votes > 0);
  const most = Math.max(0, ...named.map(([, votes]) => votes));
  return named.filter(([, votes]) => votes === most).map(([option]) => option);
}

function couldWin(counts, previous, line, option) {
  const leaders = leadingOptions(counts[line]);
  return leaders.length ? leaders.includes(option) : previous[line] === option;
}

export function mayLoseCtf(counts, previous) {
  return couldWin(counts, previous, 'objective', 'ctf') && couldWin(counts, previous, 'roomMode', 'normal');
}

const lacksTeamSeats = (objective, presentCount) =>
  TEAM_ONLY_OBJECTIVES.includes(objective) && presentCount > MOST_PLAYERS_IN_TEAMS;

export function mayLoseCoup(counts, previous, presentCount) {
  return lacksTeamSeats('coup', presentCount) && couldWin(counts, previous, 'objective', 'coup');
}

export class NextMatchVote {
  constructor({ objective, roomMode, random = Math.random }) {
    this.previous = { map: 'same', objective, roomMode };
    this.random = random;
    this.ballots = new Map();
  }

  // Cada linha é um voto separado: valor desconhecido não apaga o anterior.
  cast(playerId, choice) {
    const ballot = { ...this.ballots.get(playerId) };
    for (const line of LINES) {
      if (NEXT_MATCH_OPTIONS[line].includes(choice?.[line])) ballot[line] = choice[line];
    }
    if (Object.keys(ballot).length) this.ballots.set(playerId, ballot);
  }

  remove(playerId) {
    this.ballots.delete(playerId);
  }

  counts() {
    const counts = {};
    for (const line of LINES) {
      counts[line] = Object.fromEntries(NEXT_MATCH_OPTIONS[line].map((option) => [option, 0]));
      for (const ballot of this.ballots.values()) {
        if (ballot[line]) counts[line][ballot[line]] += 1;
      }
    }
    return counts;
  }

  votedCount(playerIds) {
    return playerIds.filter((id) => this.ballots.has(id)).length;
  }

  isComplete(playerIds) {
    return playerIds.length > 0 && playerIds.every((id) => LINES.every((line) => this.ballots.get(id)?.[line]));
  }

  result(presentCount = 0) {
    const counts = this.counts();
    const winner = (line) => {
      const leaders = leadingOptions(counts[line]);
      return leaders.length ? leaders[Math.floor(this.random() * leaders.length)] : this.previous[line];
    };
    const map = winner('map');
    const roomMode = winner('roomMode');
    const chosen = winner('objective');
    const objective = lacksTeamSeats(chosen, presentCount) ? 'deathmatch' : normalizeMatchObjective(roomMode, chosen);
    return { map, objective, roomMode };
  }
}
