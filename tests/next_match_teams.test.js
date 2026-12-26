// Task 38, comportamentos 14 a 18: os times entre as partidas e a saída do host.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isVisible } from './fake_menu_dom.js';
import { click, controlsWith, createRoom, decide, endMatch, fromHost, HOST, indifferent, MSG, option, overlayOf,
  playMatch } from './next_match_room.js';

const FOUR = ['peer-bia', 'peer-caio', 'peer-duda'];
const TWO_BY_TWO = { size: 2, colorId: 'blue' };

async function teamRoom(t, { teams = TWO_BY_TWO, guests = FOUR } = {}) {
  const room = createRoom(t);
  const host = await room.host({ teams });
  const others = [];
  for (const id of guests) others.push(await room.join(id));
  await playMatch(room, host);
  return { room, host, guests: others };
}

// Termina a partida e começa a seguinte, no mesmo mapa, com o objetivo que o host e um convidado escolhem.
async function nextMatch(room, host, objective) {
  await endMatch(room, host);
  decide(room, [host], { objective });
  click(room, host, 'Começar agora');
  for (const peer of room.peers.values()) room.as(peer, () => peer.game._resetRuleRound());
}

const members = (peer) => [...(peer.game.teamState?.members ?? [])].sort(([a], [b]) => a.localeCompare(b));
const teamIds = (peer) => [...peer.game.players.values()].map((p) => p.teamId ?? null);
const present = (peer) => [...peer.game.players.keys()].sort();
const allies = (list) => [0, 1].map((team) => list.filter(([, t]) => t === team).map(([id]) => id).sort())
  .filter((group) => group.length).sort((a, b) => a[0].localeCompare(b[0]));
const warnings = (peer, ...words) => ['p', 'span', 'div', 'small', 'strong', 'output']
  .flatMap((tag) => overlayOf(peer).querySelectorAll(tag))
  .filter((node) => isVisible(node) && words.every((word) => node.textContent.includes(word)) &&
    !node.querySelector('button') && !node.querySelector('input'));

test('os times continuam os mesmos entre as partidas', async (t) => {
  const { room, host, guests: [bia] } = await teamRoom(t);
  const before = members(host);
  assert.equal(before.length, 4);
  await nextMatch(room, host, 'Mata-mata');
  assert.deepEqual([members(host), members(bia)], [before, before]);
});

for (const [label, objective] of [['Gun Game', 'gungame'], ['Caça ao Líder', 'leader_hunt']]) {
  test(`comp. 14: ${label} guarda os times e o Mata-mata seguinte os devolve`, async (t) => {
    const { room, host, guests: [bia] } = await teamRoom(t);
    const before = members(host);
    await nextMatch(room, host, label);
    assert.equal(bia.game._matchObjective, objective);
    assert.deepEqual([teamIds(host), teamIds(bia)], [Array(4).fill(null), Array(4).fill(null)]);
    await nextMatch(room, host, 'Mata-mata');
    assert.deepEqual([members(host), members(bia), host.game.teamState.size], [before, before, 2]);
  });
}

test('comp. 14 e 17: a 5ª pessoa do Gun Game ganha time no Mata-mata, e a saída dela a remove', async (t) => {
  const { room, host, guests: [bia, caio, duda] } = await teamRoom(t);
  const before = allies(members(host));
  await nextMatch(room, host, 'Gun Game');
  const eva = await room.join('peer-eva');
  await nextMatch(room, host, 'Mata-mata');
  assert.equal(host.game.teamState.size, 3);
  for (const peer of [host, bia, eva]) {
    assert.equal(teamIds(peer).filter((team) => team !== null).length, 5, peer.id);
  }
  for (const group of before) {
    assert.equal(new Set(group.map((id) => host.game.players.get(id).teamId)).size, 1, group.join());
  }
  room.sent.length = 0;
  await room.drop(eva);
  assert.equal(host.game.players.has('peer-eva'), false);
  assert.equal(bia.game.players.has('peer-eva'), false);
  assert.deepEqual(members(host).map(([id]) => id), ['peer-bia', 'peer-caio', 'peer-duda', HOST]);
  await endMatch(room, host);
  for (const peer of [host, bia, caio, duda]) click(room, peer, 'Jogar novamente');
  room.advance(3.5);
  assert.equal(host.game._matchEnded, false, 'quem saiu ainda conta como eleitor');
});

test('comp. 17: quem está na partida sem time e sai é removido no host', async (t) => {
  const { room, host, guests: [bia] } = await teamRoom(t);
  await nextMatch(room, host, 'Gun Game');
  const eva = await room.join('peer-eva');
  assert.equal(host.game.players.get('peer-eva')?.teamId ?? null, null);
  await room.drop(eva);
  assert.deepEqual([host.game.players.has('peer-eva'), bia.game.players.has('peer-eva')], [false, false]);
});

test('comp. 17: quem a sala recusou não gera remoção', async (t) => {
  const { room, host } = await teamRoom(t);
  await room.ghost('peer-eva');
  assert.equal(fromHost(room, MSG.ROOM_FULL).length, 1);
  room.sent.length = 0;
  host.game.net.connections.delete('peer-eva');
  await room.run(host, (game) => game._onPeerDisconnected('peer-eva'));
  assert.equal(fromHost(room, MSG.PLAYER_LEFT).length, 0);
});

test('comp. 14 e 15: com 9 presentes e times guardados, o Mata-mata começa sem times', async (t) => {
  const { room, host, guests: [bia] } = await teamRoom(t);
  await nextMatch(room, host, 'Gun Game');
  for (const n of [5, 6, 7, 8, 9]) await room.ghost(`peer-extra${n}`);
  await nextMatch(room, host, 'Mata-mata');
  assert.deepEqual([host.game._matchObjective, host.game.players.size, bia.game.players.size], ['deathmatch', 9, 9]);
  assert.deepEqual([teamIds(host), teamIds(bia)], [Array(9).fill(null), Array(9).fill(null)]);
});

test('comp. 14 e 16: o Golpe cria times numa sala livre, e o modo seguinte volta a ser individual', async (t) => {
  const { room, host, guests: [bia] } = await teamRoom(t, { teams: null });
  assert.equal(host.game.teamState, null);
  await nextMatch(room, host, 'Golpe de Estado');
  assert.deepEqual([host.game._matchObjective, host.game.teamState?.size], ['coup', 2]);
  assert.equal([...teamIds(host), ...teamIds(bia)].includes(null), false);
  await nextMatch(room, host, 'Zona Móvel');
  assert.deepEqual([host.game.teamState, bia.game.teamState], [null, null]);
  assert.deepEqual([teamIds(host), teamIds(bia)], [Array(4).fill(null), Array(4).fill(null)]);
  room.sent.length = 0;
  await room.ghost('peer-eva');
  assert.deepEqual([fromHost(room, MSG.ROOM_FULL).length, present(host).includes('peer-eva')], [0, true]);
});

test('comp. 14 e 15: com 8 pessoas o Golpe vale, com times de 4', async (t) => {
  const { room, host } = await teamRoom(t, { teams: null, guests: ['peer-bia'] });
  for (const n of [3, 4, 5, 6, 7, 8]) await room.ghost(`peer-extra${n}`);
  await endMatch(room, host);
  click(room, host, 'Golpe de Estado');
  assert.equal(warnings(host, 'Golpe', 'Mata-mata').length, 0);
  click(room, host, 'Começar agora');
  assert.deepEqual([host.game._matchObjective, host.game.teamState?.size, teamIds(host).filter((id) => id !== null).length],
    ['coup', 4, 8]);
});

test('comp. 15: com 9 pessoas o Golpe vencedor vira Mata-mata, e a tela avisa antes do fim', async (t) => {
  const { room, host, guests: [bia] } = await teamRoom(t, { teams: null, guests: ['peer-bia'] });
  for (const n of [3, 4, 5, 6, 7, 8, 9]) await room.ghost(`peer-extra${n}`);
  await endMatch(room, host);
  assert.equal(warnings(bia, 'Golpe', 'Mata-mata').length, 0);
  click(room, bia, 'Golpe de Estado');
  indifferent(room, bia, 'map');
  assert.ok(warnings(bia, 'Golpe', 'Mata-mata').length > 0, 'sem aviso');
  assert.equal(host.game._matchEnded, true);
  click(room, host, 'Começar agora');
  assert.deepEqual([host.game._matchObjective, bia.game._matchObjective, host.game.teamState], ['deathmatch', 'deathmatch', null]);
});

test('comp. 18: se o host sai na tela de fim, a votação fecha, o contador para e dá para sair', async (t) => {
  const { room, host, guests: [bia] } = await teamRoom(t, { teams: null, guests: ['peer-bia'] });
  await endMatch(room, host);
  const running = overlayOf(bia).textContent;
  room.advance(2);
  assert.notEqual(overlayOf(bia).textContent, running, 'o contador não andava antes da saída');
  room.peers.delete(HOST);
  host.game.running = false;
  room.as(host, () => host.game._resetRuleRound());
  await room.run(bia, (game) => game._onPeerDisconnected(HOST));
  assert.match(overlayOf(bia).textContent, /O host saiu/);
  const stopped = overlayOf(bia).textContent;
  room.advance(5);
  assert.equal(overlayOf(bia).textContent, stopped);
  room.sent.length = 0;
  room.as(bia, () => ['Gun Game', 'Jogar novamente'].flatMap((label) => controlsWith(bia, label)).forEach((node) => node.click()));
  assert.equal(room.sent.filter((entry) => entry.msg.type === MSG.NEXT_MATCH_CAST).length, 0);
  room.as(bia, () => option(bia, 'Sair da sala').click());
  assert.deepEqual([bia.game.inMatch, isVisible(overlayOf(bia))], [false, false]);
});
