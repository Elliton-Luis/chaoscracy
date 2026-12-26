// Task 45, comp. 16: o Caçador na Cidade sobre o Labirinto. Arquivo separado, porque é lento.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS, PLAYER } from '../src/config.js';
import { ImmortalHunter } from '../src/hunter.js';
import { buildCollidersFromMap } from '../src/physics.js';
import { chaseWithHunter, walkNetwork } from './map_sightlines.js';

test('comp. 16: o Caçador chega ao jogador parado nos dois andares, com o passo em 16 ms em 99% dos casos', () => {
  const map = MAPS.maze_city;
  assert.ok(map, 'MAPS.maze_city não existe');
  const colliders = buildCollidersFromMap(map);
  const places = [...walkNetwork(map).nodes.values()];
  // Em cada andar, o ponto mais afastado do centro em cada quarto, e as duas Seções.
  const corners = [0, 7].flatMap((y) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => places
    .filter((p) => Math.abs(p.y - y) < 0.05 && sx * p.x > 0 && sz * p.z > 0)
    .sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z))[0]).filter(Boolean));
  const targets = [...corners, ...map.coupSites];
  const [spawn] = map.spawns;
  const hunter = new ImmortalHunter(new THREE.Scene(), spawn);
  const times = [];
  const missed = targets.filter((target) => {
    Object.assign(hunter, spawn, { vx: 0, vy: 0, vz: 0, wakeTime: 0, search: null, route: [], routeTarget: null, replanIn: 0 });
    const chase = chaseWithHunter(hunter, map, colliders, target, 90);
    times.push(...chase.times);
    return !chase.reached;
  }).map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)},${p.z.toFixed(0)}`);
  hunter.dispose();
  times.sort((a, b) => a - b);
  const slow = times[Math.floor(times.length * 0.99)];
  assert.equal(corners.length, 8, 'falta um quarto em um dos andares');
  assert.deepEqual(missed, [], 'o Caçador não chegou');
  assert.ok(slow <= 16, `99% dos passos em ${slow.toFixed(1)} ms`);
});

test('o Caçador chega ao alvo encostado nos dois muros de um canto côncavo', () => {
  const wall = (x, z, w, d) => ({ x, y: 2, z, w, h: 4, d, mat: 'brick' });
  // Canto em L em (5, 5) e um anteparo no meio, para o Caçador ter de traçar rota.
  const map = { id: 'fake', size: 30, wallHeight: 7, wallThickness: 1, ramps: [],
    obstacles: [wall(5.5, 1, 1, 10), wall(0.5, 5.5, 9, 1), wall(-1, -1, 6, 1)] };
  const colliders = buildCollidersFromMap(map);
  const target = { x: 5 - PLAYER.RADIUS, y: 0, z: 5 - PLAYER.RADIUS };
  const hunter = new ImmortalHunter(new THREE.Scene(), { x: -8, y: 0, z: -8 });
  const chase = chaseWithHunter(hunter, map, colliders, target, 30);
  hunter.dispose();
  assert.ok(chase.reached, `parou em ${hunter.x.toFixed(2)},${hunter.z.toFixed(2)}`);
});
