import assert from 'node:assert/strict';
import test from 'node:test';
import { FlagRound } from '../src/flag_mode.js';
import { shouldDetonateNear } from '../src/proximity_fuse.js';
import { ZoneRound } from '../src/zone_round.js';

// Import dinâmico: sem o módulo, cada teste falha sozinho e os outros continuam.
const teams = await import('../src/teams.js').catch((error) => ({ loadError: error }));
const need = (name) => {
  if (teams.loadError) throw teams.loadError;
  return teams[name];
};

function matchWith(size, ...ids) {
  const match = new (need('TeamMatch'))({ size, colorId: 'blue' });
  for (const id of ids) match.join(id);
  return match;
}
const teamsOf = (match, ...ids) => ids.map((id) => match.teamOf(id));

// ---- Configuração ----

test('interface: 8 cores em ordem de matiz, com passo de 45, e as constantes', () => {
  assert.deepEqual(need('TEAM_COLORS').map((c) => [c.id, c.label, c.hue]), [
    ['red', 'Vermelho', 0], ['amber', 'Âmbar', 45], ['lime', 'Lima', 90], ['green', 'Verde', 135],
    ['cyan', 'Ciano', 180], ['blue', 'Azul', 225], ['purple', 'Roxo', 270], ['pink', 'Rosa', 315],
  ]);
  assert.ok(need('TEAM_COLORS').every((c) => typeof c.hex === 'number'));
  assert.equal(need('DEFAULT_TEAM_COLOR'), 'blue');
  assert.deepEqual(need('TEAM_SIZES'), [2, 3, 4]);
  assert.deepEqual(need('TEAM_OBJECTIVES'), ['deathmatch', 'ctf', 'zone', 'coup']);
});

test('comp. 1: os três objetivos aceitam os tamanhos 2, 3 e 4', () => {
  for (const objective of ['deathmatch', 'ctf', 'zone']) {
    for (const size of [2, 3, 4]) {
      assert.deepEqual(need('normalizeTeamSettings')(objective, { size, colorId: 'red' }), { size, colorId: 'red' });
    }
  }
});

test('comp. 1 e Nunca: gungame, leader_hunt, tamanho 1 ou 5 e configuração ausente dão null', () => {
  const normalize = need('normalizeTeamSettings');
  for (const [objective, raw] of [
    ['gungame', { size: 2, colorId: 'red' }], ['leader_hunt', { size: 2, colorId: 'red' }],
    ['deathmatch', { size: 1, colorId: 'red' }], ['deathmatch', { size: 5, colorId: 'red' }],
    ['deathmatch', { colorId: 'red' }], ['deathmatch', null], ['deathmatch', undefined],
  ]) assert.equal(normalize(objective, raw), null, `${objective} ${JSON.stringify(raw)}`);
});

test('comp. 1: cor desconhecida, vazia ou ausente vira blue', () => {
  for (const colorId of ['brown', '', undefined]) {
    assert.deepEqual(need('normalizeTeamSettings')('ctf', { size: 3, colorId }), { size: 3, colorId: 'blue' });
  }
});

test('comp. 2: os pares opostos valem nos dois sentidos', () => {
  for (const [one, other] of [['red', 'cyan'], ['amber', 'blue'], ['lime', 'purple'], ['green', 'pink']]) {
    assert.equal(need('oppositeTeamColor')(one), other);
    assert.equal(need('oppositeTeamColor')(other), one);
  }
});

test('interface: areAllies pede dois jogadores diferentes com o mesmo time não nulo', () => {
  const allies = need('areAllies');
  assert.equal(allies({ id: 'a', teamId: 0 }, { id: 'b', teamId: 0 }), true);
  assert.equal(allies({ id: 'a', teamId: 1 }, { id: 'b', teamId: 1 }), true);
  assert.equal(allies({ id: 'a', teamId: 0 }, { id: 'b', teamId: 1 }), false);
  assert.equal(allies({ id: 'a', teamId: null }, { id: 'b', teamId: null }), false);
  assert.equal(allies({ id: 'a' }, { id: 'b' }), false);
  const self = { id: 'a', teamId: 0 };
  assert.equal(allies(self, self), false);
});

// ---- Distribuição ----

test('comp. 3: o primeiro vai para o time 0 e os seguintes alternam', () => {
  const match = matchWith(2);
  assert.deepEqual(['a', 'b', 'c', 'd'].map((id) => match.join(id)), [0, 1, 0, 1]);
  assert.deepEqual(match.counts(), [2, 2]);
});

test('comp. 3: com o mesmo número de jogadores, entra no time com menos pontos', () => {
  const match = matchWith(2, 'a', 'b');
  match.addPoints('a', 1);
  assert.equal(match.join('c'), 1);
});

test('comp. 3: o número de jogadores vem antes dos pontos', () => {
  const match = matchWith(3, 'a', 'b', 'c');
  match.addPoints('b', 9);
  assert.equal(match.join('d'), 1);
});

test('comp. 5 e Nunca: 2 x size enche a sala, o próximo recebe null e nenhum time passa de size', () => {
  for (const size of [2, 3, 4]) {
    const ids = Array.from({ length: 2 * size - 1 }, (_, i) => `p${i}`);
    const match = matchWith(size, ...ids);
    assert.equal(match.isFull, false, `size ${size}`);
    assert.notEqual(match.join('last'), null);
    assert.equal(match.isFull, true);
    assert.equal(match.join('extra'), null);
    assert.equal(match.teamOf('extra'), null);
    assert.deepEqual(match.counts(), [size, size]);
  }
});

test('interface: id repetido devolve o time atual, mesmo com a sala cheia', () => {
  const match = matchWith(2, 'a', 'b', 'c', 'd');
  assert.equal(match.join('d'), 1);
  assert.deepEqual(match.counts(), [2, 2]);
});

test('interface: quem sai não tem time e libera a vaga', () => {
  const match = matchWith(2, 'a', 'b', 'c', 'd');
  match.leave('b');
  assert.equal(match.teamOf('b'), null);
  assert.deepEqual(match.counts(), [2, 1]);
  assert.equal(match.isFull, false);
  assert.equal(match.join('e'), 1);
});

test('comp. 6: com diferença de 2, o último que entrou no time maior passa para o menor', () => {
  const match = matchWith(2, 'a', 'b', 'c', 'd');
  match.leave('b');
  match.leave('d');
  assert.equal(match.balance(), 'c');
  assert.deepEqual(teamsOf(match, 'a', 'c'), [0, 1]);
  assert.deepEqual(match.counts(), [1, 1]);
});

test('comp. 6: com diferença de 1, ninguém muda', () => {
  const match = matchWith(2, 'a', 'b', 'c');
  assert.equal(match.balance(), null);
  assert.deepEqual(teamsOf(match, 'a', 'b', 'c'), [0, 1, 0]);
});

test('comp. 6: repete até a diferença ficar menor que 2', () => {
  const match = matchWith(4, 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h');
  for (const id of ['b', 'd', 'f', 'h']) match.leave(id);
  match.balance();
  assert.deepEqual(match.counts(), [2, 2]);
  assert.deepEqual(teamsOf(match, 'a', 'c', 'e', 'g'), [0, 0, 1, 1]);
});

test('comp. 7: balance(id) só muda esse jogador, e só se ele é o último do time maior', () => {
  const match = matchWith(3, 'a', 'b', 'c', 'd', 'e');
  match.leave('b');
  match.leave('d');
  assert.equal(match.balance('a'), null);
  assert.equal(match.balance('c'), null);
  assert.deepEqual(match.counts(), [3, 0]);
  assert.equal(match.balance('e'), 'e');
  assert.deepEqual(match.counts(), [2, 1]);
});

test('comp. 7: balance(id) com diferença de 1 devolve null', () => {
  const match = matchWith(2, 'a', 'b', 'c');
  assert.equal(match.balance('c'), null);
  assert.equal(match.teamOf('c'), 0);
});

test('comp. 8: quem muda de time vai para o fim da ordem de entrada', () => {
  const match = matchWith(3, 'a', 'b', 'c', 'd', 'e');
  match.leave('b');
  match.leave('d');
  match.balance('e');
  assert.deepEqual(match.snapshot().members, [['a', 0], ['c', 0], ['e', 1]]);
  match.join('f');
  match.leave('a');
  match.leave('c');
  match.balance();
  assert.deepEqual(teamsOf(match, 'e', 'f'), [1, 0]);
});

test('comp. 6 e 8: a ordem de quem passa de time é a ordem das mudanças', () => {
  const match = matchWith(3, 'a', 'b', 'c', 'd', 'e', 'f');
  match.leave('b');
  match.leave('d');
  match.balance();
  assert.deepEqual(match.snapshot().members, [['a', 0], ['c', 0], ['f', 1], ['e', 1]]);
});

// ---- Pontos e fim ----

test('interface: addPoints soma no time do jogador e recusa quem não está', () => {
  const match = matchWith(2, 'a', 'b');
  assert.equal(match.addPoints('b', 3), true);
  assert.equal(match.addPoints('a', 1), true);
  assert.equal(match.addPoints('x', 5), false);
  assert.deepEqual(match.snapshot().points, [1, 3]);
});

test('Nunca: o ponto fica no time quando o jogador sai ou muda', () => {
  const match = matchWith(2, 'a', 'b', 'c', 'd');
  match.addPoints('c', 2);
  match.addPoints('b', 1);
  match.leave('b');
  match.leave('d');
  match.balance();
  assert.deepEqual(match.snapshot().points, [2, 1]);
  match.leave('c');
  assert.deepEqual(match.snapshot().points, [2, 1]);
});

test('interface: snapshot traz configuração, membros na ordem, pontos e contagem', () => {
  const match = matchWith(2, 'a', 'b');
  assert.deepEqual(match.snapshot(), {
    size: 2, colorId: 'blue', members: [['a', 0], ['b', 1]], points: [0, 0], lockedCounts: null,
  });
});

test('comp. 14 e corrida: lockCounts guarda uma vez, e saída posterior não muda', () => {
  const match = matchWith(2, 'a', 'b', 'c');
  match.lockCounts();
  match.leave('c');
  match.lockCounts();
  assert.deepEqual(match.snapshot().lockedCounts, [2, 1]);
});

test('interface: restart zera pontos e contagem e mantém os jogadores', () => {
  const match = matchWith(2, 'a', 'b', 'c');
  match.addPoints('a', 4);
  match.lockCounts();
  match.restart();
  assert.deepEqual(match.snapshot().points, [0, 0]);
  assert.equal(match.snapshot().lockedCounts, null);
  assert.deepEqual(match.snapshot().members, [['a', 0], ['b', 1], ['c', 0]]);
});

test('comp. 15: vence quem tem mais pontos, mesmo com mais jogadores', () => {
  const match = matchWith(2, 'a', 'b', 'c');
  match.addPoints('a', 2);
  match.addPoints('b', 1);
  match.lockCounts();
  assert.deepEqual(match.result(), { winnerTeam: 0, points: [2, 1], lockedCounts: [2, 1], decidedBy: 'points' });
});

test('comp. 15: no empate de pontos vence quem tinha menos jogadores na contagem guardada', () => {
  const match = matchWith(2, 'a', 'b', 'c');
  match.lockCounts();
  match.leave('a');
  match.leave('c');
  assert.deepEqual(match.result(), { winnerTeam: 1, points: [0, 0], lockedCounts: [2, 1], decidedBy: 'fewer_players' });
});

test('comp. 15: contagens iguais, sem contagem ou time menor vazio dão empate', () => {
  const equal = matchWith(2, 'a', 'b');
  equal.lockCounts();
  const unlocked = matchWith(2, 'a', 'b', 'c');
  const empty = matchWith(2, 'a');
  empty.lockCounts();
  for (const match of [equal, unlocked, empty]) {
    const { winnerTeam, decidedBy } = match.result();
    assert.deepEqual({ winnerTeam, decidedBy }, { winnerTeam: null, decidedBy: 'draw' });
  }
});

// ---- FlagRound ----

const carrier = { id: 'a', x: 0, y: 0, z: 0, alive: true };
const carried = new Map([['a', carrier]]);

test('comp. 10: onPoints roda uma vez por passo que pontua, com o total do passo', () => {
  const calls = [];
  const round = new FlagRound({ x: 0, y: 0, z: 0 }, { onPoints: (...args) => calls.push(args) });
  round.take(carrier, 0);
  round.step(carried, 999, () => null);
  assert.deepEqual(calls, []);
  round.step(carried, 1000, () => null);
  round.step(carried, 4500, () => null);
  assert.deepEqual(calls, [['a', 1], ['a', 3]]);
  assert.deepEqual(round.snapshot().scores, [['a', 4]]);
});

test('comp. 13: FlagRound sem opções pontua como antes', () => {
  const round = new FlagRound({ x: 0, y: 0, z: 0 });
  round.take(carrier, 0);
  round.step(carried, 2000, () => null);
  assert.deepEqual(round.snapshot().scores, [['a', 2]]);
});

// ---- ZoneRound ----

const TEAMS = { a: 0, b: 1, c: 0, d: 1 };

// Rodada com a zona na tela no instante `shown`, com os quatro longe.
function zone({ withTeams = true } = {}) {
  const calls = [];
  const spots = [{ x: 0, y: 0, z: 0 }, { x: 40, y: 0, z: 0 }];
  const options = { teamOf: (id) => TEAMS[id] ?? null, onPoints: (...args) => calls.push(args) };
  const round = withTeams ? new ZoneRound(spots, () => 0, options) : new ZoneRound(spots, () => 0);
  const players = new Map(Object.keys(TEAMS).map((id) => [id, { id, x: 200, y: 0, z: 200, alive: true, isDummy: false }]));
  for (const id of players.keys()) round.addPlayer(id);
  round.step(players, 1000);
  round.step(players, 6000);
  round.step(players, 6000);
  const shown = 6000;
  const state = (ms = 0) => round.snapshot(shown + ms);
  const enter = (id) => Object.assign(players.get(id), { x: round.snapshot(shown).zone.x, z: round.snapshot(shown).zone.z });
  const leave = (id) => Object.assign(players.get(id), { x: 200, z: 200 });
  const at = (ms) => round.step(players, shown + ms);
  const scores = () => ['a', 'b', 'c', 'd'].map((id) => round.score(id));
  return { round, players, calls, state, enter, leave, at, scores };
}

test('comp. 11: um jogador domina e o time ganha 1 ponto por segundo', () => {
  const z = zone();
  z.enter('b');
  z.at(0);
  assert.deepEqual([z.state().holderTeam, z.state().holderId, z.state().contested], [1, 'b', false]);
  z.at(999);
  assert.deepEqual(z.calls, []);
  z.at(1000);
  assert.deepEqual(z.calls, [['b', 1]]);
});

test('comp. 11: a fração que sobra depois de um ponto não se perde', () => {
  const z = zone();
  z.enter('a');
  z.at(0);
  z.at(1500);
  z.at(2000);
  assert.deepEqual(z.calls, [['a', 1], ['a', 1]]);
});

test('comp. 11 e 12: dois aliados não disputam, o time ganha 1 e cada um ganha 1 no placar', () => {
  const z = zone();
  z.enter('a');
  z.enter('c');
  z.at(0);
  assert.equal(z.state().contested, false);
  assert.equal(z.state().holderTeam, 0);
  z.at(1000);
  assert.deepEqual(z.calls, [['a', 1]]);
  assert.deepEqual(z.scores(), [1, 0, 1, 0]);
});

test('comp. 11: o aliado dentro no passo que completa o segundo pontua; o que saiu não', () => {
  const z = zone();
  z.enter('a');
  z.at(0);
  z.enter('c');
  z.at(1000);
  assert.deepEqual(z.scores(), [1, 0, 1, 0]);
  z.leave('a');
  z.at(2000);
  assert.deepEqual(z.scores(), [1, 0, 2, 0]);
});

test('comp. 11: um passo com 3 segundos chama onPoints uma vez com 3', () => {
  const z = zone();
  z.enter('a');
  z.enter('c');
  z.at(0);
  z.at(3000);
  assert.deepEqual(z.calls, [['a', 3]]);
  assert.deepEqual(z.scores(), [3, 0, 3, 0]);
});

test('comp. 12: os dois times dentro disputam, sem dono e sem ponto', () => {
  const z = zone();
  z.enter('a');
  z.enter('b');
  z.at(0);
  z.at(2000);
  assert.deepEqual([z.state().contested, z.state().holderId, z.state().holderTeam], [true, null, null]);
  assert.deepEqual(z.calls, []);
});

test('comp. 12: a fração continua se um aliado sai e outro fica', () => {
  const z = zone();
  z.enter('a');
  z.enter('c');
  z.at(0);
  z.at(600);
  z.leave('a');
  z.at(700);
  z.at(1000);
  assert.deepEqual(z.calls, [['c', 1]]);
});

test('comp. 12: sair da sala equivale a sair da zona e mantém a fração do time', () => {
  const z = zone();
  z.enter('a');
  z.enter('c');
  z.at(0);
  z.at(600);
  z.players.delete('a');
  z.round.removePlayer('a');
  z.at(700);
  z.at(1000);
  assert.deepEqual(z.calls, [['c', 1]]);
});

test('comp. 12: a fração zera quando o time perde o domínio', () => {
  const z = zone();
  z.enter('a');
  z.at(0);
  z.at(600);
  z.leave('a');
  z.at(700);
  z.enter('a');
  z.at(800);
  z.at(1799);
  assert.deepEqual(z.calls, []);
  z.at(1800);
  assert.deepEqual(z.calls, [['a', 1]]);
});

test('comp. 12: a fração zera com disputa', () => {
  const z = zone();
  z.enter('a');
  z.at(0);
  z.at(600);
  z.enter('b');
  z.at(700);
  z.leave('b');
  z.at(800);
  z.at(1799);
  assert.deepEqual(z.calls, []);
  z.at(1800);
  assert.deepEqual(z.calls, [['a', 1]]);
});

test('comp. 12: a fração zera quando a zona muda', () => {
  const z = zone();
  z.at(44_000);
  z.enter('a');
  z.at(44_400);
  z.at(45_000);
  Object.assign(z.players.get('a'), { x: z.state(45_000).zone.x, z: z.state(45_000).zone.z });
  z.at(45_100);
  z.at(46_099);
  assert.deepEqual(z.calls, []);
  z.at(46_100);
  assert.deepEqual(z.calls, [['a', 1]]);
});

test('comp. 12: holderId é o aliado há mais tempo na zona, e a disputa não reinicia o tempo', () => {
  const z = zone();
  z.enter('c');
  z.at(0);
  z.enter('b');
  z.at(100);
  z.enter('a');
  z.at(200);
  z.leave('b');
  z.at(300);
  assert.equal(z.state().holderId, 'c');
  z.at(1300);
  assert.deepEqual(z.calls, [['c', 1]]);
});

test('comp. 12: no empate de tempo vale a ordem de players', () => {
  const z = zone();
  z.enter('c');
  z.enter('a');
  z.at(0);
  assert.equal(z.state().holderId, 'a');
});

test('comp. 12: o tempo de cada um recomeça quando a zona muda', () => {
  const z = zone();
  z.enter('c');
  z.at(0);
  z.at(45_000);
  const next = z.state(45_000).zone;
  Object.assign(z.players.get('a'), { x: next.x, z: next.z });
  z.at(45_100);
  Object.assign(z.players.get('c'), { x: next.x, z: next.z });
  z.at(45_200);
  assert.equal(z.state().holderId, 'a');
});

test('comp. 12: a mudança da zona apaga o tempo de entrada de quem já estava', () => {
  const z = zone();
  z.enter('c');
  z.at(0);
  z.at(35_000);
  const { next } = z.state(35_000);
  for (const id of ['a', 'c']) Object.assign(z.players.get(id), { x: next.x, z: next.z });
  z.at(45_000);
  assert.equal(z.state(45_000).holderId, 'a');
});

test('comp. 13 e Nunca: sem times, dois jogadores disputam e holderTeam é null', () => {
  const z = zone({ withTeams: false });
  z.enter('a');
  z.at(0);
  assert.deepEqual([z.state().holderId, z.state().holderTeam], ['a', null]);
  z.at(1000);
  assert.deepEqual(z.scores(), [1, 0, 0, 0]);
  z.enter('c');
  z.at(1100);
  assert.deepEqual([z.state().contested, z.state().holderTeam], [true, null]);
});

// ---- Espoleta de aproximação ----

// O projétil se aproxima do alvo em z=3 e depois passa por ele.
function flyBy(targetTeam) {
  const players = new Map([
    ['s', { id: 's', x: 50, y: 0, z: 50, alive: true, spawnProtectionTimer: 0, teamId: 0 }],
    ['t', { id: 't', x: 1, y: 0, z: 3, alive: true, spawnProtectionTimer: 0, teamId: targetTeam }],
  ]);
  const rocket = { shooterId: 's', proximityRadius: 2.2, x: 0, y: 0.9, z: 2, dx: 0, dy: 0, dz: 1 };
  shouldDetonateNear(rocket, players, []);
  rocket.z = 3.5;
  return shouldDetonateNear(rocket, players, []);
}

test('comp. 19: o morteiro não explode por aproximação de um aliado', () => {
  assert.equal(flyBy(0), false);
});

test('comp. 19: o morteiro explode por aproximação de um rival, e sem times como antes', () => {
  assert.equal(flyBy(1), true);
  assert.equal(flyBy(null), true);
});
