// Task 32: água (física e desenho), cactos e palmeiras.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { PLAYER } from '../src/config.js';
import { buildCollidersFromMap, stepPlayerPhysics } from '../src/physics.js';
import { World } from '../src/world.js';

// Import dinâmico: sem o módulo, só os testes dele falham.
const waterModule = await import('../src/water.js').catch((error) => ({ loadError: error }));
const isInWater = (...args) => {
  if (waterModule.loadError) throw waterModule.loadError;
  return waterModule.isInWater(...args);
};

const DT = 1 / 60;
const POOL = { minX: -30, maxX: 30, minZ: -30, maxZ: 30, surfaceY: -0.7, floorY: -2.8 };
const block = (minY, maxY, half = 30) => ({ minX: -half, maxX: half, minY, maxY, minZ: -half, maxZ: half });
const BOTTOM = [block(-3.4, -2.8)];

const body = (extra = {}) => ({ x: 0, y: -2.8, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...extra });
const idle = { moveX: 0, moveZ: 0 };

function run(state, input, steps, { cfg = PLAYER, colliders = BOTTOM, ramps = [], zones = [POOL], ...opts } = {}) {
  const surface = { waterZones: zones, groundHoles: zones, ...opts };
  for (let i = 0; i < steps; i++) stepPlayerPhysics(state, input, colliders, DT, cfg, ramps, surface);
  return state;
}

test('interface: isInWater exige x/z na zona e y abaixo de surfaceY - 0,5', () => {
  assert.equal(isInWater({ x: 0, y: -1.21, z: 0 }, [POOL]), true);
  assert.equal(isInWater({ x: 0, y: -1.2, z: 0 }, [POOL]), false);
  assert.equal(isInWater({ x: 31, y: -2, z: 0 }, [POOL]), false);
  assert.equal(isInWater({ x: 0, y: -2, z: -31 }, [POOL]), false);
  assert.equal(isInWater({ x: 0, y: -2, z: 0 }, []), false);
});

test('comp. 1: na água a velocidade é 55%, andando ou correndo', () => {
  for (const sprint of [false, true]) {
    const input = { moveX: 0, moveZ: 1, sprint };
    const wet = run(body(), input, 60);
    const dry = run(body({ y: 0 }), input, 60, { colliders: [], zones: [] });
    assert.ok(Math.abs(wet.vz / dry.vz - 0.55) < 0.005, `sprint ${sprint}: ${wet.vz / dry.vz}`);
  }
});

test('comp. 2: na água o pulo não faz nada, do chão, duplo ou de asas', () => {
  const jumped = run(body(), { ...idle, jump: true }, 1);
  assert.deepEqual([jumped.y, jumped.vy, jumped.grounded], [-2.8, 0, true]);
  for (const power of ['doubleJump', 'flapWings']) {
    const cfg = { ...PLAYER, [power]: true };
    const pressed = run(body({ y: -2, grounded: false }), { ...idle, jump: true }, 1, { cfg });
    const still = run(body({ y: -2, grounded: false }), idle, 1, { cfg });
    assert.deepEqual([pressed.y, pressed.vy], [still.y, still.vy], power);
  }
});

test('comp. 3: a gravidade é 45% e a queda não passa de 3 m/s', () => {
  const deep = { colliders: [], arenaHalfSize: 40 };
  const sinking = run(body({ y: -2, grounded: false }), idle, 1, deep);
  assert.ok(Math.abs(sinking.vy + 0.45 * PLAYER.GRAVITY * DT) < 1e-9, `${sinking.vy}`);
  assert.equal(run(sinking, idle, 120, deep).vy, -3);
  assert.ok(run(body({ y: -2, vy: -12, grounded: false }), idle, 1, deep).vy >= -3);
});

test('comp. 4: fora da água, ainda sobre o fosso, a física volta no mesmo passo', () => {
  const ledge = { colliders: [block(-1.8, -1.2)] };
  const input = { moveX: 0, moveZ: 1, jump: true };
  const inPool = run(body({ y: -1.2 }), input, 1, ledge);
  const plain = run(body({ y: -1.2 }), input, 1, { ...ledge, zones: [] });
  assert.ok(inPool.vy > 0);
  assert.deepEqual(inPool, plain);
});

test('comp. 4: quem está na água sobe a rampa e sai', () => {
  const ramp = { minX: -2, maxX: 2, minZ: -12, maxZ: -4, yLow: -2.8, yHigh: 0, dir: '-z' };
  const zone = { ...POOL, minZ: -12 };
  const state = run(body({ z: -3 }), { moveX: 0, moveZ: 1 }, 600,
    { ramps: [ramp], zones: [zone], colliders: [...BOTTOM, { ...block(-0.6, 0), maxZ: -12 }] });
  assert.ok(state.y >= -0.01 && state.z < -12, `${state.y} ${state.z}`);
});

test('comp. 7: fora da água e sem waterZones a física não muda', () => {
  const input = { moveX: 1, moveZ: 1, jump: true, sprint: true };
  const far = { ...POOL, minX: 100, maxX: 120 };
  const none = run(body({ y: 0 }), input, 90, { colliders: [], zones: [], waterZones: undefined });
  assert.deepEqual(run(body({ y: 0 }), input, 90, { colliders: [], zones: [], waterZones: [far] }), none);
});

test('comp. 8: a Ventosa, a levitação e o empurrão tiram a pessoa da água', () => {
  const grapple = run(body({ grapple: { x: 0, y: 6, z: 0, speed: 20, ttl: 1 } }), idle, 15);
  const levitated = run(body(), idle, 90, { levitating: true });
  const pushed = run(body({ vy: 9, grounded: false }), idle, 40);
  for (const [name, state] of Object.entries({ grapple, levitated, pushed })) {
    assert.ok(state.y > POOL.surfaceY, `${name}: ${state.y}`);
  }
});

// ---- Desenho ----

const ZONES = [-15, -5, 5, 15].map((x) => ({ minX: x - 3, maxX: x + 3, minZ: -3, maxZ: 3, surfaceY: -0.7, floorY: -2.8 }));
const pool = (waterZones, trees = []) => ({
  id: 'arena_01', size: 60, wallHeight: 7, wallThickness: 1, floorMat: 'sand', ramps: [], spawns: [], trees,
  groundHoles: ZONES, waterZones, obstacles: [{ x: 0, y: -3.1, z: 0, w: 40, h: 0.6, d: 8, mat: 'concrete' }],
});
const build = (map) => {
  const scene = new THREE.Scene();
  const world = new World(scene, map);
  scene.updateMatrixWorld(true);
  return { scene, world };
};
const meshesOf = (root) => {
  const out = [];
  root.traverse((obj) => { if (obj.isMesh) out.push(obj); });
  return out;
};
const drawCalls = (world) => meshesOf(world.group)
  .filter((mesh) => mesh.visible && (!mesh.isInstancedMesh || mesh.count > 0)).length;
const surfacesOf = (world) => meshesOf(world.group).filter((mesh) => {
  const bounds = new THREE.Box3().setFromObject(mesh);
  return mesh.visible && mesh.material.transparent && Math.abs(bounds.min.y + 0.7) < 0.1 && Math.abs(bounds.max.y + 0.7) < 0.1;
});
const downFrom = (x, meshes) => new THREE.Raycaster(new THREE.Vector3(x, 5, 0.3), new THREE.Vector3(0, -1, 0))
  .intersectObjects(meshes, false)[0]?.point.y;

test('comp. 9: cada zona tem superfície translúcida, um material e até 2 draw calls, fora de solidMeshes', () => {
  const { world } = build(pool(ZONES));
  const surfaces = surfacesOf(world);
  assert.equal(new Set(surfaces.map((mesh) => mesh.material)).size, 1);
  for (const x of [-15, -5, 5, 15]) {
    assert.ok(Math.abs(downFrom(x, surfaces) + 0.7) < 0.1, `zona ${x} sem superfície`);
    assert.ok(Math.abs(downFrom(x, world.getSolidMeshes()) + 2.8) < 0.1, `zona ${x}: o tiro para na água`);
  }
  const added = drawCalls(world) - drawCalls(build(pool([])).world);
  assert.ok(added >= 1 && added <= 2, `${added} draw calls`);
});

const tree = (kind, x = 5, z = 12) => ({ x, z, scale: 1, ...(kind ? { kind } : {}) });
const shapeOf = (world) => {
  const bounds = new THREE.Box3();
  let vertices = 0;
  for (const mesh of meshesOf(world.group)) {
    const at = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
    if (!mesh.visible || mesh.isInstancedMesh || Math.hypot(at.x - 5, at.z - 12) > 3) continue;
    bounds.expandByObject(mesh);
    vertices += mesh.geometry.attributes.position.count;
  }
  return JSON.stringify([vertices, ...[...bounds.min.toArray(), ...bounds.max.toArray()].map((n) => n.toFixed(2))]);
};

test('comp. 11: cacto e palmeira têm desenho próprio', () => {
  const shapes = ['pine', 'cactus', 'palm'].map((kind) => shapeOf(build(pool([], [tree(kind)])).world));
  assert.equal(new Set(shapes).size, 3, shapes.join(' | '));
});

test('comp. 11: o tronco do cacto e da palmeira colide como o do pinheiro e para o tiro', () => {
  const pine = buildCollidersFromMap(pool([], [tree()]));
  for (const kind of ['cactus', 'palm']) {
    const map = pool([], [tree(kind)]);
    assert.deepEqual(buildCollidersFromMap(map), pine, kind);
    const shot = new THREE.Raycaster(new THREE.Vector3(1, 1, 12), new THREE.Vector3(1, 0, 0), 0, 8);
    assert.ok(shot.intersectObjects(build(map).world.getSolidMeshes(), false).length > 0, kind);
  }
});

test('comp. 11: as plantas são agrupadas e não custam uma draw call cada', () => {
  for (const kind of ['cactus', 'palm']) {
    const row = (count) => Array.from({ length: count }, (_, i) => tree(kind, 4 + i * 1.5, 12));
    assert.equal(drawCalls(build(pool([], row(10))).world), drawCalls(build(pool([], row(2))).world), kind);
  }
});

test('Nunca: o pinheiro não muda, com ou sem kind', () => {
  assert.equal(shapeOf(build(pool([], [tree()])).world), shapeOf(build(pool([], [tree('pine')])).world));
  const parts = meshesOf(build(pool([], [tree()])).world.group)
    .filter((mesh) => ['CylinderGeometry', 'ConeGeometry'].includes(mesh.geometry.type) && mesh.position.z === 12)
    .map(({ geometry: { type, parameters: p }, position }) =>
      [type, p.radiusBottom ?? p.radius, p.height, p.radialSegments, +position.y.toFixed(2)].join(' '));
  assert.deepEqual(parts.sort(),
    ['ConeGeometry 1.5 2.8 6 5.9', 'ConeGeometry 2.1 3.4 6 4.1', 'CylinderGeometry 0.44 3.2 6 1.6']);
});

const plants = () => pool(ZONES, [tree('cactus'), tree('palm', 9), tree('pine', 13)]);

test('comp. 12: dispose libera a água e as plantas', () => {
  const { world } = build(plants());
  const pending = new Set(meshesOf(world.group).flatMap((mesh) => [mesh.geometry, mesh.material]));
  for (const resource of pending) resource.addEventListener('dispose', () => pending.delete(resource));
  world.dispose();
  assert.deepEqual([...pending].map((resource) => resource.type), []);
});

test('Nunca: a água não cria objeto do Three.js por quadro', () => {
  const { scene, world } = build(plants());
  const inventory = () => meshesOf(scene).flatMap((mesh) => [mesh.uuid, mesh.geometry.uuid, mesh.material.uuid]);
  const before = inventory();
  for (let i = 0; i < 60; i++) world.updateEffects(DT);
  assert.deepEqual(inventory(), before);
});
