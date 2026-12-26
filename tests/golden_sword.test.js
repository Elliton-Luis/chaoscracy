// Task 24: a espada dourada "Lasca de Ouro", com host e convidado (dublês no modelo de coup_match.test.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MATCH, PLAYER, WEAPONS, WEAPON_CATEGORIES, WEAPON_LIST } from '../src/config.js';
import { Game } from '../src/game.js';
import { GUN_GAME_WEAPONS } from '../src/gun_game.js';
import { MSG } from '../src/network/protocol.js';
import { StateInterpolator, SyncScheduler } from '../src/network/sync.js';
import { RuleVoteRound } from '../src/rule_vote.js';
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

// O modelo nasce dos pixels do desenho: o canvas falso precisa guardar o que foi pintado.
function paintableCanvas() {
  let pixels = null;
  const canvas = { width: 0, height: 0, toDataURL: () => '' };
  const buffer = () => (pixels ??= new Uint8ClampedArray(canvas.width * canvas.height * 4));
  const context = stub({
    fillStyle: '#000000',
    fillRect(x, y, w, h) {
      const rgb = [1, 3, 5].map((i) => parseInt(String(context.fillStyle).slice(i, i + 2), 16));
      for (let row = Math.max(0, y); row < Math.min(canvas.height, y + h); row++) {
        for (let col = Math.max(0, x); col < Math.min(canvas.width, x + w); col++) {
          buffer().set([...rgb, 255], (row * canvas.width + col) * 4);
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) {
        const from = ((y + row) * canvas.width + x) * 4;
        data.set(buffer().subarray(from, from + w * 4), row * w * 4);
      }
      return { data, width: w, height: h };
    },
    createRadialGradient: () => stub(), createLinearGradient: () => stub(), measureText: () => ({ width: 0 }),
  });
  canvas.getContext = () => context;
  return canvas;
}

function installBrowser(t) {
  const previous = {
    document: globalThis.document, window: globalThis.window, requestAnimationFrame: globalThis.requestAnimationFrame,
  };
  globalThis.document = {
    pointerLockElement: null, exitPointerLock() {},
    createElement: (tag) => (tag === 'canvas' ? paintableCanvas() : fakeElement()),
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

const SWORD = 'golden_sword';
const FORWARD = { x: 0, y: 0, z: -1 };

function arm(peer, id, weaponId = SWORD) {
  const holder = player(peer, id);
  holder.setWeaponModel(weaponId);
  holder.loadout.melee = weaponId;
  if (holder !== peer.game.localPlayer) return;
  peer.game.weapon.setWeapon(WEAPONS[weaponId], true);
  peer.game.activeLoadoutSlot = 'melee';
}

// Host 'a', atacante remoto 'b' na origem com a espada; os outros longe.
async function arena(t, { teams = null, ids = ['a', 'b', 'c', 'd'] } = {}) {
  const host = await createHost(t, { mode: 'normal', teams });
  for (const id of ids.slice(1)) join(host, id);
  start(host);
  ids.forEach((id, i) => place(host, id, 20, -20 + i * 8));
  place(host, 'b', 0, 0);
  arm(host, 'b');
  host.outbox.length = 0;
  return host;
}

const hitOn = (id, extra = {}) => ({ victimId: id, isHead: false, isBackstab: false, point: { x: 0, y: 1, z: 0 }, ...extra });

// Mensagem de golpe como um convidado a manda, com o que ele quiser dentro.
function attack(host, victims, { isSkill = true, attacker = 'b', extra = {} } = {}) {
  host.game._onEventMessage(attacker, {
    type: MSG.MELEE_ATTACK, weaponId: SWORD, isSkill, origin: { x: 0, y: 1.6, z: 0 }, dir: FORWARD,
    hits: victims.map((v) => (typeof v === 'string' ? hitOn(v) : v)), ...extra,
  });
}

const health = (peer, ...ids) => ids.map((id) => player(peer, id).health);
const lost = (peer, id) => PLAYER.MAX_HEALTH - player(peer, id).health;
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 1, `${label ?? ''} ${actual} != ${expected}`);
const wait = (peer, ms) => { peer.game._gameTimeMs += ms; };
const heal = (peer, ...ids) => ids.forEach((id) => { player(peer, id).health = PLAYER.MAX_HEALTH; });
const wall = (minX, maxX) => ({ minX, maxX, minY: 0, maxY: 3, minZ: -2, maxZ: 2 });

// ---- Arma ----

test('comp. 1 e 3: Lasca de Ouro é uma arma branca com os números do golpe comum', () => {
  const sword = WEAPONS[SWORD];
  assert.ok(sword, 'arma existe');
  assert.deepEqual([sword.id, sword.name, sword.shortName, sword.melee], [SWORD, 'Lasca de Ouro', 'LASCA', true]);
  assert.equal(WEAPON_CATEGORIES.melee.filter((id) => id === SWORD).length, 1);
  assert.deepEqual([sword.damage, sword.range, sword.rpm, sword.moveSpeedMult], [45, 2.7, 70, 1.1]);
});

test('comp. 4 e 5: o Estouro Dourado tem 4,5 m, 79 de dano e 7 s de espera', () => {
  const skill = WEAPONS[SWORD]?.skill;
  assert.deepEqual([skill?.name, skill?.radius, skill?.damage, skill?.cooldown], ['Estouro Dourado', 4.5, 79, 7]);
});

test('comp. 3: o golpe comum tira 45 de um só, no host', async (t) => {
  const host = await arena(t);
  place(host, 'c', 0, -2);
  attack(host, ['c'], { isSkill: false });
  assert.deepEqual(health(host, 'c'), [55]);
});

// Cores das peças do modelo da arma na mão.
function weaponColors(root) {
  const colors = [];
  root?.traverse((node) => {
    for (const material of [node.material].flat()) {
      if (material?.vertexColors) colors.push(...vertexColors(node));
      else if (material?.color) colors.push(material.color.getHSL({}, THREE.SRGBColorSpace));
    }
  });
  return colors;
}
// Cores das peças, por material ou por vértice (a cor do vértice é o próprio valor do pixel).
function vertexColors(node) {
  const attribute = node.geometry?.attributes?.color;
  return Array.from({ length: attribute?.count ?? 0 },
    (_, i) => new THREE.Color().fromBufferAttribute(attribute, i).getHSL({}));
}

const hasGold = (colors) => colors.some(({ h, s, l }) => h > 0.08 && h < 0.17 && s > 0.45 && l > 0.3 && l < 0.8);
const hasBlack = (colors) => colors.some(({ l }) => l < 0.15);

test('comp. 2: o modelo dourado de cabo preto aparece em primeira pessoa e nos outros', async (t) => {
  const host = await arena(t);
  const guest = await connect(t, host, 'e');
  deliver(host, guest);
  arm(host, 'a');
  arm(guest, 'a');
  for (const [name, model] of [['primeira pessoa', player(host, 'a').viewmodelWeapon],
    ['outro jogador', player(guest, 'a').remoteWeaponMesh]]) {
    const colors = weaponColors(model);
    assert.deepEqual([hasGold(colors), hasBlack(colors)], [true, true], name);
  }
});

test('comp. 9: a espada aparece no arsenal do menu e no da partida, e não entra no Gun Game', async (t) => {
  const menu = mountMenu(t);
  menu.$('#btn-open-weapon-select').click();
  menu.$('[data-start-cat="melee"]').click();
  menu.$(`[data-start-weapon="${SWORD}"]`).click();
  menu.$('#btn-create').click();
  assert.equal(menu.ui.selectedLoadout.melee, SWORD);
  assert.equal(WEAPON_LIST.filter((weapon) => weapon.id === SWORD).length, 1);
  assert.equal(GUN_GAME_WEAPONS.includes(SWORD), false);
  const host = await arena(t);
  host.game._arsenalOpen = true;
  host.game._stageArsenalWeapon('melee', SWORD);
  assert.equal(host.game._arsenalDraft?.melee, SWORD);
});

// ---- Poder: área e dano ----

for (const [distance, damage] of [[0, 79], [1.8, 63.4], [3.6, 47.8], [4.5, 40]]) {
  test(`comp. 4 e 8: a ${distance} m o host tira ${damage}, e ignora o valor do convidado`, async (t) => {
    const host = await arena(t);
    place(host, 'c', distance, 0);
    attack(host, [hitOn('c', { damage: 999 })], { extra: { damage: 999 } });
    near(lost(host, 'c'), damage);
  });
}

test('comp. 4: o poder acerta todos os inimigos em volta, em qualquer direção', async (t) => {
  const host = await arena(t);
  place(host, 'a', 0, 2);
  place(host, 'c', 0, -2);
  place(host, 'd', -2, 0);
  attack(host, ['a', 'c', 'd']);
  for (const id of ['a', 'c', 'd']) near(lost(host, id), 61.7, id);
});

for (const distance of [4.6, 4.8, 20]) {
  test(`comp. 8 adulterada: vítima a ${distance} m não sofre dano`, async (t) => {
    const host = await arena(t);
    place(host, 'c', distance, 0);
    attack(host, ['c']);
    assert.deepEqual(health(host, 'c'), [100]);
  });
}

test('comp. 6 adulterada: vítima atrás da parede não sofre dano', async (t) => {
  const host = await arena(t);
  place(host, 'c', 3, 0);
  place(host, 'd', -3, 0);
  host.game.world.getColliders = () => [wall(1.4, 1.6)];
  attack(host, ['c', 'd']);
  assert.deepEqual(health(host, 'c'), [100]);
  near(lost(host, 'd'), 53, 'sem parede');
});

test('Nunca adulterada: vítima repetida na lista sofre o dano uma vez', async (t) => {
  const host = await arena(t);
  place(host, 'c', 1.8, 0);
  attack(host, ['c', 'c', 'c']);
  near(lost(host, 'c'), 63.4);
});

test('comp. 6 adulterada: o poder não atinge aliados nem o próprio jogador', async (t) => {
  const host = await arena(t, { teams: { size: 2, colorId: 'blue' } });
  assert.equal(player(host, 'b').teamId, player(host, 'd').teamId);
  place(host, 'c', 2, 0);
  place(host, 'd', -2, 0);
  attack(host, ['b', 'd', 'c']);
  assert.deepEqual(health(host, 'b', 'd'), [100, 100]);
  assert.ok(lost(host, 'c') > 0);
});

test('comp. 5 e 6: só com aliado na área, o poder não acertou ninguém e a espera é 2 s', async (t) => {
  const host = await arena(t, { teams: { size: 2, colorId: 'blue' } });
  place(host, 'd', 2, 0);
  attack(host, ['d']);
  place(host, 'c', -1.8, 0);
  wait(host, 2_000);
  attack(host, ['c']);
  near(lost(host, 'c'), 63.4);
});

test('comp. 6: na cabeça, o poder não elimina de uma vez', async (t) => {
  const host = await arena(t);
  place(host, 'c', 1.8, 0);
  attack(host, [hitOn('c', { isHead: true })]);
  assert.equal(player(host, 'c').alive, true);
  near(lost(host, 'c'), 63.4);
});

// ---- Poder: espera e arma na mão ----

test('comp. 5 e 8 adulterada: a espera do host tem folga de 300 ms: recusa aos 6,6 s e aceita aos 6,75 s', async (t) => {
  const host = await arena(t);
  place(host, 'c', 1.8, 0);
  attack(host, ['c']);
  heal(host, 'c');
  wait(host, 6_600);
  attack(host, ['c']);
  assert.deepEqual(health(host, 'c'), [100]);
  wait(host, 150);
  attack(host, ['c']);
  near(lost(host, 'c'), 63.4);
});

test('comp. 5: sem acertar ninguém, a espera no host cai para 2 s', async (t) => {
  const host = await arena(t);
  attack(host, []);
  place(host, 'c', 1.8, 0);
  wait(host, 1_600);
  attack(host, ['c']);
  assert.deepEqual(health(host, 'c'), [100]);
  wait(host, 400);
  attack(host, ['c']);
  near(lost(host, 'c'), 63.4);
});

test('comp. 5 adulterada: uma lista só com alvo inválido conta como erro, e a espera é 2 s', async (t) => {
  const host = await arena(t);
  place(host, 'c', 20, 0);
  attack(host, ['c']);
  place(host, 'c', 1.8, 0);
  wait(host, 2_000);
  attack(host, ['c']);
  near(lost(host, 'c'), 63.4);
});

for (const isSkill of [true, false]) {
  test(`comp. 8 adulterada: com outra arma na mão, o ${isSkill ? 'poder' : 'golpe comum'} é recusado`, async (t) => {
    const host = await arena(t);
    arm(host, 'b', 'knife');
    place(host, 'c', 1.8, 0);
    attack(host, ['c'], { isSkill });
    assert.deepEqual(health(host, 'c'), [100]);
    assert.equal(host.outbox.filter((m) => m.msg.type === MSG.MELEE_ATTACK).length, 0);
  });
}

// ---- Golpe comum adulterado ----

test('comp. 8 adulterada: o golpe comum não alcança longe nem atravessa parede', async (t) => {
  const host = await arena(t);
  place(host, 'c', 6, 0);
  place(host, 'd', -2.5, 0);
  host.game.world.getColliders = () => [wall(-1.4, -1.2)];
  attack(host, ['c', 'd'], { isSkill: false });
  assert.deepEqual(health(host, 'c', 'd'), [100, 100]);
});

test('Nunca adulterada: no golpe comum, a vítima repetida sofre o dano uma vez', async (t) => {
  const host = await arena(t);
  place(host, 'c', 0, -2);
  attack(host, ['c', 'c', 'c'], { isSkill: false });
  assert.deepEqual(health(host, 'c'), [55]);
});

test('comp. 6 adulterada: o golpe comum não atinge aliado', async (t) => {
  const host = await arena(t, { teams: { size: 2, colorId: 'blue' } });
  place(host, 'd', 0, -2);
  attack(host, ['d'], { isSkill: false });
  assert.deepEqual(health(host, 'd'), [100]);
});

test('comp. 3 e 8 adulterada: o host recusa o segundo golpe comum colado no primeiro', async (t) => {
  const host = await arena(t);
  place(host, 'c', 0, -2);
  attack(host, ['c'], { isSkill: false });
  wait(host, 100);
  attack(host, ['c'], { isSkill: false });
  assert.deepEqual(health(host, 'c'), [55]);
  wait(host, 760);
  attack(host, ['c'], { isSkill: false });
  assert.deepEqual(health(host, 'c'), [10]);
});

// ---- Poder: host e convidado jogando ----

const cast = (peer) => {
  peer.game._performMeleeSkill();
  return peer.game._skillCooldowns.get(SWORD);
};

test('comp. 4 e 5: o host usa o poder, acerta atrás de si e espera 7 s', async (t) => {
  const host = await arena(t);
  arm(host, 'a');
  place(host, 'a', 0, 10);
  place(host, 'c', 0, 12);
  assert.equal(cast(host), 7);
  near(lost(host, 'c'), 61.7);
  assert.deepEqual(health(host, 'a'), [100]);
});

test('comp. 5: o host que não acerta ninguém espera 2 s', async (t) => {
  const host = await arena(t);
  arm(host, 'a');
  place(host, 'a', -20, 20);
  assert.equal(cast(host), 2);
});

// Convidado 'e' com a espada na origem; 'c' a 1,8 m dele.
async function guestCaster(t, { victimAt = 1.8, teams = null } = {}) {
  const host = await arena(t, { teams });
  const guest = await connect(t, host, 'e');
  deliver(host, guest);
  const put = (id, x, z) => { place(host, id, x, z); place(guest, id, x, z); };
  ['a', 'b', 'd'].forEach((id, i) => put(id, -20, -20 + i * 8));
  put('e', 0, 0);
  put('c', 0, victimAt);
  arm(host, 'e');
  arm(guest, 'e');
  guest.outbox.length = 0;
  const relay = () => {
    guest.outbox.splice(0).forEach(({ msg }) => host.game._onEventMessage('e', msg));
    deliver(host, guest);
  };
  return { host, guest, relay };
}

test('comp. 4 e 8: o convidado usa o poder e o host aplica o dano nas duas máquinas', async (t) => {
  const { host, guest, relay } = await guestCaster(t);
  assert.equal(cast(guest), 7);
  relay();
  near(lost(host, 'c'), 63.4, 'host');
  near(lost(guest, 'c'), 63.4, 'convidado');
});

test('comp. 5: o convidado que não acerta ninguém espera 2 s', async (t) => {
  const { guest } = await guestCaster(t, { victimAt: 30 });
  assert.equal(cast(guest), 2);
});

// ---- Espera: a palavra final é do host ----

const swings = (host) => host.outbox.filter((m) => m.msg.type === MSG.MELEE_ATTACK).length;
const guestWait = (guest) => guest.game._skillCooldowns.get(SWORD);

// Depois de 2 s o poder volta a valer: o host contou o golpe como erro.
function assertHostMissed(host, attackerId) {
  host.game._gameTimeMs += 2_000;
  place(host, 'c', 0, 1.8);
  player(host, 'c').spawnProtectionTimer = 0;
  attack(host, ['c'], { attacker: attackerId });
  near(lost(host, 'c'), 63.4, 'o poder volta em 2 s');
}

for (const distance of [4.55, 4.7, 4.85]) {
  test(`comp. 4 e 5: o alvo a ${distance} m não sofre dano, e o convidado termina com 2 s`, async (t) => {
    const { host, guest, relay } = await guestCaster(t, { victimAt: distance });
    cast(guest);
    relay();
    assert.deepEqual([...health(host, 'c'), ...health(guest, 'c')], [100, 100]);
    near(guestWait(guest) * 1000, 2_000, 'espera do convidado em ms');
    assertHostMissed(host, 'e');
  });

  test(`comp. 4 e 5: o alvo a ${distance} m não sofre dano, e o host que usa o poder espera 2 s`, async (t) => {
    const host = await arena(t);
    arm(host, 'a');
    place(host, 'a', 0, 10);
    place(host, 'c', 0, 10 + distance);
    assert.equal(cast(host), 2);
    assert.deepEqual(health(host, 'c'), [100]);
  });
}

const shield = (peer, id) => Object.assign(player(peer, id), { spawnProtectionTimer: 5, hasMovedSinceSpawn: false });

test('comp. 5: o alvo com proteção de nascimento não sofre dano, e o convidado termina com 2 s', async (t) => {
  const { host, guest, relay } = await guestCaster(t);
  shield(host, 'c');
  shield(guest, 'c');
  cast(guest);
  relay();
  assert.deepEqual(health(host, 'c'), [100]);
  near(guestWait(guest) * 1000, 2_000, 'espera do convidado em ms');
  assertHostMissed(host, 'e');
});

test('comp. 5: o alvo com proteção de nascimento deixa o host que usa o poder com 2 s', async (t) => {
  const host = await arena(t);
  arm(host, 'a');
  place(host, 'a', 0, 10);
  place(host, 'c', 0, 12);
  shield(host, 'c');
  assert.equal(cast(host), 2);
  assert.deepEqual(health(host, 'c'), [100]);
});

test('comp. 5 e 6: o convidado com só um aliado na área já espera 2 s, antes da resposta do host', async (t) => {
  const { host, guest, relay } = await guestCaster(t, { teams: { size: 3, colorId: 'blue' } });
  assert.equal(player(guest, 'e').teamId, player(guest, 'c').teamId);
  assert.equal(cast(guest), 2);
  relay();
  assert.deepEqual(health(host, 'c'), [100]);
  near(guestWait(guest) * 1000, 2_000, 'espera do convidado em ms');
});

test('comp. 5 e 8: se só o host vê o alvo na área, o convidado termina com os 7 s do host', async (t) => {
  const { host, guest, relay } = await guestCaster(t, { victimAt: 30 });
  place(host, 'c', 0, 1.8);
  assert.equal(cast(guest), 2);
  relay();
  near(lost(host, 'c'), 63.4);
  near(guestWait(guest) * 1000, 7_000, 'espera do convidado em ms');
});

// ---- O que o host não repassa ----

test('comp. 8: o host não repassa o poder que ainda está em espera', async (t) => {
  const host = await arena(t);
  place(host, 'c', 1.8, 0);
  attack(host, ['c']);
  assert.equal(swings(host), 1);
  wait(host, 1_000);
  attack(host, ['c']);
  assert.equal(swings(host), 1);
});

test('comp. 8: o host não repassa o golpe comum que recusa', async (t) => {
  const host = await arena(t);
  place(host, 'c', 0, -2);
  attack(host, ['c'], { isSkill: false });
  assert.equal(swings(host), 1);
  wait(host, 100);
  attack(host, ['c'], { isSkill: false });
  assert.deepEqual([swings(host), ...health(host, 'c')], [1, 55]);
});

for (const isSkill of [true, false]) {
  test(`comp. 8: o host não repassa o ${isSkill ? 'poder' : 'golpe comum'} de quem está assustado`, async (t) => {
    const host = await arena(t);
    place(host, 'c', 1.8, 0);
    player(host, 'b').oddStatus.startle = host.game._gameTimeMs + 1_000;
    attack(host, ['c'], { isSkill });
    assert.deepEqual([swings(host), ...health(host, 'c')], [0, 100]);
  });
}

// ---- Efeito ----

// Anota o que o golpe desenha: chamadas ao mundo e objetos novos na cena.
function watchEffects(peer) {
  const calls = [];
  const target = peer.game.world;
  peer.game.world = new Proxy(target, {
    get: (object, key) => {
      const value = object[key];
      if (typeof value !== 'function') return value;
      return (...args) => { calls.push({ key, args }); return value(...args); };
    },
  });
  const count = () => {
    let total = 0;
    for (const root of [peer.game.scene, target.group]) root.traverse((node) => { if (node.isMesh || node.isLine || node.isPoints) total += 1; });
    return total;
  };
  const before = count();
  // Pontos desenhados a 4,5 m de quem usou o poder: as direções cobertas formam o anel.
  const ringDirections = (center) => new Set(calls.flatMap(({ args }) => args)
    .filter((arg) => Number.isFinite(arg?.x) && Number.isFinite(arg?.z) &&
      Math.abs(Math.hypot(arg.x - center.x, arg.z - center.z) - 4.5) < 0.1)
    .map((arg) => Math.round(Math.atan2(arg.z - center.z, arg.x - center.x) * 4))).size;
  return (center) => count() > before || ringDirections(center) >= 8;
}

test('comp. 7: o anel aparece no host, em quem usa o poder e em quem só assiste', async (t) => {
  const { host, guest, relay } = await guestCaster(t);
  const watcher = await connect(t, host, 'f');
  deliver(host, watcher);
  const seen = [host, guest, watcher].map(watchEffects);
  cast(guest);
  relay();
  deliver(host, watcher);
  assert.deepEqual(seen.map((drew) => drew({ x: 0, z: 0 })), [true, true, true]);
});

// ---- Nunca ----

// [dano, alcance, dano do poder, espera, raio ou alcance do poder] antes da task 24.
const OTHER_MELEE = {
  chainsaw: [23, 2.55, 73, 5.5, 3.1],
  knife: [34, 2.1, 51, 4, 2.8],
  katana: [47, 2.8, 77, 5.5, 4.5],
  axe: [62, 2.5, 93, 6.5, 3.2],
  sledgehammer: [70, 2.6, 81, 7, 4.4],
  scythe: [51, 3.3, 68, 7.5, 3.8],
  spear: [54, 3.8, 90, 5.5, 6],
  machete: [66, 2.7, 86, 5.5, 3.4],
  baseball_bat: [61, 2.85, 79, 6, 3.3],
  crowbar: [57, 2.55, 81, 6, 3.1],
  brass_knuckles: [45, 2.15, 75, 4.8, 2.8],
  spring_staff: [36, 3.05, 25, 5.5, 4],
  stop_sign: [38, 2.7, 0, 7, null],
  spring_umbrella: [28, 3.1, 0, 5, null],
  cast_iron_pan: [50, 2.35, 0, 5, null],
  plunger: [31, 2.25, 0, 9, 39],
  pizza_cutter: [25, 2.05, 20, 6, 2.2],
  broken_keytar: [42, 2.75, 0, 7, 6.5],
};

test('Nunca: nas outras armas brancas só o dano muda (task 26), e não o alcance nem a espera', () => {
  const now = Object.fromEntries(Object.keys(OTHER_MELEE).map((id) => {
    const weapon = WEAPONS[id];
    const skill = weapon.skill ?? {};
    return [id, [weapon.damage, weapon.range, skill.damage, skill.cooldown, skill.radius ?? skill.range]
      .map((value) => value ?? null)];
  }));
  assert.deepEqual(now, OTHER_MELEE);
  assert.deepEqual(WEAPON_CATEGORIES.melee.filter((id) => id !== SWORD).sort(), Object.keys(OTHER_MELEE).sort());
});
