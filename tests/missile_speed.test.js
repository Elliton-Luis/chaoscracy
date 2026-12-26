import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GHOST_ID } from '../src/company.js';
import { WEAPONS } from '../src/config.js';
import { HUNTER_ID } from '../src/hunter.js';
import { World } from '../src/world.js';

const TICK = 1 / 60;
const CENTER_HEIGHT = 0.9;
const CONTACT_RADIUS = 0.55;
// Distâncias iniciais de 0 a 1,4 m, em passos de 0,1 m.
const START_OFFSETS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4];
// Valores de antes da task 26, para comparar o Morteiro Pesado.
const BEFORE_TASK_26 = { speed: 48, gravity: 50, minFloorBounceVy: 14.4, maxAge: 6 };
// Valores de antes da aceleração dos mísseis, para comparar o voo antigo com o novo.
const OLD_FLIGHT = {
  heavy_mortar: { speed: 24, gravity: 12.5, minFloorBounceVy: 7.2, maxAge: 12 },
  mortar_pistol: { speed: 26, gravity: 13.5, maxAge: 3.2 },
};
// A aceleração dobrou os dois morteiros; a task 26 tirou 10% do Morteiro Pesado.
const FLIGHT_SPEED_UP = { heavy_mortar: 1.8, mortar_pistol: 2 };

function makeWorld({ solidMeshes = [], ...extra } = {}) {
  return Object.assign(Object.create(World.prototype), {
    scene: new THREE.Scene(), mapData: { size: 140 }, colliders: [], ramps: [],
    solidMeshes, _rocketRay: new THREE.Raycaster(),
    rockets: new Map(), grenades: new Map(),
    addImpactSparks() {}, addSmokePuff() {},
    ...extra,
  });
}

function makePlayers(...list) {
  return new Map(list.map(([id, x, z = 0, extra = {}]) => [id, { id, alive: true, x, y: 0, z, spawnProtectionTimer: 0, ...extra }]));
}

function spawn(world, weaponId, { x = -10, y = CENTER_HEIGHT, direction = { x: 1, y: 0, z: 0 }, speed, gravity = 0 } = {}) {
  const cfg = WEAPONS[weaponId];
  return world.spawnRocket({
    id: 'p1', shooterId: 's', weaponId,
    origin: { x, y, z: 0 }, direction, speed: speed ?? cfg.projectileSpeed, gravity,
    splashRadius: cfg.splashRadius, damage: cfg.damage,
  });
}

/** Roda os passos sem remover o projétil depois da primeira detonação. */
function runUntilDetonation(world, players, steps = 40) {
  const calls = [];
  for (let i = 0; i < steps && !calls.length; i++) {
    world.stepRockets(TICK, players, (_, point, directHitPlayerId) => calls.push({ point: { ...point }, directHitPlayerId }));
  }
  return calls;
}

function makeWall(x, thickness = 0.02) {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(thickness, 8, 8));
  wall.position.set(x, 1, 0);
  wall.updateMatrixWorld(true);
  return wall;
}

// ---- Valores ----

test('comp. 1: as quatro armas de míssil têm os valores novos', () => {
  const { bazooka, rpg, heavy_mortar: heavy, mortar_pistol: pistol } = WEAPONS;
  assert.equal(bazooka.projectileSpeed, 75.6);
  assert.equal(rpg.projectileSpeed, 75.6);
  assert.deepEqual([heavy.projectileSpeed, heavy.projectileGravity, heavy.minFloorBounceVy], [43.2, 40.5, 12.96]);
  assert.deepEqual([pistol.projectileSpeed, pistol.projectileGravity], [52, 54]);
  assert.deepEqual([heavy.projectileLifetime, pistol.projectileLifetime], [6.67, 1.6]);
});

test('comp. 1: nenhuma outra arma de projétil muda de velocidade, gravidade ou quique mínimo', () => {
  const missiles = ['bazooka', 'rpg', 'heavy_mortar', 'mortar_pistol'];
  const others = Object.values(WEAPONS)
    .filter((w) => !missiles.includes(w.id) && (w.projectileSpeed || w.projectileGravity || w.minFloorBounceVy))
    .map((w) => [w.id, w.projectileSpeed, w.projectileGravity ?? 0, w.minFloorBounceVy ?? 0]);
  assert.deepEqual(others.sort(), [
    ['blink_launcher', 45, 3.2, 0], ['espresso_pistol', 42, 8, 0], ['flare_pistol', 54, 4.5, 0],
    ['glue_launcher', 48, 1.2, 0], ['gravity_launcher', 45, 0, 0], ['magnet_pistol', 37.5, 3, 0],
    ['overdrive_pistol', 43.5, 2, 0], ['remote_pistol', 37.5, 4.5, 0], ['slingshot', 34, 12, 6.5],
    ['throwing_knives', 43.5, 4.5, 0], ['wind_launcher', 42, 0, 0],
  ]);
});

test('Nunca muda dano, raio, cadência, munição ou recarga', () => {
  const stats = ['bazooka', 'rpg', 'heavy_mortar', 'mortar_pistol'].map((id) => {
    const w = WEAPONS[id];
    return [id, w.damage, w.splashRadius, w.rpm, w.magSize, w.reloadTime];
  });
  assert.deepEqual(stats, [
    ['bazooka', 136, 4.5, 24, 1, 2.3], ['rpg', 147, 5.5, 22, 1, 2.6],
    ['heavy_mortar', 125, 7, 28, 1, 2.9], ['mortar_pistol', 96, 3.6, 62, 5, 2],
  ]);
});

// ---- Acerto ----

test('comp. 2: a Bazuca e o RPG a 75,6 m/s acertam em cheio de qualquer distância inicial', async (t) => {
  for (const weaponId of ['bazooka', 'rpg']) {
    for (const offset of START_OFFSETS) {
      await t.test(`${weaponId} a ${offset} m`, () => {
        const world = makeWorld();
        spawn(world, weaponId, { x: -10 - offset, speed: 75.6 });
        const calls = runUntilDetonation(world, makePlayers(['v', 0]));
        assert.deepEqual(calls.map((call) => call.directHitPlayerId), ['v']);
        assert.ok(Math.abs(calls[0].point.x) <= CONTACT_RADIUS, `x=${calls[0].point.x}`);
      });
    }
  }
});

test('comp. 2: o jogador de 0,2 a 1,6 m da saída do tiro leva o foguete em cheio', async (t) => {
  const distances = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6];
  for (const weaponId of ['bazooka', 'rpg']) {
    for (const distance of distances) {
      await t.test(`${weaponId} a ${distance} m`, () => {
        const world = makeWorld();
        spawn(world, weaponId, { x: 0 });
        const calls = runUntilDetonation(world, makePlayers(['v', distance]));
        assert.deepEqual(calls.map((call) => call.directHitPlayerId), ['v']);
      });
    }
  }
});

test('jogador ao lado ou atrás da saída, a até 0,5 m, não é atingido pelo foguete', async (t) => {
  const places = [
    [0, 0.1], [0, 0.3], [0, 0.5], [0, -0.5],
    [-0.1, 0], [-0.3, 0], [-0.5, 0],
  ];
  for (const weaponId of ['bazooka', 'rpg']) {
    for (const [x, z] of places) {
      await t.test(`${weaponId} com jogador em x=${x}, z=${z}`, () => {
        const world = makeWorld();
        spawn(world, weaponId, { x: 0 });
        assert.deepEqual(runUntilDetonation(world, makePlayers(['v', x, z]), 10), []);
      });
    }
  }
});

test('Nunca atravessa parede fina logo depois da saída: a parede recebe a explosão', async (t) => {
  for (const weaponId of ['bazooka', 'rpg', 'heavy_mortar', 'mortar_pistol']) {
    await t.test(weaponId, () => {
      const world = makeWorld({ solidMeshes: [makeWall(0.2)] });
      const projectile = spawn(world, weaponId, { x: 0 });
      projectile.bouncesLeft = 0;
      projectile.infiniteFloorBounce = false;
      const calls = runUntilDetonation(world, makePlayers(['v', 0.4]));
      assert.deepEqual(calls.map((call) => call.directHitPlayerId), [null]);
      assert.ok(Math.abs(calls[0].point.x - 0.19) < 1e-6, `x=${calls[0].point.x}`);
    });
  }
});

test('Nunca atravessa jogador agachado por causa da velocidade', async (t) => {
  for (const offset of START_OFFSETS) {
    await t.test(`${offset} m`, () => {
      const world = makeWorld();
      spawn(world, 'rpg', { x: -10 - offset, speed: 84 });
      const calls = runUntilDetonation(world, makePlayers(['v', 0, 0, { crouching: true }]));
      assert.deepEqual(calls.map((call) => call.directHitPlayerId), ['v']);
    });
  }
});

test('Nunca atravessa chefe nem caçador por causa da velocidade', async (t) => {
  const ghost = { company: { getTarget: (id) => (id === GHOST_ID ? { x: 0, y: 0, z: 0 } : null) } };
  const hunter = { hunter: { contains: (x, _y, z) => Math.hypot(x, z) <= 0.5 } };
  for (const [name, target, expectedId] of [['chefe fantasma', ghost, GHOST_ID], ['caçador', hunter, HUNTER_ID]]) {
    for (const offset of START_OFFSETS) {
      await t.test(`${name} a ${offset} m`, () => {
        const world = makeWorld(target);
        spawn(world, 'rpg', { x: -10 - offset, speed: 84 });
        const calls = runUntilDetonation(world, new Map());
        assert.deepEqual(calls.map((call) => call.directHitPlayerId), [expectedId]);
      });
    }
  }
});

test('Nunca atravessa parede fina: detona na face, sem acertar quem está atrás', async (t) => {
  for (const weaponId of ['bazooka', 'rpg', 'heavy_mortar', 'mortar_pistol']) {
    for (const offset of START_OFFSETS) {
      await t.test(`${weaponId} a ${offset} m`, () => {
        const world = makeWorld({ solidMeshes: [makeWall(0)] });
        const projectile = spawn(world, weaponId, { x: -10 - offset });
        projectile.bouncesLeft = 0;
        projectile.infiniteFloorBounce = false;
        const calls = runUntilDetonation(world, makePlayers(['v', 0.7]));
        assert.deepEqual(calls.map((call) => call.directHitPlayerId), [null]);
        assert.ok(Math.abs(calls[0].point.x + 0.01) < 1e-6, `x=${calls[0].point.x}`);
      });
    }
  }
});

// ---- Morteiros ----

function makeFloor() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(140, 140));
  floor.rotation.x = -Math.PI / 2;
  floor.updateMatrixWorld(true);
  return floor;
}

/** Voa até o segundo toque no chão e devolve o primeiro toque e a altura do quique. */
function flyMortar(weaponId, aimY, flight) {
  const touches = [];
  let projectile;
  const world = makeWorld({
    solidMeshes: [makeFloor()],
    addImpactSparks(point) { touches.push({ x: point.x, time: projectile.age }); },
  });
  projectile = spawn(world, weaponId, { x: -60, y: 1.6, direction: { x: 1, y: aimY, z: 0 }, ...flight });
  projectile.maxAge = flight.maxAge ?? projectile.maxAge;
  projectile.minFloorBounceVy = flight.minFloorBounceVy ?? projectile.minFloorBounceVy;
  let bounceHeight = 0;
  for (let i = 0; i < 600 && touches.length < 2; i++) {
    world.stepRockets(TICK, new Map());
    if (touches.length === 1) bounceHeight = Math.max(bounceHeight, projectile.y);
  }
  return { landing: touches[0].x + 60, time: touches[0].time, bounceHeight };
}

test('comp. 3: os morteiros caem no mesmo ponto de antes, em menos tempo', async (t) => {
  for (const weaponId of ['heavy_mortar', 'mortar_pistol']) {
    for (const aimY of [0, 0.4, 1]) {
      await t.test(`${weaponId} com mira ${aimY}`, () => {
        const before = flyMortar(weaponId, aimY, OLD_FLIGHT[weaponId]);
        const now = flyMortar(weaponId, aimY, { gravity: WEAPONS[weaponId].projectileGravity });
        assert.ok(Math.abs(now.landing - before.landing) <= before.landing * 0.05, `${before.landing} -> ${now.landing}`);
        // A folga de um passo cobre a resolução da medida de tempo.
        assert.ok(Math.abs(now.time - before.time / FLIGHT_SPEED_UP[weaponId]) <= before.time * 0.025 + TICK,
          `${before.time} -> ${now.time}`);
      });
    }
  }
});

test('comp. 4: o Morteiro Pesado quica na mesma altura de antes', async (t) => {
  for (const aimY of [0, 0.4, 1]) {
    await t.test(`mira ${aimY}`, () => {
      const before = flyMortar('heavy_mortar', aimY, OLD_FLIGHT.heavy_mortar);
      const now = flyMortar('heavy_mortar', aimY, { gravity: WEAPONS.heavy_mortar.projectileGravity });
      assert.ok(Math.abs(now.bounceHeight - before.bounceHeight) <= before.bounceHeight * 0.1,
        `${before.bounceHeight} -> ${now.bounceHeight}`);
    });
  }
});

test('T-26 comp. 5: o Morteiro Pesado cai no mesmo ponto e quica na mesma altura de antes da task', async (t) => {
  for (const aimY of [0, 0.4, 1]) {
    await t.test(`mira ${aimY}`, () => {
      const before = flyMortar('heavy_mortar', aimY, BEFORE_TASK_26);
      const now = flyMortar('heavy_mortar', aimY, { gravity: WEAPONS.heavy_mortar.projectileGravity });
      assert.ok(Math.abs(now.landing - before.landing) <= before.landing * 0.05, `${before.landing} -> ${now.landing}`);
      assert.ok(Math.abs(now.bounceHeight - before.bounceHeight) <= before.bounceHeight * 0.1,
        `${before.bounceHeight} -> ${now.bounceHeight}`);
    });
  }
});

/** Voa até a detonação, com os quiques, e devolve onde e quando o voo termina. */
function flyToEnd(weaponId, aimY, { maxAge, minFloorBounceVy, ...flight }) {
  const world = makeWorld({ solidMeshes: [makeFloor()] });
  const projectile = spawn(world, weaponId, { x: -60, y: 1.6, direction: { x: 1, y: aimY, z: 0 }, ...flight });
  projectile.maxAge = maxAge ?? projectile.maxAge;
  projectile.minFloorBounceVy = minFloorBounceVy ?? projectile.minFloorBounceVy;
  const [{ point }] = runUntilDetonation(world, new Map(), 900);
  return { x: point.x, y: point.y, time: projectile.age };
}

test('comp. 3: o tiro alto dos morteiros termina no mesmo lugar de antes, em menos tempo', async (t) => {
  for (const weaponId of ['heavy_mortar', 'mortar_pistol']) {
    for (const aimY of [1.5, 2.5, 4]) {
      await t.test(`${weaponId} com mira ${aimY}`, () => {
        const before = flyToEnd(weaponId, aimY, OLD_FLIGHT[weaponId]);
        const now = flyToEnd(weaponId, aimY, { gravity: WEAPONS[weaponId].projectileGravity });
        const gap = Math.hypot(now.x - before.x, now.y - before.y);
        assert.ok(gap <= (before.x + 60) * 0.05, `${JSON.stringify(before)} -> ${JSON.stringify(now)}`);
        assert.ok(Math.abs(now.time - before.time / FLIGHT_SPEED_UP[weaponId]) <= before.time * 0.025 + TICK,
          `${before.time} -> ${now.time}`);
      });
    }
  }
});

test('comp. 5: na velocidade nova, a aproximação vale dos dois lados do raio', async (t) => {
  const cases = [
    ['heavy_mortar', 43.2, 4.4, 1], ['heavy_mortar', 43.2, 4.6, 0],
    ['mortar_pistol', 52, 2.1, 1], ['mortar_pistol', 52, 2.3, 0],
  ];
  for (const [weaponId, speed, side, expected] of cases) {
    await t.test(`${weaponId} a ${side} m de lado`, () => {
      const world = makeWorld();
      spawn(world, weaponId, { speed });
      const calls = runUntilDetonation(world, makePlayers(['v', 0, side]), 20);
      assert.equal(calls.length, expected);
      assert.ok(calls.every((call) => call.point.x > 0 && call.point.x <= 0.75), JSON.stringify(calls));
    });
  }
});

// ---- Passos menores ----

// A 84 m/s, um passo saindo de x = -0,7 passa por x = 0 e termina em x = 0,7.
function detonationsInOneStep({ players = new Map(), solidMeshes = [], maxAge } = {}) {
  const world = makeWorld({ solidMeshes });
  const projectile = spawn(world, 'rpg', { x: -0.7, speed: 84 });
  projectile.maxAge = maxAge ?? projectile.maxAge;
  const calls = [];
  world.stepRockets(TICK, players, (_, __, directHitPlayerId) => calls.push(directHitPlayerId));
  return calls;
}

test('comp. 6: um projétil detona uma vez só num passo com várias partes', async (t) => {
  await t.test('um jogador em cada parte', () => {
    assert.deepEqual(detonationsInOneStep({ players: makePlayers(['a', 0], ['b', 0.7]) }), ['a']);
  });
  await t.test('jogador e depois parede', () => {
    assert.deepEqual(detonationsInOneStep({ players: makePlayers(['a', 0]), solidMeshes: [makeWall(0.6)] }), ['a']);
  });
  await t.test('tempo máximo vencido', () => {
    assert.deepEqual(detonationsInOneStep({ maxAge: 0 }), [null]);
  });
});

test('comp. 7: cada passo avança r.age em dt e o projétil em velocidade vezes dt', () => {
  const world = makeWorld();
  const projectile = spawn(world, 'rpg', { x: -10, speed: 84 });
  for (let i = 0; i < 3; i++) world.stepRockets(TICK, new Map());
  assert.ok(Math.abs(projectile.age - 3 * TICK) < 1e-12, `age=${projectile.age}`);
  assert.ok(Math.abs(projectile.x - (-10 + 3 * 1.4)) < 1e-9, `x=${projectile.x}`);
});

test('comp. 8: até 45 m/s o passo tem uma parte só; acima disso, mais de uma', async (t) => {
  // Saindo de x = -0,9, o ponto do acerto mostra onde a primeira conferência aconteceu.
  for (const [speed, expectedX] of [[45, -0.15], [46, -0.9 + 46 / 120]]) {
    await t.test(`${speed} m/s`, () => {
      const world = makeWorld();
      spawn(world, 'rpg', { x: -0.9, speed });
      const [call] = runUntilDetonation(world, makePlayers(['v', 0]), 1);
      assert.ok(Math.abs(call.point.x - expectedX) < 1e-9, `x=${call.point.x}`);
    });
  }
});
