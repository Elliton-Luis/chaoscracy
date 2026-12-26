import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GRENADES, MATCH, PLAYER, SIMULATION, WEAPONS } from '../src/config.js';
import { computeWeaponDamage, Game } from '../src/game.js';
import { MSG } from '../src/network/protocol.js';
import { StateInterpolator, SyncScheduler } from '../src/network/sync.js';
import { RuleVoteRound } from '../src/rule_vote.js';
import { Weapon } from '../src/weapon.js';

// ---- Dublês ----

function stub(values = {}) {
  return new Proxy(values, { get: (target, key) => (key in target ? target[key] : () => {}) });
}

function fakeElement() {
  const children = new Map();
  const own = {
    textContent: '', innerHTML: '', className: '', value: '', style: stub(), dataset: {},
    classList: stub({ contains: () => false }),
    querySelector: () => fakeElement(), querySelectorAll: () => [],
    getContext: () => stub({
      createRadialGradient: () => stub(), createLinearGradient: () => stub(), measureText: () => ({ width: 0 }),
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    }),
  };
  return new Proxy(own, {
    get(target, key) {
      if (key in target) return target[key];
      if (!children.has(key)) children.set(key, () => {});
      return children.get(key);
    },
  });
}

// Guarda cada chamada da tela; a seleção do menu fica vazia e o jogo usa o padrão.
function fakeUi() {
  const calls = [];
  const ui = new Proxy({}, {
    get: (_, key) => (key === 'selectedLoadout' || key === 'selectedUtilities'
      ? undefined : (...args) => { calls.push([key, ...args]); }),
  });
  return { ui, calls };
}

function installBrowser(t) {
  const previous = {
    document: globalThis.document, window: globalThis.window, requestAnimationFrame: globalThis.requestAnimationFrame,
  };
  globalThis.document = {
    pointerLockElement: null, exitPointerLock() {}, createElement: fakeElement,
    createTextNode: fakeElement, createDocumentFragment: fakeElement,
    getElementById: fakeElement, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
  };
  globalThis.window = { addEventListener() {}, innerWidth: 800, innerHeight: 600 };
  t.after(() => Object.assign(globalThis, previous));
}

const CORNERS = [[-27, -27], [27, -27], [-27, 27], [27, 27], [0, -27], [0, 27], [-27, 0], [27, 0]];

function openMap(id, objective) {
  return {
    id, name: id, size: 60, wallHeight: 7, wallThickness: 1, obstacles: [], ramps: [], trees: [], groundHoles: [],
    spawns: CORNERS.slice(0, 4).map(([x, z]) => ({ x, y: 0, z, yaw: 0 })),
    ...(objective === 'ctf' ? { flagTower: { x: 0, y: 4.7, z: 0 } } : {}),
  };
}

function fakeWorld() {
  return stub({
    hunter: null, company: null, hurricane: null, playerShadows: stub(), rockets: new Map(), grenades: new Map(),
    getRandomSpawnPoint: () => ({ x: -27, y: 0, z: -27, yaw: 0 }),
    getColliders: () => [], getRamps: () => [], getSolidMeshes: () => [], getRocketHitMeshes: () => [],
    getGroundBelow: (p) => ({ x: p.x, y: 0, z: p.z }),
  });
}

function createPeer(t, id) {
  const outbox = [];
  const { ui, calls } = fakeUi();
  const idle = () => ({ moveX: 0, moveZ: 0, jump: false, sprint: false, crouch: false, fire: false });
  const push = (to, msg, except = null) => outbox.push({ to, except, msg: structuredClone(msg) });
  const game = Object.assign(Object.create(Game.prototype), {
    isHost: false, inMatch: false, running: false, _roomMode: 'democracy', _matchObjective: 'deathmatch',
    _matchEnded: false, _isTestMode: false, _matchDurationMin: 5, _matchRemainingSec: 300, _gameTimeMs: 100_000,
    nextMatch: new Proxy({}, { get: () => () => {} }), _ruleRound: new RuleVoteRound(), _ruleVoteOpen: false, _ruleVoteState: null, _ruleRequestCooldowns: new Map(),
    _chaosEffects: {}, _chaosPhysics: PLAYER, _bannedWeapons: new Set(), _swapCooldowns: new Map(),
    _hostLastShotTime: new Map(), _hostAmmo: new Map(), _firePatches: new Map(), _smokeClouds: new Map(),
    _pendingExplosions: [], _mapVotes: new Map(), _lobbyPlayers: new Map(), _lobbyPhase: null, _weaponRequestSeq: 0,
    _grenadeSeq: 0, _rocketSeq: 0, _lastUtilityThrowAt: new Map(), _skillCooldowns: new Map(),
    _grenadeCooldowns: { frag: 0, smoke: 0, flash: 0, molotov: 0, recursion: 0 },
    _camBounceVel: 0, _camBounceY: 0, _camRunPhase: 0, _camStrafeRoll: 0, _secretPortalCooldown: 0, _pingTimer: 0,
    _accumulator: 0, _lastTime: 0, _cameraKick: 0, _screenShake: 0, _flashBlind: 0, _deathCamRise: 0,
    _lastPingMs: null, _localPendingInfo: null, settings: { autoFps: false },
    equippedUtilities: ['frag', 'flash'], activeLoadoutSlot: 'primary', loadout: { ...MATCH.DEFAULT_LOADOUT },
    players: new Map(), localPlayer: null, mapData: openMap('menu'), weapon: new Weapon(WEAPONS.ak47),
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), renderer: stub(), ui,
    audio: stub(), input: stub({ isLocked: false, getMoveInput: idle }),
    interpolator: new StateInterpolator(), syncScheduler: new SyncScheduler(),
    net: stub({
      connections: new Map(), localId: id, hasConnectedPeers: () => false,
      createRoom: async (mode) => ({ roomCode: 'X-ABC234', peerId: id, mode }),
      joinRoom: async () => ({ roomCode: 'X-ABC234', peerId: id, mode: 'chaos' }),
      broadcastEvent: (msg, except) => push(null, msg, except),
      sendEvent: (peerId, msg) => push(peerId, msg),
    }),
    world: fakeWorld(),
    // Como o jogo: sair da partida libera o World, e carregar o mapa monta outro.
    _loadMap(mapId) {
      this.mapData = openMap(mapId, this._matchObjective);
      this.world ??= fakeWorld();
    },
    _positionMenuCamera() {}, _syncCamera() {}, _spawnLocalDeathRagdoll() {}, _setCustomizePreview() {},
    _updateLook() {}, _updateScopeFov() {}, _updateRemotePlayers() {}, _updateFirstPersonWeaponSprite() {},
  });
  t.after(() => game._resetRuleRound());
  return { id, game, outbox, ui: calls, read: 0 };
}

const hello = (name, extra = {}) => ({ type: MSG.HELLO, name, ...extra });

// Entrada pela rede do host, como o PeerNetwork entrega.
function join(host, id, extra) {
  host.game.net.connections.set(id, {});
  host.game._onEventMessage(id, hello(id, extra));
}

function drop(host, id) {
  host.game.net.connections.delete(id);
  host.game._onPeerDisconnected(id);
}

async function createHost(t, { size = 2, objective = 'deathmatch', mode = 'chaos', teams, matchMinutes = 5 } = {}) {
  installBrowser(t);
  const host = createPeer(t, 'a');
  await host.game._createRoom({
    name: 'a', mode, objective, matchMinutes, teams: teams === undefined ? { size, colorId: 'blue' } : teams,
  });
  return host;
}

function start(host) {
  host.game._hostStartLobbyVote();
  host.game._hostFinishMapVote();
}

// Partida com a, b, c, d: a e c no time 0, b e d no time 1. Todos longe e sem proteção.
async function match(t, options = {}) {
  const ids = options.ids ?? ['a', 'b', 'c', 'd'];
  const host = await createHost(t, options);
  for (const id of ids.slice(1)) join(host, id);
  start(host);
  ids.forEach((id, i) => place(host, id, ...CORNERS[i]));
  host.outbox.length = 0;
  return host;
}

const player = (peer, id) => peer.game.players.get(id);

function place(peer, id, x, z, y = 0) {
  Object.assign(player(peer, id), { x, y, z, vx: 0, vy: 0, vz: 0, spawnProtectionTimer: 0 });
}

function hit(host, attackerId, victimId, damage = 500, weaponId = 'ak47') {
  host.game._hostProcessHit(attackerId, victimId, damage, false, false, weaponId);
}

function step(host, ms = 15.625) {
  host.game._gameTimeMs += ms - 15.625;
  host.game._fixedUpdate(1 / 64);
}

function respawn(host, id) {
  player(host, id).respawnTimer = 0.001;
  step(host);
}

const sentOf = (peer, type) => peer.outbox.filter((m) => m.msg.type === type);
const lastSent = (peer, type) => sentOf(peer, type).at(-1)?.msg;
const members = (peer) => peer.game.teamState.members;
const points = (peer) => peer.game.teamState.points;
const locked = (peer) => peer.game.teamState.lockedCounts;
const health = (host, ...ids) => ids.map((id) => player(host, id).health);
const FOUR = [['a', 0], ['b', 1], ['c', 0], ['d', 1]];

// O relógio da partida vive no loop de desenho: o teste entrega os quadros à mão.
function clock(host) {
  let frame = null;
  globalThis.requestAnimationFrame = (callback) => { frame = callback; };
  host.game._lastTime = 0;
  host.game._startLoop();
  let now = 0;
  return (seconds) => {
    now += seconds * 1000;
    frame(now);
  };
}

// ---- Convidado ----

// Entrega ao convidado, na ordem, o que o host mandou para ele desde a última entrega.
function deliver(host, guest) {
  for (; guest.read < host.outbox.length; guest.read++) {
    const { to, except, msg } = host.outbox[guest.read];
    if (to === guest.id || (to === null && except !== guest.id)) {
      guest.game._onEventMessage(host.id, structuredClone(msg));
    }
  }
}

async function connect(t, host, id) {
  const guest = createPeer(t, id);
  guest.read = host.outbox.length;
  await guest.game._joinRoom({ name: id, code: 'X-ABC234' });
  host.game.net.connections.set(id, {});
  host.game._onEventMessage(id, guest.outbox.at(-1).msg);
  return guest;
}

// ---- Lobby e distribuição ----

test('interface: tipos de mensagem novos', () => {
  assert.equal(MSG.TEAM_STATE, 'team_state');
  assert.equal(MSG.ROOM_FULL, 'room_full');
});

test('comp. 3: o host entra primeiro no time 0 e quem entra alterna', async (t) => {
  const host = await createHost(t);
  assert.deepEqual(members(host), [['a', 0]]);
  for (const id of ['b', 'c', 'd']) join(host, id);
  assert.deepEqual(members(host), FOUR);
  assert.deepEqual(lastSent(host, MSG.LOBBY_STATE).teams.members, FOUR);
});

test('comp. 4: a partida começa com 1 jogador, no time 0', async (t) => {
  const host = await createHost(t);
  start(host);
  assert.equal(host.game.inMatch, true);
  assert.equal(player(host, 'a').teamId, 0);
  assert.deepEqual(members(host), [['a', 0]]);
});

test('comp. 8 e 21: a votação de mapa e o começo levam o estado dos times', async (t) => {
  const host = await createHost(t);
  join(host, 'b');
  start(host);
  assert.deepEqual(lastSent(host, MSG.LOBBY_TO_VOTE).teams.members, [['a', 0], ['b', 1]]);
  assert.deepEqual(lastSent(host, MSG.MATCH_START).teams, host.game.teamState);
  assert.deepEqual([player(host, 'a').teamId, player(host, 'b').teamId], [0, 1]);
});

for (const size of [2, 3]) {
  test(`comp. 5 e Nunca: com ${2 * size} jogadores, o próximo HELLO recebe room_full no lobby`, async (t) => {
    const host = await createHost(t, { size });
    const ids = ['b', 'c', 'd', 'e', 'f'].slice(0, 2 * size - 1);
    for (const id of ids) join(host, id);
    assert.equal(sentOf(host, 'room_full').length, 0);
    join(host, 'z');
    assert.deepEqual(sentOf(host, 'room_full').map((m) => m.to), ['z']);
    assert.equal(members(host).length, 2 * size);
    assert.equal(host.game._lobbyPlayers.has('z'), false);
  });
}

test('comp. 5 e corrida: dois HELLO com uma vaga, na partida, só o primeiro entra', async (t) => {
  const host = await match(t, { ids: ['a', 'b', 'c'] });
  join(host, 'd');
  join(host, 'e');
  assert.deepEqual(sentOf(host, 'room_full').map((m) => m.to), ['e']);
  assert.equal(host.game.players.has('e'), false);
  assert.deepEqual(members(host), FOUR);
  assert.equal(sentOf(host, MSG.WELCOME).some((m) => m.to === 'e'), false);
});

test('comp. 5: HELLO repetido de um membro não recebe room_full', async (t) => {
  const host = await match(t);
  join(host, 'd');
  assert.equal(sentOf(host, 'room_full').length, 0);
  assert.deepEqual(members(host), FOUR);
});

test('comp. 5: o voto de quem não está na sala é ignorado', async (t) => {
  const host = await createHost(t);
  for (const id of ['b', 'c', 'd', 'e']) join(host, id);
  host.game._hostStartLobbyVote();
  host.game._onEventMessage('e', { type: MSG.MAP_VOTE_CAST, mapId: 'random' });
  assert.equal(host.game._mapVotes.size, 0);
});

test('comp. 5: a saída de um recusado não gera PLAYER_LEFT nem muda os times', async (t) => {
  const host = await match(t);
  join(host, 'e');
  drop(host, 'e');
  assert.equal(sentOf(host, MSG.PLAYER_LEFT).length, 0);
  assert.deepEqual(members(host), FOUR);
});

test('comp. 5: o convidado recusado sai da sala e vê "Sala cheia."', async (t) => {
  const host = await createHost(t);
  for (const id of ['b', 'c', 'd']) join(host, id);
  const guest = await connect(t, host, 'e');
  deliver(host, guest);
  assert.equal(guest.game._lobbyPhase, null);
  assert.equal(guest.game.teamState, null);
  assert.deepEqual(guest.ui.filter((c) => c[0] === 'setMenuBusy').at(-1), ['setMenuBusy', false, 'Sala cheia.', true]);
});

test('comp. 6: na sala de espera, a diferença de 2 se desfaz na hora', async (t) => {
  const host = await createHost(t);
  for (const id of ['b', 'c', 'd']) join(host, id);
  drop(host, 'b');
  drop(host, 'd');
  assert.deepEqual(members(host), [['a', 0], ['c', 1]]);
  assert.deepEqual(lastSent(host, MSG.LOBBY_STATE).teams.members, [['a', 0], ['c', 1]]);
});

test('comp. 6: na sala de espera, a diferença de 1 não muda ninguém', async (t) => {
  const host = await createHost(t);
  for (const id of ['b', 'c', 'd']) join(host, id);
  drop(host, 'd');
  assert.deepEqual(members(host), [['a', 0], ['b', 1], ['c', 0]]);
});

test('comp. 6: na votação de mapa, a diferença de 2 se desfaz na hora', async (t) => {
  const host = await createHost(t);
  for (const id of ['b', 'c', 'd']) join(host, id);
  host.game._hostStartLobbyVote();
  drop(host, 'b');
  drop(host, 'd');
  assert.deepEqual(members(host), [['a', 0], ['c', 1]]);
});

// ---- Durante a partida ----

test('comp. 7 e 21: na partida, o time só muda quando o último do maior renasce', async (t) => {
  const host = await match(t);
  drop(host, 'b');
  drop(host, 'd');
  step(host);
  assert.deepEqual(members(host), [['a', 0], ['c', 0]]);
  host.game._hostKillPlayer(player(host, 'a'), null, { cause: 'void' });
  respawn(host, 'a');
  assert.equal(player(host, 'a').teamId, 0);
  host.game._hostKillPlayer(player(host, 'c'), null, { cause: 'void' });
  assert.equal(player(host, 'c').teamId, 0);
  host.outbox.length = 0;
  respawn(host, 'c');
  assert.equal(player(host, 'c').teamId, 1);
  assert.deepEqual(lastSent(host, 'team_state').state.members, [['a', 0], ['c', 1]]);
});

test('corrida: um rival entra antes do renascimento e ninguém muda', async (t) => {
  const host = await match(t);
  drop(host, 'b');
  drop(host, 'd');
  host.game._hostKillPlayer(player(host, 'c'), null, { cause: 'void' });
  join(host, 'e');
  respawn(host, 'c');
  assert.deepEqual(members(host), [['a', 0], ['c', 0], ['e', 1]]);
  assert.equal(player(host, 'c').teamId, 0);
});

test('comp. 21: a entrada e a saída na partida publicam TEAM_STATE', async (t) => {
  const host = await match(t, { ids: ['a', 'b', 'c'] });
  join(host, 'd');
  assert.deepEqual(lastSent(host, 'team_state').state.members, FOUR);
  assert.equal(player(host, 'd').teamId, 1);
  host.outbox.length = 0;
  drop(host, 'd');
  assert.deepEqual(lastSent(host, 'team_state').state.members, FOUR.slice(0, 3));
});

test('comp. 8 e corrida: MAP_CHANGE zera pontos e contagem e leva os times já equilibrados', async (t) => {
  const host = await match(t, { matchMinutes: 1 });
  hit(host, 'a', 'b');
  clock(host)(0.05);
  assert.deepEqual(locked(host), [2, 2]);
  drop(host, 'b');
  drop(host, 'd');
  host.game._hostStartMapVote();
  host.outbox.length = 0;
  host.game._hostFinishMapVote();
  const { teams } = lastSent(host, MSG.MAP_CHANGE);
  assert.deepEqual(teams.members, [['a', 0], ['c', 1]]);
  assert.deepEqual([teams.points, teams.lockedCounts], [[0, 0], null]);
  assert.deepEqual(host.game.teamState, teams);
  assert.equal(player(host, 'c').teamId, 1);
});

test('comp. 8: Jogar Novamente mantém os times, zera e equilibra antes da votação', async (t) => {
  const host = await match(t);
  hit(host, 'a', 'b');
  drop(host, 'b');
  drop(host, 'd');
  host.game._hostEndMatch();
  host.outbox.length = 0;
  host.game._hostRematchToMapVote();
  const { teams } = lastSent(host, MSG.LOBBY_TO_VOTE);
  assert.deepEqual(teams.members, [['a', 0], ['c', 1]]);
  assert.deepEqual([teams.points, teams.lockedCounts], [[0, 0], null]);
});

// ---- Pontos ----

test('comp. 9 e 21: eliminar um rival dá 1 ponto ao time e publica TEAM_STATE', async (t) => {
  const host = await match(t);
  hit(host, 'b', 'a');
  assert.deepEqual(points(host), [0, 1]);
  assert.deepEqual(lastSent(host, 'team_state').state.points, [0, 1]);
});

test('comp. 9: queda, suicídio e morte por monstro não dão ponto', async (t) => {
  const host = await match(t);
  host.game._hostCheckVoidFall(player(host, 'b'), -100);
  host.game._hostProcessHit('c', 'c', 500, false, true, 'bazooka');
  host.game._hostKillPlayer(player(host, 'd'), null, { cause: 'hunter' });
  assert.deepEqual([player(host, 'b').alive, player(host, 'c').alive, player(host, 'd').alive], [false, false, false]);
  assert.deepEqual(points(host), [0, 0]);
});

for (const objective of ['ctf', 'zone']) {
  test(`comp. 10 e 11: em ${objective}, eliminar um rival não dá ponto ao time`, async (t) => {
    const host = await match(t, { objective });
    hit(host, 'a', 'b');
    assert.equal(player(host, 'b').alive, false);
    assert.deepEqual(points(host), [0, 0]);
  });
}

test('comp. 9: uma eliminação entre aliados não dá ponto no Mata-mata', async (t) => {
  const host = await match(t);
  host.game.teams.recordKill(player(host, 'a'), player(host, 'c'));
  assert.deepEqual(points(host), [0, 0]);
});

test('comp. 10 e corrida: posse da bandeira dá 1 ponto por segundo, que fica quando o portador sai', async (t) => {
  const host = await match(t, { objective: 'ctf' });
  place(host, 'b', 0, 0, 4.7);
  step(host);
  step(host, 1000);
  assert.deepEqual(points(host), [0, 1]);
  drop(host, 'b');
  step(host);
  assert.deepEqual(points(host), [0, 1]);
  assert.equal(host.game.flagState.carrierId, null);
});

test('comp. 11: na Zona Móvel, dois aliados dão 1 ponto por segundo ao time', async (t) => {
  const host = await match(t, { objective: 'zone' });
  step(host);
  step(host, 5000);
  step(host);
  const { zone } = host.game.objectiveState;
  place(host, 'b', zone.x, zone.z);
  place(host, 'd', zone.x, zone.z);
  step(host);
  assert.equal(host.game.objectiveState.holderTeam, 1);
  step(host, 1000);
  assert.deepEqual(points(host), [0, 1]);
  assert.deepEqual([host.game.objectiveRound.score('b'), host.game.objectiveRound.score('d')], [1, 1]);
});

// ---- Fim ----

test('comp. 14: a contagem é guardada uma vez quando restam 60 s ou menos', async (t) => {
  const host = await match(t);
  const tick = clock(host);
  host.game._matchRemainingSec = 60.05;
  tick(0.03);
  assert.equal(locked(host), null);
  host.outbox.length = 0;
  tick(0.03);
  assert.deepEqual(locked(host), [2, 2]);
  assert.deepEqual(lastSent(host, 'team_state').state.lockedCounts, [2, 2]);
  drop(host, 'd');
  tick(0.03);
  assert.deepEqual(locked(host), [2, 2]);
});

test('comp. 14: com exatamente 60 s restantes a contagem é guardada', async (t) => {
  const host = await match(t);
  const tick = clock(host);
  host.game._matchRemainingSec = 60.03125;
  tick(0.03125);
  assert.equal(host.game._matchRemainingSec, 60);
  assert.deepEqual(locked(host), [2, 2]);
});

test('comp. 14: a partida de 1 minuto guarda a contagem no primeiro passo depois da votação de regras', async (t) => {
  const host = await match(t, { mode: 'democracy', matchMinutes: 1 });
  assert.equal(host.game._ruleVoteOpen, true);
  const tick = clock(host);
  tick(0.03);
  assert.equal(locked(host), null);
  host.game._resetRuleRound();
  tick(0.03);
  tick(0.03);
  assert.deepEqual(locked(host), [2, 2]);
});

test('comp. 14: com a partida encerrada não há ponto nem contagem', async (t) => {
  const host = await match(t);
  const tick = clock(host);
  host.game._hostEndMatch();
  hit(host, 'a', 'b');
  host.game._matchRemainingSec = 30;
  tick(0.03);
  assert.deepEqual(points(host), [0, 0]);
  assert.equal(locked(host), null);
});

test('comp. 14: o relógio dos times não guarda a contagem com a partida encerrada', async (t) => {
  const host = await match(t);
  host.game._matchEnded = true;
  host.game._matchRemainingSec = 30;
  host.game.teams.stepClock();
  assert.equal(locked(host), null);
});

test('comp. 15 e 16: MATCH_END leva o resultado e o teamId de cada jogador', async (t) => {
  const host = await match(t);
  hit(host, 'b', 'a');
  host.game._hostEndMatch();
  const end = lastSent(host, MSG.MATCH_END);
  assert.deepEqual(end.teamResult, { winnerTeam: 1, points: [0, 1], lockedCounts: null, decidedBy: 'points' });
  assert.deepEqual(end.rankings.map((r) => [r.id, r.teamId]).sort(), FOUR);
});

// ---- Combate ----

test('comp. 17: tiro de aliado não dá dano, não conta e não quebra a proteção', async (t) => {
  const host = await match(t);
  Object.assign(player(host, 'c'), { spawnProtectionTimer: 5, hasMovedSinceSpawn: true });
  hit(host, 'a', 'c');
  assert.equal(player(host, 'c').spawnProtectionTimer, 5);
  assert.equal(sentOf(host, MSG.SHIELD_BREAK).length, 0);
  player(host, 'c').spawnProtectionTimer = 0;
  hit(host, 'a', 'c');
  assert.deepEqual(health(host, 'c'), [100]);
  assert.equal(sentOf(host, MSG.DAMAGE).length, 0);
  assert.deepEqual([player(host, 'a').damageDealt || 0, player(host, 'a').kills, player(host, 'c').deaths], [0, 0, 0]);
  hit(host, 'a', 'b', 30);
  assert.deepEqual(health(host, 'b'), [70]);
});

test('comp. 17: aliado não recebe marca, cegueira nem levitação', async (t) => {
  const host = await match(t);
  for (const weaponId of ['mark_pistol', 'flash_pistol', 'levitate_pistol']) {
    host.game._hostResolveShotDamage('a', WEAPONS[weaponId], [{ hitPlayerId: 'c', distance: 5 }]);
  }
  assert.deepEqual(health(host, 'c'), [100]);
  assert.equal(player(host, 'c').weaponMark ?? null, null);
  assert.equal(sentOf(host, MSG.WEAPON_EFFECT).length, 0);
  host.game._hostResolveShotDamage('a', WEAPONS.mark_pistol, [{ hitPlayerId: 'b', distance: 5 }]);
  assert.equal(player(host, 'b').weaponMark.attackerId, 'a');
});

test('comp. 17: a corrente elétrica ignora o aliado ao escolher o próximo alvo', async (t) => {
  const host = await match(t);
  place(host, 'a', 0, 0);
  place(host, 'b', 10, 0);
  place(host, 'c', 11, 0);
  place(host, 'd', 14, 0);
  host.game._hostResolveShotDamage('a', WEAPONS.arc_carbine, [{ hitPlayerId: 'b', distance: 10 }]);
  assert.deepEqual(health(host, 'c', 'd'), [100, 78]);
});

test('comp. 17: golpe em aliado não dá dano, não cura com a Foice e não deixa ferimento', async (t) => {
  const host = await match(t);
  const attacker = player(host, 'c');
  place(host, 'c', 0, 0);
  place(host, 'a', 1, 0);
  attacker.health = 50;
  attacker.weaponId = 'scythe';
  host.game._handleIncomingMelee('c', { type: MSG.MELEE_ATTACK, weaponId: 'scythe', hits: [{ victimId: 'a', isHead: true }] });
  assert.deepEqual(health(host, 'a', 'c'), [100, 50]);
  attacker.weaponId = 'pizza_cutter';
  host.game._handleIncomingMelee('c',
    { type: MSG.MELEE_ATTACK, weaponId: 'pizza_cutter', isSkill: true, hits: [{ victimId: 'a' }] });
  assert.equal(player(host, 'a').oddStatus.slice, undefined);
  assert.deepEqual(health(host, 'a'), [100]);
  place(host, 'b', 0, 1);
  player(host, 'b').weaponId = 'pizza_cutter';
  host.game._handleIncomingMelee('b',
    { type: MSG.MELEE_ATTACK, weaponId: 'pizza_cutter', isSkill: true, hits: [{ victimId: 'a' }] });
  assert.equal(player(host, 'a').oddStatus.slice?.source, 'b');
});

test('comp. 17: o Bastão de Mola arremessa o rival, mas não o aliado', async (t) => {
  const host = await match(t);
  place(host, 'c', 0, 0);
  place(host, 'a', 1, 0);
  place(host, 'b', 1, 1);
  const spring = (attackerId) => {
    player(host, attackerId).weaponId = 'spring_staff';
    host.game._handleIncomingMelee(attackerId, {
      type: MSG.MELEE_ATTACK, weaponId: 'spring_staff', isSkill: true, hits: [{ victimId: 'a' }],
      origin: { x: 0, y: 1, z: 0 }, dir: { x: 1, y: 0, z: 0 },
    });
  };
  spring('c');
  assert.equal(sentOf(host, MSG.WEAPON_EFFECT).length, 0);
  spring('b');
  assert.equal(lastSent(host, MSG.WEAPON_EFFECT).playerId, 'a');
});

test('comp. 17: o Bastão de Mola passa pelo aliado da frente e acerta o rival de trás', async (t) => {
  const host = await match(t);
  place(host, 'c', 0, 0);
  place(host, 'a', 1, 0);
  place(host, 'b', 2, 0);
  player(host, 'c').weaponId = 'spring_staff';
  host.game._handleIncomingMelee('c', {
    type: MSG.MELEE_ATTACK, weaponId: 'spring_staff', isSkill: true, hits: [{ victimId: 'a' }, { victimId: 'b' }],
    origin: { x: 0, y: 1, z: 0 }, dir: { x: 1, y: 0, z: 0 },
  });
  assert.deepEqual(sentOf(host, MSG.WEAPON_EFFECT).map((m) => m.msg.playerId), ['b']);
  assert.equal(player(host, 'a').health, 100);
  assert.ok(player(host, 'b').health < 100);
});

test('comp. 17: o tiro de aliado não gasta a defesa da frigideira', async (t) => {
  const host = await match(t);
  player(host, 'c').oddStatus.parry = host.game._gameTimeMs + 800;
  hit(host, 'a', 'c', 40);
  assert.ok(player(host, 'c').oddStatus.parry > host.game._gameTimeMs);
  hit(host, 'b', 'c', 40);
  assert.equal(player(host, 'c').oddStatus.parry, 0);
  assert.deepEqual(health(host, 'c'), [100]);
});

function rocket(weaponId, shooterId, extra = {}) {
  const weapon = WEAPONS[weaponId];
  return {
    id: `r-${shooterId}`, shooterId, weaponId, ownerDeaths: 0, x: 0, y: 0.9, z: 0, dx: 0, dy: 0, dz: 1,
    splashRadius: weapon.splashRadius, damage: weapon.damage, ...extra,
  };
}

// a (atirador), c (aliado) e b (rival) juntos; d fica longe.
async function cluster(t) {
  const host = await match(t);
  place(host, 'a', 1, 0);
  place(host, 'c', -1, 0);
  place(host, 'b', 0, 1);
  return host;
}

test('comp. 17 e 18: foguete fere o rival e o próprio atirador, mas não o aliado', async (t) => {
  const host = await cluster(t);
  host.game._hostDetonateRocket(rocket('bazooka', 'a'), { x: 0, y: 0.9, z: 0 });
  const [a, b, c] = health(host, 'a', 'b', 'c');
  assert.equal(c, 100);
  assert.ok(a < 100, 'dano em si mesmo');
  assert.ok(b < 100, 'dano no rival');
});

test('comp. 19: o contato direto do morteiro no aliado explode e fere o rival perto', async (t) => {
  const host = await cluster(t);
  host.game._hostDetonateRocket(rocket('mortar_pistol', 'a'), { x: -1, y: 0.9, z: 0 }, 'c');
  assert.equal(sentOf(host, MSG.ROCKET_EXPLODE).length, 1);
  assert.equal(player(host, 'c').health, 100);
  assert.ok(player(host, 'b').health < 100);
});

test('comp. 17 e 18: granada e bomba de recursão poupam o aliado e ferem quem atirou', async (t) => {
  const host = await cluster(t);
  host.game._hostDetonateGrenade({ id: 'g1', shooterId: 'a', grenadeType: 'frag' }, { x: 0, y: 0.9, z: 0 });
  assert.equal(player(host, 'c').health, 100);
  assert.ok(player(host, 'a').health < 100);
  assert.ok(player(host, 'b').health < 100);
  host.game._hostDetonateGrenade({ id: 'g2', shooterId: 'a', grenadeType: 'recursion' }, { x: 0, y: 0.9, z: 0 });
  assert.equal(player(host, 'c').health, 100);
});

test('comp. 17: o fogo de um aliado não queima o aliado', async (t) => {
  const host = await cluster(t);
  host.game._addFirePatch({ id: 'f', point: { x: 0, y: 0, z: 0 }, duration: 4, shooterId: 'a' });
  host.game._stepFirePatches(0.3);
  assert.equal(player(host, 'c').health, 100);
  assert.ok(player(host, 'a').health < 100);
  assert.ok(player(host, 'b').health < 100);
});

test('comp. 17: a regra Balas Explosivas não fere o aliado', async (t) => {
  const host = await cluster(t);
  place(host, 'a', 10, 10);
  host.game._chaosEffects = { explosiveShots: true };
  host.game._hostResolveShotDamage('a', WEAPONS.ak47, [{ hitPoint: { x: 0, y: 0.9, z: 0 } }]);
  assert.equal(player(host, 'c').health, 100);
  assert.ok(player(host, 'b').health < 100);
});

test('comp. 18: o Boleto de Sangue ainda devolve dano a quem feriu um rival', async (t) => {
  const host = await match(t);
  host.game._chaosEffects = { bloodDebt: true };
  hit(host, 'a', 'b', 40);
  assert.deepEqual(health(host, 'a', 'b'), [90, 60]);
});

test('comp. 20: o corpo do aliado entra na mira como o de um rival', async (t) => {
  const host = await match(t);
  let targets = null;
  host.game.weapon.performHitscan = (origin, dir, solids, meshes) => { targets = meshes; return []; };
  host.game._performLocalShot();
  const allyMeshes = player(host, 'c').getHitMeshes([]);
  assert.ok(allyMeshes.length > 0);
  assert.ok(allyMeshes.every((mesh) => targets.includes(mesh)));
});

test('comp. 20: o tiro perfurante atravessa o aliado com a mesma redução', async (t) => {
  const host = await match(t);
  const sniper = WEAPONS.sniper;
  host.game._hostResolveShotDamage('a', sniper, [{ piercedPlayers: [
    { playerId: 'c', hitZone: 'body', distance: 5 }, { playerId: 'b', hitZone: 'body', distance: 6 },
  ] }]);
  const reduced = computeWeaponDamage(sniper, false, 6, 'body', 1, 'body');
  assert.deepEqual(health(host, 'c', 'b'), [100, Math.max(0, 100 - reduced)]);
});

test('decisão: cola, vento e sucção com dano 0 agem no aliado', async (t) => {
  const host = await cluster(t);
  const fire = (weaponId) => host.game._hostDetonateRocket(rocket(weaponId, 'a'), { x: 0, y: 0.9, z: 0 });
  fire('glue_launcher');
  fire('wind_launcher');
  fire('gravity_launcher');
  const [glue, wind, pull] = sentOf(host, MSG.ROCKET_EXPLODE).map((m) => m.msg);
  assert.ok(glue.glued.includes('c'));
  assert.ok(wind.impulses.some((i) => i.playerId === 'c'));
  assert.ok(pull.pulled.includes('c'));
});

test('decisão: Pé de Chumbo e Controle de Atalho com dano 0 agem no aliado', async (t) => {
  const host = await cluster(t);
  host.game._hostDetonateRocket(rocket('overdrive_pistol', 'a'), { x: -1, y: 0.9, z: 0 }, 'c');
  assert.equal(lastSent(host, MSG.WEAPON_EFFECT)?.targetId, 'c');
  host.game._hostDetonateRocket(rocket('remote_pistol', 'a'), { x: -1, y: 0.9, z: 0 }, 'c');
  assert.deepEqual(lastSent(host, MSG.ROCKET_EXPLODE).swaps.map((s) => s.playerId), ['a', 'c']);
});

test('decisão: cura e impulso agem no aliado; a Gravitacional puxa sem dar dano', async (t) => {
  const host = await cluster(t);
  const point = { x: 0, y: 0.9, z: 0 };
  player(host, 'c').health = 40;
  host.game._hostDetonateGrenade({ id: 'h', shooterId: 'a', grenadeType: 'heal' }, point);
  assert.equal(player(host, 'c').health, 40 + GRENADES.heal.healAmount);
  host.game._hostDetonateGrenade({ id: 'i', shooterId: 'a', grenadeType: 'impulse' }, point);
  host.game._hostDetonateGrenade({ id: 'v', shooterId: 'a', grenadeType: 'vortex' }, point);
  for (const { msg } of sentOf(host, MSG.GRENADE_EXPLODE).slice(1)) {
    assert.ok(msg.impulses.some((i) => i.playerId === 'c'), msg.grenadeType);
  }
  assert.equal(player(host, 'c').health, 40 + GRENADES.heal.healAmount);
  assert.ok(player(host, 'b').health < 100);
});

test('corrida: o projétil vale o time do atirador na hora do dano', async (t) => {
  const host = await match(t);
  const inFlight = rocket('bazooka', 'c');
  drop(host, 'b');
  drop(host, 'd');
  host.game._hostKillPlayer(player(host, 'c'), null, { cause: 'void' });
  respawn(host, 'c');
  assert.equal(player(host, 'c').teamId, 1);
  place(host, 'c', 27, 27);
  place(host, 'a', 0, 0);
  host.game._hostDetonateRocket(inFlight, { x: 0, y: 0.9, z: 0 }, 'a');
  assert.ok(player(host, 'a').health < 100);
});

test('corrida: projétil de quem saiu não dá dano', async (t) => {
  const host = await match(t);
  const inFlight = rocket('bazooka', 'a');
  drop(host, 'a');
  place(host, 'b', 0, 0);
  host.game._hostDetonateRocket(inFlight, { x: 0, y: 0.9, z: 0 }, 'b');
  assert.equal(player(host, 'b').health, 100);
});

// ---- Convidado ----

async function guestMatch(t) {
  const host = await createHost(t);
  const guest = await connect(t, host, 'b');
  start(host);
  deliver(host, guest);
  return { host, guest };
}

test('comp. 21 e 22: o convidado recebe times, pontos e resultado do host', async (t) => {
  const { host, guest } = await guestMatch(t);
  assert.deepEqual(members(guest), [['a', 0], ['b', 1]]);
  assert.deepEqual([player(guest, 'a').teamId, player(guest, 'b').teamId], [0, 1]);
  place(host, 'a', 0, 0);
  hit(host, 'b', 'a');
  deliver(host, guest);
  assert.deepEqual(points(guest), [0, 1]);
  host.game._hostEndMatch();
  assert.deepEqual(lastSent(host, MSG.MATCH_END).teamResult,
    { winnerTeam: 1, points: [0, 1], lockedCounts: null, decidedBy: 'points' });
  deliver(host, guest);
  assert.equal(guest.game._matchEnded, true);
  assert.deepEqual(points(guest), [0, 1]);
});

// Convidado c no time 0, com 1 ponto do rival; b e d saem sem o convidado saber.
async function unbalancedGuest(t) {
  const host = await createHost(t);
  join(host, 'b');
  const guest = await connect(t, host, 'c');
  join(host, 'd');
  start(host);
  place(host, 'b', 27, -27);
  place(host, 'a', -27, -27);
  hit(host, 'b', 'a');
  deliver(host, guest);
  assert.deepEqual([player(guest, 'c').teamId, points(guest)], [0, [0, 1]]);
  drop(host, 'b');
  drop(host, 'd');
  return { host, guest };
}

const BALANCED = [['a', 0], ['c', 1]];

test('comp. 8 e 21: o convidado aplica os times de LOBBY_TO_VOTE', async (t) => {
  const { host, guest } = await unbalancedGuest(t);
  host.game._hostEndMatch();
  host.game._hostRematchToMapVote();
  guest.game._onEventMessage('a', structuredClone(lastSent(host, MSG.LOBBY_TO_VOTE)));
  assert.deepEqual([members(guest), points(guest)], [BALANCED, [0, 0]]);
});

test('comp. 8 e 22: o convidado aplica os times de MAP_CHANGE', async (t) => {
  const { host, guest } = await unbalancedGuest(t);
  host.game._hostStartMapVote();
  host.game._hostFinishMapVote();
  guest.game._onEventMessage('a', structuredClone(lastSent(host, MSG.MAP_CHANGE)));
  assert.deepEqual([members(guest), points(guest)], [BALANCED, [0, 0]]);
  assert.equal(player(guest, 'c').teamId, 1);
});

test('comp. 22: WELCOME dá o time a quem chega no meio e aos outros', async (t) => {
  const host = await match(t, { ids: ['a', 'b', 'c'] });
  const guest = await connect(t, host, 'd');
  assert.deepEqual(lastSent(host, MSG.WELCOME).teams.members, FOUR);
  deliver(host, guest);
  assert.deepEqual(FOUR.map(([id]) => [id, player(guest, id).teamId]), FOUR);
  assert.deepEqual(members(guest), FOUR);
});

for (const order of [['team_state', 'player_joined'], ['player_joined', 'team_state']]) {
  test(`comp. 22: ${order[0]} antes de ${order[1]} aplica o time ao novo jogador`, async (t) => {
    const { host, guest } = await guestMatch(t);
    join(host, 'c');
    const messages = order.map((type) => lastSent(host, type));
    for (const msg of messages) guest.game._onEventMessage('a', structuredClone(msg));
    assert.equal(player(guest, 'c').teamId, 0);
  });
}

test('comp. 23: TEAM_STATE vale durante a votação de regras', async (t) => {
  const { host, guest } = await guestMatch(t);
  guest.game._ruleVoteOpen = true;
  join(host, 'c');
  guest.game._onEventMessage('a', structuredClone(lastSent(host, 'team_state')));
  assert.equal(members(guest).length, 3);
});

test('comp. 23: fora da partida, o convidado ignora TEAM_STATE', async (t) => {
  const host = await createHost(t);
  const guest = await connect(t, host, 'b');
  deliver(host, guest);
  const before = structuredClone(guest.game.teamState);
  assert.deepEqual(before.members, [['a', 0], ['b', 1]]);
  guest.game._onEventMessage('a', { type: 'team_state', state: { ...before, members: [['b', 0]] } });
  assert.deepEqual(guest.game.teamState, before);
});

test('comp. 24: sair da sala apaga o time, e o Mapa de Teste não tem times', async (t) => {
  const { guest } = await guestMatch(t);
  guest.game._leaveMatch();
  assert.equal(guest.game.teamState, null);
  guest.game._startTestRange({ name: 'x' });
  assert.equal(guest.game.teamState, null);
  assert.equal(guest.game.localPlayer.teamId, null);
});

// ---- Nunca ----

test('Nunca: o host ignora TEAM_STATE, ROOM_FULL e campo de time no HELLO', async (t) => {
  const host = await match(t, { ids: ['a', 'b', 'c'] });
  join(host, 'd', { teamId: 0, team: 0, teams: { size: 4, colorId: 'red' } });
  assert.deepEqual(members(host), FOUR);
  const before = structuredClone(host.game.teamState);
  host.game._onEventMessage('b', {
    type: 'team_state', state: { ...before, members: [['b', 0]], points: [99, 0], lockedCounts: [0, 4] },
  });
  host.game._onEventMessage('b', { type: 'room_full' });
  assert.deepEqual(host.game.teamState, before);
  assert.equal(player(host, 'b').teamId, 1);
  assert.equal(host.game.inMatch, true);
});

for (const objective of ['gungame', 'leader_hunt']) {
  test(`Nunca: ${objective} não tem times`, async (t) => {
    const host = await match(t, { objective });
    assert.equal(host.game.teamState, null);
    assert.equal(player(host, 'a').teamId, null);
    assert.equal(lastSent(host, 'team_state'), undefined);
  });
}

test('comp. 24 e Nunca: sala sem times não limita, não protege e não publica times', async (t) => {
  const host = await match(t, { teams: null, ids: ['a', 'b', 'c', 'd', 'e'] });
  assert.equal(host.game.teamState, null);
  assert.deepEqual([...host.game.players.values()].map((p) => p.teamId), [null, null, null, null, null]);
  hit(host, 'a', 'c', 30);
  assert.equal(player(host, 'c').health, 70);
  host.game._hostEndMatch();
  assert.equal(lastSent(host, MSG.MATCH_END).teamResult, null);
  assert.equal(sentOf(host, 'team_state').length, 0);
  assert.equal(sentOf(host, 'room_full').length, 0);
});
