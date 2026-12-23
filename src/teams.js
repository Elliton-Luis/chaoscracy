// Regra dos times: cores, configuração, distribuição, pontos e resultado.

export const TEAM_COLORS = [
  { id: 'red', label: 'Vermelho', hue: 0, hex: 0xee2b2b },
  { id: 'amber', label: 'Âmbar', hue: 45, hex: 0xeebd2b },
  { id: 'lime', label: 'Lima', hue: 90, hex: 0x8cee2b },
  { id: 'green', label: 'Verde', hue: 135, hex: 0x2bee5c },
  { id: 'cyan', label: 'Ciano', hue: 180, hex: 0x2beeee },
  { id: 'blue', label: 'Azul', hue: 225, hex: 0x2b5cee },
  { id: 'purple', label: 'Roxo', hue: 270, hex: 0x8c2bee },
  { id: 'pink', label: 'Rosa', hue: 315, hex: 0xee2bbd },
];
export const DEFAULT_TEAM_COLOR = 'blue';
export const TEAM_SIZES = [2, 3, 4];
export const TEAM_OBJECTIVES = ['deathmatch', 'ctf', 'zone', 'coup'];
// Objetivos que só existem com times: sem tamanho válido, vale o menor.
export const TEAM_ONLY_OBJECTIVES = ['coup'];

const TEAM_COUNT = 2;
const BALANCE_DIFFERENCE = 2;

const colorIndex = (colorId) => TEAM_COLORS.findIndex((color) => color.id === colorId);

export function oppositeTeamColor(colorId) {
  return TEAM_COLORS[(colorIndex(colorId) + TEAM_COLORS.length / 2) % TEAM_COLORS.length].id;
}

export function normalizeTeamSettings(objective, raw) {
  if (!TEAM_OBJECTIVES.includes(objective)) return null;
  const size = TEAM_SIZES.includes(raw?.size) ? raw.size : TEAM_ONLY_OBJECTIVES.includes(objective) && TEAM_SIZES[0];
  if (!size) return null;
  return { size, colorId: colorIndex(raw?.colorId) < 0 ? DEFAULT_TEAM_COLOR : raw.colorId };
}

export function areAllies(playerA, playerB) {
  if (!playerA || !playerB || playerA.id === playerB.id) return false;
  return playerA.teamId != null && playerA.teamId === playerB.teamId;
}

export class TeamMatch {
  constructor({ size, colorId }) {
    this.size = size;
    this.colorId = colorId;
    // A ordem do Map é a ordem de entrada.
    this.members = new Map();
    this.restart();
  }

  get isFull() {
    return this.members.size >= TEAM_COUNT * this.size;
  }

  join(id) {
    if (this.members.has(id)) return this.members.get(id);
    if (this.isFull) return null;
    const [first, second] = this.counts();
    const byPoints = this.points[1] < this.points[0] ? 1 : 0;
    let team = byPoints;
    if (first !== second) team = second < first ? 1 : 0;
    this.members.set(id, team);
    return team;
  }

  leave(id) {
    this.members.delete(id);
  }

  teamOf(id) {
    return this.members.get(id) ?? null;
  }

  counts() {
    const counts = [0, 0];
    for (const team of this.members.values()) counts[team] += 1;
    return counts;
  }

  // Com id, só esse jogador pode mudar. Sem id, muda até a diferença ficar menor que 2.
  balance(id) {
    if (id !== undefined) return this._nextToMove() === id ? this._move(id) : null;
    let moved = null;
    for (let next = this._nextToMove(); next !== null; next = this._nextToMove()) moved = this._move(next);
    return moved;
  }

  addPoints(playerId, points) {
    const team = this.teamOf(playerId);
    if (team === null) return false;
    this.points[team] += points;
    return true;
  }

  // Soma a rodada mesmo para um time que ficou sem membros.
  addTeamPoint(team) {
    this.points[team] += 1;
  }

  lockCounts() {
    this.lockedCounts ??= this.counts();
  }

  restart() {
    this.points = [0, 0];
    this.lockedCounts = null;
  }

  result() {
    const points = [...this.points];
    const lockedCounts = this.lockedCounts && [...this.lockedCounts];
    const outcome = (winnerTeam, decidedBy) => ({ winnerTeam, points, lockedCounts, decidedBy });
    if (points[0] !== points[1]) return outcome(points[0] > points[1] ? 0 : 1, 'points');
    if (lockedCounts && lockedCounts[0] !== lockedCounts[1] && Math.min(...lockedCounts) > 0) {
      return outcome(lockedCounts[0] < lockedCounts[1] ? 0 : 1, 'fewer_players');
    }
    return outcome(null, 'draw');
  }

  snapshot() {
    return {
      size: this.size, colorId: this.colorId, members: [...this.members],
      points: [...this.points], lockedCounts: this.lockedCounts && [...this.lockedCounts],
    };
  }

  _nextToMove() {
    const [first, second] = this.counts();
    if (Math.abs(first - second) < BALANCE_DIFFERENCE) return null;
    const larger = first > second ? 0 : 1;
    return [...this.members].findLast(([, team]) => team === larger)[0];
  }

  _move(id) {
    const team = 1 - this.members.get(id);
    this.members.delete(id);
    this.members.set(id, team);
    return id;
  }
}
