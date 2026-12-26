import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GRENADES, WEAPONS, WEAPON_LIST } from '../src/config.js';
import { Game } from '../src/game.js';
import { shouldDetonateNear } from '../src/proximity_fuse.js';
import { World } from '../src/world.js';

// O centro do jogador fica em y + 0,9: com o projétil nessa altura, a distância é só horizontal.
const CENTER_HEIGHT = 0.9;

function makePlayer(id, x, z, extra = {}) {
  return { id, alive: true, x, y: 0, z, spawnProtectionTimer: 0, ...extra };
}

function makePlayers(...list) {
  return new Map(list.map((player) => [player.id, player]));
}

function makeProjectile(x, extra = {}) {
  return { x, y: CENTER_HEIGHT, z: 0, dx: 1, dy: 0, dz: 0, shooterId: 's', proximityRadius: 4.5, ...extra };
}

/** Avalia a regra em cada posição x, em ordem, e devolve as respostas. */
function flyThrough(projectile, players, positions, colliders = []) {
  return positions.map((x) => {
    projectile.x = x;
    return shouldDetonateNear(projectile, players, colliders);
  });
}

const WALL_BESIDE_PATH = { minX: -20, maxX: 20, minY: 0, maxY: 5, minZ: 1.4, maxZ: 1.6 };

test('comp. 1: produto escalar zero não é aproximação e o jogador lembrado detona', () => {
  const players = makePlayers(makePlayer('v', 0, 3));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-1, 0]), [false, true]);
});

test('comp. 1: um jogador visto só com produto escalar zero não é lembrado', () => {
  const players = makePlayers(makePlayer('v', 0, 3));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [0, 1]), [false, false]);
});

test('comp. 2 e 3: aproximação a exatamente proximityRadius é lembrada e detona na mesma distância', () => {
  const players = makePlayers(makePlayer('v', 0, 0));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-4.5, 4.5]), [false, true]);
});

test('comp. 2: aproximação um pouco além de proximityRadius não é lembrada', () => {
  const players = makePlayers(makePlayer('v', 0, 0));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-4.51, 1]), [false, false]);
});

test('comp. 2: enquanto se aproxima o projétil não detona, mesmo muito perto', () => {
  const players = makePlayers(makePlayer('v', 0, 0));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-4, -2, -0.1]), [false, false, false]);
});

test('comp. 3 e Nunca passa por parede: sem linha de visão não há detonação', () => {
  const players = makePlayers(makePlayer('v', 0, 3));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-1, 1], [WALL_BESIDE_PATH]), [false, false]);
});

test('comp. 3: parede que não fica entre o projétil e o jogador não impede a detonação', () => {
  const players = makePlayers(makePlayer('v', 0, 3));
  const wallBehindPlayer = { ...WALL_BESIDE_PATH, minZ: 3.4, maxZ: 3.6 };
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-1, 1], [wallBehindPlayer]), [false, true]);
});

test('comp. 4: jogador de que o projétil nunca se aproximou não causa explosão', () => {
  const players = makePlayers(makePlayer('atras', -2, 0));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-1, 0, 1]), [false, false, false]);
});

test('comp. 5: lembrado que sai do raio é esquecido e volta a valer após nova aproximação', () => {
  const projectile = makeProjectile(0);
  const players = makePlayers(makePlayer('v', 0, 0));
  assert.deepEqual(flyThrough(projectile, players, [-1, 10, 1]), [false, false, false]);
  assert.deepEqual(flyThrough(projectile, players, [-1, 1]), [false, true]);
});

test('comp. 6 e Nunca quem atirou: o atirador não causa explosão', () => {
  const players = makePlayers(makePlayer('s', 0, 3));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-1, 1]), [false, false]);
});

test('comp. 6: jogador morto não causa explosão', () => {
  const players = makePlayers(makePlayer('v', 0, 3, { alive: false }));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-1, 1]), [false, false]);
});

test('comp. 6: jogador com proteção de nascimento maior que 0 não causa explosão', () => {
  const players = makePlayers(makePlayer('v', 0, 3, { spawnProtectionTimer: 0.01 }));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-1, 1]), [false, false]);
});

test('comp. 6: boneco de treino causa explosão', () => {
  const players = makePlayers(makePlayer('boneco', 0, 3, { isDummy: true }));
  assert.deepEqual(flyThrough(makeProjectile(0), players, [-1, 1]), [false, true]);
});

test('Nunca sem proximityRadius: projétil com raio 0 não detona por aproximação', () => {
  const players = makePlayers(makePlayer('v', 0, 0));
  assert.deepEqual(flyThrough(makeProjectile(0, { proximityRadius: 0 }), players, [-1, 0, 1]), [false, false, false]);
});

test('corrida: o rival lembrado morre antes da passagem e não há explosão por ele', () => {
  const projectile = makeProjectile(0);
  const rival = makePlayer('v', 0, 3);
  const players = makePlayers(rival);
  assert.deepEqual(flyThrough(projectile, players, [-1]), [false]);
  rival.alive = false;
  assert.deepEqual(flyThrough(projectile, players, [1]), [false]);
});

// ---- World.stepRockets ----

function makeWorld({ colliders = [], solidMeshes = [] } = {}) {
  return Object.assign(Object.create(World.prototype), {
    scene: new THREE.Scene(), mapData: { size: 140 }, colliders, ramps: [],
    solidMeshes, _rocketRay: new THREE.Raycaster(),
    rockets: new Map(), grenades: new Map(),
    addImpactSparks() {}, addSmokePuff() {},
  });
}

// Voo reto em +x, 1 m por passo em duas partes de 0,5 m, a partir de x = -10.
function spawnStraight(world, weaponId) {
  const cfg = WEAPONS[weaponId];
  return world.spawnRocket({
    id: 'p1', shooterId: 's', weaponId,
    origin: { x: -10, y: CENTER_HEIGHT, z: 0 }, direction: { x: 1, y: 0, z: 0 },
    speed: 20, splashRadius: cfg.splashRadius, damage: cfg.damage,
  });
}

function runSteps(world, players, count = 20) {
  const calls = [];
  for (let i = 0; i < count; i++) {
    world.stepRockets(0.05, players, (projectile, point, directHitPlayerId) => {
      calls.push({ id: projectile.id, point: { ...point }, directHitPlayerId });
      world.removeRocket(projectile.id);
    });
  }
  return calls;
}

test('interface: spawnRocket copia proximityRadius da arma e usa 0 sem o campo', () => {
  const radii = ['heavy_mortar', 'mortar_pistol', 'rpg'].map((id) => spawnStraight(makeWorld(), id).proximityRadius);
  assert.deepEqual(radii, [4.5, 2.2, 0]);
});

test('comp. 7: stepRockets detona no ponto do projétil, sem id de jogador, ao passar do rival', () => {
  const world = makeWorld();
  spawnStraight(world, 'heavy_mortar');
  const calls = runSteps(world, makePlayers(makePlayer('v', 0.5, 3)));
  assert.deepEqual(calls, [{ id: 'p1', point: { x: 0.5, y: CENTER_HEIGHT, z: 0 }, directHitPlayerId: null }]);
});

test('comp. 3 em stepRockets: o raio de cada morteiro vale dos dois lados da borda', async (t) => {
  const cases = [
    ['heavy_mortar', 4.4, 1], ['heavy_mortar', 4.6, 0],
    ['mortar_pistol', 2.1, 1], ['mortar_pistol', 2.3, 0],
  ];
  for (const [weaponId, offset, expected] of cases) {
    await t.test(`${weaponId} a ${offset} m de lado`, () => {
      const world = makeWorld();
      spawnStraight(world, weaponId);
      assert.equal(runSteps(world, makePlayers(makePlayer('v', 0.5, offset))).length, expected);
    });
  }
});

test('comp. 4 em stepRockets: rival atrás de quem atirou não causa explosão', () => {
  const world = makeWorld();
  spawnStraight(world, 'heavy_mortar');
  assert.deepEqual(runSteps(world, makePlayers(makePlayer('atras', -12, 1))), []);
});

test('comp. 6 em stepRockets: passar perto de quem atirou não detona', () => {
  const world = makeWorld();
  spawnStraight(world, 'heavy_mortar');
  assert.deepEqual(runSteps(world, makePlayers(makePlayer('s', 0.5, 3))), []);
});

test('Nunca passa por parede em stepRockets: collider entre os dois impede a detonação', () => {
  const world = makeWorld({ colliders: [WALL_BESIDE_PATH] });
  spawnStraight(world, 'heavy_mortar');
  assert.deepEqual(runSteps(world, makePlayers(makePlayer('v', 0.5, 3))), []);
});

test('Nunca sem proximityRadius em stepRockets: RPG e Bazuca passam do rival sem detonar', async (t) => {
  for (const weaponId of ['rpg', 'bazooka']) {
    await t.test(weaponId, () => {
      const world = makeWorld();
      spawnStraight(world, weaponId);
      assert.deepEqual(runSteps(world, makePlayers(makePlayer('v', 0.5, 1.5))), []);
    });
  }
});

test('comp. 7 e corrida contato x passagem: uma explosão com o id do tocado', () => {
  const world = makeWorld();
  spawnStraight(world, 'heavy_mortar');
  const players = makePlayers(makePlayer('passado', 0.5, 3), makePlayer('tocado', 0.9, 0));
  const calls = runSteps(world, players);
  assert.deepEqual(calls.map((call) => call.directHitPlayerId), ['tocado']);
});

test('comp. 8: dois rivais perto no mesmo passo causam uma explosão só', () => {
  const world = makeWorld();
  spawnStraight(world, 'heavy_mortar');
  const players = makePlayers(makePlayer('a', 0.5, 3), makePlayer('b', 0.5, -3));
  const calls = [];
  for (let i = 0; i < 10; i++) {
    world.stepRockets(0.05, players, () => calls.push('antes'));
  }
  world.stepRockets(0.05, players, () => calls.push('passagem'));
  assert.deepEqual(calls, ['passagem']);
});

test('comp. 8: passagem no mesmo passo em que atinge maxAge causa uma explosão só', () => {
  const world = makeWorld();
  const projectile = spawnStraight(world, 'heavy_mortar');
  projectile.maxAge = 0.54; // vence no 11º passo (0,55 s), o mesmo da passagem
  const calls = runSteps(world, makePlayers(makePlayer('v', 0.5, 3)));
  assert.deepEqual(calls.map((call) => call.directHitPlayerId), [null]);
});

test('corrida parede x passagem: uma explosão, no ponto da parede e com id null', () => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 8, 8));
  wall.position.set(1.1, 1, 0);
  wall.updateMatrixWorld(true);
  const world = makeWorld({ solidMeshes: [wall] });
  spawnStraight(world, 'heavy_mortar');
  const calls = runSteps(world, makePlayers(makePlayer('v', 0.5, 3)));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].directHitPlayerId, null);
  assert.ok(Math.abs(calls[0].point.x - 0.6) < 1e-6, `x=${calls[0].point.x}`);
});

test('corrida em stepRockets: rival lembrado que morre antes da passagem não causa explosão', () => {
  const world = makeWorld();
  spawnStraight(world, 'heavy_mortar');
  const rival = makePlayer('v', 0.5, 3);
  const players = makePlayers(rival);
  assert.deepEqual(runSteps(world, players, 10), []);
  rival.alive = false;
  assert.deepEqual(runSteps(world, players, 5), []);
});

// ---- Game._hostDetonateRocket ----

function hostDamage(weaponId, victimDistance, extra = {}) {
  const cfg = WEAPONS[weaponId];
  const hits = [];
  const game = Object.assign(Object.create(Game.prototype), {
    isHost: true,
    world: { company: null, hunter: null, getColliders: () => [] },
    players: makePlayers(makePlayer('v', victimDistance, 0)),
    _applyRocketExplode() {},
    net: { broadcastEvent() {} },
    _hostProcessHit(_, __, damage) { hits.push(damage); },
  });
  game._hostDetonateRocket({
    id: 'r', shooterId: 's', weaponId, damage: cfg.damage, splashRadius: cfg.splashRadius,
    originX: 0, originY: CENTER_HEIGHT, originZ: 0, bounceCount: 0, bouncesLeft: 2, ...extra,
  }, { x: 0, y: CENTER_HEIGHT, z: 0 }, null);
  return hits;
}

test('T-26 comp. 4: Morteiro Pesado por aproximação dá 85 a 3 m e 112 a 1 m', () => {
  assert.deepEqual(hostDamage('heavy_mortar', 3), [85]);
  assert.deepEqual(hostDamage('heavy_mortar', 1), [112]);
});

test('T-26 comp. 4: a explosão do Morteiro Pesado dá dano a 6,9 m e não a 7,1 m', () => {
  assert.deepEqual(hostDamage('heavy_mortar', 6.9), [33]);
  assert.deepEqual(hostDamage('heavy_mortar', 7.1), []);
});

test('comp. 10: Pistola Morteiro ainda dá dano menor no quique do meio', () => {
  const [first] = hostDamage('mortar_pistol', 1);
  const [middle] = hostDamage('mortar_pistol', 1, { bounceCount: 1, bouncesLeft: 1 });
  const [last] = hostDamage('mortar_pistol', 1, { bounceCount: 2, bouncesLeft: 0 });
  assert.ok(middle < first && middle < last, `${first}, ${middle}, ${last}`);
});

test('comp. 10: Morteiro Pesado com aproximação ainda quica no chão sem limite', () => {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(140, 140));
  floor.rotation.x = -Math.PI / 2;
  floor.updateMatrixWorld(true);
  const world = makeWorld({ solidMeshes: [floor] });
  const projectile = world.spawnRocket({
    id: 'p1', shooterId: 's', weaponId: 'heavy_mortar',
    origin: { x: 0, y: 2, z: 0 }, direction: { x: 1, y: -0.35, z: 0 },
    speed: 28, splashRadius: 9, damage: 145, gravity: 50,
  });
  const calls = [];
  for (let i = 0; i < 180; i++) {
    world.stepRockets(1 / 60, new Map(), () => calls.push('detonou'));
  }
  assert.deepEqual(calls, []);
  assert.ok(projectile.bounceCount >= 2, `quiques=${projectile.bounceCount}`);
});

// ---- Valores ----

test('valores: RPG voa a 75,6 e a cadência não muda', () => {
  assert.equal(WEAPONS.rpg.projectileSpeed, 75.6);
  assert.equal(WEAPONS.rpg.rpm, 22);
});

test('valores: Escopeta, Shorty e Estilingue com o dano novo', () => {
  assert.equal(WEAPONS.shotgun.damage, 26);
  assert.equal(WEAPONS.shotgun.summary, '8x26 dano · 6');
  assert.equal(WEAPONS.shorty.damage, 29);
  assert.equal(WEAPONS.shorty.summary, '2 tiros · 8x29 perto · Curta');
  assert.equal(WEAPONS.slingshot.damage, 68);
});

test('valores: os dois morteiros têm o raio novo e o summary diz que explodem perto', () => {
  assert.equal(WEAPONS.heavy_mortar.proximityRadius, 4.5);
  assert.equal(WEAPONS.mortar_pistol.proximityRadius, 2.2);
  assert.match(WEAPONS.heavy_mortar.summary, /perto/i);
  assert.match(WEAPONS.mortar_pistol.summary, /perto/i);
});

test('Nunca muda outra arma: só os morteiros têm proximityRadius e a Bazuca mantém dano e raio', () => {
  const armed = [...WEAPON_LIST, ...Object.values(GRENADES)].filter((item) => item.proximityRadius);
  assert.deepEqual([...new Set(armed.map((item) => item.id))].sort(), ['heavy_mortar', 'mortar_pistol']);
  const { projectileSpeed, damage, splashRadius } = WEAPONS.bazooka;
  assert.deepEqual({ projectileSpeed, damage, splashRadius }, { projectileSpeed: 75.6, damage: 136, splashRadius: 4.5 });
});
