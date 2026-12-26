// Task 45, comp. 21 a 24: as regras do jogo num mapa de dois andares, com a World real.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS, PLAYER } from '../src/config.js';
import { buildCollidersFromMap, stepPlayerPhysics } from '../src/physics.js';
import { World } from '../src/world.js';
import { findZoneSpots, ZONE_FIRST_MS, ZONE_RADIUS, ZoneRound } from '../src/zone_round.js';
import { distanceToBox, walkNetwork } from './map_sightlines.js';

const UPPER = 7;
const map = MAPS.maze_city;
const solids = buildCollidersFromMap(map).slice(4);
const world = new World(new THREE.Scene(), map);
let cached;
const network = () => (cached ??= walkNetwork(map));
const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const floorOf = (p) => ((p.y ?? 0) > UPPER / 2 ? UPPER : 0);
const supported = (x, z) => solids.some((b) => b.minY < UPPER - 0.05 && b.maxY >= UPPER - 0.05 &&
  b.maxY <= UPPER + 0.05 && distanceToBox(b, x, z) === 0);
const discSupported = (p, radius) => supported(p.x, p.z) && [radius / 2, radius].every((r) =>
  Array.from({ length: 24 }, (_, k) => k * (Math.PI / 12)).every((a) => supported(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r)));
const isBodyFree = (p) => solids.every((b) => b.maxY <= floorOf(p) + 0.05 || b.minY >= floorOf(p) + PLAYER.HEIGHT ||
  distanceToBox(b, p.x, p.z) >= PLAYER.RADIUS);
// Ligado a pé: um dos lugares da rede em volta do ponto, na grade de 0,4 m.
const isConnected = (p) => [-0.2, 0.2].some((dx) => [-0.2, 0.2].some((dz) =>
  network().nodes.has(network().idOf(p.x + dx, floorOf(p), p.z + dz))));
const draw = (count, rivals = [], seed = 5) => {
  const random = seeded(seed);
  return Array.from({ length: count }, () => world.getRandomSpawnPoint(rivals, null, random));
};

test('decisão: o mapa declara o andar de cima a 7 m', () => {
  assert.equal(map.upperFloor, UPPER);
});

// ---- comp. 21 ----

let thousand;
const spawns = () => (thousand ??= draw(1000));

test('comp. 21: em 1000 sorteios cada andar recebe de 40% a 60%', () => {
  assert.deepEqual(spawns().filter((p) => p.y !== 0 && p.y !== UPPER).slice(0, 3), []);
  const above = spawns().filter((p) => p.y === UPPER).length;
  assert.ok(above >= 400 && above <= 600, `${above} de 1000 na cidade`);
});

test('comp. 21: na cidade o corpo inteiro fica sobre a laje, longe da borda', () => {
  const above = spawns().filter((p) => p.y === UPPER);
  assert.ok(above.length > 0, 'nenhum nascimento na cidade');
  const hanging = above.filter((p) => !discSupported(p, PLAYER.RADIUS + 0.2));
  assert.deepEqual(hanging.slice(0, 3).map((p) => [p.x, p.z]), [], `${hanging.length} sobre borda`);
});

test('comp. 21: todo nascimento é livre e ligado a pé ao resto, fora de casa fechada', () => {
  const bad = spawns().filter((p) => !isBodyFree(p) || !isConnected(p));
  assert.deepEqual(bad.slice(0, 3).map((p) => [p.x, p.y, p.z]), [], `${bad.length} presos`);
});

test('comp. 21: um rival no outro andar pesa menos que um no mesmo andar', () => {
  // Rivais embaixo na metade oeste e em cima na metade leste: quem nasce fica do lado em que a altura separa.
  const rivals = [];
  for (let x = -45; x <= 45; x += 10) {
    for (let z = -45; z <= 45; z += 10) rivals.push({ id: `${x},${z}`, alive: true, x, y: x < 0 ? 0 : UPPER, z });
  }
  const points = draw(400, rivals);
  for (const [floor, side] of [[UPPER, -1], [0, 1]]) {
    const here = points.filter((p) => floorOf(p) === floor);
    const apart = here.filter((p) => p.x * side > 0).length;
    assert.ok(here.length > 0 && apart >= here.length * 0.75, `a ${floor} m: ${apart} de ${here.length} no lado certo`);
  }
});

// ---- comp. 22 ----

const spots = () => findZoneSpots(map);

test('comp. 22: há 10 zonas ou mais em cada andar, ligadas a pé', () => {
  const all = spots();
  const [below, above] = [0, UPPER].map((y) => all.filter((s) => s.y === y).length);
  assert.ok(below >= 10 && above >= 10 && below + above === all.length, `embaixo ${below}, cidade ${above} de ${all.length}`);
  assert.deepEqual(all.filter((s) => !isConnected(s)).slice(0, 3), []);
});

test('comp. 22: na cidade o círculo inteiro fica sobre a laje e a céu aberto', () => {
  const above = spots().filter((s) => s.y === UPPER);
  assert.ok(above.length > 0, 'sem zona na cidade');
  assert.deepEqual(above.filter((s) => !discSupported(s, ZONE_RADIUS - 0.05)).slice(0, 3), [], 'borda ou buraco');
  const covered = above.filter((s) => solids.some((b) => b.maxY > UPPER + 0.42 && distanceToBox(b, s.x, s.z) < ZONE_RADIUS - 0.05));
  assert.deepEqual(covered.slice(0, 3), [], `${covered.length} com bloco ou telhado`);
});

test('comp. 22: quem está no outro andar não conta na zona', () => {
  for (const y of [0, UPPER]) {
    const spot = spots().find((s) => s.y === y);
    assert.ok(spot, `sem zona a ${y} m`);
    const holderWith = (height) => {
      const round = new ZoneRound([spot], () => 0);
      const players = new Map([['a', { id: 'a', alive: true, x: spot.x, y: height, z: spot.z }]]);
      round.step(players, 0);
      round.step(players, ZONE_FIRST_MS);
      return round.holderId;
    };
    assert.deepEqual([holderWith(y), holderWith(UPPER - y)], ['a', null], `zona a ${y} m`);
  }
});

test('comp. 22: o marcador aparece na altura da zona', () => {
  const spot = spots().find((s) => s.y === UPPER);
  assert.ok(spot, 'sem zona na cidade');
  world.updateZoneMarker({ zone: spot, next: null, holderId: null, contested: false }, 'a', null, 0);
  const { ring, column, diamond } = world.zoneMarker;
  assert.deepEqual([ring, column, diamond].map((m) => [m.visible, m.position.y]), Array(3).fill([true, UPPER]));
  world.updateZoneMarker(null);
});

// ---- comp. 23 ----

test('comp. 23: o furacão nasce na laje, em lugar livre, e só puxa quem não está sob ela', () => {
  world.setHurricane(true);
  const { x, y, z } = world.hurricane;
  assert.ok(Math.abs(y - UPPER) <= 0.1, `nasceu a ${y} m`);
  assert.ok(discSupported({ x, z }, 0.8), `fora da laje em ${x},${z}`);
  assert.ok(solids.every((b) => b.maxY <= UPPER + 0.25 || b.minY >= UPPER + 3 || distanceToBox(b, x, z) >= 0.8),
    `dentro de um bloco em ${x},${z}`);
  const pull = (body) => {
    const moved = { ...body, vx: 0, vy: 0, vz: 0, grounded: true };
    world.applyPlayerWind(moved, 0.1);
    return Math.hypot(moved.vx, moved.vy, moved.vz);
  };
  assert.ok(pull({ x: x + 3, y: UPPER, z }) > 0.5, 'não puxa quem está na cidade');
  // Lugares do labirinto com a laje por cima, dentro do raio do vento.
  const under = [...network().nodes.values()].filter((p) => Math.abs(p.y) < 0.05 && supported(p.x, p.z) &&
    Math.hypot(p.x - x, p.z - z) < world.hurricane.radius * 0.8);
  assert.ok(under.length > 0, 'sem labirinto coberto perto do furacão');
  const pulled = under.filter((_, i) => i % 50 === 0).filter((p) => pull(p) > 0);
  assert.deepEqual(pulled.slice(0, 3), [], `${pulled.length} puxados sob a laje`);
  world.setHurricane(false);
});

// ---- comp. 24 ----

// Altura de um salto parado num chão liso, pela física real.
function measureJump() {
  const state = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true };
  let top = 0;
  for (let i = 0; i < 120; i++) {
    stepPlayerPhysics(state, { moveX: 0, moveZ: 0, jump: i === 0 }, [], 1 / 60, PLAYER, []);
    top = Math.max(top, state.y);
  }
  return top;
}

test('comp. 24: o muro externo tem 16 m e nenhum apoio deixa subir nele', () => {
  assert.equal(map.wallHeight, 16);
  const jump = measureJump();
  assert.ok(jump > 0.5, `salto de ${jump} m`);
  // Fecho dos tampos ao alcance de um pulo, a partir dos pisos em que se anda (folga de 6 m na horizontal).
  const walked = [...network().nodes.values()];
  const reached = solids.filter((b) => walked.some((p) => Math.abs(p.y - b.maxY) < 0.05 && distanceToBox(b, p.x, p.z) === 0));
  const gap = (a, b) => Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minZ - b.maxZ, b.minZ - a.maxZ));
  const waiting = new Set(solids.filter((b) => !reached.includes(b)));
  for (const from of reached) {
    for (const box of waiting) {
      if (box.maxY <= from.maxY + jump && gap(from, box) <= 6) {
        waiting.delete(box);
        reached.push(box);
      }
    }
  }
  const edge = map.size / 2 - 6;
  const high = reached.filter((b) => b.maxY + jump >= map.wallHeight &&
    (b.maxX > edge || b.minX < -edge || b.maxZ > edge || b.minZ < -edge));
  assert.deepEqual(high.slice(0, 3).map((b) => [b.minX, b.maxY, b.minZ]), [], `${high.length} apoios junto ao muro`);
});

test('comp. 24: andando e pulando contra o muro, ninguém chega ao topo', () => {
  const colliders = buildCollidersFromMap(map);
  const half = map.size / 2;
  const yaws = { '1,0': -Math.PI / 2, '-1,0': Math.PI / 2, '0,1': Math.PI, '0,-1': 0 };
  for (const [side, yaw] of Object.entries(yaws)) {
    const [dx, dz] = side.split(',').map(Number);
    for (let along = -45; along <= 45; along += 7.5) {
      const start = { x: dx ? dx * (half - 3) : along, z: dz ? dz * (half - 3) : along, y: UPPER };
      if (!isBodyFree(start)) continue;
      const state = { ...start, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
      let top = 0;
      for (let i = 0; i < 180; i++) {
        stepPlayerPhysics(state, { moveX: 0, moveZ: 1, jump: i % 3 === 0, sprint: true }, colliders, 1 / 60, PLAYER, map.ramps);
        top = Math.max(top, state.y);
      }
      assert.ok(top < map.wallHeight - 1, `de ${start.x},${start.z} chegou a ${top}`);
    }
  }
});

// ---- Nunca ----

// Gravado com o código do HEAD (2c2063e): 40 sorteios com semente 11, metade com rivais, zonas e furacão.
// Os spawns de pyramid_oasis são de depois da task 46: um sorteio cai num pilar novo.
// Os de sky_foundry são de depois da task 47: um sorteio aceita o ponto que a rampa movida liberou.
const BEFORE = {
  arena_01: { spawns: 'dd6cb79920854d5b', zones: 'b486eca29785e80f', hurricane: '9341d9fc310b7a1a' },
  pyramid_ruins: { spawns: '5bbc2de8a423c2e4', zones: '7729ace4ba980e15', hurricane: 'e675d799d88a7bf9' },
  pyramid_oasis: { spawns: '0611b0d696cc0e57', zones: 'd5090841baeeff81', hurricane: '7fbee74a9ab1691a' },
  canyon_fortress: { spawns: '07769f8c600df896', zones: 'ccbfc6e56c0a1083', hurricane: '600a875a3afdb3d8' },
  forest_camp: { spawns: '547f5a2b62e7b34a', zones: '4d555c6f8bc337a4', hurricane: '965f57814643d858' },
  desert_town: { spawns: '6ce9023d40887a4e', zones: '834463f0e5bd283c', hurricane: 'e2a9eb981d5c78ae' },
  cargo_dock: { spawns: '58a908e893238adc', zones: 'ee9c0fdc7ede5676', hurricane: '0f397b3e4f3c027b' },
  snow_fort: { spawns: '84dbcfe72caf0403', zones: '10dc7782b040d328', hurricane: 'c525a5fa588f0dfb' },
  ice_rink: { spawns: 'ac8e5c100ca1c2f0', zones: 'd6a5492e76dfd06b', hurricane: '82ff1b664798b67c' },
  sky_foundry: { spawns: 'ec2a889b74f4e072', zones: '3df6065cf2d50c8c', hurricane: 'b452708c7249f664' },
  sky_citadel: { spawns: 'bca39210c1cb8083', zones: 'cd5f35288c02cb60', hurricane: 'b452708c7249f664' },
};
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

test('Nunca: nos outros 11 mapas a mesma semente dá os mesmos nascimentos, zonas e furacão', () => {
  const now = Object.fromEntries(Object.keys(BEFORE).map((id) => {
    const other = MAPS[id];
    const built = new World(new THREE.Scene(), other);
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const rivals = [[0.3, 0.3, 0], [-0.3, 0.2, 7], [0.1, -0.35, 3]].map(([x, z, y], i) =>
      ({ id: `r${i}`, alive: true, x: x * other.size, y, z: z * other.size }));
    const points = Array.from({ length: 40 }, (_, i) => built.getRandomSpawnPoint(i % 2 ? rivals : [], null, random));
    built.setHurricane(true);
    const { x, y, z, radius, travel } = built.hurricane;
    return [id, { spawns: hash([points, seed]), zones: hash(findZoneSpots(other)), hurricane: hash([x, y, z, radius, travel]) }];
  }));
  assert.deepEqual(now, BEFORE);
});
