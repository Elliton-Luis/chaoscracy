// Task 33: a Fortaleza do Abismo como castelo, e a medida de abertura dos mapas.
import assert from 'node:assert/strict';
import test from 'node:test';
import { MAPS, PLAYER } from '../src/config.js';
import { pickCoupPlaces } from '../src/coup_places.js';
import { addFlagTower } from '../src/flag_mode.js';
import { buildCollidersFromMap, stepPlayerPhysics } from '../src/physics.js';
import { isFlagSpotFree, isInRect, isStandingRoom, measureSightlines, walkGrid } from './map_sightlines.js';

const map = MAPS.canyon_fortress;
const boxes = buildCollidersFromMap(map).slice(4);
const zones = map.waterZones ?? [];
const inWater = (x, z) => zones.some((zone) => isInRect(zone, x, z));
const solidAt = (x, y, z) => boxes.some((b) => isInRect(b, x, z) && y > b.minY && y < b.maxY);
const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
// Cada lado: (distância do meio, desvio do eixo) vira (x, z).
const SIDES = { norte: (r, o) => [o, -r], sul: (r, o) => [o, r], leste: (r, o) => [r, o], oeste: (r, o) => [-r, o] };
const chebyshev = (p) => Math.max(Math.abs(p.x), Math.abs(p.z));

let cachedWalk;
const walk = () => (cachedWalk ??= walkGrid(map));
let cachedPlaces;
const places = () => (cachedPlaces ??= walk()(map.spawns[0]).places);

const wallDepths = (at) => range(16, 29, 0.25).filter((r) => {
  const [x, z] = at(r, 10);
  return solidAt(x, 6.9, z);
});

test('medida: a arena_01 sem os murinhos dá mediana 13,2 m e 18% acima de 30 m', () => {
  const arena = MAPS.arena_01;
  const nearSite = (o) => (arena.coupSites ?? []).some((s) => o.y - o.h / 2 < 1.9 && o.y + o.h / 2 > 0.05 &&
    Math.hypot(Math.abs(o.x - s.x) + o.w / 2, Math.abs(o.z - s.z) + o.d / 2) <= 3.5);
  const { median, farShare } = measureSightlines({ ...arena, obstacles: arena.obstacles.filter((o) => !nearSite(o)) });
  assert.deepEqual([median.toFixed(1), Math.round(farShare * 100)], ['13.2', 18]);
});

test('comp. 1: o mapa mantém id, nome e tamanho e muda o summary', () => {
  assert.deepEqual([map.id, map.name, map.size], ['canyon_fortress', 'Fortaleza do Abismo', 104]);
  assert.notEqual(map.summary, '104×104 · Torres 18–24 m, casa 2 andares, pilares, túneis e parkour');
});

test('comp. 1: o fosso de cerca de 5 m, a 31 m do meio, tem 4 trechos e fundo a -2,8 m', () => {
  assert.ok(zones.length >= 4);
  assert.ok(zones.every((zone) => zone.surfaceY === -0.7 && zone.floorY === -2.8));
  const touches = (a, b) => a.minX <= b.maxX + 0.1 && b.minX <= a.maxX + 0.1 && a.minZ <= b.maxZ + 0.1 && b.minZ <= a.maxZ + 0.1;
  const groups = zones.reduce((list, zone) => {
    const near = list.filter((group) => group.some((other) => touches(zone, other)));
    return [...list.filter((group) => !near.includes(group)), [zone, ...near.flat()]];
  }, []);
  assert.equal(groups.length, 4);
  for (const [name, at] of Object.entries(SIDES)) {
    for (const offset of [-6, 6]) {
      const wet = range(22, 40, 0.1).filter((r) => inWater(...at(r, offset)));
      const width = wet.length * 0.1;
      const middle = (wet[0] + wet.at(-1)) / 2;
      assert.ok(width >= 4 && width <= 6 && Math.abs(middle - 31) <= 2, `${name} ${offset}: ${width.toFixed(1)} a ${middle}`);
    }
  }
});

test('comp. 1: as 4 pontes de 5 m são chão firme', () => {
  const holes = map.groundHoles ?? [];
  for (const [name, at] of Object.entries(SIDES)) {
    const gaps = range(26, 36, 0.5).flatMap((r) => [-2.2, 0, 2.2].map((o) => at(r, o)))
      .filter(([x, z]) => inWater(x, z) || holes.some((hole) => isInRect(hole, x, z)));
    assert.deepEqual(gaps.slice(0, 2), [], name);
  }
});

const rampsOfZones = () => (map.ramps ?? []).filter((ramp) => ramp.yLow <= -2.7 && ramp.yHigh >= -0.05 &&
  inWater((ramp.minX + ramp.maxX) / 2, (ramp.minZ + ramp.maxZ) / 2));

test('comp. 1: cada trecho do fosso tem 2 rampas de 2,2 m ou mais', () => {
  const ramps = rampsOfZones();
  assert.ok(ramps.every((r) => (r.dir.endsWith('x') ? r.maxZ - r.minZ : r.maxX - r.minX) >= 2.2 - 1e-6));
  // Os trechos ficam nos 4 cantos, entre as pontes.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const count = ramps.filter((r) => sx * (r.minX + r.maxX) > 0 && sz * (r.minZ + r.maxZ) > 0).length;
    assert.ok(count >= 2, `trecho ${sx},${sz}: ${count} rampas`);
  }
});

test('comp. 5: cada rampa do fosso tira a pessoa da água', () => {
  const ramps = rampsOfZones();
  assert.ok(ramps.length >= 8);
  const colliders = buildCollidersFromMap(map);
  const starts = { '+x': (r) => [r.minX, (r.minZ + r.maxZ) / 2, -Math.PI / 2], '-x': (r) => [r.maxX, (r.minZ + r.maxZ) / 2, Math.PI / 2],
    '+z': (r) => [(r.minX + r.maxX) / 2, r.minZ, Math.PI], '-z': (r) => [(r.minX + r.maxX) / 2, r.maxZ, 0] };
  for (const ramp of ramps) {
    const [x, z, yaw] = starts[ramp.dir](ramp);
    const state = { x, y: ramp.yLow, z, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
    let top = state.y;
    for (let i = 0; i < 600; i++) {
      stepPlayerPhysics(state, { moveX: 0, moveZ: 1 }, colliders, 1 / 60, PLAYER, map.ramps,
        { arenaHalfSize: 52, groundHoles: map.groundHoles, waterZones: zones });
      top = Math.max(top, state.y);
    }
    assert.ok(top >= -0.05, `rampa em ${x},${z}: parou a ${top.toFixed(2)}`);
  }
});

// Lugares de 2 em 2 m em que cabe uma pessoa no fundo.
const moatFloor = () => zones.flatMap((zone) => range(zone.minX + 1, zone.maxX - 1, 2).flatMap((x) =>
  range(zone.minZ + 1, zone.maxZ - 1, 2).map((z) => ({ x, y: -2.8, z }))))
  // Debaixo de uma rampa não há chão onde ficar.
  .filter(({ x, z }) => (map.ramps ?? []).every((r) => x < r.minX - 0.4 || x > r.maxX + 0.4 || z < r.minZ - 0.4 || z > r.maxZ + 0.4))
  .filter(({ x, z }) => boxes.every((b) => b.maxY <= -2.75 || b.minY >= -1 || !isInRect(
    { minX: b.minX - 0.4, maxX: b.maxX + 0.4, minZ: b.minZ - 0.4, maxZ: b.maxZ + 0.4 }, x, z)));

test('comp. 5: de qualquer ponto do fundo do fosso se chega a pé ao chão seco', () => {
  const floor = moatFloor();
  assert.ok(floor.length > 40, `${floor.length} pontos`);
  const covered = new Set();
  const key = (p) => `${Math.round(p.x)},${Math.round(p.z)}`;
  for (const start of floor) {
    if (covered.has(key(start))) continue;
    walk()(start, null, { allow: (p) => Math.abs(p.y + 2.8) < 0.05 }).places.forEach((p) => covered.add(key(p)));
    const out = walk()(start, null, { stopWhen: (p) => p.y >= -0.05 && !inWater(p.x, p.z) });
    assert.ok(out.found, `preso em ${start.x},${start.z}`);
  }
});

test('comp. 5: só andando contra a parede, sem rampa, ninguém sai', () => {
  const colliders = buildCollidersFromMap(map);
  const clearOfRamps = ({ x, z }) => (map.ramps ?? []).every((r) =>
    x < r.minX - 3 || x > r.maxX + 3 || z < r.minZ - 3 || z > r.maxZ + 3);
  const starts = moatFloor().filter(clearOfRamps);
  assert.ok(starts.length > 0);
  for (const start of starts.filter((_, i) => i % 5 === 0)) {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const state = { ...start, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
      for (let i = 0; i < 90 && clearOfRamps(state); i++) {
        stepPlayerPhysics(state, { moveX: 0, moveZ: 1, jump: true, sprint: true }, colliders, 1 / 60, PLAYER, map.ramps,
          { arenaHalfSize: 52, groundHoles: map.groundHoles, waterZones: zones });
      }
      if (clearOfRamps(state)) assert.ok(state.y < -1.2, `saiu de ${start.x},${start.z} a ${state.y}`);
    }
  }
});

test('comp. 1: a muralha tem 7 m nos 4 lados e portões de 4,5 m nas pontes', () => {
  for (const [name, at] of Object.entries(SIDES)) {
    const depths = wallDepths(at);
    assert.ok(depths.length > 0, `${name}: sem muralha de 7 m`);
    for (const r of depths) {
      const free = (o) => {
        const [x, z] = at(r, o);
        return [0.1, 0.9, 1.7].every((y) => !solidAt(x, y, z));
      };
      const reach = (sign) => range(0, 8, 0.05).find((o) => !free(sign * o)) ?? 8;
      assert.ok(reach(1) + reach(-1) >= 4.5, `${name} a ${r} m: vão de ${(reach(1) + reach(-1)).toFixed(2)}`);
    }
  }
});

const quadrants = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

test('comp. 1 e 6: os 4 cantos têm torre de 13 m, e a pessoa sobe a pé até o topo', () => {
  for (const [sx, sz] of quadrants) {
    const inCorner = (x, z) => sx * x > 15 && sz * z > 15 && Math.max(Math.abs(x), Math.abs(z)) < 29;
    assert.ok(boxes.some((b) => b.maxY >= 13 && inCorner((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2)), `${sx},${sz}: torre`);
    assert.ok(places().some((p) => p.y >= 10 && inCorner(p.x, p.z)), `${sx},${sz}: topo sem acesso`);
  }
});

test('comp. 6: a pessoa sobe a pé ao caminho de ronda nos 4 lados', () => {
  for (const [name, at] of Object.entries(SIDES)) {
    const [ax, az] = at(1, 0);
    assert.ok(places().some((p) => {
      const depth = p.x * ax + p.z * az;
      const offset = Math.abs(p.x * az - p.z * ax);
      return p.y >= 5 && depth > 18 && depth < 29 && offset < 14;
    }), name);
  }
});

const keepParts = () => boxes.filter((b) => b.maxY >= 14 && [b.minX, b.maxX, b.minZ, b.maxZ].every((v) => Math.abs(v) <= 16));

test('comp. 1 e 6: a torre principal tem 18 m, 3 andares e terraço com acesso', () => {
  assert.ok(boxes.some((b) => b.maxY >= 18 && chebyshev({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 }) < 12));
  const inKeep = places().filter((p) => chebyshev(p) < 12);
  assert.ok(inKeep.some((p) => p.y >= 14), 'terraço sem acesso');
  const cells = new Map();
  for (const p of inKeep) cells.set(Math.round(p.y * 10), (cells.get(Math.round(p.y * 10)) ?? 0) + 1);
  // Andar: 6 m² ou mais na mesma altura (uma rampa tem poucas células por altura).
  const floors = [...cells].filter(([, count]) => count >= 40).map(([y]) => y).sort((a, b) => a - b)
    .filter((y, i, list) => i === 0 || y - list[i - 1] >= 20);
  assert.ok(floors.length >= 3, `andares em ${floors.map((y) => y / 10)}`);
});

test('comp. 1: a torre principal tem entrada em 2 lados', () => {
  const parts = keepParts();
  assert.ok(parts.length > 0, 'sem torre principal');
  const edge = (key, pick) => pick(...parts.map((b) => b[key]));
  const [minX, maxX, minZ, maxZ] = [edge('minX', Math.min), edge('maxX', Math.max), edge('minZ', Math.min), edge('maxZ', Math.max)];
  const sides = [range(minX + 1, maxX - 1, 0.1).map((x) => [x, minZ + 0.25]), range(minX + 1, maxX - 1, 0.1).map((x) => [x, maxZ - 0.25]),
    range(minZ + 1, maxZ - 1, 0.1).map((z) => [minX + 0.25, z]), range(minZ + 1, maxZ - 1, 0.1).map((z) => [maxX - 0.25, z])];
  const reach = walk()(map.spawns[0]);
  const open = sides.filter((line) => line.some(([x, z]) => isStandingRoom(boxes, x, z, PLAYER.RADIUS) && reach({ x, z })));
  assert.ok(open.length >= 2, `${open.length} lados com porta`);
});

test('comp. 1: muros de 3 m dividem o pátio em 4 partes', () => {
  const wallAt = (x, z) => boxes.some((b) => b.minY <= 0.5 && b.maxY >= 3 && isInRect(b, x, z));
  for (let quadrant = 0; quadrant < 4; quadrant++) {
    const blocked = [16, 18, 20, 22].filter((r) => range(45, 135, 0.25).some((deg) => {
      const angle = ((deg + quadrant * 90) * Math.PI) / 180;
      return wallAt(Math.cos(angle) * r, Math.sin(angle) * r);
    }));
    assert.ok(blocked.length >= 2, `entre as partes ${quadrant} e ${(quadrant + 1) % 4}`);
  }
});

test('comp. 2: no máximo 18% das linhas passam de 30 m e a mediana é de até 14 m', () => {
  const { median, farShare } = measureSightlines(map);
  assert.ok(farShare <= 0.18 && median <= 14, `mediana ${median.toFixed(1)}, ${(farShare * 100).toFixed(1)}%`);
});

test('comp. 3: os 4 nascimentos ficam fora do fosso e se ligam a pé entre si e ao pátio', () => {
  assert.equal(map.spawns.length, 4);
  assert.ok(map.spawns.every((s) => !inWater(s.x, s.z) && chebyshev(s) > 33.5));
  const reach = walk()(map.spawns[0]);
  map.spawns.slice(1).forEach((spawn, i) => {
    assert.ok(reach(spawn) && walk()(spawn, map.spawns[0])(map.spawns[0]), `nascimento ${i + 1}`);
  });
  assert.ok(places().some((p) => Math.abs(p.y) < 0.05 && chebyshev(p) < 24), 'pátio sem acesso');
});

test('comp. 4: as Seções ficam no pátio, ao norte e ao sul da torre, a 30 m e equilibradas', () => {
  const sites = map.coupSites ?? [];
  assert.equal(sites.length, 2);
  const [north, south] = [...sites].sort((a, b) => a.z - b.z);
  assert.ok(north.z < 0 && south.z > 0 && sites.every((s) => chebyshev(s) < 28 && !inWater(s.x, s.z)));
  assert.ok(Math.hypot(north.x - south.x, north.z - south.z) >= 30);
  const { attack, defense } = pickCoupPlaces(map.spawns, []);
  for (const s of sites) {
    const gap = Math.abs(Math.hypot(s.x - attack.x, s.z - attack.z) - Math.hypot(s.x - defense.x, s.z - defense.z));
    assert.ok(gap <= 6, `diferença ${gap.toFixed(1)}`);
    assert.ok(walk()(map.spawns[0])(s), 'Seção sem acesso');
  }
});

test('Nunca: a bandeira da CTF tem um lugar livre', () => {
  assert.ok(isFlagSpotFree(map, addFlagTower(map).flagTower));
});
