// Sala da votação da próxima partida (Task 38): Game e UI reais, um document por pessoa;
// placa de vídeo, cenário, áudio, rede e relógio falsos.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createFakeDocument, createStorage, installGlobals, isVisible, readIndexHtml } from './fake_menu_dom.js';

const moduleFrom = (code) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const realThree = import.meta.resolve('three');
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three' && context.parentURL?.endsWith('/src/game.js')) {
      return moduleFrom(`export * from '${realThree}';
        export class WebGLRenderer {
          constructor({ canvas } = {}) {
            this.domElement = canvas ?? document.createElement('canvas');
            this.domElement.requestPointerLock = () => {};
            this.shadowMap = {};
          }
          render() {} setSize() {} setPixelRatio() {} dispose() {}
        }`);
    }
    // Montar o cenário 3D custa segundos e a votação não depende dele.
    if (specifier === './world.js' && context.parentURL?.endsWith('/src/game.js')) {
      return moduleFrom(`export class World {
        constructor() {
          const nothing = () => {};
          const spawn = () => ({ x: 0, y: 0, z: 0, yaw: 0 });
          const own = {
            group: {}, hunter: null, company: null, hurricane: null, skyDome: null, rockets: new Map(), grenades: new Map(),
            playerShadows: { update: nothing }, getRandomSpawnPoint: spawn,
            getColliders: () => [], getRamps: () => [], getSolidMeshes: () => [], getRocketHitMeshes: () => [],
            getGroundBelow: (p) => ({ x: p.x, y: 0, z: p.z }), findGroundBelow: (p) => ({ x: p.x, y: 0, z: p.z }),
          };
          return new Proxy(own, { get: (target, key) => (key in target ? target[key] : nothing) });
        }
      }`);
    }
    return next(specifier, context);
  },
});

const { Game } = await import('../src/game.js');
const { MSG, parseRoomCode, ROOM_MODES } = await import('../src/network/protocol.js');
export { MSG, ROOM_MODES };

export const HOST = 'peer-host';
export const PREVIOUS_MAP = 'forest_camp';
const STEP_MS = 100;

class SilentAudio {
  constructor() { return new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => Promise.resolve()) }); }
}

// Sala com várias pessoas: entrega as mensagens como o PeerNetwork e controla o relógio.
export function createRoom(t) {
  const peers = new Map();
  const queue = [];
  const sent = [];
  let frames = [];
  let current = null;
  let now = 1000;

  const as = (peer, action) => {
    const previous = current;
    current = peer;
    if (peer) Object.assign(globalThis, { document: peer.document, localStorage: peer.storage });
    try { return action(); } finally {
      current = previous;
      if (previous) Object.assign(globalThis, { document: previous.document, localStorage: previous.storage });
    }
  };
  t.after(() => peers.forEach((peer) => { peer.game.running = false; as(peer, () => peer.game._resetRuleRound()); }));
  installGlobals(t, {
    Audio: SilentAudio, document: null, localStorage: createStorage(),
    requestAnimationFrame: (callback) => frames.push({ peer: current, callback }),
    window: { location: { search: '', origin: 'https://example.com', pathname: '/', href: 'https://example.com/' },
      history: { replaceState() {}, pushState() {} }, addEventListener() {},
      innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 },
  });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now });
  t.mock.method(performance, 'now', () => now);
  for (const name of ['setTimeout', 'setInterval']) {
    const mocked = globalThis[name];
    globalThis[name] = (callback, ms, ...args) => {
      const owner = current;
      return mocked(() => as(owner, () => callback(...args)), ms);
    };
    t.after(() => { globalThis[name] = mocked; });
  }

  function flush() {
    while (queue.length) {
      const { from, to, msg } = queue.shift();
      const peer = peers.get(to);
      if (peer) as(peer, () => peer.game._onEventMessage(from, structuredClone(msg)));
    }
  }

  function send(from, to, msg) {
    const entry = { from, to, msg: structuredClone(msg) };
    queue.push(entry);
    sent.push(entry);
  }

  function open(id) {
    const document = createFakeDocument(readIndexHtml());
    document.body = document.querySelector('body');
    document.documentElement = document.querySelector('html');
    for (const input of document.querySelectorAll('input')) Object.assign(input, { select() {}, blur() {} });
    const feed = document.getElementById('kill-feed');
    feed.prepend = (node) => { node.parentElement = feed; feed.childNodes.unshift(node); };
    const peer = { id, document, storage: createStorage(), game: null };
    peers.set(id, peer);
    as(peer, () => { peer.game = new Game(document.getElementById('canvas-container')); });
    const isHost = id === HOST;
    const broadcast = (msg, except) => {
      const targets = isHost ? [...peer.game.net.connections.keys()].filter((key) => key !== except) : [HOST];
      if (!targets.length) sent.push({ from: id, to: null, msg: structuredClone(msg) });
      targets.forEach((to) => send(id, to, msg));
    };
    peer.game.net = new Proxy({
      connections: new Map(), localId: id,
      hasConnectedPeers: () => peer.game.net.connections.size > 0,
      createRoom: async (mode) => ({ roomCode: `${ROOM_MODES[mode].prefix}-ABC234`, peerId: id, mode }),
      joinRoom: async (code) => ({ roomCode: code, peerId: id, mode: parseRoomCode(code).mode }),
      sendEvent: (to, msg) => send(id, isHost ? to : HOST, msg),
      broadcastEvent: broadcast,
    }, { get: (target, key) => (key in target ? target[key] : () => {}) });
    return peer;
  }

  const run = async (peer, action) => {
    await as(peer, () => action(peer.game));
    flush();
  };

  return {
    peers, sent, flush, open, as, run,
    advance(seconds) {
      for (let i = 0; i < Math.round(seconds * 1000 / STEP_MS); i++) {
        now += STEP_MS;
        t.mock.timers.tick(STEP_MS);
        const pending = frames;
        frames = [];
        for (const { peer, callback } of pending) as(peer, () => callback(now));
        flush();
      }
    },
    async host({ mode = 'normal', objective = 'deathmatch', teams = null } = {}) {
      const peer = open(HOST);
      // A criação é assíncrona: o document do host fica ativo até ela acabar.
      current = peer;
      Object.assign(globalThis, { document: peer.document, localStorage: peer.storage });
      await peer.game._createRoom({ name: 'Hugo', mode, objective, matchMinutes: 5, teams });
      current = null;
      flush();
      return peer;
    },
    async join(id, code = 'N-ABC234') {
      const peer = open(id);
      peers.get(HOST).game.net.connections.set(id, {});
      current = peer;
      Object.assign(globalThis, { document: peer.document, localStorage: peer.storage });
      await peer.game._joinRoom({ name: id, code });
      current = null;
      flush();
      return peer;
    },
    // Pessoa sem tela: só o host a vê. Serve para encher a sala sem montar um Game.
    async ghost(id) {
      const host = peers.get(HOST);
      host.game.net.connections.set(id, {});
      await run(host, (game) => game._onEventMessage(id, { type: MSG.HELLO, name: id }));
    },
    async drop(peer) {
      const host = peers.get(HOST);
      host.game.net.connections.delete(peer.id);
      peers.delete(peer.id);
      peer.game.running = false;
      as(peer, () => peer.game._resetRuleRound());
      await run(host, (game) => game._onPeerDisconnected(peer.id));
    },
  };
}

// ---- Tela ----

export const overlayOf = (peer) => peer.document.querySelector('#match-end-overlay');
export const controls = (peer) => overlayOf(peer).querySelectorAll('button, label').filter(isVisible);
export const controlsWith = (peer, text) => controls(peer).filter((node) => node.textContent.toLowerCase().includes(text.toLowerCase()));
export const screenOpen = (peer) => isVisible(overlayOf(peer)) && controlsWith(peer, 'Jogar novamente').length > 0;
const LINES = { map: 0, objective: 1, rules: 2 };

export function option(peer, label, line = 0) {
  const found = controlsWith(peer, label)[line];
  assert.ok(found, `sem a opção "${label}" na tela de ${peer.id}`);
  return found;
}

export function click(room, peer, label, line = 0) {
  room.as(peer, () => option(peer, label, line).click());
  room.flush();
}

export const indifferent = (room, peer, line) => click(room, peer, 'Tanto faz', LINES[line]);

// ---- Partida ----

export async function playMatch(room, host, mapId = PREVIOUS_MAP) {
  await room.run(host, (game) => {
    game._hostStartLobbyVote();
    game._mapVotes.set(HOST, mapId);
    game._hostFinishMapVote();
  });
  for (const peer of room.peers.values()) room.as(peer, () => peer.game._resetRuleRound());
}

export async function endMatch(room, host) {
  await room.run(host, (game) => game._hostEndMatch());
}

export async function finishedMatch(t, { guests = ['peer-bia'], mode = 'normal', objective = 'deathmatch' } = {}) {
  const room = createRoom(t);
  const host = await room.host({ mode, objective });
  const code = `${ROOM_MODES[mode].prefix}-ABC234`;
  const others = [];
  for (const id of guests) others.push(await room.join(id, code));
  await playMatch(room, host);
  await endMatch(room, host);
  room.sent.length = 0;
  return { room, host, guests: others };
}

export const fromHost = (room, ...types) => {
  const seen = new Set();
  // Uma transmissão para N convidados é uma só mensagem.
  return room.sent.filter((entry) => entry.from === HOST && types.includes(entry.msg.type))
    .filter((entry) => { const key = JSON.stringify(entry.msg); return !seen.has(key) && seen.add(key); })
    .map((entry) => entry.msg);
};
export const starts = (room) => fromHost(room, MSG.MATCH_START, MSG.MAP_CHANGE);
export const mapVotes = (room) => fromHost(room, MSG.LOBBY_TO_VOTE);
export const stateOf = (peer) => ({
  map: peer.game.mapData.id, objective: peer.game._matchObjective, roomMode: peer.game._roomMode,
  inMatch: peer.game.inMatch, ended: peer.game._matchEnded,
});
export const playing = (map, objective, roomMode) => ({ map, objective, roomMode, inMatch: true, ended: false });

// Vota nas três linhas e espera os 3 s finais.
export function decide(room, peers, { map = 'Mesmo mapa', objective = null, rules = null } = {}) {
  for (const peer of peers) {
    click(room, peer, map);
    if (objective) click(room, peer, objective);
    else indifferent(room, peer, 'objective');
    if (rules) click(room, peer, rules);
    else indifferent(room, peer, 'rules');
  }
  room.advance(3.5);
}
