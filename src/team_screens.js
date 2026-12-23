// Desenha os times no menu, na sala, no placar e no topo da partida.
import { DEFAULT_TEAM_COLOR, normalizeTeamSettings, oppositeTeamColor, TEAM_COLORS, TEAM_OBJECTIVES, TEAM_ONLY_OBJECTIVES, TEAM_SIZES } from './teams.js';
import { localTeamOf, teamName, teamTextColor } from './team_view.js';

const FREE_FOR_ALL = '0';
const EMPTY_TEAM_TEXT = 'Aguardando jogadores';

const checkedValue = (screen, name) => screen.querySelector(`input[name="${name}"]:checked`)?.value;
const colorLabel = (colorId) => TEAM_COLORS.find((color) => color.id === colorId).label;

export function readTeamChoice(screen) {
  return {
    size: Number(checkedValue(screen, 'team-size') ?? FREE_FOR_ALL),
    colorId: checkedValue(screen, 'team-color') ?? DEFAULT_TEAM_COLOR,
  };
}

export function savedTeamChoice({ teamSize, teamColor }) {
  return {
    size: String(TEAM_SIZES.includes(teamSize) ? teamSize : FREE_FOR_ALL),
    colorId: TEAM_COLORS.some((color) => color.id === teamColor) ? teamColor : DEFAULT_TEAM_COLOR,
  };
}

// Atualiza o passo Times e devolve o resumo da aba.
export function renderTeamMenu(screen, { colorField, colorPreview, soloNote }, objective) {
  const soloObjective = !TEAM_OBJECTIVES.includes(objective);
  const teamOnly = TEAM_ONLY_OBJECTIVES.includes(objective);
  const impliedSize = teamOnly && checkedValue(screen, 'team-size') === FREE_FOR_ALL ? String(TEAM_SIZES[0]) : null;
  for (const radio of screen.querySelectorAll('input[name="team-size"]')) {
    const disabled = radio.value === FREE_FOR_ALL ? teamOnly : soloObjective;
    radio.disabled = disabled;
    radio.closest('label').classList.toggle('disabled', disabled);
    radio.closest('label').classList.toggle('implied', radio.value === impliedSize);
  }
  soloNote?.classList.toggle('hidden', !soloObjective);
  const settings = normalizeTeamSettings(objective, readTeamChoice(screen));
  colorField?.classList.toggle('hidden', !settings);
  if (!settings) return 'Individual';
  const { size, colorId } = settings;
  if (colorPreview) colorPreview.textContent = `${colorLabel(colorId)} x ${colorLabel(oppositeTeamColor(colorId))}`;
  return `${size} x ${size} · ${colorLabel(colorId)}`;
}

export function renderHudTeamScore(element, teamState, localId) {
  if (!element) return;
  element.classList.toggle('hidden', !teamState);
  if (!teamState) return;
  const localTeam = localTeamOf(teamState, localId);
  for (const team of [0, 1]) {
    const score = element.querySelector(`[data-team-score="${team}"]`);
    const name = teamName(teamState, team);
    const points = teamState.points[team];
    score.textContent = team === 0 ? `${name} ${points}` : `${points} ${name}`;
    score.style.color = teamTextColor(teamState, team);
    score.classList.toggle('is-local', team === localTeam);
  }
}

export function paintTeamText(element, teamState, team) {
  if (teamState && team != null) element.style.color = teamTextColor(teamState, team);
}

function createTeamHeading(teamState, team, text) {
  const heading = document.createElement('div');
  heading.className = 'team-heading';
  heading.textContent = text;
  paintTeamText(heading, teamState, team);
  return heading;
}

export function appendLobbyTeams(list, groups, teamState, createRow) {
  for (const group of groups) {
    const column = document.createElement('div');
    column.className = 'lobby-team';
    const title = `${group.name} · ${group.players.length}/${teamState.size}`;
    column.appendChild(createTeamHeading(teamState, group.team, title));
    for (const player of group.players) column.appendChild(createRow(player));
    if (!group.players.length) {
      const empty = document.createElement('div');
      empty.className = 'team-empty';
      empty.textContent = EMPTY_TEAM_TEXT;
      column.appendChild(empty);
    }
    list.appendChild(column);
  }
}

// Quem ainda não tem time (estado da rede atrasado) fica no fim da tabela.
export function appendTeamTable(body, players, groups, teamState, columnCount, createRow) {
  for (const group of groups) {
    const row = document.createElement('tr');
    row.className = 'team-row';
    const cell = document.createElement('td');
    cell.colSpan = columnCount;
    cell.textContent = `${group.name} · ${group.points} pts`;
    paintTeamText(cell, teamState, group.team);
    row.appendChild(cell);
    body.appendChild(row);
    for (const player of group.players) body.appendChild(createRow(player));
  }
  const grouped = new Set(groups.flatMap((group) => group.players));
  for (const player of players) {
    if (!grouped.has(player)) body.appendChild(createRow(player));
  }
}
