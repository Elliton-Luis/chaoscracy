// Task 38: a regra pura da votação da próxima partida.
import assert from 'node:assert/strict';
import test from 'node:test';
import { NEXT_MATCH_SECONDS, NextMatchVote } from '../src/next_match_vote.js';

const vote = ({ objective = 'deathmatch', roomMode = 'democracy', random = () => 0 } = {}) =>
  new NextMatchVote({ objective, roomMode, random });
const choice = (map = 'any', objective = 'any', roomMode = 'any') => ({ map, objective, roomMode });
const castAll = (round, choices) => choices.forEach((one, index) => round.cast(`p${index}`, one));
// O contrato não fixa o formato de counts(): assumimos { map, objective, roomMode } com um número por opção.
const count = (round, line, option) => round.counts()[line]?.[option] ?? 0;

test('comp. 2: a votação dura 25 s', () => {
  assert.equal(NEXT_MATCH_SECONDS, 25);
});

test('comp. 1: em cada linha vence a mais votada, sem contar "Tanto faz"', () => {
  const round = vote();
  castAll(round, [choice('other', 'gungame', 'chaos'), choice(), choice(), choice()]);
  assert.deepEqual(round.result(), { map: 'other', objective: 'gungame', roomMode: 'chaos' });
});

test('comp. 1: a maioria vence em cada linha, separadamente', () => {
  const round = vote();
  castAll(round, [choice('other', 'zone', 'normal'), choice('same', 'gungame', 'chaos'), choice('same', 'zone', 'chaos')]);
  assert.deepEqual(round.result(), { map: 'same', objective: 'zone', roomMode: 'chaos' });
});

test('comp. 1: no empate o host sorteia só entre as empatadas', () => {
  const resultWith = (random) => {
    const round = vote({ random: () => random });
    castAll(round, [choice('same', 'gungame', 'chaos'), choice('other', 'zone', 'normal'), choice()]);
    return round.result();
  };
  const results = [resultWith(0), resultWith(0.999999)];
  assert.deepEqual(results.map((r) => r.map).sort(), ['other', 'same']);
  assert.deepEqual(results.map((r) => r.objective).sort(), ['gungame', 'zone']);
  assert.deepEqual(results.map((r) => r.roomMode).sort(), ['chaos', 'normal']);
});

test('comp. 1: sem voto ou só com "Tanto faz", vale o que a partida anterior usava', () => {
  const empty = vote({ objective: 'zone', roomMode: 'chaos' });
  const indifferent = vote({ objective: 'zone', roomMode: 'chaos' });
  castAll(indifferent, [choice(), choice()]);
  const previous = { map: 'same', objective: 'zone', roomMode: 'chaos' };
  assert.deepEqual([empty.result(), indifferent.result()], [previous, previous]);
});

test('decisão: a linha sem voto conta como "Tanto faz"', () => {
  const round = vote({ objective: 'zone', roomMode: 'chaos' });
  round.cast('a', { objective: 'gungame' });
  assert.deepEqual(round.result(), { map: 'same', objective: 'gungame', roomMode: 'chaos' });
});

test('comp. 2: trocar o voto substitui o anterior', () => {
  const round = vote();
  round.cast('a', choice('other', 'gungame', 'chaos'));
  round.cast('a', choice('same', 'zone', 'normal'));
  assert.deepEqual([count(round, 'objective', 'gungame'), count(round, 'objective', 'zone')], [0, 1]);
  assert.deepEqual(round.result(), { map: 'same', objective: 'zone', roomMode: 'normal' });
});

test('comp. 6: counts() conta cada opção', () => {
  const round = vote();
  castAll(round, [choice('other', 'gungame', 'chaos'), choice('other', 'gungame', 'normal')]);
  assert.deepEqual([count(round, 'map', 'other'), count(round, 'objective', 'gungame'),
    count(round, 'roomMode', 'chaos'), count(round, 'roomMode', 'normal')], [2, 2, 1, 1]);
});

test('comp. 9: quem sai deixa de contar, mesmo com o voto decisivo', () => {
  const round = vote({ objective: 'deathmatch' });
  round.cast('a', choice('other', 'gungame', 'chaos'));
  round.remove('a');
  round.remove('ninguém');
  assert.equal(count(round, 'objective', 'gungame'), 0);
  assert.deepEqual(round.result(), { map: 'same', objective: 'deathmatch', roomMode: 'democracy' });
});

test('Nunca: valor desconhecido é ignorado', () => {
  for (const unknown of ['banana', 'toString', '__proto__', '', null, 7]) {
    const round = vote({ objective: 'zone', roomMode: 'chaos' });
    round.cast('a', { map: unknown, objective: unknown, roomMode: unknown });
    round.cast('b', { map: unknown, objective: unknown, roomMode: unknown });
    assert.deepEqual(round.result(), { map: 'same', objective: 'zone', roomMode: 'chaos' }, String(unknown));
  }
});

test('comp. 5: CTF e FPS vencendo juntos viram Mata-mata', () => {
  const round = vote();
  round.cast('a', choice('same', 'ctf', 'normal'));
  assert.deepEqual(round.result(), { map: 'same', objective: 'deathmatch', roomMode: 'normal' });
});

test('comp. 5: a regra do CTF vale também para o que vem da partida anterior', () => {
  const fromPreviousMode = vote({ roomMode: 'normal' });
  fromPreviousMode.cast('a', choice('same', 'ctf'));
  const fromPreviousObjective = vote({ objective: 'ctf', roomMode: 'chaos' });
  fromPreviousObjective.cast('a', choice('same', 'any', 'normal'));
  assert.deepEqual([fromPreviousMode.result().objective, fromPreviousObjective.result().objective],
    ['deathmatch', 'deathmatch']);
});

test('comp. 5: CTF continua em Democracia e em Caos', () => {
  for (const roomMode of ['democracy', 'chaos']) {
    const round = vote();
    round.cast('a', choice('same', 'ctf', roomMode));
    assert.equal(round.result().objective, 'ctf', roomMode);
  }
});
