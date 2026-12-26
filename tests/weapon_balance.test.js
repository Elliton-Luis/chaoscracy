// Task 25: Carabina Relâmpago, Lança-Chamas e Besta mais fortes; a faca não muda fora do Gun Game.
// Task 26: dano maior, míssil mais lento e projétil de efeito mais rápido.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GRENADES, WEAPONS, WEAPON_CATEGORIES } from '../src/config.js';
import { computeWeaponDamage } from '../src/game.js';
import { MSG } from '../src/network/protocol.js';
import { Weapon } from '../src/weapon.js';
import { World } from '../src/world.js';
import { join, match, place, player, rules, run, sentOf } from './fake_party_game.js';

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
    { damage: 34, rpm: 367, magSize: 12, reloadTime: 1.5, tracerSpeed: 260 });
  assert.deepEqual(WEAPONS.arc_carbine.chain.damage, [22, 14]);
  assert.equal(WEAPONS.flamethrower.damage, 12);
  assert.deepEqual(pick('crossbow', ['damage', 'headshotDamage', 'rpm', 'reloadTime']),
    { damage: 73, headshotDamage: 147, rpm: 70, reloadTime: 0.85 });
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
  assert.deepEqual([player(host, 'b').health, player(host, 'b').alive], [27, true]);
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

test('T-25 decisão: o Lança-Chamas tira 12 por acerto de perto', async (t) => {
  const host = await spread(t);
  shoot(host, 'flamethrower', 'b');
  assert.equal(player(host, 'b').health, 88);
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

test('T-26 comp. 3: o host aceita a Carabina a 367 tiros por minuto e recusa mais rápido', async (t) => {
  const fire = await gunner(t, 'arc_carbine');
  assert.equal(fire(0), true);
  assert.equal(fire(122), false, 'antes do intervalo');
  assert.equal(fire(1), true, '123 ms depois do anterior');
});

test('T-25 comp. 3: o host aceita 12 tiros da Carabina e só o 13º depois da recarga de 1,5 s', async (t) => {
  const fire = await gunner(t, 'arc_carbine');
  const accepted = Array.from({ length: 12 }, () => fire(123));
  assert.deepEqual(accepted, Array(12).fill(true));
  assert.equal(fire(123), false, 'pente vazio');
  assert.equal(fire(1_226), false, '1349 ms depois do 12º');
  assert.equal(fire(1), true, '1350 ms depois do 12º');
});

test('T-25 comp. 3: o host aceita a Besta depois da recarga de 0,85 s e recusa antes', async (t) => {
  const fire = await gunner(t, 'crossbow');
  assert.equal(fire(0), true);
  assert.equal(fire(764), false);
  assert.equal(fire(1), true, '765 ms depois do anterior');
});

test('T-25 Nunca: na Railgun e na Pistola de Plasma só o dano muda, com os 13% da task 26', () => {
  const values = (id) => ['damage', 'headshotDamage', 'headshotMultiplier', 'rpm', 'magSize', 'reloadTime',
    'maxRange', 'tracerSpeed'].map((key) => WEAPONS[id][key] ?? null);
  assert.deepEqual(values('railgun'), [57, 113, null, 33, 4, 0.5, 140, null]);
  assert.deepEqual(values('plasma_pistol'), [41, null, 1.6, 86, 8, 1.8, 80, 230]);
  assert.deepEqual(WEAPONS.plasma_pistol.chain, { range: 5.2, damage: [20] });
});

// ---- A faca fora do Gun Game ----

test('T-25 Nunca: a faca continua no arsenal com os mesmos valores', () => {
  const knife = WEAPONS.knife;
  assert.ok(WEAPON_CATEGORIES.melee.includes('knife'));
  assert.deepEqual([knife.damage, knife.backstabDamage, knife.rpm, knife.range], [34, 113, 105, 2.1]);
  assert.deepEqual([knife.skill.damage, knife.skill.backstabDamage, knife.skill.cooldown, knife.skill.range],
    [51, 113, 4, 2.8]);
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

// ---- Task 26 ----

const readField = (item, path) => path.split('.').reduce((value, key) => value?.[key], item);

// Só os campos que a task muda; a chave com ponto é um campo aninhado.
const NEW_VALUES = {
  arc_carbine: { rpm: 367, automatic: true },
  heavy_mortar: { splashRadius: 7, damage: 125, projectileSpeed: 43.2, projectileGravity: 40.5, minFloorBounceVy: 12.96, projectileLifetime: 6.67 },
  bazooka: { projectileSpeed: 75.6, damage: 136 },
  rpg: { projectileSpeed: 75.6, damage: 147 },
  shotgun: { damage: 26, spread: 0.079, adsSpread: 0.055 },
  shorty: { damage: 29, spread: 0.0945, adsSpread: 0.0665 },
  m4a1: { damage: 26 },
  ak47: { damage: 34, spread: 0.028, adsSpread: 0.011 },
  burst_pistol: { damage: 26 },
  spring_umbrella: { 'skill.liftSpeed': 14, moveSpeedMult: 1.25, damage: 28 },
  wind_launcher: { projectileSpeed: 42, projectileLifetime: 2.33 },
  gravity_launcher: { projectileSpeed: 45, projectileLifetime: 1.2 },
  glue_launcher: { projectileSpeed: 48, projectileLifetime: 1.13 },
  blink_launcher: { projectileSpeed: 45, projectileLifetime: 1.33 },
  espresso_pistol: { projectileSpeed: 42, projectileLifetime: 0.6 },
  magnet_pistol: { projectileSpeed: 37.5, projectileLifetime: 0.67 },
  remote_pistol: { projectileSpeed: 37.5, projectileLifetime: 1.1 },
  overdrive_pistol: { projectileSpeed: 43.5, projectileLifetime: 0.87 },
  flare_pistol: { projectileSpeed: 54, projectileLifetime: 1.2, damage: 52 },
  smg: { damage: 11 },
  sniper: { damage: 41, armDamage: 17, headshotDamage: 119, headshotFarDamage: 68, penetrationHeadDamage: 34, penetrationBodyDamage: 9, penetrationArmDamage: 6 },
  mark_pistol: { damage: 28, 'mark.bonusDamage': 17 },
  minigun: { damage: 10 },
  revolver: { damage: 59 },
  deagle: { damage: 54 },
  pistol9mm: { damage: 28 },
  uzi: { damage: 14 },
  chainsaw: { damage: 23, 'skill.damage': 73 },
  knife: { damage: 34, backstabDamage: 113, 'skill.damage': 51, 'skill.backstabDamage': 113 },
  katana: { damage: 47, 'skill.damage': 77 },
  axe: { damage: 62, 'skill.damage': 93, 'skill.executeDamage': 130 },
  sledgehammer: { damage: 70, 'skill.damage': 81 },
  golden_sword: { damage: 45, 'skill.damage': 79, 'skill.edgeDamage': 40 },
  scythe: { damage: 51, 'skill.damage': 68 },
  spear: { damage: 54, 'skill.damage': 90, 'skill.headshotDamage': 124 },
  machete: { damage: 66, 'skill.damage': 86 },
  baseball_bat: { damage: 61, 'skill.damage': 79 },
  crowbar: { damage: 57, 'skill.damage': 81, 'skill.executeDamage': 124 },
  brass_knuckles: { damage: 45, 'skill.damage': 75 },
  spring_staff: { damage: 36, 'skill.damage': 25 },
  flamethrower: { damage: 12 },
  grenade_launcher: { directImpactDamage: 40, damage: 113 },
  recursion_launcher: { directImpactDamage: 34, damage: 136 },
  crossbow: { damage: 73, headshotDamage: 147 },
  railgun: { damage: 57, headshotDamage: 113 },
  throwing_knives: { damage: 38 },
  slingshot: { damage: 68 },
  prism_pistol: { damage: 36 },
  plasma_pistol: { damage: 41, penetrationBodyDamage: 23, penetrationHeadDamage: 36 },
  flash_pistol: { damage: 16 },
  levitate_pistol: { damage: 14 },
  stop_sign: { damage: 38 },
  cast_iron_pan: { damage: 50 },
  plunger: { damage: 31 },
  pizza_cutter: { damage: 25, 'skill.damage': 20 },
  broken_keytar: { damage: 42 },
};

test('T-26 comp. 1: cada campo das duas tabelas tem o valor novo', async (t) => {
  for (const [id, expected] of Object.entries(NEW_VALUES)) {
    await t.test(id, () => {
      const now = Object.fromEntries(Object.keys(expected).map((path) => [path, readField(WEAPONS[id], path)]));
      assert.deepEqual(now, expected);
    });
  }
});

test('T-26 comp. 1: o salto da Pistola de Plasma e a granada do Lança-Granadas sobem 13%', () => {
  assert.deepEqual(WEAPONS.plasma_pistol.chain.damage, [20]);
  assert.deepEqual([GRENADES.mgl.damage, GRENADES.mgl.maxSplashDamage], [113, 93]);
});

const NEW_SUMMARIES = {
  smg: '460 RPM · 11 dano · 30',
  shotgun: '8x26 dano · 6',
  sniper: '41 corpo · 119 HS até 22m (68 longe) · Lenta e pesada',
  ak47: '390 RPM · 34 dano · 30',
  mark_pistol: '10 tiros · Marca o rival por 8s através das paredes (+17 dano no próximo acerto)',
  shorty: '2 tiros · 8x29 perto · Curta',
  revolver: '6 balas · 59 corpo · 103 HS',
  deagle: '7 balas · 54 corpo · 95 HS',
  pistol9mm: '15 balas · 28 dano · Ágil',
  uzi: '680 RPM · 32 balas · 14 dano',
  chainsaw: 'Corte contínuo · 23/tick · Bateria 1.5x maior (Troque com [R])',
  knife: '34 dano (113 costas) · Skill: Bote',
  katana: '47 dano · 2.8m · Skill: Corte Relâmpago',
  axe: '62 dano · 2.5m · Skill: Executor',
  sledgehammer: '70 dano · 2.6m · Skill: Terremoto',
  golden_sword: '45 dano · 2.7m · Skill: Estouro Dourado (79 a 40 em área)',
  scythe: '51 dano (+10 cura) · Cooldown maior · Skill: Ceifa',
  spear: '54 dano · 3.8m · Skill: Investida',
  machete: '66 dano · 2.7m · Skill: Corte Brutal (86 dano)',
  baseball_bat: '61 dano · 2.85m · Skill: Home Run (79 dano + arremesso)',
  crowbar: '57 dano · 2.55m · Skill: Alavanca (executa <= 45 HP)',
  brass_knuckles: '45 dano · Ágil · Skill: Gancho Nocaute (75 dano)',
  spring_staff: '36 dano · Botão direito: arremessa longe ou impulsiona do chão',
  flamethrower: 'Fogo contínuo em camadas · 12 de dano · 10.5m · 80',
  grenade_launcher: 'Granada parabólica forte · 40 impacto direto + explosão · 6',
  recursion_launcher: 'Bombas de Recursão (3 estágios) · 34 impacto direto · 2 cargas',
  heavy_mortar: 'Quica infinito no chão até acertar rival ou parede · Explode perto do rival · Explosão enorme (125 dano) · 1 tiro',
  railgun: 'Feixe perfurante · 57 corpo (113 HS em qualquer distância) · 4',
  m4a1: '520 RPM · Silenciosa · 26 dano · 30',
  throwing_knives: '38 de dano · Facas silenciosas e rápidas · 16 facas',
  prism_pistol: 'O feixe rebate até 5 vezes · 36 de dano · 20 tiros',
  burst_pistol: 'Dispara rajada rápida de 3 tiros por clique · 3×26 de dano',
  flare_pistol: 'Dispara sinalizador que dá 52 de dano direto e cria chama no chão',
  plasma_pistol: 'Raio perfurante de 41 de dano que ainda salta para 1 alvo próximo (+20)',
  flash_pistol: 'Acertou um rival? Deixa ele cego por 3s (só se acertar!) · 16 dano',
  levitate_pistol: 'Acertou um rival? Faz ele levitar lentamente para cima por 5s · 14 dano',
};

test('T-26 comp. 2: cada summary que cita um número mudado mostra o número novo', async (t) => {
  for (const [id, summary] of Object.entries(NEW_SUMMARIES)) {
    await t.test(id, () => assert.equal(WEAPONS[id].summary, summary));
  }
  await t.test('crossbow', () => assert.match(WEAPONS.crossbow.summary, /73 corpo.*147 HS/));
});

test('T-26 comp. 3: a Carabina atira sem parar com o gatilho preso, a cada 163,5 ms', () => {
  const weapon = new Weapon(WEAPONS.arc_carbine);
  weapon.update(1);
  assert.equal(weapon.tryFire(true).fired, true);
  weapon.update(0.16);
  assert.equal(weapon.tryFire(true).fired, false, 'antes do intervalo');
  weapon.update(0.004);
  assert.equal(weapon.tryFire(true).fired, true, 'sem soltar o gatilho');
});

test('T-26 comp. 6: a AK-47 dá mais dano por tiro que a SMG, a Uzi, a M4A1 e a Minigun', async (t) => {
  for (const id of ['smg', 'uzi', 'm4a1', 'minigun']) {
    for (const [zone, isHead] of [['corpo', false], ['cabeça', true]]) {
      await t.test(`${id}, ${zone}`, () => {
        const ak = computeWeaponDamage(WEAPONS.ak47, isHead, 5);
        const other = computeWeaponDamage(WEAPONS[id], isHead, 5);
        assert.ok(ak > other, `${ak} > ${other}`);
      });
    }
  }
});

test('T-26 comp. 6: a AK-47 abre mais que a SMG, a Uzi e a M4A1, com e sem mira', async (t) => {
  for (const id of ['smg', 'uzi', 'm4a1']) {
    await t.test(id, () => {
      assert.ok(WEAPONS.ak47.spread > WEAPONS[id].spread, 'sem mira');
      assert.ok(WEAPONS.ak47.adsSpread > WEAPONS[id].adsSpread, 'com mira');
    });
  }
});

test('T-26 decisão: a AK-47 elimina no terceiro tiro no corpo de perto, e não no segundo', async (t) => {
  const host = await spread(t);
  shoot(host, 'ak47', 'b');
  shoot(host, 'ak47', 'b');
  assert.deepEqual([player(host, 'b').health, player(host, 'b').alive], [32, true]);
  shoot(host, 'ak47', 'b');
  assert.equal(player(host, 'b').alive, false);
});

test('T-26 comp. 7: a habilidade do Guarda-Chuva dá subida inicial de 14 m/s', async (t) => {
  const host = await match(t);
  host.game._hostSwitchWeapon('a', 'spring_umbrella', 1);
  host.game.weapon = new Weapon(WEAPONS.spring_umbrella);
  host.game._performMeleeSkill();
  assert.deepEqual([player(host, 'a').vy, player(host, 'a').umbrellaOpen], [14, true]);
});

test('T-26: o ferimento do Cortador de Pizza tira 7 em cada um dos três pulsos', async (t) => {
  const host = await match(t);
  place(host, 'b', 0, 0);
  place(host, 'a', 0, -1.5);
  player(host, 'b').weaponId = 'pizza_cutter';
  host.game._handleIncomingMelee('b',
    { type: MSG.MELEE_ATTACK, weaponId: 'pizza_cutter', isSkill: true, hits: [{ victimId: 'a' }] });
  assert.equal(player(host, 'a').health, 80, 'só o corte');
  run(host, 500);
  assert.equal(player(host, 'a').health, 73, '1º pulso');
  run(host, 450);
  assert.equal(player(host, 'a').health, 66, '2º pulso');
  run(host, 450);
  assert.equal(player(host, 'a').health, 59, '3º pulso');
  run(host, 900);
  assert.equal(player(host, 'a').health, 59, 'sem 4º pulso');
});

const EFFECT_PROJECTILES = ['wind_launcher', 'gravity_launcher', 'glue_launcher', 'blink_launcher',
  'espresso_pistol', 'magnet_pistol', 'remote_pistol', 'overdrive_pistol', 'flare_pistol'];

// Tiro reto de x = -10 na velocidade e na duração da arma, até detonar.
function flyEffect(weaponId, { solidMeshes = [], players = new Map() } = {}) {
  const cfg = WEAPONS[weaponId];
  const world = Object.assign(Object.create(World.prototype), {
    scene: new THREE.Scene(), mapData: { size: 140 }, colliders: [], ramps: [],
    solidMeshes, _rocketRay: new THREE.Raycaster(), rockets: new Map(), grenades: new Map(),
    addImpactSparks() {}, addSmokePuff() {},
  });
  world.spawnRocket({ id: 'p1', shooterId: 's', weaponId, origin: { x: -10, y: 0.9, z: 0 },
    direction: { x: 1, y: 0, z: 0 }, speed: cfg.projectileSpeed, splashRadius: cfg.splashRadius, damage: cfg.damage });
  const calls = [];
  for (let i = 0; i < 40 && !calls.length; i++) {
    world.stepRockets(1 / 30, players, (_, point, hitId) => calls.push({ x: point.x, hitId }));
  }
  return calls;
}

const target = () => new Map([['v', { id: 'v', alive: true, x: 0, y: 0, z: 0 }]]);

test('T-26 comp. 8: o projétil de efeito acerta o jogador, sem atravessar', async (t) => {
  for (const weaponId of EFFECT_PROJECTILES) {
    await t.test(weaponId, () => {
      const calls = flyEffect(weaponId, { players: target() });
      assert.deepEqual(calls.map((call) => call.hitId), ['v']);
    });
  }
});

test('T-26 comp. 8: o projétil de efeito para na parede fina, sem acertar quem está atrás', async (t) => {
  for (const weaponId of EFFECT_PROJECTILES) {
    await t.test(weaponId, () => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.02, 8, 8));
      wall.position.set(-0.7, 1, 0);
      wall.updateMatrixWorld(true);
      // A gravidade dos projéteis fica de fora: o teste mede só o passo e a parede.
      const calls = flyEffect(weaponId, { solidMeshes: [wall], players: target() });
      assert.deepEqual(calls.map((call) => call.hitId), [null]);
      assert.ok(Math.abs(calls[0].x + 0.71) < 1e-6, `x=${calls[0].x}`);
    });
  }
});

test('T-26 Nunca: a Pistola Morteiro não muda em nenhum campo', () => {
  assert.deepEqual(WEAPONS.mortar_pistol, {
    id: 'mortar_pistol', slot: 49, name: 'Pistola Morteiro', shortName: 'MORTEIRO',
    summary: '5 tiros · Pulo baixo · Explode no contato ou perto do rival · Alto dano no 1º ou último toque (96), menor no meio',
    tracerColor: 0xef4444, category: 'secondary', damage: 96, rpm: 62, pellets: 1, magSize: 5, reloadTime: 2,
    maxRange: 34, adsFov: 65, spread: 0.018, adsSpread: 0.005, automatic: false, moveSpeedMult: 1,
    recoilKick: 0.08, cameraKick: 0.036, soundProfile: 'grenade_launcher', noBulletHole: true, explosive: true,
    projectileSpeed: 52, projectileGravity: 54, projectileLifetime: 1.6, projectileBounces: 2,
    bounceRestitution: 0.74, bounceVerticalMult: 0.52, middleBounceDamageMult: 0.52, splashRadius: 3.6,
    proximityRadius: 2.2,
  });
});

test('T-26 Nunca: nenhuma granada de mão muda de dano nem de raio', () => {
  const values = ['frag', 'molotov', 'flash', 'smoke', 'impulse', 'heal', 'vortex'].map((id) =>
    [id, GRENADES[id].damage ?? null, GRENADES[id].radius]);
  assert.deepEqual(values, [['frag', 95, 5.5], ['molotov', 20, 4.5], ['flash', null, 18], ['smoke', null, 6.2],
    ['impulse', null, 6.5], ['heal', null, 5.2], ['vortex', 20, 7.5]]);
  const { directDamage, stages } = GRENADES.recursion;
  assert.deepEqual([directDamage, ...stages.map((stage) => stage.splashDamage)], [120, 34, 22, 14]);
});

test('T-26 Nunca: arma sem dano continua com dano 0', () => {
  const ids = [...EFFECT_PROJECTILES.filter((id) => id !== 'flare_pistol'), 'cloak_device'];
  assert.deepEqual(ids.map((id) => WEAPONS[id].damage), Array(9).fill(0));
});

// [pente, recarga, alcance, tiros por minuto]
const KEPT_HANDLING = {
  smg: [30, 1.5, 110, 460], shotgun: [6, 2, 42, 58], sniper: [4, 2.8, 145, 30], ak47: [30, 1.9, 130, 390],
  bazooka: [1, 2.3, 120, 24], rpg: [1, 2.6, 130, 22], wind_launcher: [1, 1.35, 100, 35],
  gravity_launcher: [1, 2, null, 24], glue_launcher: [3, 1.65, null, 78], blink_launcher: [1, 1.65, null, 30],
  arc_carbine: [12, 1.5, 85, 367], mark_pistol: [10, 1.55, 60, 120], minigun: [300, 4.5, 115, 1100],
  shorty: [2, 1.35, 24, 80], revolver: [6, 1.85, 100, 115], deagle: [7, 1.7, 105, 100],
  pistol9mm: [15, 1.2, 85, 260], uzi: [32, 1.5, 75, 680], chainsaw: [68, 2.2, 2.55, 420], knife: [1, 0, 2.1, 105],
  katana: [1, 0, 2.8, 80], axe: [1, 0, 2.5, 54], sledgehammer: [1, 0, 2.6, 46], golden_sword: [1, 0, 2.7, 70],
  scythe: [1, 0, 3.3, 52], spear: [1, 0, 3.8, 64], machete: [1, 0, 2.7, 62], baseball_bat: [1, 0, 2.85, 58],
  crowbar: [1, 0, 2.55, 68], brass_knuckles: [1, 0, 2.15, 88], spring_staff: [1, 0, 3.05, 72],
  flamethrower: [80, 2.8, 10.5, 560], grenade_launcher: [6, 2.6, 95, 56], recursion_launcher: [2, 3.1, 95, 32],
  heavy_mortar: [1, 2.9, 140, 28], crossbow: [1, 0.85, 95, 70], railgun: [4, 0.5, 140, 33],
  m4a1: [30, 1.85, 105, 520], throwing_knives: [16, 1.35, 30, 145], slingshot: [30, 1.9, 34, 95],
  espresso_pistol: [2, 1.45, 34, 150], magnet_pistol: [2, 1.9, 34, 48], remote_pistol: [1, 1.9, 34, 32],
  prism_pistol: [20, 1.6, 85, 82], overdrive_pistol: [1, 2.4, 34, 18], burst_pistol: [18, 1.6, 75, 92],
  flare_pistol: [2, 1.85, 34, 55], plasma_pistol: [8, 1.8, 80, 86], mortar_pistol: [5, 2, 34, 62],
  flash_pistol: [2, 2.1, 70, 48], cloak_device: [1, 0, 34, 60], levitate_pistol: [2, 2.1, 75, 46],
  stop_sign: [1, null, 2.7, 50], spring_umbrella: [1, null, 3.1, 68], cast_iron_pan: [1, null, 2.35, 45],
  plunger: [1, null, 2.25, 78], pizza_cutter: [1, null, 2.05, 92], broken_keytar: [1, null, 2.75, 58],
};

test('T-26 Nunca: pente, recarga, alcance e cadência não mudam fora da tabela', () => {
  const now = Object.fromEntries(Object.keys(KEPT_HANDLING).map((id) => {
    const weapon = WEAPONS[id];
    return [id, [weapon.magSize, weapon.reloadTime, weapon.maxRange ?? weapon.range, weapon.rpm]
      .map((value) => value ?? null)];
  }));
  assert.deepEqual(now, KEPT_HANDLING);
});

const KEPT_HEADSHOT_MULTIPLIERS = {
  smg: 1.5, shotgun: 1.25, ak47: 1.6, arc_carbine: 1.55, mark_pistol: 1.6, minigun: 1.6, shorty: 1.25,
  revolver: 1.75, deagle: 1.75, pistol9mm: 1.7, uzi: 1.6, spear: 1.5, flamethrower: 1.25, grenade_launcher: 1,
  recursion_launcher: 1, m4a1: 1.75, throwing_knives: 1.6, prism_pistol: 1.8, burst_pistol: 1.65,
  plasma_pistol: 1.6, flash_pistol: 1.4, levitate_pistol: 1.4,
};

test('T-26 Nunca: os multiplicadores não mudam', () => {
  const now = Object.fromEntries(Object.keys(KEPT_HEADSHOT_MULTIPLIERS)
    .map((id) => [id, WEAPONS[id].headshotMultiplier]));
  assert.deepEqual(now, KEPT_HEADSHOT_MULTIPLIERS);
  assert.deepEqual([WEAPONS.stop_sign.skill.guardDamageMult, WEAPONS.slingshot.bounceDamageBonus,
    WEAPONS.mortar_pistol.middleBounceDamageMult], [0.4, 0.28, 0.52]);
});
