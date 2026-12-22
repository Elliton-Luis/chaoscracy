// Confere no convidado o formato das mensagens PARTY_*. Mensagem malformada vira null.

import { MSG } from './network/protocol.js';

const PHASES = ['green', 'yellow', 'red'];

const isText = (value) => typeof value === 'string';
const isPoint = (point) => Boolean(point) && [point.x, point.y, point.z].every(Number.isFinite);

function isState(state) {
  if (!state || typeof state !== 'object') return false;
  const { light, chairsInMs, potato } = state;
  return (light === null || (PHASES.includes(light?.phase) && Number.isFinite(light.remainingMs))) &&
    (chairsInMs === null || Number.isFinite(chairsInMs)) &&
    (potato === null || (isText(potato?.holderId) && Number.isFinite(potato.remainingMs)));
}

const isMove = (move) => isText(move?.playerId) && isPoint(move.from) && isPoint(move.landing);
const pointOf = ({ x, y, z }) => ({ x, y, z });

export function readPartyMessage(msg) {
  if (msg?.type === MSG.PARTY_STATE) return isState(msg.state) ? msg : null;
  if (msg?.type === MSG.PARTY_METEOR) {
    return isPoint(msg) && Number.isFinite(msg.delayMs) && msg.delayMs > 0 ? msg : null;
  }
  if (msg?.type !== MSG.PARTY_WARP || !isText(msg.id) || !Array.isArray(msg.moves) || !msg.moves.every(isMove)) return null;
  // Só a posição é copiada para o jogador.
  return { ...msg, moves: msg.moves.map(({ playerId, from, landing }) =>
    ({ playerId, from: pointOf(from), landing: pointOf(landing) })) };
}
