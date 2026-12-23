// Onde o Interferidor fica: cai com o portador e volta à mão de um Sabotador.
import { PLAYER } from './config.js';
import { nearestWithin, REACH } from './coup_places.js';

// Quem cai no vazio devolve o Interferidor ao nascimento dos Sabotadores.
export function dropDevice(round, position) {
  const lost = !position || position.y <= PLAYER.VOID_DEATH_Y;
  const { x, y, z } = lost ? round.attackSpawn : position;
  round.dropped = { x, y, z };
  round.carrierId = null;
  round.changed = true;
}

export function dropFromLifeless(round, players) {
  if (round.carrierId === null || players.get(round.carrierId)?.alive) return;
  dropDevice(round, players.get(round.carrierId));
}

export function pickUpDevice(round, saboteurs) {
  const nearest = nearestWithin(saboteurs, round.dropped, REACH);
  if (!nearest) return;
  round.carrierId = nearest.id;
  round.dropped = null;
  round.changed = true;
}
