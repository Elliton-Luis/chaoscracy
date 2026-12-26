// Task 27: a Besta acerta quando passa bem perto.
import assert from 'node:assert/strict';
import test from 'node:test';
import { WEAPONS, WEAPON_LIST } from '../src/config.js';
import { MSG } from '../src/network/protocol.js';
import { applyNearMiss } from '../src/near_miss.js';
import { Weapon } from '../src/weapon.js';
import { connect, match, place, player, sentOf } from './fake_party_game.js';

// Tiro reto em +x, a 1 m do chão. O corpo tem 0,3 m de raio: o lado z = 0,8 fica a 0,5 m do corpo.
const ORIGIN = { x: 0, y: 1, z: 0 };

function missPellet(extra = {}) {
  return { hitPoint: { x: 40, y: 1, z: 0 }, hitNormal: null, hitPlayerId: null, hitRocketId: null,
    isHead: false, hitZone: null, distance: 40, ...extra };
}

const at = (id, x, z = 0, extra = {}) => ({ id, alive: true, x, y: 0, z, ...extra });
const shooter = at('s', 0);

function graze(pellet, rivals, { colliders = [], nearMissRadius = 0.5, by = shooter } = {}) {
  const players = new Map([by, ...rivals].map((one) => [one.id, one]));
  return applyNearMiss(pellet, { origin: ORIGIN, shooter: by, players, colliders, nearMissRadius });
}

const box = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minY: 0, maxY: 3, minZ, maxZ });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.05, `${actual} != ${expected}`);

test('T-27 comp. 1: o tiro que passa perto vira acerto no corpo do rival, no ponto mais próximo', () => {
  const wallPellet = missPellet({ hitNormal: { x: -1, y: 0, z: 0 } });
  const result = graze(wallPellet, [at('v', 10, 0.7)]);
  const { hitPlayerId, isHead, hitZone, hitNormal, hitRocketId } = result;
  assert.deepEqual({ hitPlayerId, isHead, hitZone, hitNormal, hitRocketId },
    { hitPlayerId: 'v', isHead: false, hitZone: 'body', hitNormal: null, hitRocketId: null });
  near(result.hitPoint.x, 10);
  near(result.hitPoint.y, 1);
  // Entre a superfície do corpo (0,4) e o eixo dele (0,7).
  assert.ok(result.hitPoint.z >= 0.39 && result.hitPoint.z <= 0.71, `z=${result.hitPoint.z}`);
  near(result.distance, Math.hypot(10, result.hitPoint.z));
});

test('T-27 comp. 2: a 0,49 m do corpo o tiro acerta', () => {
  assert.equal(graze(missPellet(), [at('v', 10, 0.79)]).hitPlayerId, 'v');
});

test('T-27 comp. 2: a 0,51 m do corpo o tiro erra e o pellet volta igual', () => {
  assert.deepEqual(graze(missPellet(), [at('v', 10, 0.81)]), missPellet());
});

test('T-27 comp. 2: por cima da cabeça, o corpo termina a 1,5 m de altura', async (t) => {
  // O tiro passa a 1 m do chão; o rival desce para o topo do corpo ficar abaixo dele.
  for (const [name, y, hitPlayerId] of [['0,49 m acima', -1.29, 'v'], ['0,51 m acima', -1.31, null]]) {
    await t.test(name, () => {
      assert.equal(graze(missPellet(), [at('v', 10, 0, { y })]).hitPlayerId, hitPlayerId);
    });
  }
});

test('T-27 comp. 3: o pellet que já acertou jogador ou míssil volta igual, e a cabeça continua cabeça', async (t) => {
  const cases = [
    ['cabeça', { hitPlayerId: 'outro', isHead: true, hitZone: 'head' }],
    ['corpo', { hitPlayerId: 'outro', hitZone: 'body' }],
    ['míssil', { hitRocketId: 'r1' }],
  ];
  for (const [name, hit] of cases) {
    await t.test(name, () => {
      assert.deepEqual(graze(missPellet(hit), [at('v', 10, 0.5)]), missPellet(hit));
    });
  }
});

test('T-27 comp. 4: com dois rivais ao alcance, vale o mais próximo da origem ao longo do tiro', () => {
  const first = at('perto', 10, 0.75);
  const second = at('longe', 20, 0);
  assert.equal(graze(missPellet(), [first, second]).hitPlayerId, 'perto');
  assert.equal(graze(missPellet(), [second, first]).hitPlayerId, 'perto');
});

// O tiro parou numa parede em x = 10.
const stopped = () => missPellet({ hitPoint: { x: 10, y: 1, z: 0 }, hitNormal: { x: -1, y: 0, z: 0 }, distance: 10 });

test('T-27 comp. 5: depois do fim do tiro, só conta o rival a até 0,5 m desse fim', () => {
  assert.equal(graze(stopped(), [at('v', 10.7)]).hitPlayerId, 'v');
  assert.deepEqual(graze(stopped(), [at('v', 10.9)]), stopped());
});

test('T-27 comp. 5 e Nunca: o rival atrás da parede não leva o tiro, mesmo a menos de 0,5 m do fim', () => {
  const colliders = [box(10, 10.2, -3, 3)];
  assert.deepEqual(graze(stopped(), [at('v', 10.7)], { colliders }), stopped());
});

test('T-27 comp. 6: sem linha de visão até o centro do corpo não há acerto', () => {
  const rivals = [at('v', 10, 0.79)];
  assert.deepEqual(graze(missPellet(), rivals, { colliders: [box(2, 20, 0.3, 0.4)] }), missPellet());
  assert.equal(graze(missPellet(), rivals, { colliders: [box(2, 20, -0.4, -0.3)] }).hitPlayerId, 'v');
});

test('T-27 comp. 7: quem atirou, o aliado, o morto e o rival atrás da origem não contam', async (t) => {
  const by = at('s', 0, 0, { teamId: 0 });
  const cases = [
    ['quem atirou', []],
    ['aliado', [at('v', 10, 0.5, { teamId: 0 })]],
    ['morto', [at('v', 10, 0.5, { alive: false })]],
    ['atrás da origem', [at('v', -0.7)]],
  ];
  for (const [name, rivals] of cases) {
    await t.test(name, () => assert.deepEqual(graze(missPellet(), rivals, { by }), missPellet()));
  }
});

test('T-27 comp. 7: o rival do outro time e o boneco de treino contam', () => {
  const by = at('s', 0, 0, { teamId: 0 });
  assert.equal(graze(missPellet(), [at('v', 10, 0.5, { teamId: 1 })], { by }).hitPlayerId, 'v');
  assert.equal(graze(missPellet(), [at('boneco', 10, 0.5, { isDummy: true })]).hitPlayerId, 'boneco');
});

test('T-27 comp. 9: sem nearMissRadius, ou com 0, o pellet volta igual', () => {
  const players = new Map([['v', at('v', 10)]]);
  const context = { origin: ORIGIN, shooter, players, colliders: [] };
  assert.deepEqual(applyNearMiss(missPellet(), context), missPellet());
  assert.deepEqual(applyNearMiss(missPellet(), { ...context, nearMissRadius: 0 }), missPellet());
});

test('T-27 comp. 10: o pellet que quicou volta igual', () => {
  const bounced = () => missPellet({ bouncePoints: [{ x: 5, y: 1, z: 0 }] });
  assert.deepEqual(graze(bounced(), [at('v', 10, 0.5)]), bounced());
});

test('T-27 comp. 10: com a lista de quiques vazia a regra vale', () => {
  assert.equal(graze(missPellet({ bouncePoints: [] }), [at('v', 10, 0.5)]).hitPlayerId, 'v');
});

test('T-27 Nunca: a função não altera o pellet recebido', () => {
  const pellet = missPellet({ hitNormal: { x: -1, y: 0, z: 0 } });
  const before = structuredClone(pellet);
  assert.equal(graze(pellet, [at('v', 10, 0.5)]).hitPlayerId, 'v');
  assert.deepEqual(pellet, before);
});

test('T-27 Nunca: só a Besta tem acerto de raspão, de 0,5 m, e o summary avisa', () => {
  assert.deepEqual(WEAPON_LIST.filter((weapon) => weapon.nearMissRadius).map((weapon) => weapon.id), ['crossbow']);
  assert.equal(WEAPONS.crossbow.nearMissRadius, 0.5);
  assert.match(WEAPONS.crossbow.summary, /acerta de raspão/i);
});

// ---- No jogo ----

// "a" atira em +x; o pellet do raio erra, a 0,3 m do corpo de "b", que está a 10 m.
function aimBeside(peer, shooterId, weaponId) {
  place(peer, shooterId, 0, 0);
  place(peer, 'b', 10, 0.6);
  place(peer, 'c', -20, -20);
  place(peer, 'd', 20, 20);
  player(peer, shooterId).setWeaponModel(weaponId);
  peer.game.weapon = new Weapon(WEAPONS[weaponId]);
  const eye = player(peer, shooterId).getEyePosition();
  peer.game.weapon.performHitscan = () => [missPellet({ hitPoint: { x: 40, y: eye.y, z: 0 } })];
}

test('T-27 comp. 8: o raspão do host tira o dano do corpo e vai na mensagem SHOT', async (t) => {
  const host = await match(t);
  aimBeside(host, 'a', 'crossbow');
  host.game._performLocalShot();
  const [{ pellets }] = sentOf(host, MSG.SHOT);
  assert.deepEqual([pellets[0].hitPlayerId, pellets[0].hitZone, pellets[0].isHead], ['b', 'body', false]);
  assert.equal(player(host, 'b').health, 27);
});

test('T-27 comp. 8: o convidado envia o pellet já com o acerto, e o host aplica o dano', async (t) => {
  const host = await match(t);
  const guest = await connect(t, host, 'e');
  aimBeside(host, 'e', 'crossbow');
  aimBeside(guest, 'e', 'crossbow');
  guest.outbox.length = 0;
  guest.game._performLocalShot();
  const shot = guest.outbox.find((sent) => sent.msg.type === MSG.SHOT).msg;
  assert.equal(shot.pellets[0].hitPlayerId, 'b');
  host.game._onEventMessage('e', shot);
  assert.equal(player(host, 'b').health, 27);
});

test('T-27 Nunca: outra arma não ganha raspão no jogo', async (t) => {
  const host = await match(t);
  aimBeside(host, 'a', 'ak47');
  host.game._performLocalShot();
  assert.equal(sentOf(host, MSG.SHOT)[0].pellets[0].hitPlayerId, null);
  assert.equal(player(host, 'b').health, 100);
});
