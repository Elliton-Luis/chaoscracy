// Task 25: Carabina Relâmpago, Lança-Chamas e Besta mais fortes; a faca não muda fora do Gun Game.
import assert from 'node:assert/strict';
import test from 'node:test';
import { WEAPONS, WEAPON_CATEGORIES } from '../src/config.js';
import { MSG } from '../src/network/protocol.js';
import { join, match, place, player, rules, sentOf } from './fake_party_game.js';

const health = (host, ...ids) => ids.map((id) => player(host, id).health);

// Um tiro já validado: só o dano.
function shoot(host, weaponId, victimId, { distance = 5, isHead = false } = {}) {
  host.game._hostResolveShotDamage('a', WEAPONS[weaponId], [{ hitPlayerId: victimId, distance, isHead }]);
}

// Todos longe uns dos outros, para o raio não saltar.
async function spread(t) {
  const host = await match(t);
  place(host, 'a', 0, 0);
  place(host, 'b', 10, 0);
  place(host, 'c', -20, -20);
  place(host, 'd', 20, 20);
  return host;
}

// a atira em b; c está a 1 m de b, d a 3 m de c, e a 3 m de d.
async function chainLine(t) {
  const host = await match(t);
  join(host, 'e');
  [['a', 0], ['b', 10], ['c', 11], ['d', 14], ['e', 17]].forEach(([id, x]) => place(host, id, x, 0));
  return host;
}

test('T-25 decisão: os valores da Carabina, do Lança-Chamas e da Besta são os da tabela', () => {
  const pick = (id, keys) => Object.fromEntries(keys.map((key) => [key, WEAPONS[id][key]]));
  assert.deepEqual(pick('arc_carbine', ['damage', 'rpm', 'magSize', 'reloadTime', 'tracerSpeed']),
    { damage: 34, rpm: 190, magSize: 12, reloadTime: 1.5, tracerSpeed: 260 });
  assert.deepEqual(WEAPONS.arc_carbine.chain.damage, [22, 14]);
  assert.equal(WEAPONS.flamethrower.damage, 11);
  assert.deepEqual(pick('crossbow', ['damage', 'headshotDamage', 'rpm', 'reloadTime']),
    { damage: 65, headshotDamage: 130, rpm: 70, reloadTime: 0.85 });
  assert.match(WEAPONS.arc_carbine.summary, /34/);
});

test('T-25 comp. 1: a Carabina elimina no terceiro tiro no corpo, de perto e no alcance máximo', async (t) => {
  for (const distance of [2, 85]) {
    const host = await spread(t);
    shoot(host, 'arc_carbine', 'b', { distance });
    shoot(host, 'arc_carbine', 'b', { distance });
    assert.deepEqual([player(host, 'b').health, player(host, 'b').alive], [32, true], `${distance} m`);
    shoot(host, 'arc_carbine', 'b', { distance });
    assert.equal(player(host, 'b').alive, false, `${distance} m`);
  }
});

test('T-25 comp. 1: o raio salta para 2 inimigos com 22 e 14, e não para um terceiro', async (t) => {
  const host = await chainLine(t);
  shoot(host, 'arc_carbine', 'b');
  assert.deepEqual(health(host, 'b', 'c', 'd', 'e'), [66, 78, 86, 100]);
});

test('T-25 comp. 1: o raio não atinge o aliado e segue para os inimigos', async (t) => {
  const host = await chainLine(t);
  for (const [id, teamId] of [['a', 0], ['c', 0], ['b', 1], ['d', 1], ['e', 1]]) player(host, id).teamId = teamId;
  shoot(host, 'arc_carbine', 'b');
  assert.deepEqual(health(host, 'c', 'd', 'e'), [100, 78, 86]);
});

test('T-25 comp. 2: a Besta elimina com 2 tiros no corpo de perto, e não com 1', async (t) => {
  const host = await spread(t);
  shoot(host, 'crossbow', 'b');
  assert.deepEqual([player(host, 'b').health, player(host, 'b').alive], [35, true]);
  shoot(host, 'crossbow', 'b');
  assert.equal(player(host, 'b').alive, false);
});

test('T-25 comp. 2: a Besta elimina com 1 tiro na cabeça a qualquer distância', async (t) => {
  for (const distance of [2, 95]) {
    const host = await spread(t);
    shoot(host, 'crossbow', 'b', { distance, isHead: true });
    assert.equal(player(host, 'b').alive, false, `${distance} m`);
  }
});

test('T-25 decisão: o Lança-Chamas tira 11 por acerto de perto', async (t) => {
  const host = await spread(t);
  shoot(host, 'flamethrower', 'b');
  assert.equal(player(host, 'b').health, 89);
});

// O convidado b atira; o host aceita quando repassa o tiro.
async function gunner(t, weaponId) {
  const host = await spread(t);
  player(host, 'b').setWeaponModel(weaponId);
  return (afterMs) => {
    host.game._gameTimeMs += afterMs;
    const before = sentOf(host, MSG.SHOT).length;
    host.game._handleIncomingShot('b', { type: MSG.SHOT, weaponId, origin: { x: 0, y: 1, z: 0 }, pellets: [] });
    return sentOf(host, MSG.SHOT).length > before;
  };
}

test('T-25 comp. 3: o host aceita a Carabina a 190 tiros por minuto e recusa mais rápido', async (t) => {
  const fire = await gunner(t, 'arc_carbine');
  assert.equal(fire(0), true);
  assert.equal(fire(236), false, 'antes do intervalo');
  assert.equal(fire(1), true, '237 ms depois do anterior');
});

test('T-25 comp. 3: o host aceita 12 tiros da Carabina e só o 13º depois da recarga de 1,5 s', async (t) => {
  const fire = await gunner(t, 'arc_carbine');
  const accepted = Array.from({ length: 12 }, () => fire(237));
  assert.deepEqual(accepted, Array(12).fill(true));
  assert.equal(fire(237), false, 'pente vazio');
  assert.equal(fire(1_112), false, '1349 ms depois do 12º');
  assert.equal(fire(1), true, '1350 ms depois do 12º');
});

test('T-25 comp. 3: o host aceita a Besta depois da recarga de 0,85 s e recusa antes', async (t) => {
  const fire = await gunner(t, 'crossbow');
  assert.equal(fire(0), true);
  assert.equal(fire(764), false);
  assert.equal(fire(1), true, '765 ms depois do anterior');
});

test('T-25 Nunca: a Railgun e a Pistola de Plasma não mudam', () => {
  const values = (id) => ['damage', 'headshotDamage', 'headshotMultiplier', 'rpm', 'magSize', 'reloadTime',
    'maxRange', 'tracerSpeed'].map((key) => WEAPONS[id][key] ?? null);
  assert.deepEqual(values('railgun'), [50, 100, null, 33, 4, 2.5, 140, null]);
  assert.deepEqual(values('plasma_pistol'), [36, null, 1.6, 86, 8, 1.8, 80, 230]);
  assert.deepEqual(WEAPONS.plasma_pistol.chain, { range: 5.2, damage: [18] });
});

// ---- A faca fora do Gun Game ----

test('T-25 Nunca: a faca continua no arsenal com os mesmos valores', () => {
  const knife = WEAPONS.knife;
  assert.ok(WEAPON_CATEGORIES.melee.includes('knife'));
  assert.deepEqual([knife.damage, knife.backstabDamage, knife.rpm, knife.range], [30, 100, 105, 2.1]);
  assert.deepEqual([knife.skill.damage, knife.skill.backstabDamage, knife.skill.cooldown, knife.skill.range],
    [45, 100, 4, 2.8]);
});

// b golpeia a, que está a 1,5 m.
function stab(host) {
  place(host, 'b', 0, 0);
  place(host, 'a', 0, -1.5);
  player(host, 'a').yaw = Math.PI;
  host.game._handleIncomingMelee('b', { type: MSG.MELEE_ATTACK, weaponId: 'knife', hits: [{ victimId: 'a' }] });
}

test('T-25 Nunca: no mata-mata a troca para a faca vale e o golpe causa dano', async (t) => {
  for (const isTestMode of [false, true]) {
    const host = await match(t);
    host.game._isTestMode = isTestMode;
    host.game._hostSwitchWeapon('b', 'knife', 1);
    assert.equal(player(host, 'b').weaponId, 'knife', `treino ${isTestMode}`);
    stab(host);
    assert.ok(player(host, 'a').health < 100, `treino ${isTestMode}`);
  }
});

test('T-25 Nunca: na regra "Só na Faca" todos ficam com a faca, o golpe vale e o tiro não', async (t) => {
  const host = await match(t);
  rules(host, 'knives_only');
  assert.deepEqual(['a', 'b', 'c', 'd'].map((id) => player(host, id).weaponId), Array(4).fill('knife'));
  host.game._handleIncomingShot('b',
    { type: MSG.SHOT, weaponId: 'ak47', origin: { x: 0, y: 1, z: 0 }, pellets: [] });
  assert.equal(sentOf(host, MSG.SHOT).length, 0);
  stab(host);
  assert.ok(player(host, 'a').health < 100);
});
