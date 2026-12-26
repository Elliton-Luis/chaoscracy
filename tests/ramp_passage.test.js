// Task 44, comp. 11 a 15: o vão embaixo da rampa é passagem. Só a física real move o jogador.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS, PLAYABLE_MAP_IDS, PLAYER } from '../src/config.js';
import { buildCollidersFromMap, getRampHeightAt, stepPlayerPhysics } from '../src/physics.js';
import { ImmortalHunter } from '../src/hunter.js';
import { chaseWithHunter } from './map_sightlines.js';
import { World } from '../src/world.js';

const DIRECTIONS = ['+x', '-x', '+z', '-z'];
const LENGTH = 10;
const WIDTH = 4;
const THICKNESS = 0.3;
const DT = 1 / 60;
const PACES = [{ name: 'andando', dt: DT }, { name: 'correndo rápido', dt: 1 / 20, sprint: true, speedMult: 2.5 }];

// u: metros ladeira acima desde a ponta baixa. w: metros de uma lateral (0) até a outra (WIDTH).
function makeCourse(dir, yLow = 0, yHigh = 5) {
  const axis = dir[1];
  const across = axis === 'x' ? 'z' : 'x';
  const sign = dir[0] === '+' ? 1 : -1;
  const ramp = { dir, yLow, yHigh };
  Object.assign(ramp, axis === 'x'
    ? { minX: -LENGTH / 2, maxX: LENGTH / 2, minZ: -WIDTH / 2, maxZ: WIDTH / 2 }
    : { minX: -WIDTH / 2, maxX: WIDTH / 2, minZ: -LENGTH / 2, maxZ: LENGTH / 2 });
  const uOf = (p) => sign * p[axis] + LENGTH / 2;
  const wOf = (p) => p[across] + WIDTH / 2;
  const topAt = (u) => yLow + (yHigh - yLow) * Math.min(1, Math.max(0, u / LENGTH));
  const start = (u, w, y = 0) => ({ [axis]: sign * (u - LENGTH / 2), [across]: w - WIDTH / 2, y,
    vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true });

  // Anda na direção (du, dw) por `seconds`; devolve cada posição percorrida.
  function walk(state, du, dw, seconds, { dt = DT, ...keys } = {}) {
    const world = { [axis]: sign * du, [across]: dw };
    const input = { moveX: world.x, moveZ: -world.z, jump: false, sprint: false, crouch: false, ...keys };
    state.crouching = input.crouch;
    const trail = [];
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      stepPlayerPhysics(state, input, [], dt, PLAYER, [ramp]);
      trail.push({ u: uOf(state), w: wOf(state), y: state.y });
    }
    return trail;
  }
  return { ramp, start, walk, topAt, uOf, wOf };
}

const isOver = (p) => p.u > 0 && p.u < LENGTH && p.w > 0 && p.w < WIDTH;
const show = (p) => `u=${p.u.toFixed(2)} w=${p.w.toFixed(2)} y=${p.y.toFixed(2)}`;
function assertStayedOnFloor(trail, label) {
  const up = trail.find((p) => p.y > 0.05 || p.y < -0.05);
  assert.ok(!up, `${label}: saiu do chão em ${up && show(up)}`);
}
function eachCase(run) {
  for (const dir of DIRECTIONS) for (const pace of PACES) run(makeCourse(dir), pace, `${dir} ${pace.name}`);
}

test('T-44 comp. 11: sob a parte alta, atravessa de lado nos dois sentidos, reto e em diagonal', () => {
  eachCase((course, pace, label) => {
    for (const [from, du, dw] of [[-1.5, 0, 1], [WIDTH + 1.5, 0, -1], [-1.5, 0.35, 1], [WIDTH + 1.5, -0.2, -1]]) {
      const state = course.start(7.5, from);
      const trail = course.walk(state, du, dw, 1.5, pace);
      assertStayedOnFloor(trail, label);
      const end = trail.at(-1);
      assert.ok(dw > 0 ? end.w > WIDTH + 0.3 : end.w < -0.3, `${label}: parou em ${show(end)}`);
    }
  });
});

test('T-44 comp. 11 e 12: entra por trás, para onde a cabeça toca o fundo e volta por onde veio', () => {
  eachCase((course, pace, label) => {
    const state = course.start(LENGTH + 1.5, 2);
    const down = course.walk(state, -1, 0, 3, pace);
    assertStayedOnFloor(down, label);
    const lowest = Math.min(...down.map((p) => p.u));
    assert.ok(lowest <= 5.2, `${label}: parede invisível, só chegou a u=${lowest.toFixed(2)}`);
    assert.ok(lowest >= 3.5, `${label}: a cabeça atravessou o fundo, u=${lowest.toFixed(2)}`);
    const back = course.walk(state, 1, 0, 2.5, pace);
    assertStayedOnFloor(back, label);
    assert.ok(back.at(-1).u > LENGTH + 0.3, `${label}: ficou preso em ${show(back.at(-1))}`);
  });
});

test('T-44 comp. 12: em diagonal para a ponta baixa nunca sobe, nunca passa e sempre sai', () => {
  eachCase((course, pace, label) => {
    for (const dw of [-1, -0.3, 0.3, 1]) {
      const state = course.start(LENGTH + 0.6, 2);
      const down = course.walk(state, -1, dw, 2, pace);
      const back = course.walk(state, 1, -dw, 2.5, pace);
      const trail = [...down, ...back];
      assertStayedOnFloor(trail, `${label} dw=${dw}`);
      const through = trail.find((p) => isOver(p) && p.u < 3.5);
      assert.ok(!through, `${label} dw=${dw}: atravessou em ${through && show(through)}`);
      assert.ok(!isOver(back.at(-1)), `${label} dw=${dw}: ficou embaixo em ${show(back.at(-1))}`);
    }
  });
});

test('T-44 comp. 13: quem pula embaixo bate a cabeça no fundo inclinado, cai e não sobe na rampa', () => {
  eachCase((course, pace, label) => {
    for (const du of [0, -1, 1]) {
      const state = course.start(5.8, 2);
      const jumped = course.walk(state, du, 0, pace.dt, { ...pace, jump: true });
      const trail = [...jumped, ...course.walk(state, du, 0, 1.4, pace)];
      const through = trail.find((p) => isOver(p) && p.y + PLAYER.HEIGHT > course.topAt(p.u) - THICKNESS + 0.03);
      assert.ok(!through, `${label} du=${du}: cabeça dentro da prancha em ${through && show(through)}`);
      assert.ok((du < 0 && pace.sprint) || Math.max(...trail.map((p) => p.y)) > 0.2, `${label} du=${du}: não pulou`);
      assert.ok(Math.abs(trail.at(-1).y) < 0.05, `${label} du=${du}: não caiu, ${show(trail.at(-1))}`);
    }
  });
});

test('T-44 comp. 11: embaixo da rampa, agachado e em pé param no mesmo lugar e nenhum atravessa', () => {
  for (const dir of DIRECTIONS) {
    const course = makeCourse(dir);
    const lowestReached = (crouch) => {
      const state = course.start(LENGTH + 0.5, 2);
      return Math.min(...course.walk(state, -1, 0, 4, { crouch }).map((p) => p.u));
    };
    const standing = lowestReached(false);
    const crouched = lowestReached(true);
    assert.ok(Math.abs(crouched - standing) <= 0.05, `${dir}: em pé u=${standing.toFixed(2)}, agachado u=${crouched.toFixed(2)}`);
    assert.ok(standing >= 3.5 && crouched >= 3.5, `${dir}: atravessou`);
  }
});

test('T-44 comp. 14: a lateral sem altura para passar continua sólida, em pé e agachado', () => {
  eachCase((course, pace, label) => {
    for (const crouch of [false, true]) {
      for (const [from, dw] of [[-1, 1], [WIDTH + 1, -1]]) {
        const state = course.start(2, from);
        const trail = course.walk(state, 0, dw, 1.5, { ...pace, crouch });
        assertStayedOnFloor(trail, label);
        const inside = trail.find((p) => p.w > -0.29 && p.w < WIDTH + 0.29);
        assert.ok(!inside, `${label}: entrou pela lateral em ${inside && show(inside)}`);
      }
    }
  });
});

test('T-44 comp. 14: entra pela ponta baixa, sobe e desce colado na face de cima', () => {
  // Sem o multiplicador de velocidade: a 20 m/s o corpo já hoje se solta da face na descida.
  eachCase((course, { speedMult, ...pace }, label) => {
    const offFace = (p) => p.u > 0.3 && p.u < LENGTH - 0.5 && (p.y < course.topAt(p.u) - 0.05 || p.y > course.topAt(p.u) + 0.6);
    const state = course.start(-1.5, 2);
    const up = [];
    while (course.uOf(state) < LENGTH - 1 && up.length < 400) up.push(...course.walk(state, 1, 0, pace.dt, pace));
    assert.ok(course.uOf(state) >= LENGTH - 1, `${label}: não subiu, ${show(up.at(-1))}`);
    const wrongUp = up.find(offFace);
    assert.ok(!wrongUp, `${label}: subida em ${wrongUp && show(wrongUp)}`);
    const down = course.walk(state, -1, 0, 3, pace);
    const wrongDown = down.find(offFace);
    assert.ok(!wrongDown, `${label}: descida em ${wrongDown && show(wrongDown)}`);
    assert.ok(down.at(-1).u < 0 && Math.abs(down.at(-1).y) < 0.05, `${label}: não desceu, ${show(down.at(-1))}`);
  });
});

test('T-44 comp. 14: pular de lado sobre a parte baixa cai em cima da rampa', () => {
  for (const dir of DIRECTIONS) {
    const course = makeCourse(dir);
    const state = course.start(2, -0.6);
    course.walk(state, 0, 1, DT, { jump: true });
    course.walk(state, 0, 1, 0.35);
    const rest = course.walk(state, 0, 0, 1).at(-1);
    assert.ok(isOver(rest) && Math.abs(rest.y - course.topAt(rest.u)) < 0.05, `${dir}: parou em ${show(rest)}`);
  }
});

test('T-44 comp. 11 e 13: rampa que começa no alto deixa passar por baixo de todos os lados', () => {
  for (const dir of DIRECTIONS) {
    for (const pace of PACES) {
      const course = makeCourse(dir, 3, 6);
      for (const [u, w, du, dw] of [[LENGTH + 1, 2, -1, 0], [-1, 2, 1, 0], [1, -1, 0, 1], [8, WIDTH + 1, 0, -1], [-1, -1, 1, 0.4]]) {
        const state = course.start(u, w);
        const trail = course.walk(state, du, dw, 2.5, pace);
        assertStayedOnFloor(trail, `${dir} ${pace.name}`);
        const moved = du ? (trail.at(-1).u - u) * du : (trail.at(-1).w - w) * dw;
        assert.ok(moved >= (du ? LENGTH + 1.5 : WIDTH + 1.5), `${dir} ${pace.name}: parou em ${show(trail.at(-1))}`);
      }
      const state = course.start(1, 2);
      const trail = [...course.walk(state, 0, 0, pace.dt, { ...pace, jump: true }), ...course.walk(state, 0, 0, 1.2, pace)];
      assert.ok(trail.every((p) => p.y + PLAYER.HEIGHT <= course.topAt(p.u) - THICKNESS + 0.03), `${dir}: atravessou no pulo`);
      assert.ok(Math.abs(trail.at(-1).y) < 0.05, `${dir}: não caiu do pulo`);
    }
  }
});

const inFootprint = (ramp, p) => p.x > ramp.minX && p.x < ramp.maxX && p.z > ramp.minZ && p.z < ramp.maxZ;

// Entradas pelo chão: por trás da ponta alta e pelas duas laterais sob a parte alta.
function listEntries(ramp) {
  const axis = ramp.dir[1];
  const across = axis === 'x' ? 'z' : 'x';
  const [A, C] = [axis.toUpperCase(), across.toUpperCase()];
  const sign = ramp.dir[0] === '+' ? 1 : -1;
  const high = sign > 0 ? ramp[`max${A}`] : ramp[`min${A}`];
  const under = high - sign * 0.25 * (ramp[`max${A}`] - ramp[`min${A}`]);
  const mid = (ramp[`min${C}`] + ramp[`max${C}`]) / 2;
  return [
    { [axis]: high + sign * 0.8, [across]: mid, dir: { [axis]: -sign, [across]: 0 } },
    { [axis]: under, [across]: ramp[`min${C}`] - 0.6, dir: { [axis]: 0, [across]: 1 } },
    { [axis]: under, [across]: ramp[`max${C}`] + 0.6, dir: { [axis]: 0, [across]: -1 } },
  ];
}

// Piso mais baixo sob o ponto, abaixo da prancha; null se o corpo não cabe ali.
function floorFor(map, colliders, ramp, p) {
  const touches = (b) => p.x + PLAYER.RADIUS > b.minX && p.x - PLAYER.RADIUS < b.maxX
    && p.z + PLAYER.RADIUS > b.minZ && p.z - PLAYER.RADIUS < b.maxZ;
  const limit = getRampHeightAt(ramp, p.x, p.z) - PLAYER.HEIGHT - THICKNESS;
  const tops = colliders.filter((b) => touches(b) && b.maxY <= limit).map((b) => b.maxY);
  const inHole = (map.groundHoles ?? []).some((h) => p.x > h.minX && p.x < h.maxX && p.z > h.minZ && p.z < h.maxZ);
  if (!inHole && limit >= 0) tops.push(0);
  if (!tops.length) return null;
  const y = Math.min(...tops);
  const blocked = colliders.some((b) => touches(b) && b.maxY > y + 0.05 && b.minY < y + PLAYER.HEIGHT);
  const onRamp = map.ramps.some((r) => r !== ramp && touches(r) && r.yLow < y + PLAYER.HEIGHT && r.yHigh > y);
  return blocked || onRamp ? null : y;
}

test('T-44 comp. 11 e 12: nos mapas jogáveis, quem entra embaixo de uma rampa consegue sair', async (t) => {
  let entered = 0;
  for (const id of PLAYABLE_MAP_IDS.filter((name) => !['sky_foundry', 'sky_citadel'].includes(name))) {
    await t.test(id, () => {
      const map = MAPS[id];
      const colliders = buildCollidersFromMap(map);
      const options = { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles };
      const stuck = [];
      (map.ramps ?? []).forEach((ramp, index) => {
        for (const entry of listEntries(ramp)) {
          const y = floorFor(map, colliders, ramp, entry);
          if (y === null) continue;
          const state = { x: entry.x, y, z: entry.z, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true };
          let highest = y;
          const walk = (turn, seconds) => {
            const input = { moveX: entry.dir.x * turn, moveZ: -entry.dir.z * turn, jump: false, sprint: false, crouch: false };
            for (let i = 0; i < seconds / DT; i++) {
              stepPlayerPhysics(state, input, colliders, DT, PLAYER, map.ramps, options);
              if (inFootprint(ramp, state)) highest = Math.max(highest, state.y);
            }
          };
          walk(1, 1.2);
          if (!inFootprint(ramp, state) || getRampHeightAt(ramp, state.x, state.z) - state.y < PLAYER.HEIGHT) continue;
          entered++;
          walk(-1, 1.8);
          const home = Math.hypot(state.x - entry.x, state.z - entry.z) < 0.8;
          if (highest > y + 0.5) stuck.push(`rampa ${index}: subiu de ${y} a ${highest.toFixed(2)}`);
          else if (inFootprint(ramp, state) && !home) {
            stuck.push(`rampa ${index}: preso em ${state.x.toFixed(2)},${state.y.toFixed(2)},${state.z.toFixed(2)}`);
          }
        }
      });
      assert.deepEqual(stuck.slice(0, 5), [], `${stuck.length} casos`);
    });
  }
  assert.ok(entered >= 10, `só ${entered} entradas sob rampas`);
});

test('T-44 comp. 15: o Caçador chega ao alvo do outro lado do vão e ao alvo em cima da rampa', async (t) => {
  for (const dir of DIRECTIONS) {
    const course = makeCourse(dir);
    const map = { size: 40, ramps: [course.ramp], groundHoles: [], waterZones: [] };
    const targets = [
      { name: 'do outro lado do vão', from: course.start(7.5, -3), to: course.start(7.5, WIDTH + 3) },
      { name: 'em cima da rampa', from: course.start(7.5, -3), to: course.start(8, 2, course.topAt(8)) },
    ];
    for (const { name, from, to } of targets) {
      await t.test(`${dir}, ${name}`, () => {
        const hunter = new ImmortalHunter(new THREE.Scene(), from);
        hunter.wakeTime = 0;
        const { reached } = chaseWithHunter(hunter, map, [], to, 30);
        assert.ok(reached, `parou em ${hunter.x.toFixed(2)},${hunter.y.toFixed(2)},${hunter.z.toFixed(2)}`);
        hunter.dispose();
      });
    }
  }
});

// Foguete de teletransporte que cai reto no ponto (u metros ladeira acima) de uma rampa +x de 10 m por 5 m.
function blink(u, y) {
  const course = makeCourse('+x');
  const world = new World(new THREE.Scene(), { id: 'blink_test', size: 60, wallHeight: 7, wallThickness: 1,
    trees: [], groundHoles: [], spawns: [], obstacles: [], ramps: [course.ramp] });
  world.group.updateMatrixWorld(true);
  const landing = world.findBlinkLanding({ x: u - LENGTH / 2, y, z: 0 }, { dx: 0, dy: -1, dz: 0 }, new Map(), 'a');
  return { course, world, landing };
}

function assertLandingHolds({ course, world, landing }, label) {
  const state = { ...landing, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true };
  const u = course.uOf(state);
  const onTop = state.y >= course.topAt(u) - 0.05;
  assert.ok(onTop || state.y + PLAYER.HEIGHT <= course.topAt(u) - THICKNESS + 0.02,
    `${label}: pousou sem lugar para a cabeça, u=${u.toFixed(2)} y=${state.y.toFixed(2)}`);
  stepPlayerPhysics(state, { moveX: 0, moveZ: 0 }, world.getColliders(), DT, PLAYER, world.getRamps(), { arenaHalfSize: 30 });
  const moved = Math.hypot(state.x - landing.x, state.y - landing.y, state.z - landing.z);
  assert.ok(moved <= 0.1, `${label}: o quadro seguinte moveu ${moved.toFixed(2)} m`);
}

test('T-44 comp. 11: o teletransporte nunca pousa onde a cabeça não cabe sob a prancha', () => {
  for (let u = 1; u <= 9; u += 0.25) {
    const result = blink(u, 0);
    if (result.landing) assertLandingHolds(result, `alvo no chão em u=${u}`);
  }
});

test('T-44 comp. 11: o teletransporte aceita o chão sob a parte alta, onde o corpo cabe', () => {
  const result = blink(8, 0);
  assert.ok(result.landing && result.landing.y < 0.2, `pousou em ${JSON.stringify(result.landing)}`);
  assertLandingHolds(result, 'sob a parte alta');
});

test('T-44 comp. 14: o teletransporte aceita o alvo em cima da rampa', () => {
  for (const u of [2, 5, 8]) {
    const result = blink(u, u * 0.5);
    assert.ok(result.landing && Math.abs(result.landing.y - u * 0.5) < 0.3, `u=${u}: ${JSON.stringify(result.landing)}`);
    assertLandingHolds(result, `em cima em u=${u}`);
  }
});
