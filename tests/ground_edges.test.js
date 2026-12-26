// Task 36, comportamentos 1 a 4: bordas de rampa, fundo dos buracos, granadas e corpos.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS, PLAYER } from '../src/config.js';
import { Game } from '../src/game.js';
import { buildCollidersFromMap, stepPlayerPhysics } from '../src/physics.js';
import { Player } from '../src/player.js';
import { World } from '../src/world.js';
import { openMap } from './fake_party_game.js';
import { distanceToBox, isInRect, isStandingRoom } from './map_sightlines.js';

const DT = 1 / 60;
const DIRECTIONS = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

// Lugares de chão firme ao lado das laterais e do topo da rampa.
function startsAround(ramp) {
  const alongX = ramp.dir.endsWith('x');
  const [from, to, left, right] = alongX ? [ramp.minX, ramp.maxX, ramp.minZ, ramp.maxZ] : [ramp.minZ, ramp.maxZ, ramp.minX, ramp.maxX];
  const top = ramp.dir.startsWith('+') ? to : from;
  const outward = ramp.dir.startsWith('+') ? 1 : -1;
  const at = (along, across) => (alongX ? { x: along, z: across } : { x: across, z: along });
  const starts = [];
  for (let along = from; along <= to; along += 0.9) {
    for (const gap of [0.05, 0.45]) starts.push(at(along, left - gap), at(along, right + gap));
  }
  for (let across = left; across <= right; across += 0.7) {
    for (const gap of [0.05, 0.45]) starts.push(at(top + outward * gap, across));
  }
  return starts;
}

for (const id of ['canyon_fortress', 'pyramid_oasis', 'pyramid_ruins']) {
  test(`comp. 1: andar em volta das rampas de ${id} não atravessa o piso`, () => {
    const map = MAPS[id];
    const holes = map.groundHoles ?? [];
    const colliders = buildCollidersFromMap(map);
    const ramps = map.ramps.filter((r) => r.yLow < -0.5);
    assert.ok(ramps.length > 0);
    const surface = { arenaHalfSize: map.size / 2, groundHoles: holes, waterZones: map.waterZones };
    let tried = 0;
    const fallen = [];
    for (const ramp of ramps) {
      const near = colliders.filter((box) => distanceToBox(box, (ramp.minX + ramp.maxX) / 2, (ramp.minZ + ramp.maxZ) / 2) < 14);
      const nearRamps = map.ramps.filter((r) => distanceToBox(r, (ramp.minX + ramp.maxX) / 2, (ramp.minZ + ramp.maxZ) / 2) < 14);
      for (const start of startsAround(ramp)) {
        if (holes.some((h) => isInRect(h, start.x, start.z)) || !isStandingRoom(near, start.x, start.z, PLAYER.RADIUS)) continue;
        for (const yaw of DIRECTIONS) {
          tried++;
          const state = { ...start, y: 0, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
          for (let i = 0; i < 40; i++) {
            stepPlayerPhysics(state, { moveX: 0, moveZ: 1 }, near, DT, PLAYER, nearRamps, surface);
            if (state.y >= -0.45 || holes.some((h) => isInRect(h, state.x, state.z))) continue;
            // Debaixo do teto de um túnel é o subsolo de verdade.
            if (near.some((b) => b.maxY <= 0 && b.minY >= state.y + 1 && isInRect(b, state.x, state.z))) continue;
            fallen.push(`de ${start.x.toFixed(2)},${start.z.toFixed(2)} rumo ${(yaw * 180) / Math.PI}: ${state.x.toFixed(2)},${state.y.toFixed(2)},${state.z.toFixed(2)}`);
            break;
          }
        }
      }
    }
    assert.ok(tried > 100, `${tried} caminhadas`);
    assert.deepEqual(fallen.slice(0, 3), [], `${fallen.length} de ${tried} caminhadas atravessam o piso`);
  });
}

const HOLE = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };

test('comp. 1 e 2: o piso aceita quem está até 0,45 m abaixo dele, e não mais', () => {
  const land = (y, x) => {
    const state = { x, y, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: false };
    stepPlayerPhysics(state, { moveX: 0, moveZ: 0 }, [], DT, PLAYER, [], { arenaHalfSize: 30, groundHoles: [HOLE] });
    return state.y;
  };
  assert.equal(land(-0.44, 20), 0);
  assert.ok(land(-0.47, 20) < -0.47);
  assert.ok(land(-0.2, 0) < -0.2, 'sobre o buraco não há piso');
});

test('comp. 2: no lago do templo, andar contra a borda sem rampa não tira ninguém', () => {
  const map = MAPS.pyramid_oasis;
  const colliders = buildCollidersFromMap(map);
  const clearOfRamps = ({ x, z }) => map.ramps.every((r) => x < r.minX - 2 || x > r.maxX + 2 || z < r.minZ - 2 || z > r.maxZ + 2);
  const starts = map.waterZones.flatMap((zone) => [0.25, 0.5, 0.75].map((t) => ({
    x: zone.minX + (zone.maxX - zone.minX) * t, y: zone.floorY, z: (zone.minZ + zone.maxZ) / 2,
  }))).filter((p) => clearOfRamps(p) && isStandingRoom(colliders.filter((b) => b.maxY > p.y + 0.05), p.x, p.z, PLAYER.RADIUS));
  assert.ok(starts.length > 0);
  for (const start of starts) {
    for (const yaw of DIRECTIONS) {
      const state = { ...start, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
      for (let i = 0; i < 180 && clearOfRamps(state); i++) {
        stepPlayerPhysics(state, { moveX: 0, moveZ: 1, jump: true }, colliders, DT, PLAYER, map.ramps,
          { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles, waterZones: map.waterZones });
      }
      if (clearOfRamps(state)) assert.ok(state.y < -0.5, `saiu de ${start.x},${start.z} a ${state.y}`);
    }
  }
});

// Um fosso de 2,8 m no meio de um chão liso.
const pitMap = () => openMap('pit', 'deathmatch', {
  groundHoles: [HOLE], waterZones: [{ ...HOLE, surfaceY: -0.7, floorY: -2.8 }],
  obstacles: [{ x: 0, y: -3.1, z: 0, w: 20, h: 0.6, d: 20, mat: 'concrete' }],
});

function throwGrenade(grenadeType, x, y = 1) {
  const world = new World(new THREE.Scene(), pitMap());
  world.spawnGrenade({ id: 'g', shooterId: 'a', grenadeType, origin: { x, y, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, fuse: 3 });
  const bounces = [];
  let point = null;
  for (let i = 0; i < 240 && !point; i++) {
    world.stepGrenades(DT, (g) => bounces.push(g.y), (_, at) => { point = at; });
  }
  return { bounces, point };
}

for (const [where, x, floor] of [['sobre o buraco', 0, -2.8], ['fora do buraco', 20, 0]]) {
  test(`comp. 3: a granada ${where} quica e para no chão real`, () => {
    const { bounces, point } = throwGrenade('frag', x);
    assert.ok(Math.abs(bounces[0] - (floor + 0.14)) < 0.02, `quicou em ${bounces[0]}`);
    assert.ok(Math.abs(point.y - (floor + 0.14)) < 0.05, `parou em ${point.y}`);
  });

  test(`comp. 3: o molotov ${where} quebra no chão real`, () => {
    const { point } = throwGrenade('molotov', x);
    assert.ok(Math.abs(point.y - (floor + 0.14)) < 0.02, `quebrou em ${point.y}`);
  });
}

// Morte pela mensagem do host, com o World de verdade; devolve a altura em que o corpo assenta.
function corpseHeight(t, { x, y, local = false }) {
  t.mock.method(Math, 'random', () => 0.5);
  const map = pitMap();
  const scene = new THREE.Scene();
  const quiet = new Proxy({}, { get: () => () => {} });
  const victim = new Player({ id: 'v', name: 'v', isLocal: false });
  Object.assign(victim, { x, y, z: 0 });
  const game = Object.assign(Object.create(Game.prototype), {
    scene, mapData: map, world: new World(scene, map), players: new Map([['v', victim]]),
    localPlayer: local ? victim : null, isHost: false, inMatch: false, _chaosEffects: {}, _localDeathRagdoll: null,
    _skillCooldowns: new Map(), _lastUtilityThrowAt: new Map(), _grenadeCooldowns: {},
    ui: quiet, audio: quiet, input: quiet, _partyController: quiet, _setScoped() {}, _setArsenalOpen() {},
  });
  game._applyDeathEvent({ victimId: 'v', attackerId: null, respawnTime: 5 });
  const body = local ? game._localDeathRagdoll : victim;
  for (let i = 0; i < 300; i++) body.updateVisuals(DT, false);
  return body.meshGroup.position.y;
}

for (const [name, at, floor] of [
  ['no fundo do buraco não sobe', { x: 0, y: -2.8 }, -2.8],
  ['no ar sobre o buraco cai até o fundo', { x: 0, y: 0 }, -2.8],
  ['do próprio jogador cai até o fundo', { x: 0, y: -2.8, local: true }, -2.8],
  ['no chão firme fica no chão', { x: 20, y: 0 }, 0],
]) {
  test(`comp. 4: o corpo ${name}`, (t) => {
    const height = corpseHeight(t, at);
    assert.ok(height >= floor && height <= floor + 0.4, `corpo a ${height}`);
  });
}
