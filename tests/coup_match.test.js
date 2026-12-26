// Task 15: o Golpe de Estado ligado ao jogo e à rede (dublês no modelo de team_match.test.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MATCH, PLAYER, WEAPONS } from '../src/config.js';
import { Game } from '../src/game.js';
import { MATCH_OBJECTIVES, normalizeMatchObjective } from '../src/match_objectives.js';
import { MSG } from '../src/network/protocol.js';
import { StateInterpolator, SyncScheduler } from '../src/network/sync.js';
import { RuleVoteRound } from '../src/rule_vote.js';
import { normalizeTeamSettings, TeamMatch } from '../src/teams.js';
import { Weapon } from '../src/weapon.js';
import { mountMenu } from './fake_menu_dom.js';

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

// Pontos que pickCoupPlaces não escolheria: provam que as Seções vêm do mapa.
const MAP_SITES = [{ x: -18, y: 0, z: 6 }, { x: 18, y: 0, z: -6 }];

function openMap(id, objective) {
  return {
    id, name: id, size: 60, wallHeight: 7, wallThickness: 1, obstacles: [], ramps: [], trees: [], groundHoles: [],
    spawns: CORNERS.slice(0, 4).map(([x, z]) => ({ x, y: 0, z, yaw: 0 })),
    coupSites: structuredClone(MAP_SITES),
    ...(objective === 'ctf' ? { flagTower: { x: 0, y: 4.7, z: 0 } } : {}),
  };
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
    world: stub({
      group: new THREE.Group(),
      hunter: null, company: null, hurricane: null, playerShadows: stub(), rockets: new Map(), grenades: new Map(),
      getRandomSpawnPoint: () => ({ x: -27, y: 0, z: -27, yaw: 0 }),
      getColliders: () => [], getRamps: () => [], getSolidMeshes: () => [], getRocketHitMeshes: () => [],
      getGroundBelow: (p) => ({ x: p.x, y: 0, z: p.z }),
      findGroundBelow: (p) => ({ x: p.x, y: 0, z: p.z }),
    }),
    _loadMap(mapId) { this.mapData = openMap(mapId, this._matchObjective); },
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

const player = (peer, id) => peer.game.players.get(id);

function place(peer, id, x, z) {
  Object.assign(player(peer, id), { x, y: 0, z, vx: 0, vy: 0, vz: 0, grounded: true, spawnProtectionTimer: 0 });
}

function step(peer, ms = 15.625) {
  peer.game._gameTimeMs += ms - 15.625;
  peer.game._fixedUpdate(1 / 64);
}

const sentOf = (peer, type) => peer.outbox.filter((m) => m.msg.type === type);
const lastSent = (peer, type) => sentOf(peer, type).at(-1)?.msg;
const health = (host, ...ids) => ids.map((id) => player(host, id).health);
const alive = (peer, ...ids) => ids.map((id) => player(peer, id).alive);
const points = (peer) => [...peer.game.teamState.points];
const teamsOf = (peer, ...ids) => ids.map((id) => player(peer, id).teamId);
const spot = (p) => p && [Math.round(p.x), Math.round(p.z)];
const hit = (host, attackerId, victimId, damage = 500) =>
  host.game._hostProcessHit(attackerId, victimId, damage, false, false, 'ak47');
const kill = (host, ...ids) => ids.forEach((id) => host.game._hostKillPlayer(player(host, id), null, { cause: 'test' }));
const receive = (host, from, msg) => host.game._onEventMessage(from, msg);
const use = (host, from, holding = true) => receive(host, from, { type: MSG.COUP_USE, holding });

// O estado que o host mandou por último para um jogador.
const stateOf = (msg) => msg && (msg.state ?? msg);
const coup = (host, to = 'c') => stateOf(sentOf(host, MSG.COUP_STATE).filter((m) => m.to === to).at(-1)?.msg);
const welcomeCoup = (msg) => Object.values(msg).find((v) => v && typeof v === 'object' && 'attackTeam' in v);

function clock(peer) {
  let frame = null;
  globalThis.requestAnimationFrame = (callback) => { frame = callback; };
  peer.game._lastTime = 0;
  peer.game._startLoop();
  let now = 0;
  return (seconds) => {
    now += seconds * 1000;
    frame(now);
  };
}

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

// Sorteio no fim da lista: o portador é o último Sabotador ('c' com quatro jogadores).
const lastPick = (t) => t.mock.method(Math, 'random', () => 0.999);

async function coupRoom(t, { ids = ['a', 'b', 'c', 'd'], ...options } = {}) {
  const host = await createHost(t, { objective: 'coup', ...options });
  for (const id of ids.slice(1)) join(host, id);
  return host;
}

async function coupMatch(t, options) {
  const host = await coupRoom(t, options);
  lastPick(t);
  start(host);
  host.outbox.length = 0;
  step(host);
  return host;
}

const toLive = (host) => step(host, 10_000);

async function liveMatch(t, options) {
  const host = await coupMatch(t, options);
  toLive(host);
  return host;
}

function nextRound(host) {
  step(host, 5_000);
  step(host);
}

// Põe o portador 'c' na Seção A e começa a segurar a tecla.
function beginPlant(host) {
  const [site] = coup(host).sites;
  place(host, 'c', site.x, site.z);
  use(host, 'c');
  step(host);
  return site;
}

async function armedMatch(t, options) {
  const host = await liveMatch(t, options);
  const site = beginPlant(host);
  step(host, 3_100);
  use(host, 'c', false);
  return { host, site };
}

function pressUseKey(peer, keys = ['KeyE'], move = {}) {
  const idle = { moveX: 0, moveZ: 0, jump: false, sprint: false, crouch: false, fire: false };
  peer.game.input = stub({ isLocked: true, keys: new Set(keys), getMoveInput: () => ({ ...idle, ...move }) });
}

// ---- Configuração ----

test('decisão: coup é o objetivo Golpe de Estado, nos três tipos de sala', () => {
  assert.deepEqual(MATCH_OBJECTIVES.coup, { label: 'Golpe de Estado', scoreLabel: '' });
  assert.deepEqual(['democracy', 'chaos', 'normal'].map((mode) => normalizeMatchObjective(mode, 'coup')),
    ['coup', 'coup', 'coup']);
});

test('decisão: sem tamanho ou com tamanho inválido, o time vale 2', () => {
  for (const raw of [null, undefined, {}, { size: 0 }, { size: 1 }, { size: 5 }]) {
    assert.equal(normalizeTeamSettings('coup', raw)?.size, 2, JSON.stringify(raw));
  }
  assert.deepEqual([2, 3, 4].map((size) => normalizeTeamSettings('coup', { size }).size), [2, 3, 4]);
  assert.equal(normalizeTeamSettings('deathmatch', null), null);
});

test('comp. 23: o menu obriga os times com Golpe de Estado, sem mudar a escolha salva', (t) => {
  const menu = mountMenu(t);
  const solo = () => menu.$('input[name="team-size"][value="0"]').disabled;
  menu.room('normal');
  menu.objective('coup').click();
  assert.equal(solo(), true);
  assert.match(menu.summary('teams'), /^2 x 2/);
  assert.equal(menu.ui.getTeamSettings().size, 2);
  menu.objective('deathmatch').click();
  assert.equal(Boolean(solo()), false);
  assert.equal(menu.summary('teams'), 'Individual');
});

test('comp. 15: o ponto da rodada vale 1, também para um time sem membros', () => {
  const match = new TeamMatch({ size: 2, colorId: 'blue' });
  match.addTeamPoint(1);
  assert.deepEqual([...match.points], [0, 1]);
});

test('decisão: a sala sem escolha de tamanho cria times de 2', async (t) => {
  const host = await coupMatch(t, { teams: null });
  assert.equal(host.game.teamState.size, 2);
});

// ---- Começo da rodada ----

test('comp. 1 e 2: o primeiro passo abre a rodada e renasce todos, também os vivos', async (t) => {
  const host = await coupMatch(t);
  assert.deepEqual(sentOf(host, MSG.RESPAWN).map((m) => m.msg.playerId).sort(), ['a', 'b', 'c', 'd']);
  const state = coup(host);
  assert.deepEqual([state.phase, state.round, state.attackTeam, state.carrierId], ['prep', 1, 0, 'c']);
  assert.ok(state.remainingMs > 9_900 && state.remainingMs <= 10_000, `${state.remainingMs}`);
  assert.deepEqual(alive(host, 'a', 'b', 'c', 'd'), [true, true, true, true]);
  assert.deepEqual(health(host, 'a', 'b', 'c', 'd'), [100, 100, 100, 100]);
});

test('comp. 19: cada time nasce no seu extremo, com 1,2 m entre aliados', async (t) => {
  const host = await coupMatch(t);
  const far = (id, x, z) => Math.hypot(player(host, id).x - x, player(host, id).z - z);
  for (const id of ['a', 'c']) assert.ok(far(id, -27, -27) <= 6.01, id);
  for (const id of ['b', 'd']) assert.ok(far(id, 27, 27) <= 6.01, id);
  assert.ok(far('a', player(host, 'c').x, player(host, 'c').z) >= 1.19);
  assert.ok(far('b', player(host, 'd').x, player(host, 'd').z) >= 1.19);
});

test('comp. 2: em prep não há andar, pular, atirar nem granada; em live há', async (t) => {
  const host = await coupMatch(t);
  pressUseKey(host, ['KeyW', 'Space'], { moveZ: 1, jump: true, fire: true });
  const where = () => { const a = player(host, 'a'); return [a.x, a.y, a.z].map((v) => v.toFixed(2)).join(' '); };
  const before = where();
  const ammo = host.game.weapon.ammo;
  for (let i = 0; i < 20; i++) step(host);
  host.game._throwGrenade('frag');
  assert.equal(where(), before);
  assert.equal(host.game.weapon.ammo, ammo);
  assert.equal(sentOf(host, MSG.GRENADE_THROW).length, 0);
  toLive(host);
  for (let i = 0; i < 20; i++) step(host);
  host.game._throwGrenade('frag');
  assert.notEqual(where(), before);
  assert.ok(host.game.weapon.ammo < ammo);
  assert.equal(sentOf(host, MSG.GRENADE_THROW).length, 1);
});

const ORIGIN = { x: 0, y: 1, z: 0 };
for (const [type, weaponId, extra] of [
  [MSG.SHOT, 'ak47', { pellets: [] }],
  [MSG.GRENADE_THROW, 'ak47', { id: 'g1', grenadeType: 'frag', velocity: ORIGIN }],
  [MSG.ROCKET_SPAWN, 'bazooka', { id: 'r1', direction: { x: 0, y: 0, z: 1 } }],
  [MSG.MELEE_ATTACK, 'knife', { hits: [] }],
]) {
  test(`rede: o host recusa ${type} em prep e em over, e aceita em live`, async (t) => {
    const host = await coupMatch(t);
    const send = () => {
      Object.assign(player(host, 'b'), { weaponId });
      host.outbox.length = 0;
      receive(host, 'b', { type, weaponId, origin: ORIGIN, ...extra });
      return sentOf(host, type).length;
    };
    assert.equal(send(), 0, 'prep');
    toLive(host);
    assert.equal(send(), 1, 'live');
    kill(host, 'c', 'a');
    step(host);
    assert.equal(coup(host).phase, 'over');
    step(host, 1_000);
    assert.equal(send(), 0, 'over');
  });
}

test('rede: o host recusa o efeito de arma em prep', async (t) => {
  const host = await coupMatch(t);
  player(host, 'b').weaponId = 'cloak_device';
  receive(host, 'b', { type: MSG.WEAPON_EFFECT, kind: 'cloak' });
  assert.equal(sentOf(host, MSG.WEAPON_EFFECT).length, 0);
  toLive(host);
  player(host, 'b').weaponId = 'cloak_device';
  receive(host, 'b', { type: MSG.WEAPON_EFFECT, kind: 'cloak' });
  assert.equal(sentOf(host, MSG.WEAPON_EFFECT).length, 1);
});

test('rede: não há dano nem morte em prep e em over', async (t) => {
  const host = await coupMatch(t);
  player(host, 'b').spawnProtectionTimer = 0;
  hit(host, 'a', 'b');
  host.game._hostCheckVoidFall(player(host, 'd'), -100);
  assert.deepEqual([health(host, 'b'), alive(host, 'b', 'd')], [[100], [true, true]]);
  toLive(host);
  assert.equal(player(host, 'b').spawnProtectionTimer, 0, 'a proteção acaba no começo de live');
  hit(host, 'a', 'b', 30);
  assert.deepEqual(health(host, 'b'), [70]);
  kill(host, 'c', 'a');
  step(host);
  hit(host, 'b', 'd', 30);
  assert.deepEqual(health(host, 'd'), [100]);
});

test('corridas e rede: a rodada nova remove fogo, fumaça e explosões agendadas e zera esperas', async (t) => {
  const host = await liveMatch(t);
  host.game._addFirePatch({ id: 'f', point: { x: 0, y: 0, z: 0 }, duration: 60, shooterId: 'a' });
  host.game._addSmokeCloud({ id: 's', point: { x: 0, y: 0, z: 0 }, duration: 60 });
  host.game._pendingExplosions.push({ id: 'x', delay: 60, center: { x: 0, y: 0, z: 0 }, stage: 1, shooterId: 'a' });
  host.game._grenadeCooldowns.frag = 30;
  kill(host, 'b', 'd');
  step(host);
  nextRound(host);
  assert.deepEqual([host.game._firePatches.size, host.game._smokeClouds.size, host.game._pendingExplosions.length,
    host.game._grenadeCooldowns.frag], [0, 0, 0, 0]);
});

// ---- Armas ----

const pickPrimary = (host, weaponId) => receive(host, 'b',
  { type: MSG.WEAPON_CHANGE, weaponId, loadout: { primary: weaponId }, requestId: 1 });

test('comp. 5: o arsenal muda em prep sem espera, e não muda em live nem para um morto', async (t) => {
  const host = await coupMatch(t);
  pickPrimary(host, 'm4a1');
  pickPrimary(host, 'sniper');
  assert.equal(player(host, 'b').loadout.primary, 'sniper');
  toLive(host);
  pickPrimary(host, 'smg');
  assert.equal(player(host, 'b').loadout.primary, 'sniper');
  kill(host, 'b');
  pickPrimary(host, 'smg');
  assert.equal(player(host, 'b').loadout.primary, 'sniper');
});

test('comp. 5: trocar entre as armas equipadas vale em live', async (t) => {
  const host = await liveMatch(t);
  const { secondary } = player(host, 'b').loadout;
  receive(host, 'b', { type: MSG.WEAPON_CHANGE, weaponId: secondary, requestId: 2 });
  assert.equal(player(host, 'b').weaponId, secondary);
});

test('comp. 5: as utilitárias só mudam em prep', async (t) => {
  const host = await coupMatch(t);
  const choose = (utilities) => {
    Object.assign(host.game, { _arsenalOpen: true, _arsenalDraft: { ...host.game.loadout },
      _arsenalUtilitiesDraft: utilities });
    host.game._confirmArsenalDraft();
    return [...host.game.equippedUtilities];
  };
  assert.deepEqual(choose(['smoke', 'molotov']), ['smoke', 'molotov']);
  toLive(host);
  assert.deepEqual(choose(['frag', 'flash']), ['smoke', 'molotov']);
});

// ---- Morte e entrada ----

test('comp. 3: quem morre não renasce até a próxima rodada', async (t) => {
  const host = await liveMatch(t);
  kill(host, 'b');
  assert.equal(lastSent(host, MSG.DEATH).respawnTime, 0);
  step(host, 20_000);
  step(host);
  assert.deepEqual(alive(host, 'b'), [false]);
  kill(host, 'd');
  step(host);
  nextRound(host);
  assert.deepEqual(alive(host, 'b', 'd'), [true, true]);
});

test('Nunca: o morto não entra na mira', async (t) => {
  const host = await liveMatch(t);
  const meshes = player(host, 'b').getHitMeshes([]);
  kill(host, 'b');
  let targets = null;
  host.game.weapon.performHitscan = (origin, dir, solids, found) => { targets = found; return []; };
  host.game._performLocalShot();
  assert.equal(meshes.some((mesh) => targets.includes(mesh)), false);
});

test('comp. 4: quem entra em live entra morto em todas as máquinas e joga a próxima', async (t) => {
  const host = await liveMatch(t, { size: 3 });
  const guest = await connect(t, host, 'e');
  assert.equal(lastSent(host, MSG.PLAYER_JOINED).player.alive, false);
  assert.equal(lastSent(host, MSG.WELCOME).players.find((p) => p.id === 'e').alive, false);
  deliver(host, guest);
  assert.deepEqual([...alive(host, 'e'), ...alive(guest, 'e', 'a')], [false, false, true]);
  join(host, 'f');
  kill(host, 'b', 'd');
  step(host);
  assert.equal(coup(host).phase, 'over', 'quem espera não é participante');
  nextRound(host);
  assert.deepEqual(alive(host, 'e', 'f'), [true, true]);
});

test('comp. 4: quem entra em prep entra na hora', async (t) => {
  const host = await coupMatch(t, { size: 3 });
  join(host, 'e');
  assert.deepEqual(alive(host, 'e'), [true]);
  assert.equal(lastSent(host, MSG.PLAYER_JOINED).player.alive, true);
});

test('câmera: segue o aliado vivo de menor índice, passa ao próximo e olha o Interferidor', async (t) => {
  const host = await liveMatch(t, { size: 3, ids: ['a', 'b', 'c', 'd', 'e'] });
  delete host.game._syncCamera;
  const spots = { a: [0, 0], c: [20, -20], e: [-20, 20] };
  for (const [id, [x, z]] of Object.entries(spots)) place(host, id, x, z);
  const tick = clock(host);
  const near = (x, z) => Math.hypot(host.game.camera.position.x - x, host.game.camera.position.z - z) < 8;
  kill(host, 'a');
  tick(0.05);
  assert.equal(near(...spots.c), true, 'primeiro aliado');
  kill(host, 'c');
  tick(0.05);
  assert.equal(near(...spots.e), true, 'próximo aliado');
  kill(host, 'e');
  tick(0.05);
  assert.equal(near(...spots.a), true, 'sem aliado vivo, fica no lugar da morte');
});

test('câmera: sem aliado vivo, mostra o Interferidor instalado', async (t) => {
  const { host, site } = await armedMatch(t);
  delete host.game._syncCamera;
  const dead = [-site.x || 25, -site.z || 25];
  place(host, 'a', ...dead);
  place(host, 'c', ...dead);
  const tick = clock(host);
  kill(host, 'a', 'c');
  tick(0.05);
  const { x, z } = host.game.camera.position;
  assert.ok(Math.hypot(x - site.x, z - site.z) < 8, `${x.toFixed(1)} ${z.toFixed(1)}`);
});

// ---- Instalar, desligar e rede ----

test('rede: o Mesário recebe o portador nulo, também no WELCOME', async (t) => {
  const host = await liveMatch(t, { size: 3 });
  assert.deepEqual([coup(host, 'c').carrierId, coup(host, 'b').carrierId, coup(host, 'd').carrierId], ['c', null, null]);
  join(host, 'e');
  join(host, 'f');
  const welcomes = sentOf(host, MSG.WELCOME).filter((m) => ['e', 'f'].includes(m.to));
  assert.deepEqual(welcomes.map((m) => welcomeCoup(m.msg).carrierId), ['c', null]);
  assert.equal(welcomeCoup(welcomes[1].msg).phase, 'live');
});

// Todos os valores do estado, em qualquer nível.
const valuesIn = (value) => (value && typeof value === 'object' ? Object.values(value).flatMap(valuesIn) : [value]);

test('comp. 20 e rede: durante a instalação, o COUP_STATE e o WELCOME do Mesário não têm o id do portador', async (t) => {
  const host = await liveMatch(t, { size: 3 });
  beginPlant(host);
  step(host, 1_000);
  join(host, 'e');
  join(host, 'f');
  const [saboteur, clerk] = ['e', 'f'].map((id) => welcomeCoup(sentOf(host, MSG.WELCOME).find((m) => m.to === id).msg));
  for (const to of ['b', 'd']) {
    const states = sentOf(host, MSG.COUP_STATE).filter((m) => m.to === to).map((m) => stateOf(m.msg));
    assert.ok(states.length > 0, to);
    assert.equal(states.flatMap(valuesIn).includes('c'), false, `COUP_STATE de ${to}`);
  }
  assert.equal(valuesIn(clerk).includes('c'), false, 'WELCOME do Mesário');
  assert.deepEqual([saboteur.action?.kind, saboteur.action?.playerId], ['plant', 'c']);
  assert.deepEqual([coup(host, 'c').action?.kind, coup(host, 'c').action?.playerId], ['plant', 'c']);
});

test('comp. 21 e rede: a ação de desligar chega aos dois lados', async (t) => {
  const { host, site } = await armedMatch(t);
  place(host, 'b', site.x, site.z);
  use(host, 'b');
  step(host);
  step(host, 1_000);
  for (const to of ['b', 'c', 'd']) {
    const { action } = coup(host, to);
    assert.deepEqual([action?.kind, action?.playerId], ['disarm', 'b'], to);
  }
});

test('rede: o estado segue uma vez por segundo, não a cada passo', async (t) => {
  const host = await liveMatch(t);
  host.outbox.length = 0;
  for (let i = 0; i < 64; i++) step(host);
  const calm = sentOf(host, MSG.COUP_STATE).filter((m) => m.to === 'b').length;
  assert.ok(calm >= 1 && calm <= 2, `${calm}`);
});

test('comp. 7 e 8: o convidado portador segura a tecla por 3 s e instala', async (t) => {
  const host = await liveMatch(t);
  const site = beginPlant(host);
  step(host, 2_800);
  assert.equal(coup(host).phase, 'live');
  step(host, 300);
  assert.equal(coup(host).phase, 'armed');
  assert.deepEqual([spot(coup(host, 'b').armedAt), spot(coup(host, 'd').armedAt)], [spot(site), spot(site)]);
});

test('comp. 7: o host instala com KeyE, com o mouse preso ao jogo', async (t) => {
  const host = await coupRoom(t);
  t.mock.method(Math, 'random', () => 0);
  start(host);
  step(host);
  toLive(host);
  assert.equal(coup(host).carrierId, 'a');
  const [site] = coup(host).sites;
  place(host, 'a', site.x, site.z);
  pressUseKey(host);
  host.game.input.isLocked = false;
  step(host);
  step(host, 4_000);
  assert.equal(coup(host).phase, 'live', 'sem o mouse preso');
  pressUseKey(host);
  step(host);
  step(host, 3_100);
  assert.equal(coup(host).phase, 'armed');
});

for (const [name, spoil] of [
  ['de longe', (host, site) => place(host, 'c', site.x + 10, site.z)],
  ['andando', (host) => { player(host, 'c').vx = 2; }],
  ['soltando', (host) => use(host, 'c', false)],
  ['atirando', (host) => receive(host, 'c', { type: MSG.SHOT, weaponId: 'ak47', origin: ORIGIN, pellets: [] })],
  ['lançando granada', (host) => receive(host, 'c',
    { type: MSG.GRENADE_THROW, id: 'g', grenadeType: 'frag', origin: ORIGIN, velocity: ORIGIN })],
  ['golpeando', (host) => {
    player(host, 'c').weaponId = 'knife';
    receive(host, 'c', { type: MSG.MELEE_ATTACK, weaponId: 'knife', hits: [] });
  }],
]) {
  test(`comp. 7: o host zera o progresso do convidado ${name}`, async (t) => {
    const host = await liveMatch(t);
    const site = beginPlant(host);
    step(host, 2_000);
    spoil(host, site);
    step(host);
    step(host, 1_100);
    assert.equal(coup(host).phase, 'live');
  });
}

test('rede: a tecla segurada em prep é zerada na troca de fase', async (t) => {
  const host = await coupMatch(t);
  const [site] = coup(host).sites;
  place(host, 'c', site.x, site.z);
  use(host, 'c');
  toLive(host);
  place(host, 'c', site.x, site.z);
  step(host);
  step(host, 3_100);
  assert.equal(coup(host).phase, 'live');
});

test('Nunca: o COUP_USE de um Mesário não instala', async (t) => {
  const host = await liveMatch(t);
  const [site] = coup(host).sites;
  place(host, 'b', site.x, site.z);
  use(host, 'b');
  step(host);
  step(host, 4_000);
  assert.equal(coup(host).phase, 'live');
});

test('Nunca: o host ignora COUP_STATE e RESPAWN de um convidado', async (t) => {
  const host = await liveMatch(t);
  kill(host, 'b');
  receive(host, 'b', { type: MSG.COUP_STATE, mapId: host.game.mapData.id,
    state: { ...coup(host), phase: 'prep', attackTeam: 1, remainingMs: 10_000 } });
  // Antes do próximo passo: um estado aceito poria o host em prep e prenderia a utilitária.
  host.game._throwGrenade('frag');
  assert.equal(sentOf(host, MSG.GRENADE_THROW).length, 1, 'o host continua em live');
  receive(host, 'b', { type: MSG.RESPAWN, playerId: 'b', spawn: { x: 0, y: 0, z: 0, yaw: 0 } });
  step(host, 1_000);
  assert.deepEqual([coup(host).phase, coup(host).attackTeam, ...alive(host, 'b'), points(host)],
    ['live', 0, false, [0, 0]]);
});

test('comp. 9 e 15: o Mesário desliga em 6 s e o time dele ganha 1 ponto', async (t) => {
  const { host, site } = await armedMatch(t);
  place(host, 'b', site.x, site.z);
  use(host, 'b');
  step(host);
  step(host, 5_800);
  assert.equal(coup(host).phase, 'armed');
  step(host, 300);
  assert.deepEqual([coup(host).phase, coup(host).lastResult], ['over', { team: 1, reason: 'disarmed' }]);
  step(host, 1_000);
  assert.deepEqual(points(host), [0, 1]);
});

test('comp. 10: no fim dos 40 s o Interferidor não dá dano', async (t) => {
  const { host, site } = await armedMatch(t);
  for (const id of ['a', 'b', 'c', 'd']) place(host, id, site.x, site.z);
  step(host, 40_000);
  assert.deepEqual(coup(host).lastResult, { team: 0, reason: 'triggered' });
  assert.deepEqual(health(host, 'a', 'b', 'c', 'd'), [100, 100, 100, 100]);
  assert.deepEqual(points(host), [1, 0]);
});

test('comp. 15: eliminar não dá ponto; a rodada vencida dá 1', async (t) => {
  const host = await liveMatch(t);
  hit(host, 'a', 'b');
  step(host);
  assert.deepEqual(points(host), [0, 0]);
  hit(host, 'a', 'd');
  step(host);
  step(host, 1_000);
  assert.deepEqual(points(host), [1, 0]);
});

// ---- Saída e queda ----

test('corrida: a saída do último vivo de um lado conta como eliminação', async (t) => {
  const host = await liveMatch(t);
  drop(host, 'b');
  drop(host, 'd');
  step(host);
  assert.deepEqual([coup(host).phase, coup(host).lastResult.reason, points(host)], ['over', 'eliminated', [1, 0]]);
});

for (const [name, lose] of [['morre', (host) => kill(host, 'c')], ['sai', (host) => drop(host, 'c')]]) {
  test(`comp. 6: o portador ${name}, o Interferidor cai e um Sabotador o pega`, async (t) => {
    const host = await liveMatch(t, { size: 3, ids: ['a', 'b', 'c', 'd', 'e'] });
    const carrier = coup(host).carrierId;
    const other = carrier === 'c' ? 'e' : 'c';
    place(host, carrier, 5, 5);
    place(host, other, -15, -15);
    if (name === 'morre') kill(host, carrier);
    else drop(host, carrier);
    step(host);
    assert.deepEqual([spot(coup(host, other).dropped), coup(host, 'b').dropped], [[5, 5], null]);
    place(host, other, 5, 6);
    step(host);
    assert.equal(coup(host, other).carrierId, other);
  });
}

test('queda: o portador no vazio devolve o Interferidor ao nascimento dos Sabotadores', async (t) => {
  const host = await liveMatch(t);
  place(host, 'a', 0, 0);
  player(host, 'c').y = -30;
  host.game._hostKillPlayer(player(host, 'c'), null, { cause: 'void' });
  step(host);
  assert.deepEqual(spot(coup(host).dropped), [-27, -27]);
});

// ---- Relógio, votações e partida ----

test('relógio: a duração da partida não desconta nem trava a contagem', async (t) => {
  const host = await coupMatch(t, { matchMinutes: 1 });
  const tick = clock(host);
  const before = host.game._gameTimeMs;
  for (let i = 0; i < 5; i++) tick(0.05);
  assert.ok(host.game._gameTimeMs > before, 'o laço de quadros continua a simular');
  assert.deepEqual([host.game._matchRemainingSec, host.game.teamState.lockedCounts, host.game._matchEnded],
    [60, null, false]);
});

for (const mode of ['democracy', 'chaos']) {
  test(`votações: sala ${mode} em coup não vota regra, e quem entra recebe ruleVote null`, async (t) => {
    const host = await coupMatch(t, { mode, size: 3 });
    const tick = clock(host);
    const before = host.game._gameTimeMs;
    for (let i = 0; i < 5; i++) tick(0.05);
    assert.ok(host.game._gameTimeMs > before, 'o laço de quadros continua a simular');
    host.game._requestRuleVote();
    receive(host, 'b', { type: MSG.RULE_VOTE_REQUEST });
    join(host, 'e');
    assert.equal(host.game._ruleVoteOpen, false);
    assert.equal(sentOf(host, MSG.RULE_VOTE_STATE).length, 0);
    assert.equal(lastSent(host, MSG.WELCOME).ruleVote, null);
  });
}

test('comp. 16: o equilíbrio só acontece no começo da rodada', async (t) => {
  const host = await liveMatch(t);
  drop(host, 'b');
  drop(host, 'd');
  step(host);
  assert.deepEqual(teamsOf(host, 'a', 'c'), [0, 0]);
  step(host, 1_000);
  assert.deepEqual(teamsOf(host, 'a', 'c'), [0, 0]);
  nextRound(host);
  assert.deepEqual(teamsOf(host, 'a', 'c'), [0, 1]);
});

function winRounds(host, losers, count) {
  for (let i = 0; i < count; i++) {
    toLive(host);
    kill(host, ...losers);
    step(host);
    nextRound(host);
  }
}

test('comp. 14, 15 e 17: 7 rodadas vencem a partida no fim do over, e Jogar Novamente zera', async (t) => {
  const host = await coupMatch(t);
  winRounds(host, ['b', 'd'], 6);
  assert.deepEqual([coup(host, 'b').round, coup(host, 'b').attackTeam, points(host)], [7, 1, [6, 0]]);
  toLive(host);
  kill(host, 'b', 'd');
  step(host);
  step(host, 4_000);
  assert.equal(sentOf(host, MSG.MATCH_END).length, 0);
  step(host, 1_100);
  const { winnerTeam, points: final, decidedBy } = lastSent(host, MSG.MATCH_END).teamResult;
  assert.deepEqual([winnerTeam, final, decidedBy], [0, [7, 0], 'points']);
  step(host, 20_000);
  assert.equal(sentOf(host, MSG.MATCH_END).length, 1);

  host.game._hostRematchToMapVote();
  host.game._hostFinishMapVote();
  host.outbox.length = 0;
  step(host);
  assert.deepEqual([coup(host).round, coup(host).attackTeam, points(host)], [1, 0, [0, 0]]);
});

test('relógio: 6 a 6 é empate, também com times de tamanhos diferentes', async (t) => {
  const host = await coupMatch(t, { ids: ['a', 'b', 'c'] });
  winRounds(host, ['b'], 6);
  winRounds(host, ['a', 'c'], 6);
  const { winnerTeam, points: final, decidedBy } = lastSent(host, MSG.MATCH_END).teamResult;
  assert.deepEqual([winnerTeam, final, decidedBy], [null, [6, 6], 'draw']);
});

test('votações: a troca de mapa zera rodadas, lados, placar e Interferidor', async (t) => {
  const host = await coupMatch(t);
  winRounds(host, ['b', 'd'], 7 - 1);
  host.game._hostStartMapVote();
  host.game._hostFinishMapVote();
  host.outbox.length = 0;
  step(host);
  const state = coup(host);
  assert.deepEqual([state.phase, state.round, state.attackTeam, state.armedAt, state.dropped, points(host)],
    ['prep', 1, 0, null, null, [0, 0]]);
  assert.equal(sentOf(host, MSG.RESPAWN).length, 4);
});

// ---- Convidado ----

async function guestMatch(t) {
  const host = await coupRoom(t, { ids: ['a', 'b'] });
  const guest = await connect(t, host, 'c');
  join(host, 'd');
  lastPick(t);
  start(host);
  step(host);
  deliver(host, guest);
  return { host, guest };
}

test('comp. 2 e rede: o convidado não anda em prep e anda em live', async (t) => {
  const { host, guest } = await guestMatch(t);
  pressUseKey(guest, ['KeyW'], { moveZ: 1 });
  const where = () => `${player(guest, 'c').x.toFixed(2)} ${player(guest, 'c').z.toFixed(2)}`;
  const before = where();
  for (let i = 0; i < 20; i++) step(guest);
  assert.equal(where(), before);
  toLive(host);
  deliver(host, guest);
  for (let i = 0; i < 20; i++) step(guest);
  assert.notEqual(where(), before);
});

test('rede: o convidado manda só { holding } ao segurar e ao soltar KeyE', async (t) => {
  const { host, guest } = await guestMatch(t);
  toLive(host);
  const [site] = coup(host).sites;
  place(guest, 'c', site.x, site.z);
  deliver(host, guest);
  guest.outbox.length = 0;
  pressUseKey(guest);
  step(guest);
  assert.deepEqual(lastSent(guest, MSG.COUP_USE), { type: MSG.COUP_USE, holding: true });
  pressUseKey(guest, []);
  step(guest);
  assert.deepEqual(lastSent(guest, MSG.COUP_USE), { type: MSG.COUP_USE, holding: false });
});

// ---- Lançador, fogo e utilitária em espera ----

test('Nunca: o morto com o grenade_launcher não cria granada', async (t) => {
  const host = await liveMatch(t);
  let created = 0;
  host.game.world.spawnGrenade = () => { created += 1; };
  const launch = () => {
    player(host, 'b').weaponId = 'grenade_launcher';
    host.outbox.length = 0;
    receive(host, 'b', { type: MSG.GRENADE_THROW, id: `mgl-${created}`, grenadeType: 'mgl',
      weaponId: 'grenade_launcher', origin: ORIGIN, velocity: ORIGIN });
    return [created, sentOf(host, MSG.GRENADE_THROW).length];
  };
  assert.deepEqual(launch(), [1, 1], 'vivo');
  kill(host, 'b');
  assert.deepEqual(launch(), [1, 0], 'morto');
});

test('comp. 4: quem entra no meio vê o fogo que já está no mapa', async (t) => {
  const host = await liveMatch(t, { size: 3 });
  host.game._addFirePatch({ id: 'f', point: { x: 0, y: 0, z: 0 }, duration: 60, shooterId: 'a' });
  const guest = await connect(t, host, 'e');
  deliver(host, guest);
  assert.deepEqual([...guest.game._firePatches.keys()], ['f']);
});

test('comp. 7: a utilitária em espera não zera a instalação do host', async (t) => {
  const host = await coupRoom(t);
  t.mock.method(Math, 'random', () => 0);
  start(host);
  step(host);
  toLive(host);
  const [site] = coup(host).sites;
  place(host, 'a', site.x, site.z);
  pressUseKey(host);
  step(host);
  step(host, 2_000);
  host.game._grenadeCooldowns.frag = 30;
  host.game._throwGrenade('frag');
  step(host);
  step(host, 1_100);
  assert.equal(coup(host).phase, 'armed');
});

test('comp. 7: a utilitária em espera não zera a instalação do convidado', async (t) => {
  const { host, guest } = await guestMatch(t);
  toLive(host);
  const [site] = coup(host).sites;
  place(host, 'c', site.x, site.z);
  place(guest, 'c', site.x, site.z);
  deliver(host, guest);
  pressUseKey(guest);
  guest.outbox.length = 0;
  const relay = () => guest.outbox.splice(0).forEach(({ msg }) => receive(host, 'c', msg));
  step(guest);
  relay();
  step(host);
  step(host, 2_000);
  guest.game._grenadeCooldowns.frag = 30;
  guest.game._throwGrenade('frag');
  step(guest);
  relay();
  step(host);
  step(host, 1_100);
  assert.equal(coup(host).phase, 'armed');
});

// ---- Tasks 31 e 32 ----

test('T-31 comp. 7: host e convidado usam as coupSites do mapa como Seções', async (t) => {
  const { host, guest } = await guestMatch(t);
  deliver(host, guest);
  assert.deepEqual(coup(host).sites, MAP_SITES);
  assert.deepEqual(guest.game.coupState.sites, MAP_SITES);
});

test('T-32 comp. 6: a água vale para o jogador local e para o boneco que o host move', async (t) => {
  const host = await createHost(t);
  join(host, 'b');
  start(host);
  const pool = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  Object.assign(host.game.mapData, { groundHoles: [pool], waterZones: [{ ...pool, surfaceY: -0.7, floorY: -20 }] });
  player(host, 'b').isDummy = true;
  for (const id of ['a', 'b']) {
    place(host, id, id === 'a' ? -3 : 3, 0);
    Object.assign(player(host, id), { y: -3, grounded: false });
  }
  step(host);
  const slowFall = -0.45 * PLAYER.GRAVITY / 64;
  for (const id of ['a', 'b']) assert.ok(Math.abs(player(host, id).vy - slowFall) < 1e-9, `${id}: ${player(host, id).vy}`);
});

// ---- Outros objetivos ----

test('Nunca: o Mata-mata mantém o renascimento, o relógio e o arsenal em jogo', async (t) => {
  const host = await createHost(t);
  join(host, 'b');
  start(host);
  pickPrimary(host, 'm4a1');
  assert.equal(player(host, 'b').loadout.primary, 'm4a1');
  clock(host)(0.05);
  assert.ok(host.game._matchRemainingSec < 300);
  kill(host, 'b');
  assert.equal(lastSent(host, MSG.DEATH).respawnTime, PLAYER.RESPAWN_TIME);
  assert.equal(sentOf(host, MSG.COUP_STATE).length, 0);
});
