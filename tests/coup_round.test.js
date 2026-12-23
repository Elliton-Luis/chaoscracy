// Task 15: regra pura do Golpe de Estado (src/coup_round.js), com relógio e sorteio falsos.
import assert from 'node:assert/strict';
import test from 'node:test';
import { COUP_SWAP_AFTER, COUP_TIMES, COUP_WINS, CoupRound, pickCoupPlaces } from '../src/coup_round.js';

const SITE_A = { x: 0, y: 0, z: 0 };
const SITE_B = { x: 30, y: 0, z: 0 };
const ATTACK_SPAWN = { x: -25, y: 0, z: 0 };
const TEAMS = { a: 0, b: 1, c: 0, d: 1 };
const LIVE_AT = 10_000;
const LIVE_END = 115_000;

const body = (id, x, z) => ({ id, alive: true, x, y: 0, z, speed: 0, onGround: true });

function setup({ random = () => 0, ids = ['a', 'b', 'c', 'd'] } = {}) {
  const wins = [];
  const places = { a: [0, 0], b: [10, 10], c: [-10, -10], d: [10, -10], e: [20, 20] };
  const players = new Map(ids.map((id) => [id, body(id, ...places[id])]));
  const round = new CoupRound({
    sites: [SITE_A, SITE_B], attackSpawn: ATTACK_SPAWN, teamOf: (id) => TEAMS[id] ?? null,
    onRoundWon: (team) => wins.push(team), random,
  });
  round.startRound(players, 0);
  return { round, players, wins };
}

// Com o sorteio em 0, o portador é 'a'.
function live(options) {
  const game = setup(options);
  game.round.step(game.players, LIVE_AT);
  return game;
}

const view = (game, now, side = 'saboteur') => game.round.snapshot(now, side);
const phase = (game, now) => view(game, now).phase;
const progress = (game, now) => view(game, now).action?.progressMs ?? 0;
const put = (game, id, x, z, extra = {}) => Object.assign(game.players.get(id), { x, z }, extra);
const step = (game, now) => game.round.step(game.players, now);
const spot = (p) => p && [p.x, p.z];

function kill(game, id) {
  const player = game.players.get(id);
  player.alive = false;
  game.round.playerDied(id, { x: player.x, y: player.y, z: player.z });
}

function leave(game, id) {
  const player = game.players.get(id);
  game.players.delete(id);
  game.round.removePlayer(id, { x: player.x, y: player.y, z: player.z });
}

// Começa a segurar a tecla exatamente no instante `at`.
function hold(game, id, at) {
  step(game, at);
  game.round.setHolding(id, true);
  step(game, at);
}

// 'a' instala na Seção A e a fase armed começa em 23 000.
function armed(options) {
  const game = live(options);
  put(game, 'a', 1, 0);
  hold(game, 'a', 20_000);
  step(game, 23_000);
  game.round.setHolding('a', false);
  return game;
}

// ---- Constantes, lados e fases ----

test('interface: tempos, vitórias e troca de lado', () => {
  assert.deepEqual(COUP_TIMES,
    { prep: 10_000, live: 105_000, armed: 40_000, over: 5_000, plant: 3_000, disarm: 6_000 });
  assert.deepEqual([COUP_WINS, COUP_SWAP_AFTER], [7, 6]);
});

test('comp. 1 e 14: a primeira rodada começa em prep, com o time 0 de Sabotador', () => {
  const game = setup();
  const state = view(game, 4_000);
  assert.deepEqual([state.phase, state.round, state.attackTeam, state.remainingMs], ['prep', 1, 0, 6_000]);
  assert.deepEqual([game.round.sideOf(0), game.round.sideOf(1)], ['saboteur', 'clerk']);
  assert.deepEqual(state.sites.map(spot), [[0, 0], [30, 0]]);
  assert.deepEqual([state.action, state.armedAt, state.dropped, game.round.isFinished], [null, null, null, false]);
});

test('comp. 1: prep dura 10 s e live dura 105 s, nos dois lados do limite', () => {
  const game = setup();
  assert.equal(step(game, 9_999), false);
  assert.equal(phase(game, 9_999), 'prep');
  assert.equal(step(game, LIVE_AT), true);
  assert.deepEqual([phase(game, LIVE_AT), view(game, LIVE_AT).remainingMs], ['live', 105_000]);
  step(game, LIVE_END - 1);
  assert.deepEqual([phase(game, LIVE_END - 1), game.wins.length], ['live', 0]);
  assert.equal(step(game, LIVE_END), true);
  assert.equal(phase(game, LIVE_END), 'over');
});

// ---- Portador ----

test('comp. 6: o sorteio escolhe só Sabotadores, e os dois podem sair', () => {
  const picked = [0, 0.999].map((value) => view(setup({ random: () => value }), 0).carrierId);
  assert.deepEqual([...picked].sort(), ['a', 'c']);
});

test('comp. 6: um Sabotador morto não é sorteado', () => {
  for (const value of [0, 0.999]) {
    const game = setup({ random: () => value });
    game.players.get('a').alive = false;
    game.round.startRound(game.players, 0);
    assert.equal(view(game, 0).carrierId, 'c');
  }
});

test('comp. 20 e rede: o Mesário não vê o portador nem o Interferidor caído', () => {
  const game = live();
  assert.equal(view(game, LIVE_AT, 'saboteur').carrierId, 'a');
  assert.equal(view(game, LIVE_AT, 'clerk').carrierId, null);
  kill(game, 'a');
  step(game, 11_000);
  assert.deepEqual(spot(view(game, 11_000, 'saboteur').dropped), [0, 0]);
  assert.equal(view(game, 11_000, 'clerk').dropped, null);
});

for (const [name, lose] of [['morre', kill], ['sai', leave]]) {
  test(`comp. 6: o portador ${name} e o Interferidor cai; um Sabotador o pega a 1,5 m, não a 1,6 m`, () => {
    const game = live();
    lose(game, 'a');
    put(game, 'c', 1.6, 0);
    step(game, 11_000);
    assert.equal(view(game, 11_000).carrierId, null);
    assert.deepEqual(spot(view(game, 11_000).dropped), [0, 0]);
    put(game, 'c', 1.5, 0);
    step(game, 11_100);
    assert.deepEqual([view(game, 11_100).carrierId, view(game, 11_100).dropped], ['c', null]);
  });
}

test('comp. 6: um Mesário não pega o Interferidor', () => {
  const game = live();
  kill(game, 'a');
  put(game, 'b', 0, 0);
  step(game, 11_000);
  assert.equal(view(game, 11_000).carrierId, null);
});

test('queda: se dois Sabotadores alcançam juntos, vale o mais perto', () => {
  const game = setup({ ids: ['a', 'b', 'c', 'd', 'e'] });
  TEAMS.e = 0;
  step(game, LIVE_AT);
  const carrier = view(game, LIVE_AT).carrierId;
  const [far, near] = ['a', 'c', 'e'].filter((id) => id !== carrier);
  put(game, carrier, 0, 0);
  kill(game, carrier);
  put(game, far, 1.2, 0);
  put(game, near, -0.4, 0);
  step(game, 11_000);
  delete TEAMS.e;
  assert.equal(view(game, 11_000).carrierId, near);
});

test('queda: o portador no vazio devolve o Interferidor ao nascimento dos Sabotadores', () => {
  const game = live();
  put(game, 'a', 5, 5, { y: -20 });
  kill(game, 'a');
  step(game, 11_000);
  assert.deepEqual(spot(view(game, 11_000).dropped), [-25, 0]);
});

// ---- Instalar ----

test('comp. 7 e 8: instalar leva 3 s e fixa a posição do Interferidor', () => {
  const game = live();
  put(game, 'a', 1, 0);
  hold(game, 'a', 20_000);
  step(game, 22_999);
  assert.equal(phase(game, 22_999), 'live');
  const { action } = view(game, 22_999);
  assert.deepEqual([action.kind, action.playerId, action.progressMs], ['plant', 'a', 2_999]);
  assert.equal(step(game, 23_000), true);
  const state = view(game, 23_000, 'clerk');
  assert.deepEqual([state.phase, state.remainingMs, state.action], ['armed', 40_000, null]);
  assert.deepEqual(spot(state.armedAt), [1, 0]);
});

for (const [name, x, z, extra] of [
  ['na borda de 3,5 m', 3.5, 0, {}], ['na Seção B', 30, 3, {}], ['a 0,35 m/s', 1, 0, { speed: 0.35 }],
]) {
  test(`comp. 7: instala ${name}`, () => {
    const game = live();
    put(game, 'a', x, z, extra);
    hold(game, 'a', 20_000);
    step(game, 23_000);
    assert.equal(phase(game, 23_000), 'armed');
  });
}

for (const [name, id, x, extra] of [
  ['fora do raio, a 3,6 m', 'a', 3.6, {}], ['andando a 0,36 m/s', 'a', 1, { speed: 0.36 }],
  ['no ar', 'a', 1, { onGround: false }], ['um Sabotador sem o Interferidor', 'c', 1, {}],
  ['um Mesário', 'b', 1, {}],
]) {
  test(`comp. 7: não instala ${name}`, () => {
    const game = live();
    put(game, id, x, 0, extra);
    hold(game, id, 20_000);
    step(game, 30_000);
    assert.deepEqual([phase(game, 30_000), view(game, 30_000).action], ['live', null]);
  });
}

test('comp. 7: a tecla segurada em prep não instala', () => {
  const game = setup();
  put(game, 'a', 1, 0);
  hold(game, 'a', 1_000);
  step(game, 5_000);
  assert.deepEqual([phase(game, 5_000), view(game, 5_000).action], ['prep', null]);
});

for (const [name, interrupt, restore] of [
  ['soltar', (g) => g.round.setHolding('a', false), (g) => g.round.setHolding('a', true)],
  ['andar', (g) => put(g, 'a', 1, 0, { speed: 2 }), (g) => put(g, 'a', 1, 0, { speed: 0 })],
  ['atirar', (g) => g.round.playerFired('a'), (g) => g.round.setHolding('a', true)],
]) {
  test(`comp. 7: ${name} zera o progresso da instalação`, () => {
    const game = live();
    put(game, 'a', 1, 0);
    hold(game, 'a', 20_000);
    step(game, 22_000);
    interrupt(game);
    step(game, 22_500);
    assert.equal(progress(game, 22_500), 0);
    restore(game);
    step(game, 23_000);
    assert.equal(phase(game, 23_000), 'live');
  });
}

test('comp. 7: morrer zera o progresso da instalação', () => {
  const game = live();
  put(game, 'a', 1, 0);
  hold(game, 'a', 20_000);
  step(game, 22_000);
  kill(game, 'a');
  step(game, 23_000);
  assert.deepEqual([phase(game, 23_000), view(game, 23_000).action], ['live', null]);
});

// Todos os valores do estado, em qualquer nível.
const valuesIn = (value) => (value && typeof value === 'object' ? Object.values(value).flatMap(valuesIn) : [value]);

test('comp. 20: durante a instalação, nenhum campo do estado do Mesário tem o id do portador', () => {
  const game = live();
  put(game, 'a', 1, 0);
  hold(game, 'a', 20_000);
  step(game, 21_000);
  assert.equal(valuesIn(view(game, 21_000, 'clerk')).includes('a'), false);
  const { action } = view(game, 21_000, 'saboteur');
  assert.deepEqual([action.kind, action.playerId, action.progressMs], ['plant', 'a', 1_000]);
});

test('comp. 21: a ação de desligar chega aos dois lados', () => {
  const game = armed();
  put(game, 'b', 1, 0);
  hold(game, 'b', 30_000);
  step(game, 31_000);
  for (const side of ['saboteur', 'clerk']) {
    const { action } = view(game, 31_000, side);
    assert.deepEqual([action?.kind, action?.playerId, action?.progressMs], ['disarm', 'b', 1_000], side);
  }
});

// ---- Desligar ----

test('comp. 9 e 11: desligar leva 6 s e dá a rodada aos Mesários', () => {
  const game = armed();
  put(game, 'b', 2.5, 0);
  hold(game, 'b', 30_000);
  step(game, 35_999);
  const { action } = view(game, 35_999);
  assert.deepEqual([action.kind, action.playerId, action.progressMs], ['disarm', 'b', 5_999]);
  assert.equal(phase(game, 35_999), 'armed');
  step(game, 36_000);
  assert.equal(phase(game, 36_000), 'over');
  assert.deepEqual(view(game, 36_000).lastResult, { team: 1, reason: 'disarmed' });
  assert.deepEqual(game.wins, [1]);
});

for (const [name, id, x, extra] of [
  ['a 1,6 m', 'b', 2.6, {}], ['andando', 'b', 1, { speed: 1 }], ['no ar', 'b', 1, { onGround: false }],
  ['um Sabotador', 'c', 1, {}],
]) {
  test(`comp. 9: não desliga ${name}`, () => {
    const game = armed();
    put(game, id, x, 0, extra);
    hold(game, id, 30_000);
    step(game, 40_000);
    assert.deepEqual([phase(game, 40_000), view(game, 40_000).action], ['armed', null]);
  });
}

test('comp. 9: a diferença de altura vale até 1,5 m', () => {
  for (const [height, expected] of [[1.5, 'over'], [1.6, 'armed']]) {
    const game = armed();
    put(game, 'b', 1, 0, { y: height });
    hold(game, 'b', 30_000);
    step(game, 36_000);
    assert.equal(phase(game, 36_000), expected, `altura ${height}`);
  }
});

for (const [name, interrupt] of [
  ['soltar', (g) => g.round.setHolding('b', false)],
  ['andar', (g) => put(g, 'b', 1, 0, { speed: 2 })],
  ['atirar', (g) => g.round.playerFired('b')],
  ['morrer', (g) => kill(g, 'b')],
]) {
  test(`comp. 9: ${name} zera o progresso do desligamento`, () => {
    const game = armed();
    put(game, 'b', 1, 0);
    hold(game, 'b', 30_000);
    step(game, 35_000);
    interrupt(game);
    step(game, 35_500);
    assert.equal(progress(game, 35_500), 0);
    step(game, 36_000);
    assert.equal(phase(game, 36_000), 'armed');
  });
}

test('corrida: dois Mesários desligam juntos e vale o primeiro que começou', () => {
  const game = armed();
  put(game, 'b', 1, 0.5);
  put(game, 'd', 1, -0.5);
  hold(game, 'd', 30_000);
  hold(game, 'b', 32_000);
  assert.equal(view(game, 32_000).action.playerId, 'd');
  step(game, 36_000);
  assert.equal(phase(game, 36_000), 'over');
});

test('comp. 9: quando o primeiro solta, o segundo não herda o progresso dele', () => {
  const game = armed();
  put(game, 'b', 1, 0.5);
  put(game, 'd', 1, -0.5);
  hold(game, 'b', 30_000);
  hold(game, 'd', 31_000);
  game.round.setHolding('b', false);
  step(game, 35_000);
  step(game, 36_000);
  assert.deepEqual([phase(game, 36_000), view(game, 36_000).action.playerId], ['armed', 'd']);
});

// ---- Fim da rodada ----

test('comp. 10: os 40 s em armed dão a rodada aos Sabotadores, nos dois lados do limite', () => {
  const game = armed();
  step(game, 62_999);
  assert.deepEqual([phase(game, 62_999), game.wins.length], ['armed', 0]);
  step(game, 63_000);
  assert.deepEqual(view(game, 63_000).lastResult, { team: 0, reason: 'triggered' });
  assert.deepEqual(game.wins, [0]);
});

test('comp. 11: o fim do tempo em live dá a rodada aos Mesários', () => {
  const game = live();
  step(game, LIVE_END);
  assert.deepEqual(view(game, LIVE_END).lastResult, { team: 1, reason: 'timeout' });
  assert.deepEqual(game.wins, [1]);
});

for (const [name, lose] of [['morrem', kill], ['saem', leave]]) {
  for (const [side, ids, team] of [['os Mesários', ['b', 'd'], 0], ['os Sabotadores', ['a', 'c'], 1]]) {
    test(`comp. 10, 11 e corrida: ${side} ${name} em live e o outro lado vence`, () => {
      const game = live();
      lose(game, ids[0]);
      step(game, 11_000);
      assert.equal(phase(game, 11_000), 'live');
      lose(game, ids[1]);
      step(game, 12_000);
      assert.deepEqual(view(game, 12_000).lastResult, { team, reason: 'eliminated' });
      assert.deepEqual(game.wins, [team]);
    });
  }
}

test('comp. 11: em armed, matar todos os Sabotadores não basta', () => {
  const game = armed();
  kill(game, 'a');
  kill(game, 'c');
  step(game, 30_000);
  assert.deepEqual([phase(game, 30_000), game.wins.length], ['armed', 0]);
});

test('comp. 10: em armed, matar todos os Mesários dá a rodada aos Sabotadores', () => {
  const game = armed();
  kill(game, 'b');
  kill(game, 'd');
  step(game, 30_000);
  assert.deepEqual([view(game, 30_000).lastResult.team, game.wins], [0, [0]]);
});

test('comp. 13: um lado sem participante não é eliminado e o tempo continua valendo', () => {
  const game = live({ ids: ['a', 'c'] });
  step(game, 50_000);
  assert.equal(phase(game, 50_000), 'live');
  step(game, LIVE_END);
  assert.deepEqual(view(game, LIVE_END).lastResult, { team: 1, reason: 'timeout' });
});

test('comp. 4 e 13: quem chega com a rodada em live não é participante', () => {
  const game = live();
  game.players.set('e', { ...body('e', 0, 20), alive: false });
  TEAMS.e = 1;
  kill(game, 'b');
  kill(game, 'd');
  step(game, 20_000);
  delete TEAMS.e;
  assert.deepEqual(game.wins, [0]);
});

// ---- Ordem no mesmo passo ----

test('corrida: instalação completa e fim de live no mesmo passo, vale a instalação', () => {
  const game = live();
  put(game, 'a', 1, 0);
  hold(game, 'a', LIVE_END - 3_000);
  step(game, LIVE_END);
  assert.deepEqual([phase(game, LIVE_END), game.wins.length], ['armed', 0]);
});

test('corrida: desligamento completo e fim de armed no mesmo passo, vale o desligamento', () => {
  const game = armed();
  put(game, 'b', 1, 0);
  hold(game, 'b', 57_000);
  step(game, 63_000);
  assert.deepEqual(view(game, 63_000).lastResult, { team: 1, reason: 'disarmed' });
  assert.deepEqual(game.wins, [1]);
});

test('corrida: o portador morre no passo em que completa e o Interferidor cai', () => {
  const game = live();
  put(game, 'a', 1, 0);
  hold(game, 'a', 20_000);
  kill(game, 'a');
  step(game, 23_000);
  assert.equal(phase(game, 23_000), 'live');
  assert.deepEqual([view(game, 23_000).armedAt, spot(view(game, 23_000).dropped)], [null, [1, 0]]);
});

test('ordem: o Mesário que morre no passo em que completa não desliga', () => {
  const game = armed();
  put(game, 'b', 1, 0);
  hold(game, 'b', 30_000);
  kill(game, 'b');
  step(game, 36_000);
  assert.deepEqual([phase(game, 36_000), game.wins.length], ['armed', 0]);
});

test('comp. 12: o fim do tempo vale antes da eliminação dos Mesários', () => {
  const game = live();
  kill(game, 'b');
  kill(game, 'd');
  step(game, LIVE_END);
  assert.deepEqual(view(game, LIVE_END).lastResult, { team: 1, reason: 'timeout' });
});

test('comp. 12: a eliminação dos Mesários vale antes da dos Sabotadores', () => {
  const game = live();
  for (const id of ['a', 'b', 'c', 'd']) kill(game, id);
  step(game, 20_000);
  assert.deepEqual(view(game, 20_000).lastResult, { team: 0, reason: 'eliminated' });
  assert.deepEqual(game.wins, [0]);
});

test('Nunca: a rodada não termina duas vezes nem soma mais de 1 ponto', () => {
  const game = armed();
  put(game, 'b', 1, 0);
  hold(game, 'b', 30_000);
  step(game, 36_000);
  kill(game, 'a');
  kill(game, 'c');
  for (const now of [36_000, 37_000, 39_000, 40_999]) step(game, now);
  assert.deepEqual(game.wins, [1]);
  assert.equal(phase(game, 40_999), 'over');
});

// ---- Partida ----

// Termina a rodada atual com o time pedido e abre a próxima. Devolve o estado em over.
function playRound(game, winner, now) {
  for (const player of game.players.values()) player.alive = true;
  if (now > 0) {
    step(game, now);
    if (view(game, now).phase !== 'prep') game.round.startRound(game.players, now);
  }
  step(game, now + 10_000);
  for (const id of ['a', 'b', 'c', 'd']) {
    if (TEAMS[id] !== winner) kill(game, id);
  }
  step(game, now + 11_000);
  const over = view(game, now + 11_000);
  return { round: over.round, attackTeam: over.attackTeam, finishedDuringOver: game.round.isFinished };
}

function playMatch(winners) {
  const game = setup();
  const rounds = winners.map((winner, index) => playRound(game, winner, index * 20_000));
  return { game, rounds, end: (winners.length - 1) * 20_000 + 16_000 };
}

test('comp. 14: os lados trocam uma vez, depois da rodada 6', () => {
  const { rounds, game } = playMatch([0, 1, 0, 1, 0, 1, 0, 1]);
  assert.deepEqual(rounds.map((r) => r.round), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(rounds.map((r) => r.attackTeam), [0, 0, 0, 0, 0, 0, 1, 1]);
  assert.deepEqual([game.round.sideOf(0), game.round.sideOf(1)], ['clerk', 'saboteur']);
});

test('comp. 15: o time que chega a 7 rodadas acaba a partida no fim do over', () => {
  const { game, end } = playMatch([0, 0, 0, 0, 0, 0]);
  step(game, end);
  assert.equal(game.round.isFinished, false);
  const seventh = playRound(game, 0, 120_000);
  assert.equal(seventh.finishedDuringOver, false);
  step(game, 136_000);
  assert.equal(game.round.isFinished, true);
  assert.deepEqual(game.wins, [0, 0, 0, 0, 0, 0, 0]);
});

test('comp. 15: a partida acaba em 6 a 6, na rodada 12, e não na 11', () => {
  const winners = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1];
  const { game, end } = playMatch(winners);
  step(game, end);
  assert.equal(game.round.isFinished, false);
  playRound(game, 1, 220_000);
  step(game, 236_000);
  assert.equal(game.round.isFinished, true);
  assert.deepEqual([game.wins.filter((t) => t === 0).length, game.wins.filter((t) => t === 1).length], [6, 6]);
});

// ---- Lugares ----

const at = (x, z) => ({ x, y: 0, z });
const ENDS = [at(-40, 0), at(40, 0), at(0, 5)];
const sitesOf = (spots) => pickCoupPlaces(ENDS, spots).sites.map(spot);

test('comp. 19: os extremos são os dois nascimentos mais distantes; o de menor índice ataca', () => {
  const places = pickCoupPlaces([at(0, 5), at(40, 0), at(-40, 0)], [at(0, -20), at(0, 20)]);
  assert.deepEqual([spot(places.attack), spot(places.defense)], [[40, 0], [-40, 0]]);
});

test('comp. 19: no empate dos extremos, vale o primeiro par da lista', () => {
  const corners = [at(-27, -27), at(27, -27), at(-27, 27), at(27, 27)];
  const places = pickCoupPlaces(corners, [at(-20, 20), at(20, -20)]);
  assert.deepEqual([spot(places.attack), spot(places.defense)], [[-27, -27], [27, 27]]);
});

test('comp. 18: as Seções são o par com 30 m e a menor diferença de distância aos nascimentos', () => {
  assert.deepEqual(sitesOf([at(20, 0), at(0, -10), at(0, 20)]), [[0, -10], [0, 20]]);
});

test('comp. 18: 30 m vale, 29,9 m não vale', () => {
  assert.deepEqual(sitesOf([at(0, 0), at(0, 30), at(-20, 0)]), [[0, 0], [0, 30]]);
  assert.deepEqual(sitesOf([at(0, 0), at(0, 29.9), at(-20, 0)]), [[0, 29.9], [-20, 0]]);
});

test('comp. 18: no empate vale o primeiro par, e sem par de 30 m vale o mais distante', () => {
  assert.deepEqual(sitesOf([at(0, -20), at(0, 10), at(0, 20)]), [[0, -20], [0, 10]]);
  assert.deepEqual(sitesOf([at(0, 0), at(0, 10), at(0, 25)]), [[0, 0], [0, 25]]);
});
