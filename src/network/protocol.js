// Protocolo de mensagens P2P (independente de Three.js).

export const CHANNELS = {
  STATE: 'state',   // Não confiável / sem retransmissão (posição, rotação, velocidade)
  EVENTS: 'events', // Confiável (disparos, dano, morte, respawn, troca de arma, placar)
};

export const MSG = {
  STATE: 'state',
  HELLO: 'hello',
  WELCOME: 'welcome',
  PLAYER_JOINED: 'player_joined',
  PLAYER_LEFT: 'player_left',
  WEAPON_CHANGE: 'weapon_change',
  SHOT: 'shot',
  WEAPON_EFFECT: 'weapon_effect',
  MELEE_ATTACK: 'melee_attack',
  ROCKET_SPAWN: 'rocket_spawn',
  ROCKET_EXPLODE: 'rocket_explode',
  GRENADE_THROW: 'grenade_throw',
  GRENADE_EXPLODE: 'grenade_explode',
  SHIELD_BREAK: 'shield_break',
  DAMAGE: 'damage',
  HEALTH_UPDATE: 'health_update',
  DEATH: 'death',
  RESPAWN: 'respawn',
  LOBBY_STATE: 'lobby_state',
  LOBBY_TO_VOTE: 'lobby_to_vote',
  MATCH_START: 'match_start',
  MATCH_END: 'match_end',
  FLAG_STATE: 'flag_state',
  OBJECTIVE_STATE: 'objective_state',
  MAP_VOTE_START: 'map_vote_start',
  MAP_VOTE_CAST: 'map_vote_cast',
  MAP_VOTE_STATE: 'map_vote_state',
  MAP_CHANGE: 'map_change',
  RULE_VOTE_REQUEST: 'rule_vote_request',
  RULE_VOTE_CAST: 'rule_vote_cast',
  RULE_VOTE_STATE: 'rule_vote_state',
  PING: 'ping',
  PONG: 'pong',
  TEAM_STATE: 'team_state',
  ROOM_FULL: 'room_full',
  PARTY_STATE: 'party_state',
  PARTY_WARP: 'party_warp',
  PARTY_METEOR: 'party_meteor',
  COUP_STATE: 'coup_state',
  COUP_USE: 'coup_use',
  NEXT_MATCH_CAST: 'next_match_cast',
  NEXT_MATCH_STATE: 'next_match_state',
};

export const ROOM_MODES = {
  democracy: { prefix: 'D', label: 'Democracia' },
  chaos: { prefix: 'C', label: 'Caos' },
  normal: { prefix: 'N', label: 'FPS' },
};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function roomCodeFromSearch(search) {
  const params = new URLSearchParams(search);
  return (params.get('room') || params.get('sala') || '').trim().toUpperCase();
}

export function createRoomInviteUrl(location, code) {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('room', code.trim().toUpperCase());
  return url.toString();
}

export function generateRoomCode(mode = 'democracy', length = 6) {
  const prefix = ROOM_MODES[mode]?.prefix;
  if (!prefix) throw new Error('Modo de sala inválido.');
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return `${prefix}-${code}`;
}

export function parseRoomCode(rawCode, length = 6) {
  const code = rawCode.trim().toUpperCase();
  const mode = Object.keys(ROOM_MODES).find((key) => code.startsWith(`${ROOM_MODES[key].prefix}-`));
  const suffix = code.slice(2);
  if (!mode || suffix.length !== length || [...suffix].some((char) => !CODE_CHARS.includes(char))) {
    throw new Error('Use um código completo, como D-ABC234, C-ABC234 ou N-ABC234.');
  }
  return { code, mode };
}

export function round3(n) {
  return Math.round(n * 1000) / 1000;
}

export function createStateMessage(playerId, snap) {
  return {
    type: MSG.STATE,
    id: playerId,
    x: round3(snap.x),
    y: round3(snap.y),
    z: round3(snap.z),
    vx: round3(snap.vx),
    vy: round3(snap.vy),
    vz: round3(snap.vz),
    yaw: round3(snap.yaw),
    pitch: round3(snap.pitch),
    crouching: Boolean(snap.crouching),
    umbrellaOpen: Boolean(snap.umbrellaOpen),
    aiming: Boolean(snap.aiming),
  };
}

export function createShotMessage(shooterId, weaponId, origin, pellets) {
  return {
    type: MSG.SHOT,
    shooterId,
    weaponId,
    origin: { x: round3(origin.x), y: round3(origin.y), z: round3(origin.z) },
    pellets: pellets.map((p) => ({
      hitPoint: { x: round3(p.hitPoint.x), y: round3(p.hitPoint.y), z: round3(p.hitPoint.z) },
      ...(p.bouncePoints?.length ? { bouncePoints: p.bouncePoints.map(({ x, y, z }) => ({ x: round3(x), y: round3(y), z: round3(z) })) } : {}),
      hitNormal: p.hitNormal
        ? { x: round3(p.hitNormal.x), y: round3(p.hitNormal.y), z: round3(p.hitNormal.z) }
        : null,
      hitPlayerId: p.hitPlayerId || null,
      hitRocketId: p.hitRocketId || null,
      isHead: Boolean(p.isHead),
      hitZone: p.hitZone || null,
      distance: p.distance !== undefined ? round3(p.distance) : 0,
      piercedPlayers: Array.isArray(p.piercedPlayers)
        ? p.piercedPlayers.map((pp) => ({
            playerId: pp.playerId,
            isHead: Boolean(pp.isHead),
            hitZone: pp.hitZone || 'body',
            distance: round3(pp.distance || 0),
          }))
        : null,
    })),
  };
}
