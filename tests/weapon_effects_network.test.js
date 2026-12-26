import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { MATCH, PLAYER, WEAPONS } from '../src/config.js';
import { Game } from '../src/game.js';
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

function openMap(id) {
  return {
    id, name: id, size: 60, wallHeight: 7, wallThickness: 1, obstacles: [], ramps: [], trees: [], groundHoles: [],
    spawns: CORNERS.slice(0, 4).map(([x, z]) => ({ x, y: 0, z, yaw: 0 })),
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
      hunter: null, company: null, hurricane: null, playerShadows: stub(), rockets: new Map(), grenades: new Map(),
      getRandomSpawnPoint: () => ({ x: -27, y: 0, z: -27, yaw: 0 }),
      getColliders: () => [], getRamps: () => [], getSolidMeshes: () => [], getRocketHitMeshes: () => [],
      getGroundBelow: (p) => ({ x: p.x, y: 0, z: p.z }),
    }),
    _loadMap(mapId) { this.mapData = openMap(mapId); },
    _positionMenuCamera() {}, _syncCamera() {}, _spawnLocalDeathRagdoll() {}, _setCustomizePreview() {},
    _updateLook() {}, _updateScopeFov() {}, _updateRemotePlayers() {}, _updateFirstPersonWeaponSprite() {},
  });
  t.after(() => game._resetRuleRound());
  return { id, game, outbox, ui: calls, read: 0 };
}

const hello = (name, extra = {}) => ({ type: MSG.HELLO, name, ...extra });

// ---- Rede falsa ----

// Guarda cada efeito visual do mundo, para o teste contar quantas vezes ele ocorreu.
function spyWorld(peer) {
  const effects = [];
  for (const name of ['addTracer', 'addImpactSparks', 'addSmokePuff', 'addWindBurst', 'removeRocket', 'removeGrenade']) {
    peer.game.world[name] = (...args) => { effects.push([name, ...args]); };
  }
  return effects;
}

// Entrega as mensagens dos dois lados, na ordem, até não sobrar nenhuma.
function exchange(host, guests) {
  let moved = true;
  while (moved) {
    moved = false;
    for (const guest of guests) {
      for (; guest.sent < guest.outbox.length; guest.sent++, moved = true) {
        host.game._onEventMessage(guest.id, structuredClone(guest.outbox[guest.sent].msg));
      }
      for (; guest.read < host.outbox.length; guest.read++, moved = true) {
        const { to, except, msg } = host.outbox[guest.read];
        if (to === guest.id || (to === null && except !== guest.id)) {
          guest.game._onEventMessage(host.id, structuredClone(msg));
        }
      }
    }
  }
}

// Host "a" e convidados "b" e "c", sem times, vivos, longe e sem proteção.
async function match(t) {
  installBrowser(t);
  const host = createPeer(t, 'a');
  await host.game._createRoom({ name: 'a', mode: 'chaos', objective: 'deathmatch', matchMinutes: 5, teams: null });
  const guests = [];
  for (const id of ['b', 'c']) {
    const guest = createPeer(t, id);
    guest.read = host.outbox.length;
    await guest.game._joinRoom({ name: id, code: 'X-ABC234' });
    guest.sent = 0;
    host.game.net.connections.set(id, {});
    guests.push(guest);
    exchange(host, guests);
  }
  host.game._hostStartLobbyVote();
  host.game._hostFinishMapVote();
  exchange(host, guests);
  const peers = [host, ...guests];
  for (const peer of peers) {
    ['a', 'b', 'c'].forEach((id, i) => {
      const [x, z] = CORNERS[i];
      Object.assign(peer.game.players.get(id), { x, y: 0, z, vx: 0, vy: 0, vz: 0, spawnProtectionTimer: 0 });
    });
    peer.effects = spyWorld(peer);
    peer.ui.length = 0;
  }
  const [b, c] = guests;
  return { host, b, c, guests, peers };
}

const player = (peer, id) => peer.game.players.get(id);
const countOf = (peer, name) => peer.effects.filter((e) => e[0] === name).length;
const blindCalls = (peer) => peer.ui.filter((call) => call[0] === 'setFlashBlind');

function advance(peers, ms) {
  for (const peer of peers) {
    peer.game._gameTimeMs += ms - 1000 / 64;
    peer.game._fixedUpdate(1 / 64);
  }
}

// O pedido de troca sai do próprio jogador e passa pelo host.
function equip({ host, guests }, id, weaponId) {
  if (id === host.id) host.game._hostSwitchWeapon(id, weaponId);
  else host.game._onEventMessage(id, { type: MSG.WEAPON_CHANGE, weaponId });
  exchange(host, guests);
}

// Ativa a arma como o jogador ativa: pelo disparo local.
function activateCloak(room, peer) {
  equip(room, peer.id, 'cloak_device');
  peer.game._performLocalShot();
  exchange(room.host, room.guests);
}

const cloakOn = (peers, id) => peers.map((peer) => Boolean(player(peer, id).cloakInvisible));
const cloakMessages = (host) => host.outbox.filter((m) => m.msg.type === MSG.WEAPON_EFFECT && m.msg.kind === 'cloak');
const askCloak = (host, from, extra = {}) => host.game._onEventMessage(from, { type: MSG.WEAPON_EFFECT, kind: 'cloak', ...extra });

// ---- Comp. 1: destino de cada tipo no convidado ----

test('comp. 1: o arco do host desenha um traço no convidado, uma só vez', async (t) => {
  const { host, b, guests } = await match(t);
  host.game._hostWeaponEffect({ kind: 'arc', from: { x: 0, y: 1, z: 0 }, to: { x: 3, y: 1, z: 0 } });
  exchange(host, guests);
  assert.equal(countOf(b, 'addTracer'), 1);
});

test('comp. 1: a marca do host revela o alvo no convidado, uma só vez', async (t) => {
  const { host, b, guests } = await match(t);
  host.game._hostWeaponEffect({ kind: 'mark', playerId: 'c', durationMs: 8000, to: { x: 0, y: 1, z: 0 } });
  exchange(host, guests);
  assert.equal(player(b, 'c').oddStatus.reveal, b.game._gameTimeMs + 8000);
  assert.equal(countOf(b, 'addImpactSparks'), 1);
});

test('comp. 1: a mola do host empurra o convidado atingido, uma só vez', async (t) => {
  const { host, b, guests } = await match(t);
  host.game._hostWeaponEffect({ kind: 'spring', playerId: 'b', vx: 4, vz: -3, to: { x: 0, y: 1, z: 0 } });
  exchange(host, guests);
  const me = player(b, 'b');
  assert.deepEqual([me.vx, me.vy, me.vz], [4, WEAPONS.spring_staff.skill.lift, -3]);
  assert.equal(countOf(b, 'addImpactSparks'), 1);
});

// ---- Comp. 2 e Nunca: pedidos que o host aceita ----

test('comp. 2: o host camufla quem enviou, com o id dele e a duração da configuração', async (t) => {
  const room = await match(t);
  const { host, guests, peers } = room;
  equip(room, 'b', 'cloak_device');
  equip(room, 'c', 'cloak_device');
  askCloak(host, 'b', { targetId: 'c', durationMs: 1000, weaponId: 'ak47' });
  exchange(host, guests);
  assert.deepEqual(cloakMessages(host).map((m) => [m.msg.targetId, m.msg.durationMs]), [['b', 10_000]]);
  assert.deepEqual(cloakOn(peers, 'b'), [true, true, true]);
  assert.deepEqual(cloakOn(peers, 'c'), [false, false, false]);
});

test('comp. 2: o host recusa a Camuflagem de quem está morto', async (t) => {
  const room = await match(t);
  equip(room, 'b', 'cloak_device');
  player(room.host, 'b').setAlive(false);
  askCloak(room.host, 'b');
  assert.equal(cloakMessages(room.host).length, 0);
  assert.equal(Boolean(player(room.host, 'b').cloakInvisible), false);
});

test('comp. 2: o host recusa a Camuflagem de quem está com outra arma', async (t) => {
  const { host } = await match(t);
  askCloak(host, 'b');
  assert.equal(cloakMessages(host).length, 0);
  assert.equal(Boolean(player(host, 'b').cloakInvisible), false);
});

for (const [elapsed, accepted] of [[29_999, 1], [30_000, 2]]) {
  test(`comp. 2: um segundo pedido ${elapsed} ms depois resulta em ${accepted} camuflagem(ns)`, async (t) => {
    const room = await match(t);
    equip(room, 'b', 'cloak_device');
    askCloak(room.host, 'b');
    room.host.game._gameTimeMs += elapsed;
    askCloak(room.host, 'b');
    assert.equal(cloakMessages(room.host).length, accepted);
  });
}

const FORBIDDEN = [
  'flash', 'levitate', 'overdrive', 'float', 'mustard', 'parry', 'rhythm', 'reveal', 'sonic', 'slice', 'peel', 'slip',
  'startle', 'arc', 'mark', 'spring',
];
for (const kind of FORBIDDEN) {
  test(`Nunca: o host ignora "${kind}" enviado por um convidado`, async (t) => {
    const { host, guests, peers } = await match(t);
    const before = host.outbox.length;
    host.game._onEventMessage('b', {
      type: MSG.WEAPON_EFFECT, kind, targetId: 'c', playerId: 'c', shooterId: 'a', weaponId: 'flash_pistol',
      durationMs: 3000, impulse: { x: 5, y: 5, z: 5 }, vx: 5, vz: 5,
      from: { x: 0, y: 1, z: 0 }, to: { x: 1, y: 1, z: 0 },
      ...(kind === 'sonic' ? { removed: [{ id: 'r1', group: 'rocket', point: { x: 0, y: 1, z: 0 } }] } : {}),
    });
    exchange(host, guests);
    assert.equal(host.outbox.length, before);
    assert.deepEqual(peers.map((peer) => peer.effects), [[], [], []]);
    for (const peer of peers) {
      const target = player(peer, 'c');
      assert.deepEqual([target.vx, target.vy, target.vz], [0, 0, 0]);
      assert.deepEqual(blindCalls(peer), []);
    }
  });
}

test('Nunca: nenhum tipo de mensagem tem dois case no switch de _onEventMessage', () => {
  const source = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const method = source.split('\n  _onEventMessage(peerId, msg) {\n')[1].split('\n  }\n')[0];
  const cases = [...method.matchAll(/^ {6}case (MSG\.\w+):/gm)].map((found) => found[1]);
  assert.ok(cases.includes('MSG.WEAPON_EFFECT'));
  assert.deepEqual(cases.filter((name, i) => cases.indexOf(name) !== i), []);
});

// ---- Comp. 3: Pistola Clarão ----

test('comp. 3: o convidado atingido pelo Clarão fica cego e os outros não', async (t) => {
  const { host, b, c, guests } = await match(t);
  host.game._emitOddWeaponEffect({ kind: 'flash', shooterId: 'a', targetId: 'b', weaponId: 'flash_pistol' });
  exchange(host, guests);
  assert.equal(b.game._flashBlind, 1);
  assert.deepEqual(blindCalls(b), [['setFlashBlind', 1]]);
  for (const other of [host, c]) {
    assert.equal(other.game._flashBlind, 0);
    assert.deepEqual(blindCalls(other), []);
  }
});

// ---- Comp. 4: Camuflagem Óptica ----

test('comp. 4: o convidado camuflado fica invisível para o host e para o outro convidado por 10 s', async (t) => {
  const room = await match(t);
  const { b, peers } = room;
  activateCloak(room, b);
  assert.deepEqual(cloakOn(peers, 'b'), [true, true, true]);
  advance(peers, 9999);
  assert.deepEqual(cloakOn(peers, 'b'), [true, true, true]);
  advance(peers, 1);
  assert.deepEqual(cloakOn(peers, 'b'), [false, false, false]);
});

test('comp. 4: o host camuflado fica invisível para os convidados', async (t) => {
  const room = await match(t);
  activateCloak(room, room.host);
  assert.deepEqual(cloakOn(room.peers, 'a'), [true, true, true]);
});

for (const id of ['a', 'b']) {
  test(`comp. 4: a troca de arma de "${id}" encerra a invisibilidade em todos`, async (t) => {
    const room = await match(t);
    activateCloak(room, room.peers.find((peer) => peer.id === id));
    equip(room, id, 'ak47');
    assert.deepEqual(cloakOn(room.peers, id), [false, false, false]);
  });
}

// ---- Comp. 5: os outros efeitos chegam ao convidado ----

// Emite no host um efeito sobre o convidado "b" e entrega pela rede.
async function emitOnB(t, effect) {
  const room = await match(t);
  room.host.game._emitOddWeaponEffect({ targetId: 'b', weaponId: 'flash_pistol', ...effect });
  exchange(room.host, room.guests);
  return { ...room, me: player(room.b, 'b') };
}

test('comp. 5: levitate chega ao convidado', async (t) => {
  const { b, me } = await emitOnB(t, { kind: 'levitate', durationMs: 5000 });
  assert.equal(me.oddStatus.levitate, b.game._gameTimeMs + 5000);
  assert.equal(me.vy, 2.2);
});

test('comp. 5: overdrive chega ao convidado', async (t) => {
  const { b, me } = await emitOnB(t, { kind: 'overdrive', durationMs: 3000 });
  assert.equal(me.oddStatus.overdrive?.until, b.game._gameTimeMs + 3000);
});

for (const [kind, ms] of [['float', 1100], ['mustard', 2000], ['slip', 2500], ['startle', 1000]]) {
  test(`comp. 5: ${kind} chega ao convidado`, async (t) => {
    const { b, me } = await emitOnB(t, { kind });
    assert.equal(me.oddStatus[kind], b.game._gameTimeMs + ms);
  });
}

test('comp. 5: rhythm lança o convidado para cima', async (t) => {
  const { me } = await emitOnB(t, { kind: 'rhythm' });
  assert.equal(me.vy, 8.4);
});

for (const kind of ['parry', 'slice']) {
  test(`comp. 5: ${kind} mostra o efeito no convidado, uma só vez`, async (t) => {
    const { b } = await emitOnB(t, { kind });
    assert.equal(countOf(b, 'addWindBurst'), 1);
  });
}

test('comp. 5: peel empurra o convidado, uma só vez', async (t) => {
  const { me } = await emitOnB(t, { kind: 'peel', impulse: { x: 13, y: 3.2, z: -2 } });
  assert.deepEqual([me.vx, me.vy, me.vz], [13, 3.2, -2]);
});

test('comp. 5: reveal chega ao convidado que atirou, e não ao outro', async (t) => {
  const { b, c } = await emitOnB(t, { kind: 'reveal', shooterId: 'c' });
  assert.equal(player(c, 'b').oddStatus.reveal, c.game._gameTimeMs + 4000);
  assert.ok(!player(b, 'b').oddStatus.reveal);
});

test('comp. 5: sonic com removed apaga os projéteis no convidado, uma só vez', async (t) => {
  const point = { x: 0, y: 1, z: 0 };
  const { b } = await emitOnB(t, {
    kind: 'sonic', targetId: undefined,
    removed: [{ id: 'r1', group: 'rocket', point }, { id: 'g1', group: 'grenade', point }],
  });
  assert.deepEqual(b.effects.filter((e) => e[0].startsWith('remove')), [['removeRocket', 'r1'], ['removeGrenade', 'g1']]);
});

// ---- Corridas em par ----

test('corrida 1: a confirmação do host mantém o convidado invisível e não recomeça a recarga', async (t) => {
  const room = await match(t);
  const { host, b, guests } = room;
  equip(room, 'b', 'cloak_device');
  b.game._performLocalShot();
  const readyAt = b.game._cloakReadyAt;
  b.game._gameTimeMs += 200;
  exchange(host, guests);
  assert.equal(cloakMessages(host).length, 1);
  assert.equal(player(b, 'b').cloakInvisible, true);
  assert.equal(b.game._cloakReadyAt, readyAt);
});

for (const kind of ['flash', 'float', 'peel', 'spring']) {
  test(`corrida 2: "${kind}" que chega depois da morte do alvo não faz nada`, async (t) => {
    const { host, b, guests } = await match(t);
    const effect = { kind, targetId: 'b', playerId: 'b', weaponId: 'flash_pistol', impulse: { x: 5, y: 5, z: 5 }, vx: 5, vz: 5, to: { x: 0, y: 1, z: 0 } };
    if (kind === 'spring') host.game._hostWeaponEffect(effect);
    else host.game._emitOddWeaponEffect(effect);
    const me = player(b, 'b');
    me.setAlive(false);
    exchange(host, guests);
    assert.deepEqual([me.vx, me.vy, me.vz], [0, 0, 0]);
    assert.equal(b.game._flashBlind, 0);
    assert.ok(!me.oddStatus[kind]);
  });
}

test('corrida 2: a confirmação da Camuflagem que chega depois da morte não torna o convidado invisível', async (t) => {
  const room = await match(t);
  const { host, b, guests } = room;
  equip(room, 'b', 'cloak_device');
  askCloak(host, 'b');
  const me = player(b, 'b');
  me.setAlive(false);
  exchange(host, guests);
  assert.equal(Boolean(me.cloakInvisible), false);
});
