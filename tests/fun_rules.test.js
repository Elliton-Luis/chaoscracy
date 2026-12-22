// Task 11: asas, puxão, quique, Pisca-Pisca, Apagão, Praga e a troca das regras.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS, PLAYER, WEAPONS } from '../src/config.js';
import { EXTRA_CHAOS_RULES, getRicochetLimit, isBlinkHidden } from '../src/extra_chaos.js';
import { Game } from '../src/game.js';
import { GUN_GAME_EXCLUDED_RULES } from '../src/gun_game.js';
import { MSG } from '../src/network/protocol.js';
import { stepPlayerPhysics } from '../src/physics.js';
import { CHAOS_RULES, RuleVoteRound, TEST_RULE_IDS, getChaosEffects } from '../src/rule_vote.js';
import { Weapon } from '../src/weapon.js';
import { World } from '../src/world.js';
import { mountMenu } from './fake_menu_dom.js';
import { match, openMap, place, player, rules, run, sentOf } from './fake_party_game.js';

const NEW_RULES = [
  ['red_light', '🚦', 'Batatinha Frita 1, 2, 3', { redLight: true }],
  ['musical_chairs', '🪑', 'Dança das Cadeiras', { musicalChairs: true }],
  ['meteor_rain', '☄️', 'Previsão: Meteoro', { meteorRain: true }],
  ['pinball', '🎱', 'Sinuca de Bala', { ricochet: 3 }],
  ['no_brakes', '🚌', 'Ônibus Sem Freio', { noBrakes: true }],
  ['dead_curse', '🪦', 'Praga do Defunto', { deadCurse: true }],
  ['hot_potato', '🥔', 'Batata Quente', { hotPotato: true }],
  ['love_magnet', '💘', 'Amor à Primeira Vista', { loveMagnet: true }],
  ['flappy_chicken', '🐔', 'Galinha Voadora', { flapWings: true }],
];
const REMOVED = ['no_regen', 'slow_reload', 'confiscated', 'broken_sights', 'loose_barrel', 'pan_helmet',
  'fragile_crouch', 'anchor_crouch', 'no_air_steering', 'top_floor_vip', 'trampoline', 'pistols_only', 'inverted_mouse'];
const REMOVED_EFFECTS = ['reloadMult', 'wildSpread', 'noAds', 'confiscate', 'panHelmet', 'crouchVulnerability',
  'highGroundDamage', 'anchorCrouch', 'noAirSteering', 'invertLook'];

// ---- Catálogo ----

test('interface: as 9 regras novas têm ícone, nome, efeito e entram na votação e no Gun Game', async (t) => {
  const pool = new RuleVoteRound().effectCandidates();
  for (const [id, icon, name, effects] of NEW_RULES) {
    await t.test(id, () => {
      assert.deepEqual([CHAOS_RULES[id].icon, CHAOS_RULES[id].name], [icon, name]);
      assert.deepEqual(getChaosEffects([id]), effects);
      assert.ok(pool.includes(id) && TEST_RULE_IDS.includes(id));
      assert.equal(GUN_GAME_EXCLUDED_RULES.includes(id), false);
    });
  }
});

test('interface: ficam 43 regras com efeito', () => {
  assert.equal(TEST_RULE_IDS.length, 43);
});

test('interface: invisible vira Pisca-Pisca e blackout vira Apagão de Lanterna', () => {
  assert.deepEqual([CHAOS_RULES.invisible.icon, CHAOS_RULES.invisible.name], ['👻', 'Pisca-Pisca']);
  assert.deepEqual([CHAOS_RULES.blackout.icon, CHAOS_RULES.blackout.name], ['🔦', 'Apagão de Lanterna']);
});

test('Nunca: as 13 removidas saem do catálogo, do sorteio e do Mapa de Teste', () => {
  const pool = new RuleVoteRound().effectCandidates();
  for (const id of REMOVED) {
    assert.deepEqual([id in CHAOS_RULES, id in EXTRA_CHAOS_RULES, pool.includes(id), TEST_RULE_IDS.includes(id)],
      [false, false, false, false], id);
  }
  const effects = getChaosEffects(TEST_RULE_IDS);
  assert.deepEqual(REMOVED_EFFECTS.filter((key) => key in effects), []);
  assert.equal(Weapon.prototype.setChaosHandling, undefined);
});

test('interface: Vampiro e Pipoca mantêm disableRegen e jump', () => {
  assert.equal(getChaosEffects(['vampire']).disableRegen, true);
  assert.ok(getChaosEffects(['popcorn']).jump > 1);
});

test('Nunca: id de regra desconhecido é ignorado nos efeitos, no jogo e na tela', (t) => {
  assert.deepEqual(getChaosEffects(['no_regen', 'regra_do_futuro']), {});
  assert.deepEqual(getChaosEffects(['pistols_only', 'moon']), getChaosEffects(['moon']));
  const menu = mountMenu(t);
  const state = {
    id: 1, stage: 'rules', options: ['regra_do_futuro', 'moon'], votes: [], totalVotes: 0, eligibleCount: 1,
    activeRules: ['regra_antiga', 'moon'], accumulating: true, bannedWeapons: [], remainingMs: 5000,
    result: { stage: 'rules', winner: 'regra_antiga', tie: false, mystery: false },
  };
  assert.doesNotThrow(() => menu.ui.setRuleVoteState(state, 'a'));
});

// ---- Galinha Voadora ----

const WINGS = { ...PLAYER, flapWings: true };
const DT = 1 / 60;
const airborne = (extra = {}) => ({ x: 0, y: 5, z: 0, yaw: 0, vx: 0, vy: -4, vz: 0, grounded: false, ...extra });
function stepBody(body, jump, cfg = WINGS, input = {}) {
  stepPlayerPhysics(body, { moveX: 0, moveZ: 0, jump, ...input }, [], DT, cfg, [], { arenaHalfSize: 30 });
}
// vy depois de um quadro com bater de asas: 70% do pulo (com a base 15% menor ou não), menos a gravidade.
const flapped = (vy) => vy <= PLAYER.JUMP_SPEED * 0.7 - PLAYER.GRAVITY * DT + 1e-9 &&
  vy >= PLAYER.JUMP_SPEED * 0.7 * Math.sqrt(0.85) - PLAYER.GRAVITY * DT - 1e-9;

test('comp. 19: cada novo aperto no ar bate as asas; segurar não repete', () => {
  const body = airborne();
  for (let i = 0; i < 5; i++) {
    body.vy = -4;
    stepBody(body, true);
    assert.ok(flapped(body.vy), `${i}: ${body.vy}`);
    body.vy = -4;
    stepBody(body, true);
    assert.ok(body.vy < -4, 'segurando');
    stepBody(body, false);
  }
});

test('comp. 19: quem já sobe mais rápido não perde velocidade', () => {
  const body = airborne({ vy: 9 });
  stepBody(body, true);
  assert.ok(Math.abs(body.vy - (9 - PLAYER.GRAVITY * DT)) < 1e-9, `${body.vy}`);
});

test('comp. 19: fora da arena ou acima de y = 24 as asas não batem', async (t) => {
  for (const [name, extra, works] of [
    ['y 23,9', { y: 23.9 }, true], ['y 24,1', { y: 24.1 }, false],
    ['x 29,9', { x: 29.9 }, true], ['x 30,1', { x: 30.1 }, false], ['z -30,1', { z: -30.1 }, false],
  ]) {
    await t.test(name, () => {
      const body = airborne(extra);
      stepBody(body, true);
      assert.equal(flapped(body.vy), works, `${body.vy}`);
    });
  }
});

test('comp. 19: com Chute no Ar valem só as asas', () => {
  const body = airborne();
  stepBody(body, true, { ...WINGS, doubleJump: true });
  assert.ok(flapped(body.vy), `${body.vy}`);
});

test('Nunca: sem flapWings o aperto no ar não faz nada', () => {
  const body = airborne();
  stepBody(body, true, PLAYER);
  assert.ok(body.vy < -4);
});

test('comp. 19: a mostarda bloqueia as asas', async (t) => {
  for (const [name, mustard, works] of [['sem mostarda', 0, true], ['com mostarda', Infinity, false]]) {
    await t.test(name, async (sub) => {
      const host = await match(sub, { ids: ['a', 'b'] });
      rules(host, 'flappy_chicken');
      host.game.input.getMoveInput = () => ({ moveX: 0, moveZ: 0, jump: true, sprint: false, crouch: false, fire: false });
      Object.assign(player(host, 'a'), { x: 0, z: 0, y: 8, vy: -4, grounded: false, oddStatus: { mustard } });
      run(host, 50);
      assert.equal(player(host, 'a').vy > 0, works, `${player(host, 'a').vy}`);
    });
  }
});

// ---- Amor à Primeira Vista ----

test('comp. 18: o puxão soma 3 m/s à velocidade-alvo, no chão, no ar e no gelo', async (t) => {
  for (const [name, grounded, surface] of [['chão', true, {}], ['ar', false, {}], ['gelo', true, { friction: 0.065 }]]) {
    await t.test(name, () => {
      const body = airborne({ y: grounded ? 0 : 500, vy: 0, grounded });
      for (let i = 0; i < 600; i++) {
        stepPlayerPhysics(body, { moveX: 0, moveZ: 0, jump: false, pullX: 3, pullZ: 0 }, [], DT, PLAYER, [], surface);
      }
      assert.ok(Math.abs(body.vx - 3) < 0.05 && Math.abs(body.vz) < 1e-9, `${body.vx} ${body.vz}`);
    });
  }
});

test('comp. 18: o puxão usa coordenadas do mapa; zero ou ausente não puxa', () => {
  const run_ = (input) => {
    const body = airborne({ y: 0, vy: 0, grounded: true, yaw: Math.PI / 2 });
    for (let i = 0; i < 60; i++) stepPlayerPhysics(body, { moveX: 0, moveZ: 0, jump: false, ...input }, [], DT, PLAYER);
    return [body.x, body.z];
  };
  const [x, z] = run_({ pullZ: -3 });
  assert.ok(Math.abs(x) < 1e-9 && z < -2, `${x} ${z}`);
  assert.deepEqual(run_({}), [0, 0]);
  assert.deepEqual(run_({ pullX: 0, pullZ: 0 }), [0, 0]);
});

// "a" no centro e "b" no leste; devolve quanto "a" andou em x.
async function loveMatch(t, distance, arrange = () => {}) {
  const host = await match(t, { ids: ['a', 'b'] });
  rules(host, 'love_magnet');
  place(host, 'a', 0, 0);
  place(host, 'b', distance, 0);
  arrange(host);
  run(host, 500);
  return { host, moved: player(host, 'a').x };
}

test('comp. 18: puxa para o vivo mais próximo a até 14 m, com linha de visão', async (t) => {
  const camouflage = (host) => Object.assign(player(host, 'b'), { weaponId: 'cloak_device', cloakUntil: Infinity, cloakInvisible: true });
  const wall = (host) => { host.game.world.getColliders = () => [{ minX: 3, maxX: 3.2, minY: 0, maxY: 4, minZ: -4, maxZ: 4 }]; };
  for (const [name, distance, arrange, pulled] of [
    ['13,8 m', 13.8, () => {}, true],
    ['14,3 m', 14.3, () => {}, false],
    ['parede no meio', 6, wall, false],
    ['puxado com proteção', 6, (host) => { player(host, 'a').spawnProtectionTimer = 30; }, false],
    ['alvo com proteção', 6, (host) => { player(host, 'b').spawnProtectionTimer = 30; }, false],
    ['alvo camuflado', 6, camouflage, false],
    ['alvo morto', 6, (host) => host.game._hostKillPlayer(player(host, 'b'), null, {}), false],
  ]) {
    await t.test(name, async (sub) => {
      const { moved } = await loveMatch(sub, distance, arrange);
      assert.equal(moved > 0.3, pulled, `${moved}`);
      if (!pulled) assert.ok(Math.abs(moved) < 0.01, `${moved}`);
    });
  }
});

test('comp. 18: a 1,5 m ou menos o puxão para', async (t) => {
  const { moved } = await loveMatch(t, 1.5);
  assert.ok(Math.abs(moved) < 0.01, `${moved}`);
});

test('comp. 18: o host calcula o puxão dos bots', async (t) => {
  const { host } = await loveMatch(t, 8, (h) => Object.assign(player(h, 'b'),
    { isDummy: true, practiceBot: { step: () => ({ moveX: 0, moveZ: 0 }), reset() {} } }));
  assert.ok(player(host, 'b').x < 7.7, `${player(host, 'b').x}`);
});

// ---- Sinuca de Bala ----

test('comp. 11: o limite é 3 na bala instantânea, 1 com vários projéteis e o maior da própria arma', () => {
  const pinball = getChaosEffects(['pinball']);
  const limits = (effects) => ['ak47', 'shotgun', 'prism_pistol', 'flamethrower', 'knife', 'bazooka']
    .map((id) => getRicochetLimit(WEAPONS[id], effects));
  assert.deepEqual(limits(pinball), [3, 1, 5, 0, 0, 0]);
  assert.deepEqual(limits({}), [0, 0, 5, 0, 0, 0]);
});

// Corredor com paredes em z = -2 e z = 2: a bala a 45 graus quica em x = 2, 6, 10 e passa por z = 0 em x = 12.
function corridorShot(t, targetX, maxRange = WEAPONS.ak47.maxRange) {
  t.mock.method(Math, 'random', () => 0);
  const walls = [-2.1, 2.1].map((z) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(60, 6, 0.2));
    wall.position.set(15, 1, z);
    wall.updateMatrixWorld();
    return wall;
  });
  const target = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2, 0.6));
  target.position.set(targetX, 1, 0);
  target.userData.playerId = 'alvo';
  target.updateMatrixWorld();
  const cfg = { ...WEAPONS.ak47, maxRange };
  const [pellet] = new Weapon(cfg).performHitscan(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, -1).normalize(),
    walls, [target], true, [], null, getRicochetLimit(cfg, getChaosEffects(['pinball'])));
  return pellet;
}

test('comp. 11: a bala acerta depois de 3 quiques e para na quarta parede', (t) => {
  const hit = corridorShot(t, 12);
  assert.deepEqual([hit.hitPlayerId, hit.bouncePoints.length], ['alvo', 3]);
  const miss = corridorShot(t, 16);
  assert.deepEqual([miss.hitPlayerId, miss.bouncePoints.length], [null, 3]);
});

test('comp. 11: o alcance total da arma não cresce', (t) => {
  assert.equal(corridorShot(t, 12, 15).hitPlayerId, null);
});

test('comp. 11: o host corta bouncePoints no limite, reenvia e não anula o dano', async (t) => {
  const host = await match(t, { ids: ['a', 'b', 'c'] });
  rules(host, 'pinball');
  host.game._hostSwitchWeapon('b', 'ak47', null);
  player(host, 'b').weaponId = 'ak47';
  host.outbox.length = 0;
  const bouncePoints = Array.from({ length: 10 }, (_, i) => ({ x: i, y: 1, z: 0 }));
  host.game._onEventMessage('b', { type: MSG.SHOT, shooterId: 'b', weaponId: 'ak47', origin: { x: 0, y: 1, z: 0 },
    pellets: [{ hitPoint: { x: 9, y: 1, z: 9 }, hitPlayerId: 'c', distance: 12, bouncePoints }] });
  const [shot] = sentOf(host, MSG.SHOT);
  assert.equal(shot.pellets[0].bouncePoints.length, 3);
  assert.ok(player(host, 'c').health < 100);
});

// ---- Pisca-Pisca ----

const samples = (id, until = 10_000, shownUntil = 0) =>
  Array.from({ length: until / 100 }, (_, i) => isBlinkHidden(id, 100_000 + i * 100, shownUntil));

test('comp. 20: alterna 1 s visível e 1 s invisível', async (t) => {
  for (const id of ['a', 'b', 'jogador-123']) {
    await t.test(id, () => {
      const hidden = samples(id);
      assert.equal(hidden.filter(Boolean).length, 50);
      assert.deepEqual(hidden.slice(0, 80), hidden.slice(20), 'período de 2 s');
      const runs = hidden.map((v) => (v ? '1' : '0')).join('').match(/1+|0+/g).slice(1, -1);
      assert.ok(runs.every((r) => r.length === 10), `${runs.map((r) => r.length)}`);
    });
  }
});

test('comp. 20: a fase vem do id, para nem todos sumirem juntos', () => {
  const patterns = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => samples(id, 2000).join()));
  assert.ok(patterns.size > 1);
});

test('comp. 20: antes de shownUntilMs o jogador aparece; depois volta a piscar', () => {
  assert.equal(samples('a', 5000, 105_000).includes(true), false);
  const later = Array.from({ length: 20 }, (_, i) => isBlinkHidden('a', 105_000 + i * 100, 105_000));
  assert.ok(later.includes(true));
});

// Avança até "b" sumir; no máximo 4 s, para um defeito não prender o teste num laço.
function untilHidden(host) {
  for (let i = 0; i < 40 && !player(host, 'b').chaosInvisible; i++) run(host, 100);
  assert.ok(player(host, 'b').chaosInvisible, '"b" não sumiu em 4 s');
}

async function blinkMatch(t) {
  const host = await match(t, { ids: ['a', 'b'] });
  host.game._updateRemotePlayers = Game.prototype._updateRemotePlayers;
  rules(host, 'invisible');
  const watch = (ms) => Array.from({ length: ms / 100 }, () => { run(host, 100); return player(host, 'b').chaosInvisible; });
  return { host, watch };
}

test('comp. 20: na partida o rival aparece e some, e o dano o mostra por 1,5 s', async (t) => {
  const { host, watch } = await blinkMatch(t);
  const before = watch(4000);
  assert.ok(before.includes(true) && before.includes(false));
  untilHidden(host);
  host.game._hostProcessHit('a', 'b', 5, false, false, 'ak47');
  assert.deepEqual(watch(1400), Array(14).fill(false));
  assert.ok(watch(2500).includes(true));
});

test('comp. 20: quem atira aparece na hora', async (t) => {
  const { host, watch } = await blinkMatch(t);
  untilHidden(host);
  player(host, 'b').weaponId = 'ak47';
  host.game._onEventMessage('b', { type: MSG.SHOT, shooterId: 'b', weaponId: 'ak47', origin: { x: 0, y: 1, z: 0 }, pellets: [] });
  assert.deepEqual(watch(1400), Array(14).fill(false));
});

test('comp. 20: morto nunca pisca', async (t) => {
  const { host, watch } = await blinkMatch(t);
  host.game._hostKillPlayer(player(host, 'b'), null, {});
  assert.deepEqual(watch(2500).map(Boolean), Array(25).fill(false));
});

// ---- Apagão de Lanterna ----

test('comp. 21: noite azulada com névoa perto de 45 m, e tudo volta quando a regra sai', (t) => {
  installCanvas(t);
  const world = new World(new THREE.Scene(), MAPS.arena_01);
  const { fog } = world.scene;
  world.setChaosBlackout(true);
  const { near, far, color } = world.scene.fog;
  assert.ok(far >= 40 && far <= 50 && near <= 15, `${near} ${far}`);
  assert.ok(color.b > color.r && color.b > 0.03, color.getHexString());
  world.setChaosBlackout(false);
  assert.ok(world.scene.fog === fog, 'a névoa do mapa volta');
});

test('comp. 23: a redução de luz do chefe não se soma ao Apagão', (t) => {
  installCanvas(t);
  const world = new World(new THREE.Scene(), MAPS.arena_01);
  const lights = () => {
    const found = [];
    world.scene.traverse((o) => { if (o.isLight && !o.isSpotLight) found.push(o.intensity); });
    return found;
  };
  world.setChaosBlackout(true);
  const dark = lights();
  world.company = { bossEnabled: true, hp: 1 };
  world.updateAtmosphere();
  assert.deepEqual(lights(), dark);
});

function installCanvas(t) {
  const previous = globalThis.document;
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: (_, key) => (key in gradient ? gradient[key]
    : key === 'getImageData' || key === 'createImageData'
      ? (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : () => gradient) });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => context }) };
  t.after(() => { globalThis.document = previous; });
}

function spotlights(game) {
  const found = new Set();
  for (const root of [game.scene, game.camera]) root.traverse((o) => { if (o.isSpotLight) found.add(o); });
  return [...found];
}
const lit = (light) => light.visible && light.intensity > 0;

test('comp. 22 e 23: uma lanterna local sem sombra entra com a regra e sai com ela; agachar apaga', async (t) => {
  const host = await match(t);
  let compiled = 0;
  host.game.renderer.compile = () => { compiled += 1; };
  host.game.world = new World(host.game.scene, openMap(MAPS.arena_01.id));
  assert.equal(spotlights(host.game).length, 0);
  rules(host, 'blackout');
  run(host, 500);
  const [light, ...others] = spotlights(host.game);
  assert.equal(others.length, 0);
  assert.deepEqual([light.distance, light.castShadow, lit(light)], [40, false, true]);
  const once = compiled;
  assert.ok(once >= 1);
  host.game.input.getMoveInput = () => ({ moveX: 0, moveZ: 0, jump: false, sprint: false, crouch: true, fire: false });
  run(host, 500);
  assert.equal(lit(light), false);
  rules(host, 'blackout');
  run(host, 500);
  assert.equal(compiled, once);
  rules(host);
  run(host, 100);
  assert.equal(spotlights(host.game).length, 0);
});

// ---- Praga do Defunto ----

const CURSES = ['float', 'mustard', 'slip', 'startle'];
const cursesOf = (host) => sentOf(host, MSG.WEAPON_EFFECT).filter((m) => m.curseFrom);
const kill = (host, attackerId, victimId) => host.game._hostProcessHit(attackerId, victimId, 500, false, false, 'ak47');

async function curseMatch(t) {
  const host = await match(t);
  rules(host, 'dead_curse');
  host.outbox.length = 0;
  return host;
}

test('comp. 13: quem elimina um rival recebe um dos 4 efeitos, sorteado', async (t) => {
  const kinds = [];
  for (const value of [0, 0.3, 0.6, 0.99]) {
    await t.test(`sorteio ${value}`, async (sub) => {
      const host = await curseMatch(sub);
      sub.mock.method(Math, 'random', () => value);
      kill(host, 'b', 'c');
      const [curse, ...others] = cursesOf(host);
      assert.equal(others.length, 0);
      assert.deepEqual([curse.targetId, curse.curseFrom], ['b', 'c']);
      assert.ok(CURSES.includes(curse.kind), curse.kind);
      assert.ok(player(host, 'b').oddStatus[curse.kind] > host.game._gameTimeMs);
      kinds.push(curse.kind);
    });
  }
  assert.deepEqual(kinds.sort(), CURSES);
});

test('comp. 13: a própria morte, o monstro e o assassino morto não geram praga', async (t) => {
  const host = await curseMatch(t);
  host.game._hostProcessHit('b', 'b', 500, false, true, 'bazooka');
  host.game._hostKillPlayer(player(host, 'c'), null, { cause: 'hunter' });
  host.game._hostKillPlayer(player(host, 'd'), player(host, 'b'), {});
  assert.deepEqual(cursesOf(host), []);
});

test('comp. 13: aliado não gera praga', async (t) => {
  const host = await curseMatch(t);
  player(host, 'a').teamId = 0;
  player(host, 'b').teamId = 0;
  host.game._hostKillPlayer(player(host, 'b'), player(host, 'a'), {});
  assert.deepEqual(cursesOf(host), []);
});

test('comp. 13: só a tela do alvo mostra o aviso', async (t) => {
  const host = await curseMatch(t);
  kill(host, 'b', 'c');
  run(host, 100);
  assert.equal(host.screenText().includes('Praga de'), false);
  kill(host, 'a', 'd');
  run(host, 100);
  assert.ok(host.screenText().includes('🪦 Praga de d!'));
});

// ---- Visíveis ----

// O jogo só camufla quem já segura a arma.
function cloak(host, id) {
  player(host, id).weaponId = 'cloak_device';
  host.game._emitOddWeaponEffect({ kind: 'cloak', targetId: id, weaponId: 'cloak_device', durationMs: 10_000 });
}

// "a" olha para "b", 8 m à frente; mundo real e atualização real dos remotos.
async function sceneMatch(t) {
  const host = await match(t, { ids: ['a', 'b'] });
  host.game._updateRemotePlayers = Game.prototype._updateRemotePlayers;
  host.game.world = new World(host.game.scene, openMap(MAPS.arena_01.id));
  t.after(() => host.game.world.dispose());
  place(host, 'a', 0, 0);
  place(host, 'b', 0, -8);
  host.game.camera.position.set(0, 1.6, 0);
  run(host, 100);
  return host;
}

// Malhas e sprites desenhados a até "radius" metros (na horizontal) do jogador.
function shownNear(host, id, radius = 5) {
  host.game.scene.updateMatrixWorld(true);
  const { x, z } = player(host, id);
  const found = new Set();
  const at = new THREE.Vector3();
  host.game.scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isSprite || o.isLine) || o.material?.visible === false) return;
    at.setFromMatrixPosition(o.matrixWorld);
    if (Math.hypot(at.x - x, at.z - z) <= radius) found.add(o);
  });
  return found;
}
const added = (now, before) => [...now].filter((o) => !before.has(o));

test('comp. 22: o brilho e o facho do rival somem com ele agachado, morto ou invisível', async (t) => {
  for (const [name, hide] of [
    ['agachado', (host) => { player(host, 'b').crouching = true; }],
    ['morto', (host) => host.game._hostKillPlayer(player(host, 'b'), null, {})],
    ['camuflado', (host) => cloak(host, 'b')],
  ]) {
    await t.test(name, async (sub) => {
      const host = await sceneMatch(sub);
      const before = shownNear(host, 'b');
      rules(host, 'blackout');
      run(host, 200);
      const glow = added(shownNear(host, 'b'), before);
      assert.ok(glow.length >= 2, `brilho e facho: ${glow.length}`);
      hide(host);
      run(host, 200);
      const shown = shownNear(host, 'b', 40);
      assert.equal(glow.filter((o) => shown.has(o)).length, 0, 'brilho ainda visível');
    });
  }
});

test('comp. 23: o brilho usa fog false e depthTest true e não cria luz; a regra leva tudo ao sair', async (t) => {
  const host = await sceneMatch(t);
  const lights = () => {
    const found = [];
    for (const root of [host.game.scene, host.game.camera]) root.traverse((o) => { if (o.isLight) found.push(o); });
    return new Set(found);
  };
  const before = shownNear(host, 'b');
  const plain = lights();
  rules(host, 'blackout');
  run(host, 200);
  const glow = added(shownNear(host, 'b'), before);
  assert.ok(glow.length > 0);
  assert.deepEqual(glow.map((o) => [o.material.fog, o.material.depthTest]), glow.map(() => [false, true]));
  assert.deepEqual(added(lights(), plain).map((o) => Boolean(o.isSpotLight)), [true]);
  rules(host);
  run(host, 200);
  assert.equal(added(shownNear(host, 'b'), before).length, 0);
  assert.equal(added(lights(), plain).length, 0);
});

test('comp. 20: os marcadores do Seu Tiro Te Dedura e da batata continuam visíveis', async (t) => {
  for (const [name, ruleId, mark] of [
    ['dedura', 'loudmouth', (host) => { player(host, 'b').oddStatus.shotTrace = Infinity; }],
    ['batata', 'hot_potato', () => {}],
  ]) {
    await t.test(name, async (sub) => {
      sub.mock.method(Math, 'random', () => 0.999999);
      const host = await sceneMatch(sub);
      rules(host, 'invisible');
      run(host, 100);
      untilHidden(host);
      const before = shownNear(host, 'b', 1.5);
      rules(host, 'invisible', ruleId);
      mark(host);
      run(host, 100);
      if (name === 'batata') assert.equal(host.game.party.state.potato.holderId, 'b');
      untilHidden(host);
      assert.ok(added(shownNear(host, 'b', 1.5), before).length > 0);
    });
  }
});

test('comp. 20: o corpo caído local aparece no Pisca-Pisca', async (t) => {
  const host = await match(t, { ids: ['a', 'b'] });
  host.game._spawnLocalDeathRagdoll = Game.prototype._spawnLocalDeathRagdoll;
  rules(host, 'invisible');
  host.game._hostKillPlayer(player(host, 'a'), null, {});
  for (let i = 0; i < 20; i++) {
    run(host, 100);
    rules(host, 'invisible');
    assert.equal(host.game._localDeathRagdoll.meshGroup.visible, true, `${i}`);
  }
});

test('comp. 20: o tiro acerta quem está invisível', async (t) => {
  t.mock.method(Math, 'random', () => 0);
  const host = await match(t, { ids: ['a', 'b'] });
  host.game._updateRemotePlayers = Game.prototype._updateRemotePlayers;
  host.game.world.spatialGrid = null;
  place(host, 'a', 0, 0);
  place(host, 'b', 0, -5);
  rules(host, 'invisible');
  run(host, 500);
  untilHidden(host);
  host.game.scene.updateMatrixWorld(true);
  host.game._performLocalShot();
  assert.ok(player(host, 'b').health < 100);
});

// Conta o que o jogo desenha perto de "b" enquanto ele está invisível: chamadas ao mundo e objetos novos.
async function dustWhileHidden(t, running, ruleIds) {
  const host = await match(t, { ids: ['a', 'b'] });
  host.game._updateRemotePlayers = Game.prototype._updateRemotePlayers;
  place(host, 'b', 0, -8);
  rules(host, ...ruleIds);
  let calls = 0;
  const world = host.game.world;
  host.game.world = new Proxy(world, {
    get: (target, key) => (typeof target[key] !== 'function' ? target[key] : (...args) => {
      const point = args.find((a) => Number.isFinite(a?.x) && Number.isFinite(a?.z));
      if (point && point !== player(host, 'b') && Math.hypot(point.x - player(host, 'b').x, point.z - player(host, 'b').z) < 1.5) calls += 1;
      return target[key](...args);
    }),
  });
  const known = new Set();
  host.game.scene.traverse((o) => known.add(o.uuid));
  let hiddenMs = 0;
  for (let i = 0; i < 160; i++) {
    if (running) Object.assign(player(host, 'b'), { x: player(host, 'b').x + 0.3, vx: 6 });
    run(host, 50);
    if (player(host, 'b').chaosInvisible) hiddenMs += 50;
    host.game.scene.traverse((o) => {
      if (!known.has(o.uuid) && (o.isMesh || o.isSprite || o.isPoints)) calls += 1;
      known.add(o.uuid);
    });
  }
  return { calls, hiddenMs };
}

test('comp. 20: invisível correndo deixa poeira a cada 0,4 s; parado não deixa', async (t) => {
  await t.test('correndo', async (sub) => {
    const { calls, hiddenMs } = await dustWhileHidden(sub, true, ['invisible']);
    assert.ok(hiddenMs >= 3000);
    assert.ok(calls >= hiddenMs / 800 && calls <= hiddenMs / 400 + 4, `${calls} em ${hiddenMs} ms`);
  });
  await t.test('parado', async (sub) => {
    assert.equal((await dustWhileHidden(sub, false, ['invisible'])).calls, 0);
  });
});

test('comp. 11: com Balas Explosivas só o ponto final explode', async (t) => {
  t.mock.method(Math, 'random', () => 0);
  const host = await match(t, { ids: ['a', 'b'] });
  rules(host, 'pinball', 'explosive_shots');
  const walls = [-5, 5].map((z) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 0.2), new THREE.MeshBasicMaterial());
    wall.position.set(0, 2, z);
    wall.updateMatrixWorld();
    return wall;
  });
  const explosions = [];
  Object.assign(host.game.world, { spatialGrid: null, getSolidMeshes: () => walls,
    addExplosion: (point) => explosions.push(point) });
  place(host, 'a', 0, 0);
  place(host, 'b', 20, 0);
  host.outbox.length = 0;
  host.game._performLocalShot();
  const [pellet] = sentOf(host, MSG.SHOT)[0].pellets;
  assert.equal(pellet.bouncePoints.length, 3);
  assert.equal(explosions.length, 1);
  const gaps = ['x', 'y', 'z'].map((axis) => Math.abs(explosions[0][axis] - pellet.hitPoint[axis]));
  assert.ok(gaps.every((gap) => gap < 1e-6), `${gaps}`);
});

test('Nunca: a Camuflagem Óptica não muda com as regras novas nem pisca', async (t) => {
  for (const ruleIds of [[], ['invisible'], ['blackout']]) {
    await t.test(ruleIds[0] ?? 'sem regra', async (sub) => {
      const host = await sceneMatch(sub);
      rules(host, ...ruleIds);
      cloak(host, 'b');
      for (let ms = 0; ms < 9500; ms += 500) {
        run(host, 500);
        assert.equal(player(host, 'b').cloakInvisible, true, `${ms}`);
      }
      run(host, 1000);
      assert.equal(player(host, 'b').cloakInvisible, false);
    });
  }
});

// ---- Achados da revisão ----

const notice = (host) => host.ui.filter((c) => c[0] === 'setNetworkStatus').at(-1)?.[1] ?? '';

test('comp. 13: o aviso da praga some depois de 2 s', async (t) => {
  const host = await curseMatch(t);
  kill(host, 'a', 'd');
  run(host, 1800);
  assert.ok(notice(host).includes('🪦 Praga de d!'), notice(host));
  run(host, 500);
  assert.equal(notice(host).includes('Praga'), false, notice(host));
});

test('comp. 13: o fim do primeiro aviso não apaga um aviso mais novo', async (t) => {
  const host = await curseMatch(t);
  kill(host, 'a', 'd');
  run(host, 1500);
  kill(host, 'a', 'c');
  run(host, 1000);
  assert.ok(notice(host).includes('🪦 Praga de c!'), notice(host));
  run(host, 1400);
  assert.equal(notice(host).includes('Praga'), false, notice(host));
});

test('comp. 11: bouncePoints que não é lista não derruba o host nem anula o dano', async (t) => {
  for (const [name, bouncePoints] of [['objeto com length', { length: 9 }], ['null', null], ['texto', 'quique']]) {
    await t.test(name, async (sub) => {
      const host = await match(sub, { ids: ['a', 'b', 'c'] });
      rules(host, 'pinball');
      player(host, 'b').weaponId = 'ak47';
      assert.doesNotThrow(() => host.game._onEventMessage('b', { type: MSG.SHOT, shooterId: 'b', weaponId: 'ak47',
        origin: { x: 0, y: 1, z: 0 }, pellets: [{ hitPoint: { x: 9, y: 1, z: 9 }, hitPlayerId: 'c', distance: 12, bouncePoints }] }));
      assert.ok(player(host, 'c').health < 100);
    });
  }
});

test('comp. 22: com Apagão e Pisca-Pisca, o rival sumido não tem brilho e volta a ter ao aparecer', async (t) => {
  const host = await sceneMatch(t);
  const before = shownNear(host, 'b');
  rules(host, 'blackout');
  run(host, 200);
  const glow = added(shownNear(host, 'b'), before);
  assert.ok(glow.length >= 2, `brilho e facho: ${glow.length}`);
  const lit_ = () => {
    const shown = shownNear(host, 'b', 40);
    return glow.filter((o) => shown.has(o)).length;
  };
  rules(host, 'blackout', 'invisible');
  run(host, 100);
  for (let cycle = 0; cycle < 2; cycle++) {
    untilHidden(host);
    run(host, 200);
    assert.equal(lit_(), 0, 'sumido');
    for (let i = 0; i < 40 && player(host, 'b').chaosInvisible; i++) run(host, 100);
    run(host, 200);
    assert.equal(lit_(), glow.length, 'visível');
  }
});
