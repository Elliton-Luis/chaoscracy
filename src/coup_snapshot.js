import { MSG } from './network/protocol.js';

// Estado da rodada para a rede e a tela. Um Mesário não recebe o Interferidor solto, o portador nem a instalação.
export function snapshotRound(round, now, viewerSide) {
  const hidden = viewerSide === 'clerk';
  const action = !round.action || (hidden && round.action.kind === 'plant') ? null : {
    kind: round.action.kind, playerId: round.action.playerId, progressMs: now - round.action.startedAt,
  };
  return {
    phase: round.phase, round: round.round, attackTeam: round.attackTeam,
    remainingMs: Math.max(0, round.phaseEndsAt - now), sites: round.sites.map((site) => ({ ...site })),
    carrierId: hidden ? null : round.carrierId, dropped: hidden ? null : round.dropped && { ...round.dropped },
    armedAt: round.armedAt && { ...round.armedAt }, action, lastResult: round.lastResult && { ...round.lastResult },
  };
}

export function snapshotFor(game, round, playerId) {
  return round.snapshot(game._gameTimeMs, round.sideOf(game.teams.match?.teamOf(playerId) ?? null));
}

// Cada jogador recebe o estado do próprio lado; devolve o do host.
export function sendRoundState(game, round) {
  for (const player of game.players.values()) {
    if (player === game.localPlayer || player.isDummy) continue;
    const state = snapshotFor(game, round, player.id);
    game.net.sendEvent(player.id, { type: MSG.COUP_STATE, mapId: game.mapData.id, state });
  }
  return snapshotFor(game, round, game.localPlayer?.id);
}
