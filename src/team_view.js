// Textos e agrupamento dos times para a tela. Sem DOM nem Three.js.
import { oppositeTeamColor, TEAM_COLORS } from './teams.js';

const TEXT_BACKGROUND = 0x0f1724;
const MIN_TEXT_CONTRAST = 4.5;
const LIGHTEN_STEP = 0.1;

export function teamColor(teamState, team) {
  const colorId = team === 0 ? teamState.colorId : oppositeTeamColor(teamState.colorId);
  return TEAM_COLORS.find((color) => color.id === colorId);
}

export const teamName = (teamState, team) => teamColor(teamState, team).label;

const channelsOf = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

function luminance(channels) {
  const [r, g, b] = channels.map((value) => {
    const unit = value / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrastOnBackground = (channels) =>
  (luminance(channels) + 0.05) / (luminance(channelsOf(TEXT_BACKGROUND)) + 0.05);

// Azul, Roxo e Vermelho puros não se leem no fundo escuro: o texto usa um tom mais claro.
export function teamTextColor(teamState, team) {
  let channels = channelsOf(teamColor(teamState, team).hex);
  while (contrastOnBackground(channels) < MIN_TEXT_CONTRAST) {
    channels = channels.map((value) => Math.round(value + (255 - value) * LIGHTEN_STEP));
  }
  return `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

export function localTeamOf(teamState, localId) {
  return teamState?.members.find(([id]) => id === localId)?.[1] ?? null;
}

export function describeTeamResult(teamState, result) {
  const { winnerTeam, points, decidedBy } = result;
  if (decidedBy === 'draw') return `🤝 Empate! (${points[0]} a ${points[1]})`;
  const winner = `🏆 Time ${teamName(teamState, winnerTeam)} venceu`;
  const score = `${points[winnerTeam]} a ${points[1 - winnerTeam]}`;
  if (decidedBy === 'fewer_players') return `${winner} no desempate (${score}): tinha menos jogadores`;
  return `${winner} por ${score}`;
}

export function groupByTeam(players, teamState, localId) {
  if (!teamState) return [];
  const list = [...players];
  const teamOf = (player) => player.teamId ?? localTeamOf(teamState, player.id);
  const local = list.find((player) => player.id === localId);
  const localTeam = localTeamOf(teamState, localId) ?? local?.teamId ?? 0;
  return [localTeam, 1 - localTeam].map((team) => ({
    team,
    name: teamName(teamState, team),
    color: teamColor(teamState, team),
    points: teamState.points[team],
    players: list.filter((player) => teamOf(player) === team),
  }));
}
