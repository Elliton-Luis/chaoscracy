// Game real com rede, tela e mundo falsos, no modelo de team_match.test.js. O relógio só anda pelos quadros do teste.
import * as THREE from 'three';
import { MATCH, PLAYER, WEAPONS } from '../src/config.js';
import { Game } from '../src/game.js';
import { MSG } from '../src/network/protocol.js';
import { StateInterpolator, SyncScheduler } from '../src/network/sync.js';
import { RuleVoteRound } from '../src/rule_vote.js';
import { Weapon } from '../src/weapon.js';

function stub(values = {}) {
  return new Proxy(values, { get: (target, key) => (key in target ? target[key] : () => {}) });
}

// Todo elemento criado fica guardado, para o teste ler o texto que o jogo mostra.
function fakeElement(created = []) {
  const methods = new Map();
  const found = new Map();
  const make = () => { const child = fakeElement(created); created.push(child); return child; };
  const own = {
    textContent: '', innerHTML: '', className: '', value: '', style: stub(), dataset: {},
    classList: stub({ contains: () => false }),
    querySelector: (selector) => { if (!found.has(selector)) found.set(selector, make()); return found.get(selector); },
    querySelectorAll: () => [],
    getContext: () => stub({
      createRadialGradient: () => stub(), createLinearGradient: () => stub(), measureText: () => ({ width: 0 }),
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    }),
  };
  return new Proxy(own, {
    get(target, key) {
      if (key in target) return target[key];
      if (!methods.has(key)) methods.set(key, () => {});
      return methods.get(key);
    },
  });
}

export function installBrowser(t) {
  const previous = {
    document: globalThis.document, window: globalThis.window, requestAnimationFrame: globalThis.requestAnimationFrame,
  };
  const created = [];
  const make = () => { const element = fakeElement(created); created.push(element); return element; };
  globalThis.document = {
    pointerLockElement: null, exitPointerLock() {}, createElement: make, createElementNS: make,
    createTextNode: make, createDocumentFragment: make, body: make(), head: make(),
    getElementById: make, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
  };
  globalThis.window = { addEventListener() {}, innerWidth: 800, innerHeight: 600 };
  t.after(() => Object.assign(globalThis, previous));
  return created;
}

export const CORNERS = [[-27, -27], [27, -27], [-27, 27], [27, 27]];

export function openMap(id, objective, extra = {}) {
  return {
    id, name: id, size: 60, wallHeight: 7, wallThickness: 1, obstacles: [], ramps: [], trees: [], groundHoles: [],
    spawns: CORNERS.map(([x, z]) => ({ x, y: 0, z, yaw: 0 })),
    ...(objective === 'ctf' ? { flagTower: { x: 0, y: 4.7, z: 0 } } : {}),
    ...extra,
  };
}

export const idleInput = () => ({ moveX: 0, moveZ: 0, jump: false, sprint: false, crouch: false, fire: false });

function createPeer(t, id, created) {
  const outbox = [];
  const ui = [];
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
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), renderer: stub(),
    ui: new Proxy({}, {
      get: (_, key) => (key === 'selectedLoadout' || key === 'selectedUtilities'
        ? undefined : (...args) => { ui.push([key, ...args]); }),
    }),
    audio: stub(), input: stub({ isLocked: false, getMoveInput: idleInput }),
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
    _loadMap(mapId) { this.mapData = openMap(mapId, this._matchObjective); },
    _positionMenuCamera() {}, _syncCamera() {}, _spawnLocalDeathRagdoll() {}, _setCustomizePreview() {},
    _updateLook() {}, _updateScopeFov() {}, _updateRemotePlayers() {}, _updateFirstPersonWeaponSprite() {},
  });
  t.after(() => game._resetRuleRound());
  const screenText = () => [...created.flatMap((e) => [e.textContent, e.innerHTML]), JSON.stringify(ui)].join('\n');
  return { id, game, outbox, ui, read: 0, frame: null, now: 0, screenText };
}

export function join(host, id) {
  host.game.net.connections.set(id, {});
  host.game._onEventMessage(id, { type: MSG.HELLO, name: id });
}

export function drop(host, id) {
  host.game.net.connections.delete(id);
  host.game._onPeerDisconnected(id);
}

// Partida com o host "a" e os convidados, nos cantos, sem proteção de nascimento.
export async function match(t, { ids = ['a', 'b', 'c', 'd'], objective = 'deathmatch' } = {}) {
  const created = installBrowser(t);
  const host = createPeer(t, 'a', created);
  host.created = created;
  await host.game._createRoom({ name: 'a', mode: 'chaos', objective, matchMinutes: 5 });
  // A sala Caos troca a regra sozinha a cada minuto; o teste escolhe as regras.
  host.game._chaosIntervalSeconds = 3600;
  for (const id of ids.slice(1)) join(host, id);
  host.game._hostStartLobbyVote();
  host.game._hostFinishMapVote();
  ids.forEach((id, i) => place(host, id, ...CORNERS[i]));
  host.outbox.length = 0;
  return host;
}

export async function connect(t, host, id) {
  const guest = createPeer(t, id, host.created);
  guest.read = host.outbox.length;
  await guest.game._joinRoom({ name: id, code: 'X-ABC234' });
  host.game.net.connections.set(id, {});
  host.game._onEventMessage(id, guest.outbox.at(-1).msg);
  deliver(host, guest);
  return guest;
}

export function deliver(host, guest) {
  for (; guest.read < host.outbox.length; guest.read++) {
    const { to, except, msg } = host.outbox[guest.read];
    if (to === guest.id || (to === null && except !== guest.id)) {
      guest.game._onEventMessage(host.id, structuredClone(msg));
    }
  }
}

export const player = (peer, id) => peer.game.players.get(id);

export function place(peer, id, x, z, y = 0) {
  Object.assign(player(peer, id), { x, y, z, vx: 0, vy: 0, vz: 0, spawnProtectionTimer: 0 });
}

// Liga as regras como a votação liga: na rodada do host e nos efeitos do jogo.
export function rules(peer, ...ids) {
  peer.game._ruleRound.activeRules = ids;
  peer.game._applyChaosEffects(ids);
}

// Entrega quadros de 50 ms ao loop do jogo.
export function run(peer, ms) {
  if (!peer.frame) {
    globalThis.requestAnimationFrame = (callback) => { peer.frame = callback; };
    peer.game._lastTime = 0;
    peer.game._startLoop();
  }
  for (let left = ms; left > 0; left -= 50) {
    peer.now += Math.min(50, left);
    peer.frame(peer.now);
  }
}

export const sentOf = (peer, type) => peer.outbox.filter((m) => m.msg.type === type).map((m) => m.msg);
export const damagesOf = (peer, name) => sentOf(peer, MSG.DAMAGE).filter((m) => m.weaponName === name);
