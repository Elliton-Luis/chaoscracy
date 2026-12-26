// Task 41, comp. 18: o Caçador num mapa do céu. Um arquivo por mapa, porque é lento.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS } from '../src/config.js';
import { ImmortalHunter } from '../src/hunter.js';
import { buildCollidersFromMap } from '../src/physics.js';
import { chaseWithHunter, walkNetwork } from './map_sightlines.js';

const BEFORE = JSON.parse(readFileSync(new URL('./sky_maps_before.json', import.meta.url), 'utf8'));

for (const id of [globalThis.skyMapId]) {
  test(`comp. 18: em ${id} o Caçador chega no chão e no andar alto, com o passo em 16 ms em 99% dos casos`, () => {
    const map = MAPS[id];
    const colliders = buildCollidersFromMap(map);
    const [spawn] = map.spawns;
    const { nodes, high } = walkNetwork(map);
    const floor = [...high].map((node) => nodes.get(node));
    // Os quatro pontos do andar alto mais afastados do centro, um por quarto.
    const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => floor
      .filter((p) => sx * p.x > 0 && sz * p.z > 0)
      .sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z))[0]).filter(Boolean);
    // Os lugares que ele já alcançava antes, e os do andar alto.
    const known = { spawn1: map.spawns[1], spawn2: map.spawns[2], spawn3: map.spawns[3],
      plateau: { x: 3, y: 12.4, z: -9 }, westTower: { x: -43, y: 8, z: -31 }, eastTower: { x: 43, y: 8, z: -31 } };
    const targets = [...BEFORE[id].hunterReaches.map((name) => [name, known[name]]),
      ...corners.map((p, i) => [`andar alto ${i} (${p.x.toFixed(0)},${p.y.toFixed(1)},${p.z.toFixed(0)})`, p])];
    const hunter = new ImmortalHunter(new THREE.Scene(), spawn);
    const times = [];
    const missed = targets.filter(([, target]) => {
      Object.assign(hunter, spawn, { vx: 0, vy: 0, vz: 0, wakeTime: 0, search: null, route: [], routeTarget: null, replanIn: 0 });
      const chase = chaseWithHunter(hunter, map, colliders, target, 45);
      times.push(...chase.times);
      return !chase.reached;
    }).map(([name]) => name);
    hunter.dispose();
    times.sort((a, b) => a - b);
    const slow = times[Math.floor(times.length * 0.99)];
    assert.ok(corners.length >= 2, `andar alto em ${corners.length} quartos do mapa`);
    assert.deepEqual(missed, [], 'o Caçador não chegou');
    assert.ok(slow <= 16, `99% dos passos em ${slow.toFixed(1)} ms`);
  });
}
