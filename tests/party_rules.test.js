// Task 11: eventos de grupo (comportamentos 1 a 17 e os itens de "Nunca").
import assert from 'node:assert/strict';
import test from 'node:test';
import { MAPS } from '../src/config.js';
import { MSG } from '../src/network/protocol.js';
import { PartyRules } from '../src/party_rules.js';
import { World } from '../src/world.js';
import {
  connect, damagesOf, deliver, drop, match, openMap, place, player, rules, run, sentOf,
} from './fake_party_game.js';

const at = (id, x, z = 0, extra = {}) => ({ id, x, y: 0, z, alive: true, protected: false, fixed: false, ...extra });
const EMPTY = { light: null, chairsInMs: null, potato: null };

function party(effects, value = 0) {
  const rules_ = new PartyRules({ random: typeof value === 'function' ? value : () => value });
  rules_.sync(effects, 0);
  return rules_;
}

// Chama step a cada 100 ms em (from, to] e devolve os eventos com o instante de cada um.
function walk(subject, from, to, players, move = () => {}) {
  const events = [];
  for (let now = from + 100; now <= to; now += 100) {
    move(now);
    events.push(...subject.step(now, players).map((event) => ({ ...event, now })));
  }
  return events;
}

const only = (events, type) => events.filter((e) => e.type === type);
const holder = (subject, now) => subject.snapshot(now).potato?.holderId ?? null;

// ---- Regra pura: geral ----

test('comp. 1: sem efeitos não há evento nem estado; reset apaga tudo', () => {
  const players = [at('a', 0), at('b', 10)];
  const off = party({});
  assert.deepEqual(walk(off, 0, 30_000, players), []);
  assert.deepEqual(off.snapshot(30_000), EMPTY);
  const on = party({ redLight: true, musicalChairs: true, hotPotato: true });
  on.step(100, players);
  on.reset();
  assert.deepEqual(on.snapshot(200), EMPTY);
});

test('comp. 1: repetir sync não reinicia; tirar o efeito apaga e pôr de novo recomeça', () => {
  const subject = party({ musicalChairs: true });
  subject.sync({ musicalChairs: true }, 9000);
  assert.equal(subject.snapshot(9000).chairsInMs, 11_000);
  subject.sync({}, 10_000);
  assert.equal(subject.snapshot(10_000).chairsInMs, null);
  subject.sync({ musicalChairs: true }, 12_000);
  assert.equal(subject.snapshot(12_000).chairsInMs, 20_000);
});

// ---- Batatinha Frita ----

test('comp. 5: verde dura de 6 a 10 s, pelo sorteio', () => {
  assert.equal(party({ redLight: true }, 0).snapshot(0).light.remainingMs, 6000);
  const longest = party({ redLight: true }, 0.999999).snapshot(0).light.remainingMs;
  assert.ok(longest > 9990 && longest <= 10_000, `${longest}`);
});

test('comp. 5: amarelo dura 1 s, vermelho 2,5 s e o verde volta', () => {
  const subject = party({ redLight: true });
  const phase = (now) => { subject.step(now, []); return subject.snapshot(now).light.phase; };
  assert.deepEqual([5999, 6001, 6900, 7100, 9400, 9700].map(phase),
    ['green', 'yellow', 'yellow', 'red', 'red', 'green']);
});

test('interface: a mudança de luz gera o evento state', () => {
  const subject = party({ redLight: true });
  assert.equal(only(walk(subject, 0, 6000, [at('a', 0)]), 'state').length >= 1, true);
});

// Vermelho de 7000 a 9500; a tolerância acaba em 7600.
function redStage() {
  const subject = party({ redLight: true });
  const a = at('a', 0);
  walk(subject, 0, 7000, [a]);
  return { subject, a, step: (now) => only(subject.step(now, [a]), 'damage') };
}

test('comp. 6: nos primeiros 0,6 s do vermelho mover não fere, e o ponto é o do fim da tolerância', () => {
  const { a, step } = redStage();
  a.x = 3;
  assert.deepEqual(step(7300), []);
  assert.deepEqual(step(7600), []);
  assert.deepEqual(step(7700), []);
});

test('comp. 6: afastar 0,5 m não fere; mais de 0,5 m custa 15', () => {
  const { a, step } = redStage();
  step(7600);
  a.x = 0.5;
  assert.deepEqual(step(7700), []);
  a.x = 0.5625;
  const [hurt] = step(7800);
  assert.deepEqual([hurt?.playerId, hurt?.amount], ['a', 15]);
});

test('comp. 6: o lugar novo vira o ponto e a próxima perda só vem 0,5 s depois', () => {
  const subject = party({ redLight: true });
  const a = at('a', 0);
  walk(subject, 0, 7600, [a]);
  const times = only(walk(subject, 7600, 9400, [a], () => { a.z += 1; }), 'damage').map((e) => e.now);
  assert.equal(times[0], 7700);
  assert.ok(times.length >= 3, `${times}`);
  assert.ok(times.slice(1).every((now, i) => now - times[i] >= 500 && now - times[i] <= 600), `${times}`);
});

test('comp. 6: quem parou no lugar novo não perde de novo', () => {
  const { a, step, subject } = redStage();
  step(7600);
  a.x = 2;
  assert.equal(step(7700).length, 1);
  assert.deepEqual(only(walk(subject, 7700, 9400, [a]), 'damage'), []);
});

test('comp. 6: cair não conta, e morto não perde vida', () => {
  const { a, step } = redStage();
  step(7600);
  a.y = -5;
  assert.deepEqual(step(7700), []);
  a.alive = false;
  a.x = 5;
  assert.deepEqual(step(7800), []);
});

test('comp. 6: mover no verde e no amarelo não fere', () => {
  const subject = party({ redLight: true });
  const a = at('a', 0);
  assert.deepEqual(only(walk(subject, 0, 7000, [a], () => { a.x += 1; }), 'damage'), []);
});

test('comp. 6: forgive dá 0,6 s de tolerância e um ponto de partida novo', () => {
  const { subject, a, step } = redStage();
  step(7600);
  subject.forgive('a', 7800);
  a.x = 4;
  assert.deepEqual(step(8000), []);
  assert.deepEqual(step(8400), []);
  assert.deepEqual(step(8500), []);
  a.x = 5;
  assert.equal(step(8600).length, 1);
});

// ---- Dança das Cadeiras ----

test('comp. 7: a troca vem a cada 20 s', () => {
  const subject = party({ musicalChairs: true });
  const players = [at('a', 0), at('b', 10)];
  const warps = only(walk(subject, 0, 41_000, players), 'warp');
  assert.deepEqual(warps.map((e) => e.now), [20_000, 40_000]);
  assert.equal(subject.snapshot(41_000).chairsInMs, 19_000);
});

test('comp. 7: cada vivo vai para o lugar de outro vivo e ninguém fica no próprio', async (t) => {
  const players = [at('a', 0), at('b', 10), at('c', 20), at('d', 30), at('e', 40), at('x', 50, 0, { alive: false })];
  for (const value of [0, 0.2, 0.5, 0.8, 0.999999]) {
    for (const size of [2, 3, 5]) {
      await t.test(`${size} vivos, sorteio ${value}`, () => {
        const living = players.slice(0, size);
        const subject = party({ musicalChairs: true }, value);
        const [warp] = only(walk(subject, 0, 20_000, [...living, players[5]]), 'warp');
        const ids = living.map((p) => p.id);
        assert.deepEqual(warp.moves.map((m) => m.playerId).sort(), ids);
        assert.deepEqual(warp.moves.map((m) => m.toPlayerId).sort(), ids);
        assert.ok(warp.moves.every((m) => m.playerId !== m.toPlayerId), JSON.stringify(warp.moves));
      });
    }
  }
});

test('comp. 7: com menos de 2 vivos nada acontece', () => {
  const subject = party({ musicalChairs: true });
  assert.deepEqual(only(walk(subject, 0, 20_000, [at('a', 0), at('b', 1, 0, { alive: false })]), 'warp'), []);
});

// ---- Meteoro ----

test('comp. 9: a cada 2,5 s cai um meteoro, anunciado 1,5 s antes, a até 5 m de um vivo', () => {
  let seed = 7;
  const subject = party({ meteorRain: true }, () => (seed = (seed * 48271) % 2147483647) / 2147483647);
  const players = [at('a', -20, -20), at('b', 20, 20), at('x', 0, 0, { alive: false })];
  const events = walk(subject, 0, 26_500, players);
  const calls = only(events, 'meteor');
  assert.ok(calls.length >= 9, `${calls.length}`);
  assert.ok(calls.slice(1).every((e, i) => e.now - calls[i].now === 2500), `${calls.map((e) => e.now)}`);
  assert.equal(new Set(calls.map((e) => e.id)).size, calls.length);
  for (const call of calls) {
    assert.equal(call.delayMs, 1500);
    assert.ok(players.slice(0, 2).some((p) => Math.hypot(p.x - call.x, p.z - call.z) <= 5.0001), JSON.stringify(call));
    const impact = only(events, 'meteor_impact').find((e) => e.id === call.id);
    if (call.now + 1500 <= 26_500) assert.deepEqual([impact?.now - call.now, impact?.x, impact?.z], [1500, call.x, call.z]);
  }
});

test('comp. 1 e 9: sem vivo não há meteoro; a regra que sai cancela o meteoro no ar', () => {
  assert.deepEqual(only(walk(party({ meteorRain: true }), 0, 10_000, [at('a', 0, 0, { alive: false })]), 'meteor'), []);
  const subject = party({ meteorRain: true });
  const players = [at('a', 0)];
  assert.equal(only(walk(subject, 0, 2500, players), 'meteor').length, 1);
  subject.sync({}, 2600);
  assert.deepEqual(walk(subject, 2600, 8000, players).filter((e) => e.type !== 'state'), []);
});

// ---- Ônibus Sem Freio ----

test('comp. 12: parado, há 2 s de folga e depois 8 de vida a cada 0,5 s', () => {
  const hurts = only(walk(party({ noBrakes: true }), 0, 4000, [at('a', 0)]), 'damage');
  assert.ok(hurts[0].now >= 2000 && hurts[0].now <= 2500, `${hurts[0].now}`);
  assert.ok(hurts.every((e) => e.amount === 8 && e.playerId === 'a'));
  assert.ok(hurts.slice(1).every((e, i) => e.now - hurts[i].now === 500), `${hurts.map((e) => e.now)}`);
});

test('comp. 12: vale o caminho de 2 s: 1,6 m não fere, 1,4 m fere, e subir não conta', async (t) => {
  for (const [name, move, hurt] of [
    ['1,6 m em vaivém', (p, now) => { p.x = now % 200 ? 0.08 : 0; }, false],
    ['1,4 m', (p) => { p.x += 0.07; }, true],
    ['só na vertical', (p) => { p.y += 1; }, true],
  ]) {
    await t.test(name, () => {
      const a = at('a', 0);
      const events = walk(party({ noBrakes: true }), 0, 6000, [a], (now) => move(a, now));
      assert.equal(only(events, 'damage').length > 0, hurt);
    });
  }
});

test('comp. 12: voltar a correr para a perda', () => {
  const subject = party({ noBrakes: true });
  const a = at('a', 0);
  walk(subject, 0, 3000, [a]);
  a.x = 3;
  assert.deepEqual(only(walk(subject, 3000, 4800, [a]), 'damage'), []);
});

test('comp. 12: forgive recomeça a janela com 2 s de folga', () => {
  const subject = party({ noBrakes: true });
  const a = at('a', 0);
  walk(subject, 0, 3000, [a]);
  subject.forgive('a', 3000);
  const hurts = only(walk(subject, 3000, 5600, [a]), 'damage');
  assert.ok(hurts.length >= 1 && hurts[0].now >= 5000, `${hurts.map((e) => e.now)}`);
});

test('comp. 12: morto e alvo fixo não sofrem o Ônibus', () => {
  const players = [at('a', 0, 0, { alive: false }), at('b', 5, 0, { fixed: true })];
  assert.deepEqual(only(walk(party({ noBrakes: true }), 0, 8000, players), 'damage'), []);
});

test('corrida comp. 12: com a Batatinha, o Ônibus para no amarelo e no vermelho e dá folga no verde', () => {
  const events = walk(party({ noBrakes: true, redLight: true }), 0, 12_500, [at('a', 0)]);
  const bus = only(events, 'damage').filter((e) => e.amount === 8).map((e) => e.now);
  assert.deepEqual(bus.filter((now) => now > 6100 && now < 11_500), []);
  assert.ok(bus.some((now) => now <= 6000) && bus.some((now) => now >= 11_500 && now <= 12_100), `${bus}`);
});

// ---- Batata Quente ----

// a, b e c longe um do outro; devolve o portador sorteado e os outros dois.
function potatoStage(value = 0) {
  const subject = party({ hotPotato: true }, value);
  const players = [at('a', 0), at('b', 10), at('c', 20)];
  subject.step(100, players);
  const one = players.find((p) => p.id === holder(subject, 100));
  const [two, three] = players.filter((p) => p !== one);
  return { subject, players, one, two, three };
}

test('comp. 14: com 2 vivos ou mais, um vivo recebe a batata por 15 s', () => {
  const subject = party({ hotPotato: true }, 0.5);
  subject.step(100, [at('a', 0, 0, { alive: false }), at('b', 10), at('c', 20)]);
  assert.ok(['b', 'c'].includes(holder(subject, 100)));
  assert.equal(subject.snapshot(100).potato.remainingMs, 15_000);
  const alone = party({ hotPotato: true });
  walk(alone, 0, 5000, [at('a', 0), at('b', 10, 0, { alive: false })]);
  assert.equal(holder(alone, 5000), null);
});

test('comp. 15: passa a 1,8 m ou menos, não a 1,81 m, e o tempo não recomeça', () => {
  const { subject, players, one, two } = potatoStage();
  Object.assign(two, { x: one.x + 1.81, z: one.z });
  walk(subject, 100, 1000, players);
  assert.equal(holder(subject, 1000), one.id);
  two.x = one.x + 1.8;
  subject.step(1100, players);
  assert.equal(holder(subject, 1100), two.id);
  assert.equal(subject.snapshot(1100).potato.remainingMs, 14_000);
});

test('comp. 15: quem passou só a recebe de volta depois de 1,5 s', () => {
  const { subject, players, one, two } = potatoStage();
  Object.assign(two, { x: one.x + 1, z: one.z });
  subject.step(200, players);
  walk(subject, 200, 1600, players);
  assert.equal(holder(subject, 1600), two.id);
  walk(subject, 1600, 1800, players);
  assert.equal(holder(subject, 1800), one.id);
});

test('comp. 17: com dois a até 1,8 m, vale o mais próximo', () => {
  const { subject, players, one, two, three } = potatoStage();
  Object.assign(two, { x: one.x + 1.5, z: one.z });
  Object.assign(three, { x: one.x - 1, z: one.z });
  subject.step(200, players);
  assert.equal(holder(subject, 200), three.id);
});

test('comp. 16: explode no zero, não antes, e a nova sai 3 s depois para outro', () => {
  const { subject, players, one } = potatoStage();
  assert.deepEqual(only(walk(subject, 100, 15_000, players), 'potato_explode'), []);
  const [boom] = only(subject.step(15_100, players), 'potato_explode');
  assert.equal(boom?.holderId, one.id);
  walk(subject, 15_100, 18_000, players);
  assert.equal(holder(subject, 18_000), null);
  walk(subject, 18_000, 18_200, players);
  assert.ok(holder(subject, 18_200) && holder(subject, 18_200) !== one.id);
});

test('comp. 17: o portador que morre passa a batata a quem o matou, com o tempo que sobra', () => {
  const { subject, players, one, three } = potatoStage();
  one.alive = false;
  subject.playerDied(one.id, three.id, 2100, players);
  assert.deepEqual([holder(subject, 2100), subject.snapshot(2100).potato.remainingMs], [three.id, 13_000]);
});

test('comp. 17: na herança o tempo tem 5 s no mínimo', () => {
  const { subject, players, one, two } = potatoStage();
  walk(subject, 100, 14_000, players);
  one.alive = false;
  subject.playerDied(one.id, two.id, 14_000, players);
  assert.equal(subject.snapshot(14_000).potato.remainingMs, 5000);
});

test('comp. 17: assassino protegido ou morto não herda; vai para um candidato', async (t) => {
  for (const [name, change] of [['protegido', { protected: true }], ['morto', { alive: false }]]) {
    await t.test(name, () => {
      const { subject, players, one, two, three } = potatoStage();
      one.alive = false;
      Object.assign(two, change);
      subject.playerDied(one.id, two.id, 200, players);
      assert.equal(holder(subject, 200), three.id);
    });
  }
});

test('comp. 17: a saída do portador passa a batata a um candidato', () => {
  const { subject, players, one, two, three } = potatoStage();
  two.protected = true;
  subject.playerLeft(one.id, 200, players.filter((p) => p !== one));
  assert.equal(holder(subject, 200), three.id);
});

test('comp. 17: morte de quem não tem a batata não muda o portador', () => {
  const { subject, players, one, two, three } = potatoStage();
  two.alive = false;
  subject.playerDied(two.id, three.id, 200, players);
  assert.equal(holder(subject, 200), one.id);
});

test('comp. 17: sem candidato a batata some e sai outra 3 s depois de haver 2 candidatos', () => {
  const { subject, players, one, two, three } = potatoStage();
  Object.assign(two, { protected: true });
  Object.assign(three, { protected: true });
  one.alive = false;
  subject.playerDied(one.id, two.id, 200, players);
  assert.equal(holder(subject, 200), null);
  walk(subject, 200, 5000, players);
  assert.equal(holder(subject, 5000), null);
  Object.assign(two, { protected: false });
  Object.assign(three, { protected: false });
  walk(subject, 5000, 7900, players);
  assert.equal(holder(subject, 7900), null);
  walk(subject, 7900, 8200, players);
  assert.ok([two.id, three.id].includes(holder(subject, 8200)));
});

test('comp. 17: o portador que fica sozinho perde a batata sem explosão', () => {
  const { subject, players, one, two, three } = potatoStage();
  two.alive = false;
  three.alive = false;
  subject.playerDied(two.id, one.id, 200, players);
  subject.playerDied(three.id, one.id, 200, players);
  const events = walk(subject, 200, 20_000, players);
  assert.deepEqual([only(events, 'potato_explode'), holder(subject, 20_000)], [[], null]);
});

test('corrida comp. 16 e 17: portador morto no mesmo passo do zero não explode', async (t) => {
  for (const [name, notified] of [['com playerDied', true], ['só na lista', false]]) {
    await t.test(name, () => {
      const { subject, players, one, two } = potatoStage();
      walk(subject, 100, 15_000, players);
      one.alive = false;
      if (notified) subject.playerDied(one.id, two.id, 15_100, players);
      assert.deepEqual(only(subject.step(15_100, players), 'potato_explode'), []);
      if (notified) assert.equal(holder(subject, 15_100), two.id);
    });
  }
});

// ---- Game com rede falsa ----

const potatoOf = (peer) => peer.game.party.state?.potato ?? null;
const health = (peer, id) => player(peer, id).health;

async function partyMatch(t, ruleIds, options) {
  t.mock.method(Math, 'random', () => 0);
  const host = await match(t, options);
  rules(host, ...ruleIds);
  return host;
}

test('comp. 1: reaplicar as regras a cada voto não reinicia a contagem', async (t) => {
  const host = await partyMatch(t, ['musical_chairs']);
  for (let i = 0; i < 10; i++) {
    run(host, 1900);
    rules(host, 'musical_chairs');
  }
  assert.equal(sentOf(host, 'party_warp').length, 0);
  run(host, 1200);
  assert.equal(sentOf(host, 'party_warp').length, 1);
});

test('comp. 1: os eventos param na votação e no fim da partida', async (t) => {
  for (const [name, stop] of [
    ['votação', (host) => { host.game._ruleVoteOpen = true; }],
    ['fim', (host) => host.game._hostEndMatch()],
  ]) {
    await t.test(name, async (sub) => {
      const host = await partyMatch(sub, ['no_brakes']);
      run(host, 500);
      stop(host);
      run(host, 6000);
      assert.equal(damagesOf(host, 'Ônibus Sem Freio').length, 0);
    });
  }
});

test('comp. 1: tudo some quando a regra sai, na troca de mapa, em Jogar Novamente e ao sair', async (t) => {
  for (const [name, leave] of [
    ['regra sai', (host) => { rules(host); run(host, 1100); }],
    ['troca de mapa', (host) => { host.game._hostStartMapVote(); host.game._hostFinishMapVote(); }],
    ['Jogar Novamente', (host) => { host.game._hostEndMatch(); host.game._hostRematchToMapVote(); }],
    ['sair', (host) => host.game._leaveMatch()],
  ]) {
    await t.test(name, async (sub) => {
      const host = await partyMatch(sub, ['hot_potato']);
      run(host, 1100);
      assert.ok(potatoOf(host));
      leave(host);
      assert.equal(potatoOf(host), null);
    });
  }
});

test('comp. 2: o host manda PARTY_STATE a cada 1 s, com o tempo restante', async (t) => {
  const host = await partyMatch(t, ['hot_potato']);
  run(host, 3200);
  const states = sentOf(host, 'party_state');
  assert.ok(states.length >= 3, `${states.length}`);
  const remaining = states.at(-1).state.potato.remainingMs;
  assert.ok(remaining > 11_000 && remaining <= 13_100, `${remaining}`);
  assert.deepEqual([MSG.PARTY_STATE, MSG.PARTY_WARP, MSG.PARTY_METEOR], ['party_state', 'party_warp', 'party_meteor']);
});

test('comp. 2: quem entra no meio se acerta em até 1 s, e o estado vale durante a votação', async (t) => {
  const host = await partyMatch(t, ['hot_potato'], { ids: ['a', 'b'] });
  run(host, 2000);
  const guest = await connect(t, host, 'g');
  run(host, 1100);
  guest.game._ruleVoteOpen = true;
  deliver(host, guest);
  assert.equal(potatoOf(guest)?.holderId, potatoOf(host).holderId);
});

test('comp. 2: o host ignora PARTY_STATE de um convidado', async (t) => {
  const host = await partyMatch(t, ['hot_potato']);
  run(host, 500);
  const before = potatoOf(host).holderId;
  host.game._onEventMessage('b', { type: 'party_state', state: { light: null, chairsInMs: null, potato: { holderId: 'z', remainingMs: 1 } } });
  assert.equal(potatoOf(host).holderId, before);
});

test('Nunca: o convidado não decide evento, troca nem dano', async (t) => {
  const host = await partyMatch(t, []);
  const guest = await connect(t, host, 'g');
  assert.equal(guest.game.inMatch, true);
  rules(guest, 'red_light', 'musical_chairs', 'meteor_rain', 'no_brakes', 'hot_potato');
  guest.outbox.length = 0;
  run(guest, 22_000);
  const decided = guest.outbox.filter((m) => ['party_state', 'party_warp', 'party_meteor', 'damage', 'death'].includes(m.msg.type));
  assert.deepEqual(decided, []);
});

test('comp. 3: o evento não fere nem quebra o escudo de quem tem proteção', async (t) => {
  const host = await partyMatch(t, ['no_brakes']);
  Object.assign(player(host, 'b'), { spawnProtectionTimer: 60, hasMovedSinceSpawn: true });
  run(host, 3000);
  assert.equal(health(host, 'b'), 100);
  assert.ok(player(host, 'b').spawnProtectionTimer > 0);
  assert.equal(sentOf(host, MSG.SHIELD_BREAK).some((m) => m.playerId === 'b'), false);
  assert.ok(health(host, 'c') < 100);
});

test('comp. 3 e 12: o dano sai com o nome do evento, e o Vidro dobra', async (t) => {
  for (const [ruleIds, amount] of [[['no_brakes'], 8], [['no_brakes', 'glass'], 16]]) {
    await t.test(ruleIds.join('+'), async (sub) => {
      const host = await partyMatch(sub, ruleIds);
      run(host, 2250);
      const hurts = damagesOf(host, 'Ônibus Sem Freio').filter((m) => m.victimId === 'b');
      assert.deepEqual(hurts.map((m) => [m.attackerId, m.damage]), [['b', amount]]);
    });
  }
});

// Deixa com 5 de vida, sem regeneração, pouco antes do primeiro dano do Ônibus.
function aboutToDie(host, id) {
  run(host, 1800);
  Object.assign(player(host, id), { health: 5, healthRegenTimer: 60 });
  run(host, 450);
}

test('comp. 3: a morte por evento solta o Presente de Despedida, sem praga, cura nem ponto', async (t) => {
  const host = await partyMatch(t, ['no_brakes', 'martyrdom', 'dead_curse', 'vampire', 'health_jackpot']);
  aboutToDie(host, 'b');
  assert.equal(player(host, 'b').alive, false);
  assert.ok(sentOf(host, MSG.GRENADE_THROW).some((m) => m.shooterId === 'b'));
  assert.equal(sentOf(host, MSG.WEAPON_EFFECT).some((m) => m.curseFrom), false);
  assert.equal(sentOf(host, MSG.HEALTH_UPDATE).some((m) => m.playerId === 'b'), false);
  assert.deepEqual([...host.game.players.values()].map((p) => p.kills ?? 0), [0, 0, 0, 0]);
});

test('comp. 3: a Segunda Chance vale contra o evento', async (t) => {
  const host = await partyMatch(t, ['no_brakes', 'second_chance']);
  aboutToDie(host, 'b');
  assert.deepEqual([player(host, 'b').alive, health(host, 'b')], [true, 1]);
});

test('comp. 4 e 12: o bot do Mapa de Teste sofre o Ônibus; o alvo fixo não', async (t) => {
  const host = await partyMatch(t, ['no_brakes']);
  Object.assign(player(host, 'b'), { isDummy: true, practiceBot: { step: () => ({ moveX: 0, moveZ: 0 }), reset() {} } });
  player(host, 'c').isDummy = true;
  run(host, 3000);
  assert.ok(health(host, 'b') < 100);
  assert.equal(health(host, 'c'), 100);
});

test('comp. 4 e 5: regras acumuladas rodam juntas', async (t) => {
  const host = await partyMatch(t, ['red_light', 'musical_chairs', 'hot_potato']);
  run(host, 500);
  const { light, chairsInMs, potato } = host.game.party.state;
  assert.deepEqual([light.phase, chairsInMs > 0, Boolean(potato)], ['green', true, true]);
});

test('comp. 5: a tela mostra Corre, 1 2 3 e PARADO', async (t) => {
  const host = await partyMatch(t, ['red_light']);
  for (const [ms, text] of [[500, '🟢 Corre!'], [6000, '🟡 1, 2, 3...'], [1000, '🔴 PARADO!']]) {
    run(host, ms);
    assert.ok(host.screenText().includes(text), text);
  }
});

test('comp. 6: no vermelho, quem anda perde 15 como Batatinha Frita; atingido por tiro, ganha tolerância', async (t) => {
  const host = await partyMatch(t, ['red_light']);
  run(host, 7800);
  place(host, 'b', 20, -20);
  run(host, 100);
  assert.deepEqual(damagesOf(host, 'Batatinha Frita').map((m) => [m.victimId, m.damage]), [['b', 15]]);
  run(host, 500);
  host.game._hostProcessHit('a', 'b', 10, false, false, 'ak47');
  place(host, 'b', 15, -15);
  run(host, 200);
  assert.equal(damagesOf(host, 'Batatinha Frita').length, 1);
});

test('comp. 6: o teletransporte por blink não pune no vermelho', async (t) => {
  const host = await partyMatch(t, ['red_light']);
  run(host, 7800);
  host.game._applyBlinkWarp('blink-1', { playerId: 'b', from: { x: 27, y: 1, z: -27 }, landing: { x: 10, y: 0, z: -10 } });
  run(host, 300);
  assert.equal(damagesOf(host, 'Batatinha Frita').length, 0);
});

test('comp. 6: no vermelho o Amor não empurra', async (t) => {
  const host = await partyMatch(t, ['red_light', 'love_magnet'], { ids: ['a', 'b'] });
  place(host, 'a', 0, 0);
  place(host, 'b', 8, 0);
  run(host, 300);
  assert.ok(player(host, 'a').x > 0.3, 'no verde puxa');
  run(host, 7400);
  place(host, 'a', 0, 0);
  place(host, 'b', 8, 0);
  run(host, 600);
  assert.ok(Math.abs(player(host, 'a').x) < 0.01, `${player(host, 'a').x}`);
});

test('comp. 6: no vermelho o gelo freia como o chão normal', async (t) => {
  const host = await partyMatch(t, ['red_light', 'ice']);
  const slide = () => {
    Object.assign(player(host, 'a'), { x: 0, z: 0, vx: 6, vz: 0, momentum: 0 });
    run(host, 500);
    return player(host, 'a').vx;
  };
  run(host, 500);
  assert.ok(slide() > 2, 'no verde desliza');
  run(host, 6800);
  assert.ok(slide() < 0.5, 'no vermelho freia');
});

test('comp. 7: nos últimos 3 s a tela conta a troca', async (t) => {
  const host = await partyMatch(t, ['musical_chairs']);
  run(host, 17_500);
  assert.ok(host.screenText().includes('🪑 Troca em 3'));
});

test('comp. 8: PARTY_WARP vai uma vez, troca os lugares e usa o warpId', async (t) => {
  const host = await partyMatch(t, ['musical_chairs']);
  const guest = await connect(t, host, 'g');
  place(host, 'g', 0, 20);
  const ids = ['a', 'b', 'c', 'd', 'g'];
  const spot = (peer, id) => [Math.round(player(peer, id).x), Math.round(player(peer, id).z)].join();
  const before = new Map(ids.map((id) => [id, spot(host, id)]));
  run(host, 20_100);
  const [warp, ...others] = sentOf(host, 'party_warp');
  assert.equal(others.length, 0);
  assert.deepEqual(warp.moves.map((m) => m.playerId).sort(), ids);
  for (const id of ids) {
    assert.notEqual(spot(host, id), before.get(id), id);
    assert.ok([...before.values()].includes(spot(host, id)), id);
    assert.equal(player(host, id).warpId, warp.id);
  }
  assert.equal(new Set(ids.map((id) => spot(host, id))).size, 5, 'o host lê tudo antes de mover');
  deliver(host, guest);
  assert.deepEqual(ids.map((id) => spot(guest, id)), ids.map((id) => spot(host, id)));
});

test('comp. 8: quem está abaixo do chão não participa', async (t) => {
  const host = await partyMatch(t, ['musical_chairs']);
  run(host, 19_900);
  place(host, 'd', 27, 27, -1);
  run(host, 200);
  assert.deepEqual(sentOf(host, 'party_warp')[0].moves.map((m) => m.playerId).sort(), ['a', 'b', 'c']);
});

test('comp. 8: se o portador da bandeira troca de lugar, a bandeira volta à base', async (t) => {
  const host = await partyMatch(t, ['musical_chairs'], { objective: 'ctf' });
  const home = { ...host.game.flagRound.home };
  run(host, 19_800);
  host.game.flagRound.take(player(host, 'b'), host.game._gameTimeMs);
  run(host, 300);
  assert.equal(host.game.flagRound.carrierId, null);
  assert.deepEqual(host.game.flagRound.position, home);
});

// ---- Meteoro no jogo ----

// Mundo real, para telhado, parede e piso valerem.
async function meteorMatch(t, obstacles = [], mapExtra = {}) {
  const host = await partyMatch(t, [], { ids: ['a', 'b'] });
  host.game.mapData = openMap(MAPS.arena_01.id, 'deathmatch', { obstacles, ...mapExtra });
  host.game.world = new World(host.game.scene, host.game.mapData);
  place(host, 'a', 0, 0);
  place(host, 'b', 0, 0);
  rules(host, 'meteor_rain');
  return host;
}

// Espera o anúncio, põe "b" a "dx" metros do ponto e devolve o dano que o impacto causa.
function meteorOn(host, dx, obstaclesAfter = () => {}) {
  run(host, 2600);
  const [meteor] = sentOf(host, 'party_meteor');
  place(host, 'a', -25, 25);
  place(host, 'b', meteor.x + dx, meteor.z);
  player(host, 'b').health = 100;
  obstaclesAfter(meteor);
  run(host, 1600);
  return { meteor, damage: damagesOf(host, 'Meteoro').filter((m) => m.victimId === 'b').map((m) => m.damage)[0] ?? 0 };
}

test('comp. 9 e 10: o anel é anunciado com 1,5 s e o dano cai em linha reta até o corpo', async (t) => {
  for (const [dx, expected] of [[0, 58.75], [2, 42.9], [3.8, 21.2], [4, 0]]) {
    await t.test(`${dx} m`, async (sub) => {
      const host = await meteorMatch(sub);
      const { meteor, damage } = meteorOn(host, dx);
      assert.equal(meteor.delayMs, 1500);
      assert.ok(Math.abs(damage - expected) <= 1, `${damage}`);
    });
  }
});

test('comp. 10: parede entre o impacto e o corpo protege', async (t) => {
  const host = await meteorMatch(t);
  const { damage } = meteorOn(host, 2, (meteor) => {
    const wall = { minX: meteor.x + 0.9, maxX: meteor.x + 1.1, minY: 0, maxY: 3, minZ: meteor.z - 3, maxZ: meteor.z + 3 };
    host.game.world.getColliders = () => [wall];
  });
  assert.equal(damage, 0);
});

test('comp. 9: o telhado recebe o meteoro e protege quem está embaixo', async (t) => {
  const host = await meteorMatch(t, [{ x: 0, y: 3.25, z: 0, w: 40, h: 0.5, d: 40 }]);
  const { meteor, damage } = meteorOn(host, 0);
  assert.ok(Math.abs(meteor.y - 3.5) < 0.2, `${meteor.y}`);
  assert.equal(damage, 0);
});

test('comp. 10: o ponto fica dentro da arena e fora dos buracos', async (t) => {
  const hole = { minX: 24, maxX: 28, minZ: 24, maxZ: 28 };
  const host = await meteorMatch(t, [], { groundHoles: [hole] });
  let seed = 11;
  Math.random.mock.mockImplementation(() => (seed = (seed * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) {
    place(host, 'a', 29.5, 29.5);
    place(host, 'b', 28.5, 26);
    for (const id of ['a', 'b']) Object.assign(player(host, id), { health: 100, spawnProtectionTimer: 30 });
    run(host, 2500);
  }
  const meteors = sentOf(host, 'party_meteor');
  assert.ok(meteors.length >= 30);
  assert.deepEqual(meteors.filter((m) => Math.abs(m.x) > 30 || Math.abs(m.z) > 30 ||
    (m.x > hole.minX && m.x < hole.maxX && m.z > hole.minZ && m.z < hole.maxZ)), []);
});

// ---- Batata no jogo ----

// Portador no centro; os outros três em "spots", na ordem.
async function potatoMatch(t, extraRules = [], spots = CLEAR) {
  const host = await partyMatch(t, ['hot_potato', ...extraRules]);
  run(host, 500);
  const holderId = potatoOf(host).holderId;
  const others = ['a', 'b', 'c', 'd'].filter((id) => id !== holderId);
  run(host, 14_200);
  place(host, holderId, 0, 0);
  others.forEach((id, i) => place(host, id, ...spots[i]));
  return { host, holderId, others };
}
const CLEAR = [[20, 0], [-20, 0], [0, 20]];
const BLAST = [[3.9, 0], [-4.1, 0], [0, 20]];

test('comp. 14: o portador lê o aviso com o tempo', async (t) => {
  const host = await partyMatch(t, ['hot_potato'], { ids: ['a', 'b'] });
  place(host, 'a', 0, 0);
  place(host, 'b', 20, 0);
  run(host, 500);
  if (potatoOf(host).holderId !== 'a') {
    place(host, 'a', 20.5, 0);
    run(host, 100);
    place(host, 'a', 0, 0);
  }
  run(host, 3500 - host.now);
  assert.ok(host.screenText().includes('🥔 PASSE A BATATA! 12'));
});

test('comp. 14: o portador corre 20% mais', async (t) => {
  const host = await partyMatch(t, ['hot_potato'], { ids: ['a', 'b'] });
  place(host, 'a', 0, 0);
  place(host, 'b', 20, 0);
  run(host, 500);
  host.game.input.getMoveInput = () => ({ moveX: 0, moveZ: 1, jump: false, sprint: false, crouch: false, fire: false });
  const speed = () => {
    Object.assign(player(host, 'a'), { x: 0, z: 0, vx: 0, vz: 0, momentum: 0 });
    run(host, 1000);
    const { vx, vz } = player(host, 'a');
    return Math.hypot(vx, vz);
  };
  const first = potatoOf(host).holderId;
  const one = speed();
  Object.assign(player(host, 'b'), { x: player(host, 'a').x, z: player(host, 'a').z });
  run(host, 1100);
  assert.notEqual(potatoOf(host).holderId, first);
  place(host, 'b', 20, 0);
  const two = speed();
  const ratio = first === 'a' ? one / two : two / one;
  assert.ok(Math.abs(ratio - 1.2) < 0.03, `${ratio}`);
});

test('comp. 16: a explosão mata o portador apesar da Segunda Chance, sem granada, e tira 60 até 4 m', async (t) => {
  const { host, holderId, others } = await potatoMatch(t, ['second_chance', 'martyrdom'], BLAST);
  run(host, 500);
  assert.equal(player(host, holderId).alive, false);
  const [death] = sentOf(host, MSG.DEATH);
  assert.deepEqual([death.victimId, death.attackerId, death.weaponName], [holderId, holderId, 'Batata Quente']);
  assert.equal(sentOf(host, MSG.GRENADE_THROW).length, 0);
  assert.deepEqual(others.map((id) => health(host, id)), [40, 100, 100]);
  assert.deepEqual(others.map((id) => player(host, id).kills ?? 0), [0, 0, 0]);
});

test('comp. 16: parede protege da explosão', async (t) => {
  const { host, others } = await potatoMatch(t, [], BLAST);
  host.game.world.getColliders = () => [{ minX: 2, maxX: 2.2, minY: 0, maxY: 4, minZ: -2, maxZ: 2 }];
  run(host, 500);
  assert.equal(health(host, others[0]), 100);
});

test('corrida comp. 16 e 17: portador morto perto do zero passa a batata e não explode', async (t) => {
  const { host, holderId, others } = await potatoMatch(t, [], [[1, 5], [-20, 0], [0, 20]]);
  host.game._hostKillPlayer(player(host, holderId), player(host, others[0]), {});
  run(host, 1100);
  assert.deepEqual(sentOf(host, MSG.DEATH).map((m) => m.victimId), [holderId]);
  assert.deepEqual([potatoOf(host).holderId, health(host, others[0])], [others[0], 100]);
});

test('comp. 17: o portador que sai da sala passa a batata', async (t) => {
  const host = await partyMatch(t, ['hot_potato']);
  run(host, 500);
  let holderId = potatoOf(host).holderId;
  if (holderId === 'a') {
    place(host, 'b', player(host, 'a').x, player(host, 'a').z);
    run(host, 100);
    holderId = 'b';
  }
  drop(host, holderId);
  run(host, 1100);
  assert.ok(potatoOf(host).holderId && potatoOf(host).holderId !== holderId);
});

// ---- Batata e proteção de nascimento ----

test('comp. 3 e 14: o sorteio nunca escolhe quem tem proteção', async (t) => {
  for (const value of [0, 0.3, 0.6, 0.999999]) {
    await t.test(`sorteio ${value}`, () => {
      const subject = party({ hotPotato: true }, value);
      subject.step(100, [at('a', 0, 0, { protected: true }), at('b', 10), at('c', 20)]);
      assert.ok(['b', 'c'].includes(holder(subject, 100)), `${holder(subject, 100)}`);
    });
  }
  const all = party({ hotPotato: true });
  const protectedOnes = [at('a', 0, 0, { protected: true }), at('b', 10, 0, { protected: true })];
  walk(all, 0, 5000, protectedOnes);
  assert.equal(holder(all, 5000), null);
});

test('comp. 3 e 15: o contato não passa a batata a quem tem proteção; sem ela, passa', () => {
  const { subject, players, one, two } = potatoStage();
  Object.assign(two, { x: one.x + 1, z: one.z, protected: true });
  walk(subject, 100, 3000, players);
  assert.equal(holder(subject, 3000), one.id);
  two.protected = false;
  subject.step(3100, players);
  assert.equal(holder(subject, 3100), two.id);
});

// ---- Tolerâncias no jogo ----

const busHurts = (host, id) => damagesOf(host, 'Ônibus Sem Freio').filter((m) => m.victimId === id).length;

function respawnNow(host, id) {
  host.game._hostKillPlayer(player(host, id), null, {});
  player(host, id).respawnTimer = 0.001;
  run(host, 50);
  assert.equal(player(host, id).alive, true);
  player(host, id).spawnProtectionTimer = 0;
}

test('comp. 6: depois de um tiro com recuo há 0,6 s de tolerância', async (t) => {
  for (const [name, ruleIds, punished] of [['com recuo', ['red_light', 'recoil'], 0], ['sem recuo', ['red_light'], 1]]) {
    await t.test(name, async (sub) => {
      const host = await partyMatch(sub, ruleIds);
      host.game.world.spatialGrid = null;
      run(host, 7800);
      host.game._performLocalShot();
      place(host, 'a', 0, 0);
      run(host, 200);
      assert.equal(damagesOf(host, 'Batatinha Frita').filter((m) => m.victimId === 'a').length, punished);
    });
  }
});

test('comp. 6: quem nasce no vermelho tem 0,6 s de tolerância e um ponto novo', async (t) => {
  const host = await partyMatch(t, ['red_light']);
  run(host, 7800);
  respawnNow(host, 'b');
  place(host, 'b', 10, 10);
  run(host, 200);
  assert.equal(damagesOf(host, 'Batatinha Frita').length, 0);
  run(host, 600);
  place(host, 'b', 14, 14);
  run(host, 100);
  assert.deepEqual(damagesOf(host, 'Batatinha Frita').map((m) => m.victimId), ['b']);
});

test('comp. 6: no vermelho o Furacão não empurra', async (t) => {
  const host = await partyMatch(t, []);
  host.game.world = new World(host.game.scene, openMap(MAPS.arena_01.id));
  rules(host, 'red_light', 'hurricane');
  const pushed = () => {
    const vortex = host.game.world.hurricane;
    Object.assign(player(host, 'a'), { x: vortex.x + 4, y: 0, z: vortex.z, vx: 0, vy: 0, vz: 0, health: 100, grounded: true });
    const before = { x: player(host, 'a').x, z: player(host, 'a').z };
    run(host, 100);
    return Math.hypot(player(host, 'a').x - before.x, player(host, 'a').z - before.z);
  };
  run(host, 500);
  assert.ok(pushed() > 0.05, 'no verde empurra');
  run(host, 7200);
  const red = pushed();
  assert.ok(red < 0.01, `${red}`);
});

test('comp. 10: rampa entre o impacto e o corpo protege', async (t) => {
  const ramp = { minX: 0.8, maxX: 1.4, minZ: -3, maxZ: 3, yLow: 0, yHigh: 3, dir: '-x', mat: 'wood' };
  for (const [name, ramps, expected] of [['com a rampa', [ramp], 0], ['sem a rampa', [], 42.9]]) {
    await t.test(name, async (sub) => {
      const host = await meteorMatch(sub, [], { ramps });
      const { meteor, damage } = meteorOn(host, 2);
      assert.ok(Math.abs(meteor.x) < 0.01, 'o ponto mudou de lugar');
      assert.ok(Math.abs(damage - expected) <= (expected ? 1 : 0), `${damage}`);
    });
  }
});

test('comp. 12: depois de um teletransporte o Ônibus dá 2 s de folga', async (t) => {
  const host = await partyMatch(t, ['no_brakes']);
  run(host, 3000);
  assert.ok(busHurts(host, 'b') > 0);
  host.game._applyBlinkWarp('blink-1', { playerId: 'b', from: { x: 27, y: 1, z: -27 }, landing: { x: 10, y: 0, z: -10 } });
  const before = busHurts(host, 'b');
  run(host, 1800);
  assert.equal(busHurts(host, 'b'), before);
  run(host, 900);
  assert.ok(busHurts(host, 'b') > before);
});

test('comp. 12: ao nascer o Ônibus dá 2 s de folga', async (t) => {
  const host = await partyMatch(t, ['no_brakes']);
  run(host, 3000);
  respawnNow(host, 'b');
  const before = busHurts(host, 'b');
  run(host, 1800);
  assert.equal(busHurts(host, 'b'), before);
  run(host, 900);
  assert.ok(busHurts(host, 'b') > before);
});

// ---- Achados da revisão ----

// A luz vermelha entra em 12 s e vale de 19 a 21,5 s; a Dança cai em 20 s. "b" anda e morre no passo da troca.
async function deathOnSwap(t, ids) {
  const host = await partyMatch(t, ['musical_chairs'], { ids });
  run(host, 12_000);
  rules(host, 'musical_chairs', 'red_light');
  run(host, 7700);
  Object.assign(player(host, 'b'), { health: 10, healthRegenTimer: 60 });
  assert.equal(sentOf(host, 'party_warp').length, 0);
  place(host, 'b', 10, -10);
  host.game._gameTimeMs += 400;
  run(host, 50);
  assert.deepEqual(sentOf(host, MSG.DEATH).map((m) => [m.victimId, m.weaponName]), [['b', 'Batatinha Frita']]);
  return host;
}

test('corrida comp. 8: quem morre pela luz vermelha no passo da troca não entra na Dança', async (t) => {
  const host = await deathOnSwap(t, ['a', 'b', 'c', 'd']);
  const [warp] = sentOf(host, 'party_warp');
  assert.deepEqual(warp.moves.map((m) => m.playerId).sort(), ['a', 'c', 'd']);
  const spot = ({ x, z }) => `${Math.round(x)},${Math.round(z)}`;
  assert.deepEqual(warp.moves.map((m) => spot(m.landing)).sort(), warp.moves.map((m) => spot(m.from)).sort());
  assert.deepEqual(warp.moves.filter((m) => spot(m.landing) === spot(m.from)).map((m) => m.playerId), []);
});

test('corrida comp. 8: se a morte deixa menos de 2 vivos, a Dança não acontece', async (t) => {
  const host = await deathOnSwap(t, ['a', 'b']);
  assert.equal(sentOf(host, 'party_warp').length, 0);
  assert.deepEqual([player(host, 'a').x, player(host, 'a').z].map(Math.round), [-27, -27]);
});

test('Nunca: o convidado descarta PARTY_* malformada sem erro', async (t) => {
  const landing = { x: 1, y: 0, z: 1 };
  const bad = [
    ...[undefined, null, 5, 'x', {}, { potato: 5 }].map((state) => ({ type: 'party_state', state })),
    ...[undefined, null, 'x', { length: 3 }, [null], [5], [{ playerId: 'a' }], [{ playerId: 'a', from: null, landing: null }],
      [{ playerId: 'a', from: landing, landing: { x: 'x', y: 0, z: 0 } }]].map((moves) => ({ type: 'party_warp', id: 'w', moves })),
    { type: 'party_meteor' },
    { type: 'party_meteor', id: 'm', x: 'x', y: 0, z: 0, delayMs: 1500 },
    { type: 'party_meteor', id: 'm', x: 0, y: null, z: 0, delayMs: 1500 },
  ];
  for (const msg of bad) {
    await t.test(JSON.stringify(msg), async (sub) => {
      const host = await partyMatch(sub, ['hot_potato']);
      const guest = await connect(sub, host, 'g');
      run(host, 1100);
      deliver(host, guest);
      const seen = () => JSON.stringify([guest.game.party.state,
        [...guest.game.players.values()].map((p) => [p.id, p.x, p.y, p.z, p.warpId ?? null])]);
      const before = seen();
      let objects = 0;
      guest.game.scene.traverse(() => { objects += 1; });
      assert.doesNotThrow(() => guest.game._onEventMessage(host.id, structuredClone(msg)));
      assert.equal(seen(), before);
      let after = 0;
      guest.game.scene.traverse(() => { after += 1; });
      assert.equal(after, objects);
      assert.doesNotThrow(() => run(guest, 200));
    });
  }
});

// ---- Mutantes que sobreviveram ----

// Proteção de quem já andou: um tiro a quebraria.
function shield(host, id) {
  Object.assign(player(host, id), { spawnProtectionTimer: 60, hasMovedSinceSpawn: true });
}
function assertShielded(host, id) {
  assert.equal(health(host, id), 100);
  assert.ok(player(host, id).spawnProtectionTimer > 0, 'o escudo continua');
  assert.equal(sentOf(host, MSG.SHIELD_BREAK).filter((m) => m.playerId === id).length, 0);
}

test('comp. 3: o meteoro não fere nem quebra o escudo de quem tem proteção e já andou', async (t) => {
  const host = await meteorMatch(t);
  const { damage } = meteorOn(host, 0, () => shield(host, 'b'));
  assert.equal(damage, 0);
  assertShielded(host, 'b');
});

test('comp. 3: a explosão da batata não fere nem quebra o escudo de quem tem proteção e já andou', async (t) => {
  const { host, holderId, others } = await potatoMatch(t, [], BLAST);
  shield(host, others[0]);
  run(host, 500);
  assert.equal(player(host, holderId).alive, false);
  assertShielded(host, others[0]);
});

test('comp. 3 e 14: no jogo, o sorteio da batata não escolhe quem tem proteção', async (t) => {
  for (const [value, id] of [[0, 'a'], [0.999999, 'd']]) {
    await t.test(`sorteio ${value}, "${id}" protegido`, async (sub) => {
      const host = await partyMatch(sub, []);
      Math.random.mock.mockImplementation(() => value);
      shield(host, id);
      rules(host, 'hot_potato');
      run(host, 500);
      assert.ok(potatoOf(host)?.holderId, 'há portador');
      assert.notEqual(potatoOf(host).holderId, id);
    });
  }
});

test('comp. 3 e 15: no jogo, o contato não passa a batata a quem tem proteção', async (t) => {
  const host = await partyMatch(t, ['hot_potato']);
  run(host, 500);
  const holderId = potatoOf(host).holderId;
  const other = ['a', 'b', 'c', 'd'].find((id) => id !== holderId);
  const { x, z } = player(host, holderId);
  place(host, other, x, z);
  shield(host, other);
  run(host, 1500);
  assert.equal(potatoOf(host).holderId, holderId);
  player(host, other).spawnProtectionTimer = 0;
  run(host, 1100);
  assert.equal(potatoOf(host).holderId, other);
});

test('comp. 6: andar entre 0,3 e 0,6 s do vermelho não pune, e o ponto é o do fim dos 0,6 s', async (t) => {
  const host = await partyMatch(t, ['red_light']);
  const hurts = () => damagesOf(host, 'Batatinha Frita').length;
  run(host, 7350);
  place(host, 'b', 20, -20);
  run(host, 150);
  place(host, 'b', 15, -15);
  run(host, 500);
  assert.equal(hurts(), 0);
  place(host, 'b', 15.4, -15);
  run(host, 100);
  assert.equal(hurts(), 0, 'a 0,4 m do ponto');
  place(host, 'b', 15.7, -15);
  run(host, 100);
  assert.equal(hurts(), 1, 'a 0,7 m do ponto');
});

test('comp. 7: antes dos 17 s a tela não mostra a contagem da troca', async (t) => {
  const host = await partyMatch(t, ['musical_chairs']);
  for (let ms = 400; ms <= 16_800; ms += 400) {
    run(host, 400);
    assert.equal(host.screenText().includes('Troca em'), false, `${ms} ms`);
  }
});
