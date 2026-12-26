import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS, PLAYABLE_MAP_IDS, PLAYER, WEAPONS } from '../src/config.js';
import { buildCollidersFromMap, stepPlayerPhysics } from '../src/physics.js';
import { PRACTICE_ACHIEVEMENTS, PRACTICE_COURSES, PracticeChallenges } from '../src/practice_challenges.js';
import { PracticeBot } from '../src/practice_bot.js';
import { Weapon } from '../src/weapon.js';
import { World } from '../src/world.js';
import { walkGrid } from './map_sightlines.js';
import { match, place, run } from './fake_party_game.js';

const map = MAPS.shooting_range;
const [spawn] = map.spawns;
const overVoid = ({ x, z }) => (map.groundHoles || []).some((hole) => x >= hole.minX && x <= hole.maxX && z >= hole.minZ && z <= hole.maxZ);
const solid = map.obstacles.filter((block) => !block.noCollision);
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

// Eixo do tiro: o eixo dominante do nascimento até os bonecos.
const towardX = average(map.dummies.map((dummy) => dummy.x)) - spawn.x;
const towardZ = average(map.dummies.map((dummy) => dummy.z)) - spawn.z;
const [axis, across, toward] = Math.abs(towardX) > Math.abs(towardZ) ? ['x', 'z', towardX] : ['z', 'x', towardZ];
const depth = (point) => (point[axis] - spawn[axis]) * Math.sign(toward);
const targets = [...map.dummies].sort((a, b) => depth(a) - depth(b));
const acrossSize = across === 'x' ? 'w' : 'd';
const depthSize = axis === 'x' ? 'w' : 'd';
const coversLanes = (block) => targets.every((dummy) => Math.abs(dummy[across] - block[across]) <= block[acrossSize] / 2);
// A linha de tiro é a primeira faixa pintada no chão que cruza todas as raias, vinda do nascimento.
const firingLine = Math.min(...map.obstacles.filter((block) => block.paint !== undefined && block.noCollision &&
  block[depthSize] <= 1 && coversLanes(block) && depth(block) > 0).map(depth));
const atDepth = (lane, distance) => ({ [across]: lane, [axis]: spawn[axis] + distance * Math.sign(toward) });
const dividers = solid.filter((block) => block.y + block.h / 2 <= 1.5 && block[depthSize] >= 20);

const standingOn = ([x, y, z]) => ({ x, y, z, grounded: true, alive: true });
const visit = (progress, pads, weaponId = 'knife') => pads.map((pad) => progress.step(standingOn(pad), weaponId));
const memoryStorage = (initial) => {
  const saved = new Map(initial);
  return { saved, getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
};

test('T-40 comp. 3: o nascimento fica em chão firme, com o tiro de um lado e o parkour do outro', () => {
  assert.equal(overVoid(spawn), false);
  assert.ok(targets.every((dummy) => depth(dummy) > 0));
  for (const { id, pads } of PRACTICE_COURSES) {
    const [x, , z] = pads[0];
    assert.ok(depth({ x, z }) < 0, id);
  }
});

test('T-40 comp. 4: há bonecos a 10, 20, 30 e 40 m da linha de tiro, no chão firme', () => {
  assert.deepEqual(targets.map((dummy) => Math.round(depth(dummy) - firingLine)), [10, 20, 30, 40]);
  for (const dummy of targets) {
    assert.equal(dummy.y, 0, dummy.id);
    assert.equal(overVoid(dummy), false, dummy.id);
  }
});

test('T-40 comp. 4: muretas separam as raias dos bonecos', () => {
  const lanes = targets.map((dummy) => dummy[across]).sort((a, b) => a - b);
  assert.equal(new Set(lanes).size, 4);
  for (let i = 1; i < lanes.length; i++) {
    assert.ok(solid.some((block) => block[across] > lanes[i - 1] && block[across] < lanes[i] &&
      dividers.includes(block)), `raias ${i} e ${i + 1}`);
  }
});

test('T-40 comp. 4: uma parede alta atrás dos alvos cobre todas as raias', () => {
  assert.ok(solid.some((block) => depth(block) > depth(targets.at(-1)) && block.y + block.h / 2 >= 2.5 &&
    coversLanes(block)));
});

test('T-40 comp. 5: são três percursos, fácil, médio e difícil, com 12 a 20 saltos cada', () => {
  assert.equal(PRACTICE_COURSES.length, 3);
  const [easy, medium, hard] = PRACTICE_COURSES;
  assert.match(easy.name, /fácil/i);
  assert.match(medium.name, /médio/i);
  assert.match(hard.name, /difícil/i);
  assert.equal(new Set(PRACTICE_COURSES.map(({ id }) => id)).size, 3);
  for (const { id, pads } of PRACTICE_COURSES) {
    assert.ok(pads.length - 1 >= 12 && pads.length - 1 <= 20, `${id}: ${pads.length - 1} saltos`);
  }
});

test('T-40 comp. 5: os percursos ficam fora da área de tiro e largam de chão firme', () => {
  for (const { id, pads } of PRACTICE_COURSES) {
    assert.ok(pads.every(([x, , z]) => depth({ x, z }) < 0), id);
    assert.equal(overVoid({ x: pads[0][0], z: pads[0][2] }), false, id);
  }
});

test('T-40 Nunca: todos os saltos dos três percursos são possíveis com a física do jogo', () => {
  const colliders = buildCollidersFromMap(map);
  const options = { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles };
  for (const { id, pads } of PRACTICE_COURSES) {
    for (let i = 1; i < pads.length; i++) {
      const [x, y, z] = pads[i - 1];
      const [tx, ty, tz, size] = pads[i];
      const yaw = Math.atan2(x - tx, z - tz);
      let reachable = false;
      for (let release = 6; release <= 42 && !reachable; release += 2) {
        const player = { x, y, z, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
        for (let tick = 0; tick < 65 && !reachable; tick++) {
          stepPlayerPhysics(player, { moveX: 0, moveZ: tick < release ? 1 : 0, jump: tick === 0, sprint: true },
            colliders, 1 / 60, PLAYER, map.ramps, options);
          reachable = player.grounded && Math.abs(player.y - ty) < 0.03 &&
            Math.abs(player.x - tx) <= size / 2 && Math.abs(player.z - tz) <= size / 2;
        }
      }
      assert.ok(reachable, `${id} · salto ${i}`);
    }
  }
});

const assertBackAt = (progress, pads, index, message) => {
  const back = progress.retryFromCheckpoint();
  const [x, y, z] = pads[index];
  const [nextX, , nextZ] = pads[index + 1];
  assert.deepEqual([back.x, back.y, back.z], [x, y, z], message);
  assert.ok(Math.abs(Math.cos(back.yaw - Math.atan2(x - nextX, z - nextZ)) - 1) < 1e-9, `${message}: direção`);
};

test('T-40 mud. 1 e 3: pousar numa laje já a salva, no centro e virada para a próxima', () => {
  for (const { id, pads } of PRACTICE_COURSES) {
    const progress = new PracticeChallenges();
    for (let i = 0; i < pads.length - 1; i++) {
      visit(progress, [pads[i]]);
      assertBackAt(progress, pads, i, `${id} laje ${i}`);
    }
  }
});

test('T-40 mud. 4: voltar a uma laje anterior, ou à largada, não apaga o avanço', () => {
  for (const { id, pads } of PRACTICE_COURSES) {
    const progress = new PracticeChallenges();
    visit(progress, pads.slice(0, 6));
    visit(progress, [pads[2], pads[0]]);
    assertBackAt(progress, pads, 5, id);
    visit(progress, [pads[6]]);
    assertBackAt(progress, pads, 6, id);
  }
});

test('T-40 mud. 5: o texto da tela mostra a laje e o total, sem falar em checkpoint', () => {
  for (const { id, name, pads } of PRACTICE_COURSES) {
    const progress = new PracticeChallenges();
    const hints = [progress.courseHint];
    visit(progress, pads.slice(0, 6));
    const total = `(${pads.length - 1}|${pads.length})`;
    assert.ok(progress.courseHint.includes(name), id);
    assert.match(progress.courseHint, new RegExp(`\\b[56]\\s*(/|de)\\s*${total}\\b`), id);
    visit(progress, pads.slice(6, -1));
    visit(progress, pads.slice(-1), 'minigun');
    hints.push(progress.courseHint, PRACTICE_ACHIEVEMENTS[id].text, PRACTICE_ACHIEVEMENTS[id].hint);
    assert.doesNotMatch(hints.join(' '), /checkpoint|verde/i, id);
  }
});

test('T-40 mud. 2: o mapa de teste não tem marca verde', () => {
  const green = [];
  buildShootingRange().group.traverseVisible((object) => {
    for (const material of [object.material].flat()) {
      if (!material?.color) continue;
      const { h, s } = material.color.getHSL({}, THREE.SRGBColorSpace);
      if (h > 0.22 && h < 0.45 && s > 0.5) green.push(material.color.getHexString());
    }
  });
  assert.deepEqual(green, []);
});

test('T-40 mud. 3: no jogo, quem cai volta parado à última laje, no centro e virado para a próxima', async (t) => {
  const host = await match(t, { ids: ['a'] });
  Object.assign(host.game, { _isTestMode: true, mapData: map, world: new World(host.game.scene, map) });
  const player = host.game.players.get('a');
  for (const { id, pads } of PRACTICE_COURSES) {
    host.game.practiceChallenges = new PracticeChallenges();
    for (const [x, y, z] of pads.slice(0, 4)) {
      place(host, 'a', x, z, y);
      player.grounded = true;
      run(host, 100);
    }
    // Solto sobre o vazio, ao lado da laje 3 e ainda com velocidade.
    Object.assign(player, { z: player.z + 6, vx: 3, grounded: false });
    run(host, 2_500);
    const [x, y, z] = pads[3];
    const [nextX, , nextZ] = pads[4];
    assert.ok(Math.hypot(player.x - x, player.y - y, player.z - z) < 1e-9, `${id}: ${[player.x, player.y, player.z]}`);
    assert.deepEqual([player.vx, player.vy, player.vz], [0, 0, 0], id);
    assert.ok(Math.abs(Math.cos(player.yaw - Math.atan2(x - nextX, z - nextZ)) - 1) < 1e-9, `${id}: direção`);
  }
});

test('T-40 comp. 6: cada percurso completo dá a própria medalha, só sem a Minigun na chegada', () => {
  for (const { id, pads } of PRACTICE_COURSES) {
    assert.ok(PRACTICE_ACHIEVEMENTS[id], id);
    const progress = new PracticeChallenges();
    visit(progress, pads.slice(0, -1));
    assert.deepEqual(visit(progress, pads.slice(-1), 'minigun'), [null], id);
    assert.equal(progress.unlocked.has(id), false, id);
    assert.deepEqual(visit(progress, pads.slice(-1), 'knife'), [id], id);
  }
});

test('T-40 Nunca: as medalhas salvas antes continuam depois de ganhar a do percurso difícil', () => {
  const old = ['parkour_east', 'parkour_west', 'long_shot', 'moving_shot', 'prism_shot'];
  const key = 'arena97_practice_achievements_v1';
  const storage = memoryStorage([[key, JSON.stringify(old)]]);
  const progress = new PracticeChallenges(storage);
  assert.deepEqual([...progress.unlocked], old);
  const { id, pads } = PRACTICE_COURSES[2];
  visit(progress, pads);
  assert.deepEqual(JSON.parse(storage.saved.get(key)), [...old, id]);
});

test('T-40 comp. 3 e 5: do nascimento dá para andar até cada raia e até as três largadas', () => {
  const { places } = walkGrid(map)(spawn);
  const reaches = ({ x, z }, y, radius) => places.some((place) =>
    Math.abs(place.x - x) <= radius && Math.abs(place.z - z) <= radius && Math.abs(place.y - y) < 0.05);
  for (const dummy of targets) {
    assert.ok(reaches(atDepth(dummy[across], firingLine), 0, 0.4), `linha de ${dummy.id}`);
    assert.ok(reaches(atDepth(dummy[across], depth(dummy) - 1), 0, 0.4), `raia de ${dummy.id}`);
  }
  for (const { id, pads } of PRACTICE_COURSES) {
    const [x, top, z, size] = pads[0];
    assert.ok(reaches({ x, z }, top, size / 2), id);
  }
});

test('T-40 comp. 5: a queda por qualquer lado de cada laje volta à última laje em que pousou', () => {
  const colliders = buildCollidersFromMap(map);
  const options = { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles };
  const lost = [];
  for (const { id, pads } of PRACTICE_COURSES) {
    // A laje 0 fica no chão firme (não há queda) e a última conclui o percurso.
    for (let i = 1; i < pads.length - 1; i++) {
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        for (const sprint of [false, true]) {
          const progress = new PracticeChallenges();
          visit(progress, pads.slice(0, i + 1));
          const [x, y, z] = pads[i];
          const player = { x, y, z, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
          let reached = i;
          for (let tick = 0; tick < 240 && player.y > PLAYER.VOID_DEATH_Y; tick++) {
            stepPlayerPhysics(player, { moveX: 0, moveZ: 1, sprint }, colliders, 1 / 60, PLAYER, map.ramps, options);
            progress.step({ ...player, alive: true }, 'knife');
            // Andar até a laje seguinte durante a queda é um pouso válido.
            const next = pads[reached + 1];
            if (next && player.grounded && Math.abs(player.y - next[1]) < 0.2 &&
              Math.abs(player.x - next[0]) <= next[3] / 2 + 0.1 && Math.abs(player.z - next[2]) <= next[3] / 2 + 0.1) reached++;
          }
          const back = progress.retryFromCheckpoint();
          const kept = progress.course?.id === id && back?.x === pads[reached]?.[0] && back?.z === pads[reached]?.[2];
          // Cair na laje final conclui o percurso, e isso não é perdê-lo.
          // Regra 6: só da laje 1 se corre de volta à praça, o que abandona o percurso ao lado da largada.
          const leftToPlaza = i === 1 && player.grounded && Math.abs(player.y) < 0.05 && !overVoid(player);
          if (!kept && !leftToPlaza && !progress.unlocked.has(id)) lost.push(`${id} laje ${i} yaw ${yaw.toFixed(2)} sprint ${sprint}`);
        }
      }
    }
  }
  assert.deepEqual(lost, []);
});

test('T-40 comp. 5: pular lajes não avança o percurso nem dá a medalha', () => {
  for (const { id, pads } of PRACTICE_COURSES) {
    const progress = new PracticeChallenges();
    visit(progress, pads.slice(0, 1));
    assert.ok(visit(progress, pads.slice(2)).every((earned) => earned === null), id);
    assert.equal(progress.unlocked.size, 0, id);
    assertBackAt(progress, pads, 0, id);
    visit(progress, pads.slice(1, 4));
    visit(progress, [pads[5]]);
    assertBackAt(progress, pads, 3, id);
  }
});

test('T-40 comp. 6: cada bot fica entre as muretas da própria raia', () => {
  const colliders = buildCollidersFromMap(map);
  const options = { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles };
  const edges = dividers.map((block) => block[across]);
  assert.ok(map.practiceBots.length > 0);
  for (const start of map.practiceBots) {
    const low = Math.max(...edges.filter((edge) => edge < start[across]));
    const high = Math.min(...edges.filter((edge) => edge > start[across]));
    assert.ok(Number.isFinite(low) && Number.isFinite(high), start.id);
    for (const autoJump of [false, true]) {
      const bot = new PracticeBot(start);
      const player = { ...start, vx: 0, vy: 0, vz: 0, grounded: true };
      const seen = [];
      for (let tick = 0; tick < 1_200; tick++) {
        stepPlayerPhysics(player, bot.step(player, 1 / 60, { autoJump }), colliders, 1 / 60, PLAYER, map.ramps, options);
        seen.push(player[across]);
      }
      assert.ok(Math.min(...seen) > low && Math.max(...seen) < high, `${start.id} autoJump ${autoJump}`);
    }
  }
});

const buildShootingRange = () => {
  const scene = new THREE.Scene();
  const world = new World(scene, map);
  scene.updateMatrixWorld(true);
  return world;
};

const dummyHitMeshes = (dummy) => {
  const group = new THREE.Group();
  group.position.set(dummy.x, dummy.y, dummy.z);
  const parts = [
    [new THREE.CylinderGeometry(0.24, 0.24, 1.4, 10), 0.7, false],
    [new THREE.BoxGeometry(0.38, 0.4, 0.38), 1.6, true],
  ].map(([geometry, height, isHead]) => {
    const mesh = new THREE.Mesh(geometry);
    mesh.position.y = height;
    mesh.userData = { playerId: dummy.id, isHead };
    group.add(mesh);
    return mesh;
  });
  group.updateMatrixWorld(true);
  return parts;
};

const prism = Object.assign(Object.create(Weapon.prototype), { config: WEAPONS.prism_pistol });
const eyeAt = (lane) => {
  const { x, z } = atDepth(lane, firingLine);
  return new THREE.Vector3(x, 1.6, z);
};

test('T-40 comp. 4 e 6: um tiro reto da linha acerta o alvo de 40 m e vale o tiro longo', () => {
  const world = buildShootingRange();
  const far = targets.at(-1);
  const from = eyeAt(far[across]);
  const direction = new THREE.Vector3(far.x, 1.1, far.z).sub(from).normalize();
  const [shot] = prism.performHitscan(from, direction, world.spatialGrid, map.dummies.flatMap(dummyHitMeshes), true);
  assert.equal(shot.hitPlayerId, far.id);
  assert.ok(shot.distance >= 35, `${shot.distance}`);
});

test('T-40 comp. 6: da linha de tiro existe mira que acerta um boneco depois de dois ricochetes', () => {
  const world = buildShootingRange();
  const meshes = map.dummies.flatMap(dummyHitMeshes);
  const forward = axis === 'z' ? (toward < 0 ? 0 : 180) : (toward < 0 ? 90 : -90);
  const aims = targets.flatMap((dummy) => Array.from({ length: 61 }, (_, i) => -60 + i * 2).flatMap((turn) =>
    Array.from({ length: 12 }, (__, j) => -26 + j * 2).map((pitch) => ({ lane: dummy[across], yaw: forward + turn, pitch }))));
  const found = aims.some(({ lane, yaw, pitch }) => {
    const a = THREE.MathUtils.degToRad(yaw);
    const e = THREE.MathUtils.degToRad(pitch);
    const direction = new THREE.Vector3(-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    const [shot] = prism.performHitscan(eyeAt(lane), direction, world.spatialGrid, meshes, true);
    return Boolean(shot?.hitPlayerId) && shot.bouncePoints.length >= 2;
  });
  assert.ok(found);
});

test('T-40 comp. 4: o mapa de teste respeita 200 draw calls e 20.000 triângulos', () => {
  let drawCalls = 0;
  let triangles = 0;
  buildShootingRange().group.traverseVisible((object) => {
    if (!(object.isMesh || object.isSprite || object.isPoints || object.isLine)) return;
    const instances = object.isInstancedMesh ? object.count : 1;
    if (!instances) return;
    const geometry = object.geometry;
    drawCalls += Array.isArray(object.material) ? geometry.groups.length : 1;
    if (object.isMesh || object.isSprite) triangles += ((geometry.index ?? geometry.attributes.position).count / 3) * instances;
  });
  assert.ok(drawCalls <= 200, `draw calls ${drawCalls}`);
  assert.ok(triangles <= 20_000, `triângulos ${triangles}`);
});

test('T-40 comp. 6: nenhum mapa jogável usa uma cor de pintura do mapa de teste', () => {
  const paintsOf = (map) => [...map.obstacles, ...(map.ramps ?? [])].map((piece) => piece.paint)
    .filter((paint) => paint !== undefined);
  const rangeColors = new Set(paintsOf(MAPS.shooting_range));
  assert.ok(rangeColors.size > 0, 'o mapa de teste não tem pintura');
  for (const id of PLAYABLE_MAP_IDS) {
    assert.deepEqual(paintsOf(MAPS[id]).filter((paint) => rangeColors.has(paint)), [], id);
  }
});
