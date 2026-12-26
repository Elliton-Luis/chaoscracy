// Task 47: porta leste do galpão oeste da Fundição. Jogador e Caçador com a física real.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS } from '../src/config.js';
import { ImmortalHunter } from '../src/hunter.js';
import { buildCollidersFromMap } from '../src/physics.js';
import { bodyAt, chaseWithHunter, overlap, toBox, walkTo } from './map_sightlines.js';

// Medidas do contrato: parede em x = -44,75, porta em z de -51,6 a -48,4, rampa de x -42,9 a -40,3.
const WALL_X = -45;
const DOOR = { minZ: -51.6, maxZ: -48.4 };
const CORRIDOR_X = -43.8;
const RAMP = { minX: -42.9, maxX: -40.3, minZ: -52, maxZ: -36 };
const INSIDE = { x: -47, z: -50 };
const YARD = [['norte', { x: CORRIDOR_X, z: -54 }], ['sul', { x: CORRIDOR_X, z: -42 }]];

const show = (p) => `x=${p.x.toFixed(2)} y=${p.y.toFixed(2)} z=${p.z.toFixed(2)}`;
const near = (body, to) => Math.hypot(body.x - to.x, body.z - to.z) < 0.7;

function walkRoute(body, points) {
  const trail = points.flatMap((to) => walkTo('sky_foundry', body, to));
  const off = trail.find((p) => Math.abs(p.y) > 0.05);
  assert.ok(!off, `saiu do chão em ${off && show(off)}`);
  assert.ok(near(body, points.at(-1)), `parou em ${show(body)}`);
}

for (const [side, yard] of YARD) {
  const door = { x: CORRIDOR_X, z: -50 };

  test(`T-47 comp. 1: o jogador sai pela porta leste e chega ao pátio ao ${side} sem pular`, () => {
    walkRoute(bodyAt(INSIDE.x, 0, INSIDE.z), [door, yard]);
  });

  test(`T-47 comp. 1: o jogador volta do pátio ao ${side} para dentro pela porta leste`, () => {
    walkRoute(bodyAt(yard.x, 0, yard.z), [door, INSIDE]);
  });
}

test('T-47 comp. 3: quem sobe reto pela rampa chega ao piso de 8 m sem pular', () => {
  const x = (RAMP.minX + RAMP.maxX) / 2;
  const body = bodyAt(x, 0, RAMP.minZ - 1);

  walkTo('sky_foundry', body, { x, z: -33 });

  assert.ok(near(body, { x, z: -33 }) && Math.abs(body.y - 8) < 0.05 && body.grounded, `parou em ${show(body)}`);
});

test('T-47 comp. 3: o guarda-corpo fecha a borda do piso no lugar antigo da rampa e dos dois lados dela', () => {
  for (const x of [-47, -44, -43.6, -39.6]) {
    const body = bodyAt(x, 8, -34);

    walkTo('sky_foundry', body, { x, z: -39 });

    assert.ok(body.z > -36 && Math.abs(body.y - 8) < 0.05, `em x=${x} passou a borda: ${show(body)}`);
  }
});

function makeHunter(mapId, from) {
  const map = MAPS[mapId];
  const hunter = new ImmortalHunter(new THREE.Scene(), from);
  return { map, hunter, colliders: buildCollidersFromMap(map) };
}

const PASSES = [
  ['de dentro para o pátio norte', INSIDE, YARD[0][1]], ['de dentro para o pátio sul', INSIDE, YARD[1][1]],
  ['do pátio norte para dentro', YARD[0][1], INSIDE], ['do pátio sul para dentro', YARD[1][1], INSIDE],
];

for (const [name, from, to] of PASSES) {
  test(`T-47 comp. 4: o Caçador passa pela porta leste, ${name}`, () => {
    const { map, hunter, colliders } = makeHunter('sky_foundry', { ...from, y: 0 });
    const players = new Map([['target', { ...to, y: 0, alive: true }]]);
    const crossings = [];
    let caught = null;

    for (let step = 0; step < 15 * 60 && !caught; step++) {
      const beforeX = hunter.x;
      caught = hunter.step(1 / 60, players, map.size / 2, colliders, map.ramps, map);
      if ((beforeX - WALL_X) * (hunter.x - WALL_X) < 0) crossings.push({ x: hunter.x, y: hunter.y, z: hunter.z });
    }
    hunter.dispose();

    assert.ok(caught, `não chegou: parou em ${show(hunter)}`);
    assert.ok(crossings.some((p) => p.z > DOOR.minZ && p.z < DOOR.maxZ && p.y < 0.42),
      `não passou pela porta leste: ${crossings.map(show).join(' | ') || 'não cruzou a parede'}`);
  });
}

// Porto: porta sul do galpão em z = 47. O mapa acaba em z = 51.
const DOCK_STARTS = [['de dentro', { x: -3, y: 0, z: 43 }], ['do mezanino', { x: 3, y: 3.2, z: 44 }]];
const DOCK_TARGETS = [{ x: 0, y: 0, z: 48.5 }, { x: 0, y: 0, z: 50.5 }, { x: -5, y: 0, z: 50.5 }, { x: 5, y: 0, z: 49 }];

for (const [name, from] of DOCK_STARTS) {
  test(`T-47 comp. 5: no porto, o Caçador ${name} alcança os alvos fora da porta sul`, () => {
    const missed = DOCK_TARGETS.filter((target) => {
      const { map, hunter, colliders } = makeHunter('cargo_dock', from);
      const chase = chaseWithHunter(hunter, map, colliders, target, 30);
      hunter.dispose();
      return !chase.reached;
    });

    assert.deepEqual(missed, []);
  });
}

test('T-47 Nunca: a rampa está no lugar novo e não sobrepõe peça nem rampa', () => {
  const { ramps, obstacles } = MAPS.sky_foundry;
  const flat = (a, b) => overlap(a, b, 'X') > 0.005 && overlap(a, b, 'Z') > 0.005;

  const found = ramps.filter((r) => ['minX', 'maxX', 'minZ', 'maxZ'].every((key) => Math.abs(r[key] - RAMP[key]) < 0.01));

  assert.equal(found.length, 1, 'rampa fora do lugar do contrato');
  const [ramp] = found;
  assert.deepEqual([ramp.yLow, ramp.yHigh, ramp.dir], [0, 8, '+z']);
  assert.deepEqual(ramps.filter((other) => other !== ramp && flat(ramp, other)), []);
  const clash = obstacles.map(toBox).filter((box) => flat(ramp, box) && box.minY < ramp.yHigh && box.maxY > 0.05);
  assert.deepEqual(clash.map((box) => box.key), []);
});

// Retratos tirados do HEAD (2746ebd), sem a rampa movida e sem o guarda-corpo norte do piso oeste.
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
const isDeckRail = (o) => o.x < 0 && Math.abs(o.z + 35.925) < 0.01 && Math.abs(o.d - 0.15) < 0.01 &&
  Math.abs(o.y - 8.525) < 0.01;

test('T-47 Nunca: nenhuma outra rampa e nenhum outro obstáculo de sky_foundry muda', () => {
  const { ramps, obstacles } = MAPS.sky_foundry;

  const others = ramps.filter((r) => !(r.minZ === -52 && r.maxZ === -36 && r.maxX < -30));
  const rest = obstacles.filter((o) => !isDeckRail(o));

  assert.deepEqual([ramps.length, hash(others), rest.length, hash(rest)],
    [46, '7026acf59360af54', 993, 'd371be116c882fc4']);
});
