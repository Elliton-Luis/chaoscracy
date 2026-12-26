// Task 38: a votação da próxima partida ligada ao jogo, à tela e à rede.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isVisible, PROFILE_KEY } from './fake_menu_dom.js';
import { click, createRoom, decide, endMatch, finishedMatch, fromHost, HOST, indifferent, mapVotes, MSG, option, controlsWith, overlayOf, playing, playMatch, PREVIOUS_MAP, screenOpen, starts, stateOf } from './next_match_room.js';

// ---- Tela da votação ----

test('comp. 6: host e convidado veem as três linhas; só o host vê "Começar agora"', async (t) => {
  const { host, guests: [guest] } = await finishedMatch(t);
  for (const peer of [host, guest]) {
    assert.ok(screenOpen(peer), peer.id);
    for (const label of ['Mesmo mapa', 'Outro mapa', 'Mata-mata', 'CTF', 'Gun Game', 'Caça ao Líder', 'Zona Móvel',
      'Golpe de Estado', 'FPS', 'Democracia', 'Caos']) option(peer, label);
    assert.equal(controlsWith(peer, 'Tanto faz').length, 3, peer.id);
    assert.equal(controlsWith(peer, 'Votar Mapa').length, 0, peer.id);
  }
  assert.equal(controlsWith(host, 'Começar agora').length, 1);
  assert.equal(controlsWith(guest, 'Começar agora').length, 0);
});

test('comp. 6: a contagem aparece para todos, a minha escolha fica marcada e a mensagem não leva nomes', async (t) => {
  const { room, host, guests: [bia, caio] } = await finishedMatch(t, { guests: ['peer-bia', 'peer-caio'], mode: 'democracy' });
  const marks = (peer) => {
    const node = option(peer, 'Gun Game');
    return JSON.stringify([node.className, node.getAttribute('aria-pressed'), node.getAttribute('aria-checked'),
      node.getAttribute('data-selected'), Boolean(node.querySelector('input')?.checked)]);
  };
  assert.doesNotMatch(option(caio, 'Gun Game').textContent, /2/);
  click(room, bia, 'Gun Game');
  click(room, host, 'Gun Game');
  for (const peer of [host, bia, caio]) assert.match(option(peer, 'Gun Game').textContent, /2/, peer.id);
  assert.notEqual(marks(bia), marks(caio));
  const states = fromHost(room, MSG.NEXT_MATCH_STATE);
  assert.ok(states.length > 0, 'sem NEXT_MATCH_STATE');
  assert.doesNotMatch(JSON.stringify(states), /peer-|Hugo/);
});

test('comp. 12: as opções são botões ou campos que o teclado alcança', async (t) => {
  const { guests: [guest] } = await finishedMatch(t);
  for (const label of ['Mesmo mapa', 'Gun Game', 'Caos', 'Jogar novamente']) {
    const node = option(guest, label);
    assert.ok(node.tagName === 'BUTTON' || node.querySelector('input'), label);
  }
});

test('comp. 5: CTF com FPS mostra o aviso antes do fim e começa em Mata-mata', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  const sentences = () => ['p', 'span', 'div', 'small', 'strong', 'output'].flatMap((tag) =>
    overlayOf(guest).querySelectorAll(tag)).filter((node) => isVisible(node) && /CTF/.test(node.textContent) &&
    /Mata-mata/.test(node.textContent) && !node.querySelector('button') && !node.querySelector('input'));
  assert.equal(sentences().length, 0);
  click(room, guest, 'CTF');
  click(room, guest, 'FPS');
  assert.ok(sentences().length > 0, 'sem aviso');
  assert.equal(starts(room).length, 0);
  click(room, host, 'Começar agora');
  assert.deepEqual(stateOf(guest), playing(PREVIOUS_MAP, 'deathmatch', 'normal'));
});

// ---- Tempo ----

test('comp. 2: sem todos os votos a partida começa aos 25 s, uma vez', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  click(room, guest, 'Mesmo mapa');
  room.advance(24.5);
  assert.equal(starts(room).length, 0);
  room.advance(1.1);
  assert.equal(starts(room).length, 1);
  assert.deepEqual([stateOf(host), stateOf(guest)],
    [playing(PREVIOUS_MAP, 'deathmatch', 'normal'), playing(PREVIOUS_MAP, 'deathmatch', 'normal')]);
});

test('comp. 2: com todos votando nas três linhas a votação acaba em 3 s', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  click(room, host, 'Jogar novamente');
  click(room, guest, 'Jogar novamente');
  room.advance(2.5);
  assert.equal(starts(room).length, 0);
  room.advance(1);
  assert.equal(starts(room).length, 1);
});

test('comp. 2: com uma linha sem voto a votação não encurta', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  click(room, host, 'Jogar novamente');
  click(room, guest, 'Mesmo mapa');
  click(room, guest, 'Gun Game');
  room.advance(10);
  assert.equal(starts(room).length, 0);
});

test('comp. 2: o voto trocado antes do fim é o que vale', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  click(room, guest, 'Gun Game');
  click(room, guest, 'Zona Móvel');
  click(room, host, 'Começar agora');
  assert.equal(guest.game._matchObjective, 'zone');
});

test('comp. 3 e 10: o host sozinho usa "Jogar novamente" e recomeça igual em 3 s', async (t) => {
  const { room, host } = await finishedMatch(t, { guests: [], mode: 'chaos', objective: 'zone' });
  click(room, host, 'Jogar novamente');
  room.advance(2.5);
  assert.equal(host.game._matchEnded, true);
  room.advance(1);
  assert.deepEqual(stateOf(host), playing(PREVIOUS_MAP, 'zone', 'chaos'));
});

// ---- Resultado ----

test('comp. 7: a partida nova começa com placar zerado em todos', async (t) => {
  const room = createRoom(t);
  const host = await room.host({ objective: 'leader_hunt' });
  const guest = await room.join('peer-bia');
  await playMatch(room, host);
  for (const peer of [host, guest]) {
    for (const player of peer.game.players.values()) Object.assign(player, { kills: 4, deaths: 2, damageDealt: 90 });
  }
  await endMatch(room, host);
  decide(room, [host, guest]);
  for (const peer of [host, guest]) {
    assert.deepEqual([...peer.game.players.values()].map((p) => [p.kills, p.deaths, p.damageDealt || 0, p.alive]),
      [[0, 0, 0, true], [0, 0, 0, true]], peer.id);
    assert.equal(overlayOf(peer).classList.contains('hidden'), true, peer.id);
  }
});

test('comp. 8 e 13: a sala FPS que vira Caos sorteia regras, e o convidado com código N- acompanha', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  decide(room, [host, guest], { rules: 'Caos', objective: 'CTF' });
  room.advance(0.5);
  assert.deepEqual([stateOf(host), stateOf(guest)],
    [playing(PREVIOUS_MAP, 'ctf', 'chaos'), playing(PREVIOUS_MAP, 'ctf', 'chaos')]);
  assert.ok(host.game._ruleRound.nextVoteAt > 0, 'sem sorteio de regras');
  assert.equal(starts(room)[0].roomMode, 'chaos');
});

test('comp. 8: a sala FPS que vira Democracia abre a votação de regras', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  decide(room, [host, guest], { rules: 'Democracia' });
  assert.deepEqual([host.game._ruleVoteOpen, guest.game._ruleVoteOpen, guest.game._roomMode], [true, true, 'democracy']);
});

test('comp. 7, 8 e 13: a sala Caos que vira FPS perde as regras, e o convidado com código C- acompanha', async (t) => {
  const room = createRoom(t);
  const host = await room.host({ mode: 'chaos' });
  const guest = await room.join('peer-bia');
  await playMatch(room, host);
  room.advance(0.5);
  await endMatch(room, host);
  room.sent.length = 0;
  decide(room, [host, guest], { rules: 'FPS' });
  room.advance(1);
  assert.deepEqual([host.game._roomMode, guest.game._roomMode], ['normal', 'normal']);
  for (const peer of [host, guest]) {
    assert.deepEqual([peer.game._ruleRound.activeRules.length ?? peer.game._ruleRound.activeRules.size,
      peer.game._ruleRound.nextVoteAt, peer.game._ruleVoteState, peer.game._ruleVoteOpen], [0, 0, null, false], peer.id);
  }
  assert.equal(fromHost(room, MSG.RULE_VOTE_STATE).length, 0);
});

test('comp. 3, 4 e 13: "Outro mapa" abre a votação de mapa com o modo novo e sem o mapa anterior', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  decide(room, [host, guest], { map: 'Outro mapa', objective: 'CTF', rules: 'Democracia' });
  assert.equal(starts(room).length, 0);
  assert.deepEqual(mapVotes(room).map((msg) => msg.roomMode), ['democracy']);
  assert.deepEqual([host.game._lobbyPhase, guest.game._lobbyPhase, guest.game._roomMode], ['voting', 'voting', 'democracy']);
  assert.deepEqual([screenOpen(host), screenOpen(guest)], [false, false]);
  // Sorteio no começo da lista, que o mapa anterior não pode ocupar.
  t.mock.method(Math, 'random', () => 0);
  await room.run(host, (game) => { game._mapVotes.clear(); game.mapData.id = PREVIOUS_MAP; game._hostFinishMapVote(); });
  const [start] = starts(room);
  assert.notEqual(start.mapId, PREVIOUS_MAP);
  assert.deepEqual([start.objective, start.roomMode], ['ctf', 'democracy']);
  assert.deepEqual([guest.game._matchObjective, guest.game._roomMode], ['ctf', 'democracy']);
});

test('comp. 4: o mapa anterior não sai no sorteio, mesmo quando é o primeiro da lista', async (t) => {
  const room = createRoom(t);
  const host = await room.host();
  await playMatch(room, host, 'arena_01');
  await endMatch(room, host);
  decide(room, [host], { map: 'Outro mapa' });
  t.mock.method(Math, 'random', () => 0);
  await room.run(host, (game) => game._hostFinishMapVote());
  assert.notEqual(host.game.mapData.id, 'arena_01');
});

test('comp. 11: a sala mostra o modo novo e o perfil salvo não muda', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  const saved = [host, guest].map((peer) => peer.storage.getItem(PROFILE_KEY));
  decide(room, [host, guest], { rules: 'Caos' });
  assert.deepEqual([host, guest].map((peer) => peer.storage.getItem(PROFILE_KEY)), saved);
  // A votação seguinte parte do modo novo: sem voto, ele continua.
  await endMatch(room, host);
  room.advance(25.6);
  assert.deepEqual([host.game._roomMode, guest.game._roomMode], ['chaos', 'chaos']);
});

test('comp. 13: quem entra com código N- numa sala que virou Democracia usa o modo do WELCOME', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  decide(room, [host, guest], { rules: 'Democracia', objective: 'CTF' });
  for (const peer of [host, guest]) room.as(peer, () => peer.game._resetRuleRound());
  const late = await room.join('peer-caio');
  assert.deepEqual([late.game._roomMode, late.game._matchObjective], ['democracy', 'ctf']);
  assert.equal(fromHost(room, MSG.WELCOME).at(-1).roomMode, 'democracy');
});

test('comp. 13: LOBBY_STATE e MAP_CHANGE levam roomMode e o convidado o aplica antes do objetivo', async (t) => {
  const room = createRoom(t);
  const host = await room.host({ mode: 'democracy', objective: 'ctf' });
  const guest = await room.join('peer-bia');
  assert.equal(fromHost(room, MSG.LOBBY_STATE).at(-1).roomMode, 'democracy');
  assert.deepEqual([guest.game._roomMode, guest.game._matchObjective], ['democracy', 'ctf']);
  await playMatch(room, host);
  room.sent.length = 0;
  guest.game._roomMode = 'normal';
  await room.run(host, (game) => { game._hostStartMapVote(); game._hostFinishMapVote(); });
  assert.equal(fromHost(room, MSG.MAP_CHANGE).at(-1).roomMode, 'democracy');
  assert.equal(guest.game._roomMode, 'democracy');
});

test('comp. 13 (task 42 comp. 6): sem o campo roomMode o convidado mantém o modo que o host enviou', async (t) => {
  const room = createRoom(t);
  const host = await room.host({ mode: 'chaos', objective: 'ctf' });
  const guest = await room.join('peer-bia');
  await room.run(guest, (game) => game._onEventMessage(HOST,
    { type: MSG.LOBBY_STATE, objective: 'ctf', phase: 'waiting', players: [] }));
  assert.equal(fromHost(room, MSG.LOBBY_STATE).at(-1).roomMode, 'chaos');
  assert.deepEqual([host.game._roomMode, guest.game._roomMode, guest.game._matchObjective], ['chaos', 'chaos', 'ctf']);
});

// ---- Quem entra e quem sai ----

test('comp. 9 e corrida: quem sai com o voto decisivo deixa de contar', async (t) => {
  const { room, host, guests: [bia, caio] } = await finishedMatch(t, { guests: ['peer-bia', 'peer-caio'] });
  click(room, caio, 'Gun Game');
  indifferent(room, bia, 'objective');
  await room.drop(caio);
  click(room, host, 'Começar agora');
  assert.equal(bia.game._matchObjective, 'deathmatch');
});

test('comp. 2 e 9: se quem faltava sai, a votação acaba em 3 s', async (t) => {
  const { room, host, guests: [bia, caio] } = await finishedMatch(t, { guests: ['peer-bia', 'peer-caio'] });
  click(room, host, 'Jogar novamente');
  click(room, bia, 'Jogar novamente');
  await room.drop(caio);
  room.advance(3.5);
  assert.equal(starts(room).length, 1);
});

test('comp. 9: quem entra durante a votação vê a tela e o voto dele conta', async (t) => {
  const { room, host, guests: [bia] } = await finishedMatch(t);
  room.advance(1);
  const late = await room.join('peer-caio');
  room.advance(0.2);
  assert.ok(screenOpen(late), 'sem a tela');
  click(room, late, 'Gun Game');
  click(room, host, 'Começar agora');
  assert.deepEqual([bia.game._matchObjective, late.game._matchObjective, late.game.inMatch], ['gungame', 'gungame', true]);
});

test('corrida: quem entra entre o resultado e o começo da partida entra na partida nova', async (t) => {
  const { room, host, guests: [bia] } = await finishedMatch(t);
  decide(room, [host, bia], { map: 'Outro mapa', rules: 'Caos' });
  const late = await room.join('peer-caio');
  assert.deepEqual([late.game._lobbyPhase, late.game._roomMode, screenOpen(late)], ['voting', 'chaos', false]);
  await room.run(host, (game) => game._hostFinishMapVote());
  assert.equal(starts(room).length, 1);
  assert.deepEqual(stateOf(late), stateOf(host));
});

// ---- Nunca e corridas ----

test('corrida: "Começar agora" no último segundo começa uma só partida', async (t) => {
  const { room, host } = await finishedMatch(t);
  room.advance(24.5);
  const button = option(host, 'Começar agora');
  room.as(host, () => { button.click(); button.click(); });
  room.flush();
  room.advance(5);
  assert.equal(starts(room).length + mapVotes(room).length, 1);
});

test('corrida e Nunca: o voto que chega depois do fim é ignorado', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  click(room, guest, 'Gun Game');
  const late = room.sent.find((entry) => entry.msg.type === MSG.NEXT_MATCH_CAST)?.msg;
  assert.ok(late, 'o convidado não mandou NEXT_MATCH_CAST');
  click(room, host, 'Começar agora');
  room.sent.length = 0;
  await room.run(host, (game) => game._onEventMessage(guest.id, structuredClone(late)));
  room.advance(4);
  assert.deepEqual([starts(room).length, mapVotes(room).length, fromHost(room, MSG.NEXT_MATCH_STATE).length], [0, 0, 0]);
  assert.equal(screenOpen(host), false);
  // O voto atrasado não passa para a votação seguinte.
  await endMatch(room, host);
  assert.doesNotMatch(option(host, 'Gun Game').textContent, /1/);
});

test('Nunca: a votação seguinte é uma só, limpa, com 25 s', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  decide(room, [host, guest], { objective: 'Gun Game' });
  await endMatch(room, host);
  room.sent.length = 0;
  room.advance(24.5);
  assert.equal(starts(room).length, 0);
  room.advance(1.1);
  assert.equal(starts(room).length, 1);
});

test('Nunca: o host ignora valor desconhecido no voto do convidado', async (t) => {
  const { room, host, guests: [guest] } = await finishedMatch(t);
  click(room, guest, 'Gun Game');
  const real = room.sent.find((entry) => entry.msg.type === MSG.NEXT_MATCH_CAST)?.msg;
  assert.ok(real, 'o convidado não mandou NEXT_MATCH_CAST');
  // Troca cada valor do voto real por lixo, sem depender do formato da mensagem.
  const spoil = (value, key) => {
    if (key === 'type') return value;
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, spoil(v, k)]));
    return 'banana';
  };
  await room.run(host, (game) => {
    game._onEventMessage(guest.id, spoil(real));
    game._onEventMessage(guest.id, { type: MSG.NEXT_MATCH_CAST });
  });
  click(room, host, 'Começar agora');
  const { objective, roomMode } = stateOf(host);
  assert.ok(['gungame', 'deathmatch'].includes(objective), objective);
  assert.equal(roomMode, 'normal');
});

test('Nunca: o convidado não decide o resultado sozinho', async (t) => {
  const { room, guests: [guest] } = await finishedMatch(t);
  click(room, guest, 'Jogar novamente');
  // O convidado deixa de receber do host: sozinho, ele não começa nada, por mais que espere.
  room.peers.delete(guest.id);
  t.after(() => { guest.game.running = false; });
  room.sent.length = 0;
  room.advance(30);
  assert.equal(guest.game._matchEnded, true);
  assert.equal(room.sent.filter((e) => e.from === guest.id && [MSG.MATCH_START, MSG.MAP_CHANGE, MSG.LOBBY_TO_VOTE].includes(e.msg.type)).length, 0);
});

test('Nunca: o mapa de teste não mostra a votação', (t) => {
  const room = createRoom(t);
  const solo = room.open(HOST);
  room.as(solo, () => solo.game._startTestRange({ name: 'Hugo' }));
  room.as(solo, () => solo.game._hostEndMatch());
  room.advance(1);
  assert.equal(screenOpen(solo), false);
});
