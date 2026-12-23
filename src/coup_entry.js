// Quem nasce onde e como entra quem chega no meio de uma partida de Golpe de Estado.
import { findTeamSpawns } from './coup_arena.js';
import { PLAYER } from './config.js';
import { MSG } from './network/protocol.js';

function spawnsFor({ game, places, round }, team, count) {
  const { attack, defense } = places;
  const attacking = team === round.attackTeam;
  return findTeamSpawns(game.mapData, attacking ? attack : defense, count, attacking ? defense : attack);
}

// A regra lê só o que precisa de cada jogador.
export function readRoundPlayers(game) {
  const players = [...game.players.values()].filter((player) => !player.isDummy);
  return new Map(players.map((player) => [player.id, {
    id: player.id, alive: player.alive, x: player.x, y: player.y, z: player.z,
    speed: Math.hypot(player.vx ?? 0, player.vz ?? 0),
    onGround: player === game.localPlayer ? player.grounded : !player.airborne,
  }]));
}

const membersOf = (game, team) =>
  [...game.players.values()].filter((p) => !p.isDummy && game.teams.match?.teamOf(p.id) === team);

export function respawnTeam(controller, team) {
  const { game } = controller;
  const members = membersOf(game, team);
  const spawns = spawnsFor(controller, team, members.length);
  members.forEach((player, i) => {
    const event = { type: MSG.RESPAWN, playerId: player.id, spawn: spawns[i] };
    game._applyRespawnEvent(event);
    game.net.broadcastEvent(event);
  });
}

// Só o host: com a rodada em jogo, a pessoa espera a próxima.
export function admitPlayer(controller, player) {
  const { game, round } = controller;
  if (!round || round.phase === null) return;
  if (round.phase !== 'prep') {
    player.health = 0;
    player.setAlive(false);
    return;
  }
  const team = game.teams.match?.teamOf(player.id);
  player.spawnAt(spawnsFor(controller, team, membersOf(game, team).length).at(-1));
}

export function receiveWelcome(controller, state, players) {
  if (!controller.active || !state) return;
  controller.apply(state);
  const { game } = controller;
  const local = game.localPlayer;
  if (players.find((player) => player.id === local.id)?.alive !== false) return;
  local.health = 0;
  local.respawnTimer = 0;
  local.setAlive(false);
  game.ui.updateHealth(0, PLAYER.MAX_HEALTH);
  game.ui.setDeathState(true);
  game.ui.setRoundWait?.(true);
}
