// Task 42: código da sala com 5 caracteres. PeerNetwork, Game e UI reais; Peer falso.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { isVisible, readIndexHtml, createFakeDocument } from './fake_menu_dom.js';

const PEER_MODULE = 'data:text/javascript,export default function Peer(...args) { return new globalThis.FakePeer(...args); }';
registerHooks({
  resolve(specifier, context, next) {
    return specifier === 'peerjs' ? { url: PEER_MODULE, shortCircuit: true } : next(specifier, context);
  },
});

class Emitter {
  handlers = {};
  on(event, handler) { (this.handlers[event] ??= []).push(handler); }
  emit(event, ...args) { (this.handlers[event] ?? []).forEach((handler) => handler(...args)); }
}
class FakeConnection extends Emitter {
  constructor(peer, label) { super(); Object.assign(this, { peer, label, open: false }); }
  send() {}
  close() { this.open = false; }
}
class FakePeer extends Emitter {
  static created = [];
  constructor(id) { super(); Object.assign(this, { id, links: [], destroyed: false }); FakePeer.created.push(this); }
  connect(target, { label }) { const link = new FakeConnection(target, label); this.links.push(link); return link; }
  destroy() { this.destroyed = true; }
}
globalThis.FakePeer = FakePeer;

const { MSG, createRoom, playMatch, HOST, ROOM_CODE } = await import('./next_match_room.js');
const { PeerNetwork } = await import('../src/network/peer.js');
const { generateRoomCode, parseRoomCode } = await import('../src/network/protocol.js');
const { NETWORK } = await import('../src/config.js');

const CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/;
const INVALID_MESSAGE = 'Use o código completo, com 5 caracteres, como K7PM4.';
const ANY_MODE = /Democracia|Caos|FPS/;
const MODES = [['democracy', 'Democracia'], ['chaos', 'Caos'], ['normal', 'FPS']];

const settle = () => new Promise((resolve) => setImmediate(resolve));
const failure = (type) => Object.assign(new Error(type), { type });
const peers = () => FakePeer.created;
const alive = () => peers().filter((peer) => !peer.destroyed);
const codeOf = (peer) => peer.id.slice(NETWORK.ROOM_PREFIX.length);
const textOf = (page, id) => page.document.getElementById(id).textContent;

async function failLast(type = 'unavailable-id') {
  peers().at(-1).emit('error', failure(type));
  await settle();
}

// Começa a criar a sala e anota o que sai da rede. Cada tentativa sorteia uma letra diferente.
function startRoom(t) {
  FakePeer.created = [];
  let draws = 0;
  t.mock.method(Math, 'random', () => (Math.floor(draws++ / 5) % 24) / 32);
  const net = new PeerNetwork();
  const seen = { net, errors: [], ready: [], result: null, rejection: null };
  net.onError = (error) => seen.errors.push(error.type);
  net.onReady = (info) => seen.ready.push(info);
  net.createRoom('chaos').then((result) => { seen.result = result; }, (error) => { seen.rejection = error; });
  return seen;
}

test('task 42 comp. 1: o código sorteado tem 5 caracteres da lista, do primeiro ao último', (t) => {
  assert.equal(NETWORK.CODE_LENGTH, 5);
  for (const [draw, expected] of [[0, 'AAAAA'], [0.999999, '99999']]) {
    t.mock.method(Math, 'random', () => draw);
    assert.equal(generateRoomCode(), expected);
  }
});

test('task 42 comp. 2: aceita minúsculas, espaços e traços em qualquer lugar', () => {
  for (const raw of ['K7PM4', 'k7pm4', 'k7p-m4', ' k7 pm4 ', '-k-7-p-m-4-', '  k7p - m4  ']) {
    assert.equal(parseRoomCode(raw), 'K7PM4', JSON.stringify(raw));
  }
});

test('task 42 comp. 3: tamanho errado, caractere fora da lista e código antigo são recusados', () => {
  for (const raw of ['', '     ', ' - - ', 'K7PM', 'K7PM44', 'K7PMI', 'K7PMO', 'K7PM0', 'K7PM1', 'K7PM_', 'K7PMÇ',
    'D-ABC234', 'C-ABC234', 'N-ABC234']) {
    assert.throws(() => parseRoomCode(raw), { message: INVALID_MESSAGE }, JSON.stringify(raw));
  }
});

test('task 42 comp. 1 e 2: o convidado liga no host do código limpo e não recebe modo', async () => {
  FakePeer.created = [];
  const net = new PeerNetwork();
  const joined = net.joinRoom(' k7p-m4 ');
  await settle();
  const [peer] = peers();
  peer.emit('open', 'guest');
  assert.deepEqual(peer.links.map((link) => link.peer), [`${NETWORK.ROOM_PREFIX}K7PM4`, `${NETWORK.ROOM_PREFIX}K7PM4`]);
  peer.links.forEach((link) => { link.open = true; link.emit('open'); });
  assert.deepEqual(await joined, { roomCode: 'K7PM4', peerId: 'guest', hostPeerId: `${NETWORK.ROOM_PREFIX}K7PM4` });
  net.disconnect();
});

test('task 42 comp. 3: o código antigo não abre conexão', async () => {
  FakePeer.created = [];
  await assert.rejects(new PeerNetwork().joinRoom('D-ABC234'), { message: INVALID_MESSAGE });
  assert.equal(peers().length, 0);
});

test('task 42 comp. 2: o campo não corta um código colado com espaços e traço', () => {
  const field = createFakeDocument(readIndexHtml()).getElementById('room-code-input');
  const limit = field.getAttribute('maxlength');
  assert.ok(limit === null || Number(limit) >= '  k7p - m4  '.length, `maxlength="${limit}"`);
});

test('task 42 comp. 4: com o id em uso o host sorteia outro código, sem erro, até a quinta tentativa', async (t) => {
  const seen = startRoom(t);
  for (let attempt = 1; attempt <= 4; attempt++) {
    await failLast();
    assert.equal(peers().length, attempt + 1);
    assert.deepEqual(alive(), [peers().at(-1)], 'só o Peer novo fica aberto');
  }
  assert.equal(new Set(peers().map(codeOf)).size, 5);
  const last = peers().at(-1);
  last.emit('open', last.id);
  await settle();
  assert.match(codeOf(last), CODE_PATTERN);
  assert.deepEqual(seen.result, { roomCode: codeOf(last), peerId: last.id, mode: 'chaos' });
  assert.equal(seen.net.roomCode, codeOf(last));
  assert.deepEqual([seen.errors, seen.rejection], [[], null]);
});

test('task 42 comp. 4: depois da quinta tentativa vale o erro de hoje', async (t) => {
  const seen = startRoom(t);
  for (let attempt = 1; attempt <= 5; attempt++) await failLast();
  assert.equal(peers().length, 5);
  assert.equal(seen.rejection?.type, 'unavailable-id');
  assert.deepEqual(seen.errors, ['unavailable-id']);
  assert.ok(alive().length <= 1);
});

test('task 42 comp. 4: outro tipo de erro não gera nova tentativa', async (t) => {
  for (const type of ['network', 'server-error', 'browser-incompatible']) {
    await t.test(type, async (sub) => {
      const seen = startRoom(sub);
      await failLast(type);
      assert.equal(peers().length, 1);
      assert.equal(seen.rejection?.type, type);
      assert.deepEqual(seen.errors, [type]);
    });
  }
});

test('task 42 Nunca: cancelar durante a nova tentativa não abre sala depois', async (t) => {
  for (const [label, failuresBefore] of [['antes do primeiro erro', 0], ['com a nova tentativa em curso', 1]]) {
    await t.test(label, async (sub) => {
      const seen = startRoom(sub);
      for (let i = 0; i < failuresBefore; i++) await failLast();
      seen.net.disconnect();
      const count = peers().length;
      for (const peer of [...peers()]) {
        peer.emit('error', failure('unavailable-id'));
        peer.emit('open', peer.id);
      }
      await settle();
      assert.equal(peers().length, count, 'nenhum Peer novo');
      assert.deepEqual(alive(), []);
      assert.deepEqual([seen.result, seen.ready], [null, []]);
    });
  }
});

test('task 42 Nunca: "Sair" durante a nova tentativa não mostra a sala depois', async (t) => {
  const room = createRoom(t);
  const host = room.open(HOST);
  FakePeer.created = [];
  host.game.net = new PeerNetwork();
  room.as(host, () => { host.game._createRoom({ name: 'Hugo', mode: 'chaos', objective: 'deathmatch', matchMinutes: 5 }); });
  await failLast();
  assert.equal(peers().length, 2);
  room.as(host, () => host.game._leaveMatch());
  room.as(host, () => peers().at(-1).emit('open', peers().at(-1).id));
  await settle();
  assert.deepEqual(alive(), []);
  assert.equal(isVisible(host.document.getElementById('lobby-overlay')), false);
});

test('task 42 comp. 1: o host vê o mesmo código de 5 caracteres na sala, na partida e na pausa', async (t) => {
  const room = createRoom(t);
  const host = room.open(HOST);
  FakePeer.created = [];
  host.game.net = new PeerNetwork();
  let creating;
  room.as(host, () => {
    creating = host.game._createRoom({ name: 'Hugo', mode: 'normal', objective: 'deathmatch', matchMinutes: 5 });
    peers()[0].emit('open', peers()[0].id);
  });
  await creating;
  const code = codeOf(peers()[0]);
  assert.match(code, CODE_PATTERN);
  assert.equal(textOf(host, 'lobby-room-code').split(' · ')[0], code);
  await playMatch(room, host);
  assert.equal(textOf(host, 'hud-room-code').split(' · ')[0], code);
  assert.equal(textOf(host, 'pause-room-code').split(' · ')[0], code);
});

test('task 42 comp. 3, 5 e 6: a tela do convidado, do código antigo até a troca de sala', async (t) => {
  const room = createRoom(t);
  const guest = room.open('peer-bia');
  const title = () => textOf(guest, 'lobby-room-code');
  const join = () => room.run(guest, (game) => game._joinRoom({ name: 'Bia', code: ROOM_CODE }));
  const receive = (extra) => room.run(guest, (game) => game._onEventMessage(HOST,
    { type: MSG.LOBBY_STATE, phase: 'waiting', players: [], ...extra }));

  await t.test('comp. 3: o código antigo mostra a mensagem', async () => {
    const fake = guest.game.net;
    guest.game.net = new PeerNetwork();
    await room.run(guest, (game) => game._joinRoom({ name: 'Bia', code: 'D-ABC234' }));
    guest.game.net = fake;
    assert.ok(textOf(guest, 'menu-status').includes(INVALID_MESSAGE), textOf(guest, 'menu-status'));
  });
  await t.test('comp. 5: antes do valor do host a sala não afirma um modo', async () => {
    await join();
    assert.ok(title().includes(ROOM_CODE), title());
    assert.doesNotMatch(title(), ANY_MODE);
  });
  await t.test('comp. 5: cada modo que o host envia aparece na sala', async () => {
    for (const [mode, label] of MODES) {
      await receive({ roomMode: mode });
      assert.ok(title().startsWith(`${ROOM_CODE} · ${label}`), title());
    }
  });
  await t.test('comp. 6: sem roomMode válido vale o último modo recebido', async () => {
    await receive({ roomMode: 'chaos' });
    for (const extra of [{}, { roomMode: '' }, { roomMode: null }, { roomMode: 'outro' }, { roomMode: 'toString' }]) {
      await receive(extra);
      assert.equal(guest.game._roomMode, 'chaos', JSON.stringify(extra));
      assert.ok(title().includes('Caos'), JSON.stringify(extra));
    }
  });
  await t.test('comp. 5: o modo da sala anterior não aparece na sala nova', async () => {
    await room.run(guest, (game) => game._leaveMatch());
    await join();
    assert.doesNotMatch(title(), ANY_MODE);
  });
});

test('task 42 comp. 5: o convidado mostra o modo do host na sala, na partida e na pausa', async (t) => {
  const room = createRoom(t);
  const host = await room.host({ mode: 'chaos' });
  const guest = await room.join('peer-bia');
  const expected = `${ROOM_CODE} · Caos`;
  assert.ok(textOf(guest, 'lobby-room-code').startsWith(expected), textOf(guest, 'lobby-room-code'));
  await playMatch(room, host);
  assert.ok(textOf(guest, 'hud-room-code').startsWith(expected), textOf(guest, 'hud-room-code'));
  assert.equal(textOf(guest, 'pause-room-code'), textOf(guest, 'hud-room-code'));
  // Quem entra com a partida em curso recebe o modo só pelo WELCOME.
  const late = await room.join('peer-caio');
  assert.ok(textOf(late, 'hud-room-code').startsWith(expected), textOf(late, 'hud-room-code'));
});

test('task 42 comp. 7: os textos de exemplo mostram o formato novo', () => {
  const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
  for (const name of ['index.html', 'README.md']) assert.doesNotMatch(read(name), /\b[DCN]-[A-Z0-9]{6}\b/, name);
  const field = createFakeDocument(readIndexHtml()).getElementById('room-code-input');
  assert.match(field.getAttribute('placeholder'), /\b[A-HJ-NP-Z2-9]{5}\b/);
  assert.doesNotMatch(field.getAttribute('placeholder'), /[DCN]-/);
});
