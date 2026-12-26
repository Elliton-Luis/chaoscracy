// Task 44: rampas com espessura e fundo. Tudo sai do World real, por raio, física de objetos e malhas desenhadas.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS, PLAYABLE_MAP_IDS, WEAPONS } from '../src/config.js';
import { buildCollidersFromMap, getRampHeightAt, hasLineOfSight } from '../src/physics.js';
import { ImmortalHunter } from '../src/hunter.js';
import { match, place, player, sentOf } from './fake_party_game.js';
import { MSG } from '../src/network/protocol.js';
import { World } from '../src/world.js';

const THICKNESS = 0.3;
const EDGE_LIMIT = 0.05;
const DIRECTIONS = ['+x', '-x', '+z', '-z'];

const makeMap = (ramps, obstacles = []) => ({
  id: 'ramp_test', size: 60, wallHeight: 7, wallThickness: 1, trees: [], groundHoles: [], spawns: [], obstacles, ramps,
});
const makeRamp = (dir, yLow, yHigh, extra = {}) => {
  const [hx, hz] = dir[1] === 'x' ? [3, 2] : [2, 3];
  return { minX: -hx, maxX: hx, minZ: -hz, maxZ: hz, yLow, yHigh, dir, mat: 'wood', ...extra };
};
const build = (map) => {
  const world = new World(new THREE.Scene(), map);
  world.group.updateMatrixWorld(true);
  return world;
};

// t: 0 na ponta baixa, 1 na ponta alta. s: 0 e 1 nas bordas laterais.
function pointOn(ramp, t, s) {
  const axis = ramp.dir[1];
  const across = axis === 'x' ? 'z' : 'x';
  const [A, C] = [axis.toUpperCase(), across.toUpperCase()];
  const p = {};
  p[axis] = ramp.dir[0] === '+' ? ramp[`min${A}`] + t * (ramp[`max${A}`] - ramp[`min${A}`])
    : ramp[`max${A}`] - t * (ramp[`max${A}`] - ramp[`min${A}`]);
  p[across] = ramp[`min${C}`] + s * (ramp[`max${C}`] - ramp[`min${C}`]);
  return { ...p, y: getRampHeightAt(ramp, p.x, p.z) };
}
const thickest = (ramp) => {
  const length = ramp.dir[1] === 'x' ? ramp.maxX - ramp.minX : ramp.maxZ - ramp.minZ;
  return THICKNESS * Math.hypot(1, (ramp.yHigh - ramp.yLow) / length) + 0.02;
};

const raycaster = new THREE.Raycaster();
const origin = new THREE.Vector3();
const direction = new THREE.Vector3();
function cast(world, from, dir, far) {
  origin.set(from.x, from.y, from.z);
  direction.set(dir.x, dir.y, dir.z).normalize();
  raycaster.set(origin, direction);
  raycaster.far = far;
  const [hit] = raycaster.intersectObjects(world.getSolidMeshesForRay(origin, direction, far), false);
  if (hit) hit.worldNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  return hit;
}

const isShown = (object) => !object || (object.visible && isShown(object.parent));
function drawnMeshes(world) {
  const found = [];
  world.group.traverse((object) => {
    let parent = object;
    while (parent && parent !== world.skyDome) parent = parent.parent;
    if (object.isMesh && !object.isInstancedMesh && !parent && isShown(object)) found.push(object);
  });
  return found;
}
function listVertices(world) {
  const vertex = new THREE.Vector3();
  return drawnMeshes(world).flatMap((mesh) => {
    const position = mesh.geometry.attributes.position;
    return Array.from({ length: position.count }, (_, i) => vertex.fromBufferAttribute(position, i)
      .applyMatrix4(mesh.matrixWorld).clone());
  });
}
const keyOf = (v) => [v.x, v.y, v.z].map((n) => n.toFixed(3)).join(',');
// Vértices que a rampa acrescenta ao mapa: prancha e acabamento.
function addedVertices(ramp, obstacles = []) {
  const before = new Set(listVertices(build(makeMap([], obstacles))).map(keyOf));
  return listVertices(build(makeMap([ramp], obstacles))).filter((v) => !before.has(keyOf(v)));
}

test('T-44 comp. 1 e 3: de baixo, o tiro bate no fundo a 0,3 m nas quatro direções, numa malha desenhada', () => {
  for (const dir of DIRECTIONS) {
    const ramp = makeRamp(dir, 3, 6);
    const world = build(makeMap([ramp]));
    for (const [t, s] of [[0.3, 0.31], [0.5, 0.52], [0.9, 0.71]]) {
      const top = pointOn(ramp, t, s);
      const hit = cast(world, { ...top, y: top.y - 1 }, { x: 0, y: 1, z: 0 }, 1.2);
      assert.ok(hit, `${dir}: o raio de baixo atravessou em t=${t}`);
      const depth = top.y - hit.point.y;
      assert.ok(depth >= THICKNESS - 0.01 && depth <= thickest(ramp), `${dir}: fundo a ${depth.toFixed(3)} m`);
      assert.ok(hit.worldNormal.y < -0.5, `${dir}: a marca não aponta para baixo`);
      assert.ok(hit.uv && hit.object.material.isMeshLambertMaterial, `${dir}: fundo sem textura ou sem luz`);
      const drawn = raycaster.intersectObjects(drawnMeshes(world), false)[0];
      assert.ok(drawn && Math.abs(drawn.distance - hit.distance) < 0.01, `${dir}: o fundo não é desenhado`);
    }
  }
});

test('T-44 comp. 1 e 4: tiro de cima, dos lados e das pontas bate na prancha, e a face de cima não muda', () => {
  for (const dir of DIRECTIONS) {
    const ramp = makeRamp(dir, 3, 6);
    const world = build(makeMap([ramp]));
    const mid = pointOn(ramp, 0.5, 0.52);
    const above = cast(world, { ...mid, y: mid.y + 1 }, { x: 0, y: -1, z: 0 }, 1.2);
    assert.ok(above && Math.abs(above.point.y - mid.y) < 0.005, `${dir}: face de cima fora do lugar`);
    assert.ok(above.worldNormal.y > 0.5);

    for (const s of [0, 1]) {
      const edge = pointOn(ramp, 0.62, s);
      const out = pointOn(ramp, 0.62, s === 0 ? -0.075 : 1.075);
      const hit = cast(world, { ...out, y: edge.y - 0.15 }, { x: edge.x - out.x, y: 0, z: edge.z - out.z }, 1);
      assert.ok(hit && hit.distance > 0.24 && hit.distance < 0.36, `${dir}: lado ${s} sem face na borda`);
    }

    const end = pointOn(ramp, 1, 0.52);
    const out = pointOn(ramp, 1.05, 0.52);
    const hit = cast(world, { ...out, y: end.y - 0.15 }, { x: end.x - out.x, y: 0, z: end.z - out.z }, 1);
    assert.ok(hit && Math.abs(hit.distance - 0.3) < 0.06, `${dir}: ponta alta sem face`);
  }
});

test('T-44 comp. 3 e 4: quem está em cima fica coberto de um tiro inclinado vindo de baixo', () => {
  for (const dir of DIRECTIONS) {
    const ramp = makeRamp(dir, 3, 6);
    const world = build(makeMap([ramp]));
    const feet = pointOn(ramp, 0.5, 0.52);
    const chest = { ...feet, y: feet.y + 1 };
    const from = { ...pointOn(ramp, 0.35, 0.6), y: feet.y - 2.5 };
    const aim = { x: chest.x - from.x, y: chest.y - from.y, z: chest.z - from.z };
    const hit = cast(world, from, aim, Math.hypot(aim.x, aim.y, aim.z));
    assert.ok(hit && hit.point.y < feet.y + 0.01, `${dir}: o tiro chegou ao jogador`);
  }
});

test('T-44 comp. 4: foguete disparado de baixo explode na face de baixo', () => {
  for (const dir of DIRECTIONS) {
    const ramp = makeRamp(dir, 3, 6);
    const world = build(makeMap([ramp]));
    const top = pointOn(ramp, 0.5, 0.52);
    const points = [];
    world.spawnRocket({ id: dir, shooterId: 'a', ownerDeaths: 0, weaponId: 'rpg', origin: { ...top, y: top.y - 2 },
      direction: { x: 0, y: 1, z: 0 }, speed: 30, splashRadius: 4, damage: 100 });
    const detonate = (rocket, point) => { points.push(point); world.removeRocket(rocket.id); };
    for (let i = 0; i < 12; i++) world.stepRockets(1 / 60, new Map(), detonate);
    assert.equal(points.length, 1, `${dir}: o foguete atravessou a rampa`);
    assert.ok(points[0].y <= top.y - THICKNESS + 0.01, `${dir}: explodiu em ${points[0].y}`);
  }
});

test('T-44 comp. 4: granada lançada de baixo não sobe, e a solta de cima pousa na rampa', () => {
  for (const dir of DIRECTIONS) {
    const ramp = makeRamp(dir, 3, 6);
    const world = build(makeMap([ramp]));
    const top = pointOn(ramp, 0.5, 0.52);
    const throwAt = (id, y, vy) => {
      world.spawnGrenade({ id, shooterId: 'a', grenadeType: 'frag', origin: { ...top, y }, velocity: { x: 0, y: vy, z: 0 }, fuse: 9 });
      return world.grenades.get(id);
    };
    const below = throwAt('below', top.y - 1.5, 9);
    const above = throwAt('above', top.y + 1.5, 0);
    let highest = -Infinity;
    for (let i = 0; i < 60; i++) {
      world.stepGrenades(1 / 60);
      highest = Math.max(highest, below.y);
    }
    assert.ok(highest < top.y - THICKNESS, `${dir}: a granada de baixo chegou a ${highest.toFixed(2)}`);
    assert.ok(above.y >= top.y, `${dir}: a granada de cima atravessou`);
  }
});

test('T-44 comp. 2: na ponta baixa a prancha não fura o piso', () => {
  for (const dir of DIRECTIONS) {
    const lowest = Math.min(...addedVertices(makeRamp(dir, 0, 3)).map((v) => v.y));
    assert.ok(Math.abs(lowest) < 0.005, `${dir}: o ponto mais baixo está em ${lowest}`);
  }
});

test('T-44 Nunca: nada da rampa passa da face de cima ou da largura em mais de 0,05 m', () => {
  for (const dir of DIRECTIONS) {
    const ramp = makeRamp(dir, 0, 4);
    const added = addedVertices(ramp);
    assert.ok(added.length > 0);
    const outside = added.filter((v) => v.x < ramp.minX - EDGE_LIMIT || v.x > ramp.maxX + EDGE_LIMIT
      || v.z < ramp.minZ - EDGE_LIMIT || v.z > ramp.maxZ + EDGE_LIMIT
      || v.y > getRampHeightAt(ramp, THREE.MathUtils.clamp(v.x, ramp.minX, ramp.maxX),
        THREE.MathUtils.clamp(v.z, ramp.minZ, ramp.maxZ)) + EDGE_LIMIT);
    assert.deepEqual(outside.slice(0, 3).map(keyOf), [], dir);
  }
});

test('T-44 comp. 5 e 7: vão alto ganha apoio até o piso, rente às bordas, com o meio livre', () => {
  for (const dir of DIRECTIONS) {
    const ramp = makeRamp(dir, 0, 4);
    const uphill = (v) => (ramp.dir[0] === '+' ? v[dir[1]] : -v[dir[1]]);
    assert.ok(addedVertices(ramp).some((v) => v.y < 0.05 && uphill(v) > -0.5), `${dir}: sem apoio no vão alto`);

    const world = build(makeMap([ramp]));
    for (const t of [0.5, 0.65, 0.8, 0.95]) {
      for (const s of [0.14, 0.31, 0.52, 0.71, 0.86]) {
        const top = pointOn(ramp, t, s);
        const hit = cast(world, { ...top, y: 0.05 }, { x: 0, y: 1, z: 0 }, top.y);
        assert.ok(hit && hit.point.y > top.y - 0.65, `${dir}: apoio na passagem em t=${t} s=${s}`);
      }
    }
  }
});

test('T-44 comp. 5: rampa entre duas lajes, longe do piso, não ganha apoio comprido', () => {
  const slabs = [
    { x: -5, y: 11.8, z: 0, w: 4, h: 0.4, d: 4, mat: 'concrete' },
    { x: 5, y: 14.8, z: 0, w: 4, h: 0.4, d: 4, mat: 'concrete' },
  ];
  const lowest = Math.min(...addedVertices(makeRamp('+x', 12, 15), slabs).map((v) => v.y));
  assert.ok(lowest >= 11, `apoio solto até ${lowest}`);
});

// Um bloco ou outra rampa no trecho do raio esconde a rampa medida; o ponto fica fora.
function isHidden(map, ramp, a, b) {
  const lo = (k) => Math.min(a[k], b[k]) - 0.06;
  const hi = (k) => Math.max(a[k], b[k]) + 0.06;
  const inBlock = map.obstacles.some((o) => !o.noCollision
    && o.x - o.w / 2 < hi('x') && o.x + o.w / 2 > lo('x') && o.y - o.h / 2 < hi('y') && o.y + o.h / 2 > lo('y')
    && o.z - o.d / 2 < hi('z') && o.z + o.d / 2 > lo('z'));
  return inBlock || map.ramps.some((r) => r !== ramp && r.minX < hi('x') && r.maxX > lo('x') && r.minZ < hi('z')
    && r.maxZ > lo('z') && r.yLow - 0.5 < hi('y') && r.yHigh > lo('y'));
}

test('T-44 comp. 1 e 4, Nunca: em todo mapa jogável a rampa segura o tiro e a física não muda', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const map = MAPS[id];
      const data = JSON.stringify([map.ramps, map.obstacles]);
      const world = build(map);
      assert.equal(JSON.stringify([map.ramps, map.obstacles]), data, 'o World mudou os dados do mapa');
      assert.deepEqual([...world.getColliders()], [...buildCollidersFromMap(map)], 'os colliders mudaram');

      const failures = [];
      (map.ramps ?? []).forEach((ramp, index) => {
        const check = (name, from, to, accepts) => {
          if (isHidden(map, ramp, from, to)) return;
          const aim = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
          const hit = cast(world, from, aim, Math.hypot(aim.x, aim.y, aim.z));
          if (!hit || !accepts(hit)) failures.push(`rampa ${index} (${ramp.dir}) ${name}: ${hit ? hit.point.y.toFixed(2) : 'atravessou'}`);
        };
        for (const progress of [0.45, 0.67, 0.89]) {
          const top = pointOn(ramp, progress, 0.47);
          if (top.y - ramp.yLow < 0.6) continue;
          const under = { ...top, y: top.y - thickest(ramp) - 0.1 };
          check('de baixo', under, { ...top, y: top.y - 0.1 },
            (hit) => top.y - hit.point.y >= THICKNESS - 0.01 && top.y - hit.point.y <= thickest(ramp));
          check('de cima', { ...top, y: top.y + 0.5 }, { ...top, y: top.y - 0.1 }, (hit) => Math.abs(hit.point.y - top.y) < 0.005);
          const edge = pointOn(ramp, progress, 0);
          const width = ramp.dir[1] === 'x' ? ramp.maxZ - ramp.minZ : ramp.maxX - ramp.minX;
          const out = pointOn(ramp, progress, -0.3 / width);
          const inside = pointOn(ramp, progress, 0.1 / width);
          check('de lado', { ...out, y: edge.y - 0.15 }, { ...inside, y: edge.y - 0.15 },
            (hit) => hit.distance > 0.24 && hit.distance < 0.36);
        }
      });
      assert.deepEqual(failures.slice(0, 6), [], `${failures.length} falhas`);
    });
  }
});

function measureCost(world) {
  let drawCalls = 0;
  let triangles = 0;
  world.group.traverseVisible((object) => {
    if (!object.geometry || !object.material || (object.isInstancedMesh && object.count === 0)) return;
    drawCalls += Array.isArray(object.material) ? object.geometry.groups.length : 1;
    const count = (object.geometry.index ?? object.geometry.attributes.position).count;
    if (object.isMesh) triangles += (count / 3) * (object.isInstancedMesh ? object.count : 1);
  });
  return { drawCalls, triangles };
}

test('T-44 Nunca: nenhum mapa passa de 200 draw calls ou 20.000 triângulos', () => {
  for (const id of PLAYABLE_MAP_IDS) {
    const { drawCalls, triangles } = measureCost(build(MAPS[id]));
    assert.ok(drawCalls <= 200 && triangles <= 20000, `${id}: ${drawCalls} draw calls, ${triangles} triângulos`);
  }
});

test('T-44 Nunca: peças iguais de rampas vizinhas não somam draw calls', () => {
  const ramps = [2, 7, 12, 17].map((minX) => makeRamp('+z', 0, 4, { minX, maxX: minX + 4, minZ: 2, maxZ: 8 }));
  assert.equal(measureCost(build(makeMap(ramps))).drawCalls, measureCost(build(makeMap(ramps.slice(0, 1)))).drawCalls);
});

const sees = (world, a, b) => hasLineOfSight(a.x, a.y, a.z, b.x, b.y, b.z, world.getColliders());
const lift = (p, dy) => ({ ...p, y: p.y + dy });

test('T-44 comp. 8: a prancha tapa a linha de visão, e por cima, por baixo e ao lado ela é livre', () => {
  for (const dir of DIRECTIONS) {
    const ramp = makeRamp(dir, 3, 6);
    const world = build(makeMap([ramp]));
    const [low, mid, high] = [0.2, 0.5, 0.8].map((t) => pointOn(ramp, t, 0.52));
    assert.equal(sees(world, lift(mid, -2), lift(mid, 1.5)), false, `${dir}: visão de baixo para cima`);
    assert.equal(sees(world, lift(mid, 1.5), lift(mid, -2)), false, `${dir}: visão de cima para baixo`);
    assert.equal(sees(world, lift(low, 1), lift(high, 1)), true, `${dir}: por cima`);
    assert.equal(sees(world, lift(low, -1), lift(high, -1)), true, `${dir}: por baixo`);
    const beside = pointOn(ramp, 0.5, 1.2);
    assert.equal(sees(world, lift(beside, -2), lift(beside, 1.5)), true, `${dir}: ao lado`);
  }
});

test('T-44 comp. 8: pés e olhos até 0,05 m na face de cima não contam como tapados', () => {
  for (const dir of DIRECTIONS) {
    const ramp = makeRamp(dir, 3, 6);
    const world = build(makeMap([ramp]));
    const [low, high] = [0.3, 0.7].map((t) => pointOn(ramp, t, 0.52));
    assert.equal(sees(world, low, high), true, `${dir}: os dois na face`);
    assert.equal(sees(world, lift(high, 2), lift(low, -0.04)), true, `${dir}: pés a 0,04 m`);
    assert.equal(sees(world, lift(low, -0.04), lift(high, 2)), true, `${dir}: olho a 0,04 m`);
    assert.equal(sees(world, lift(high, 2), lift(low, -0.12)), false, `${dir}: 0,12 m já é dentro da prancha`);
    assert.equal(sees(world, lift(low, -2), high), false, `${dir}: pés vistos de baixo`);
  }
});

// Foguete de 'a' que explode no eixo da rampa, com 'b' do outro lado. Devolve o que o host enviou e a vida de 'b'.
async function blastAcross(t, weaponId, { ramps = [], obstacles = [] }, { blastY, victimY, dirY }) {
  const map = makeMap(ramps, obstacles);
  const world = build(map);
  const host = await match(t);
  Object.assign(host.game, { world, mapData: map });
  place(host, 'b', 0, 0, victimY);
  host.game._hostDetonateRocket({ id: 'r', weaponId, shooterId: 'a', ownerDeaths: 0, dx: 0, dy: dirY, dz: 0,
    damage: WEAPONS[weaponId].damage, splashRadius: 5.5, originX: 0, originY: blastY - dirY, originZ: 0 }, { x: 0, y: blastY, z: 0 });
  return { sent: sentOf(host, MSG.ROCKET_EXPLODE).at(-1), health: player(host, 'b').health };
}
const WIDE_RAMP = { minX: -8, maxX: 8, minZ: -8, maxZ: 8, yLow: 3, yHigh: 6, dir: '+x', mat: 'wood' };
const SIDES = [
  { name: 'explosão embaixo, alvo em cima', blastY: 2.5, victimY: 4.5, dirY: 1, slabY: 4.3 },
  { name: 'explosão em cima, alvo embaixo', blastY: 5.7, victimY: 2, dirY: -1, slabY: 4.3 },
];

test('T-44 comp. 8: cola e puxão de um lado da rampa não alcançam quem está do outro', async (t) => {
  for (const [weaponId, list] of [['glue_launcher', 'glued'], ['gravity_launcher', 'pulled']]) {
    for (const side of SIDES) {
      await t.test(`${list}, ${side.name}`, async (t) => {
        assert.ok((await blastAcross(t, weaponId, {}, side)).sent[list].includes('b'), 'sem rampa o efeito alcança');
        assert.ok(!(await blastAcross(t, weaponId, { ramps: [WIDE_RAMP] }, side)).sent[list].includes('b'));
      });
    }
  }
});

test('T-44 comp. 4 e 8: o dano em área do foguete é igual com rampa e com laje', async (t) => {
  for (const side of SIDES) {
    await t.test(side.name, async (t) => {
      const slab = { x: 0, y: side.slabY, z: 0, w: 16, h: 0.4, d: 16, mat: 'concrete' };
      const withRamp = await blastAcross(t, 'rpg', { ramps: [WIDE_RAMP] }, side);
      const withSlab = await blastAcross(t, 'rpg', { obstacles: [slab] }, side);
      assert.equal(withRamp.health, withSlab.health);
    });
  }
});

test('T-44 comp. 7 e 8: o Caçador Imortal continua a subir uma rampa', () => {
  const landing = { x: 0, y: 3.8, z: 13, w: 4, h: 0.4, d: 6, mat: 'concrete' };
  const map = makeMap([makeRamp('+z', 0, 4, { minZ: 0, maxZ: 10 })], [landing]);
  const world = build(map);
  const hunter = new ImmortalHunter(new THREE.Scene(), { x: 0, y: 0, z: -4 });
  hunter.wakeTime = 0;
  const players = new Map([['b', { id: 'b', alive: true, x: 0, y: 4, z: 14, spawnProtectionTimer: 0 }]]);
  let highest = 0;
  for (let i = 0; i < 900 && highest < 3.9; i++) {
    hunter.step(1 / 60, players, map.size / 2 - 0.6, world.getColliders(), world.getRamps(), map);
    highest = Math.max(highest, hunter.y);
  }
  assert.ok(highest >= 3.9, `o Caçador parou em ${highest.toFixed(2)}`);
});

// Triângulos desenhados que o mapa ganha com as rampas.
function addedTriangles(map) {
  const list = (world) => drawnMeshes(world).flatMap((mesh) => {
    const { attributes, index } = mesh.geometry;
    return Array.from({ length: (index ?? attributes.position).count / 3 }, (_, f) => new THREE.Triangle(
      ...[0, 1, 2].map((k) => new THREE.Vector3()
        .fromBufferAttribute(attributes.position, index ? index.getX(f * 3 + k) : f * 3 + k).applyMatrix4(mesh.matrixWorld))));
  });
  const keyOfFace = (face) => [face.a, face.b, face.c].map(keyOf).join(';');
  const before = new Set(list(build({ ...map, ramps: [] })).map(keyOfFace));
  return list(build(map)).filter((face) => !before.has(keyOfFace(face)));
}

// Área comum de dois triângulos no plano de normal n.
function sharedArea(a, b, n) {
  const [i, j] = ['x', 'y', 'z'].sort((p, q) => Math.abs(n[p]) - Math.abs(n[q]));
  const flat = (face) => {
    const points = [face.a, face.b, face.c].map((v) => [v[i], v[j]]);
    return signedArea(points) < 0 ? points.reverse() : points;
  };
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const clip = flat(b);
  let shape = flat(a);
  for (let e = 0; e < 3 && shape.length; e++) {
    const [p, q] = [clip[e], clip[(e + 1) % 3]];
    shape = shape.flatMap((from, k) => {
      const to = shape[(k + 1) % shape.length];
      const [s, t] = [side(p, q, from), side(p, q, to)];
      const kept = s >= 0 ? [from] : [];
      if (s * t < 0) kept.push([0, 1].map((c) => from[c] + (to[c] - from[c]) * s / (s - t)));
      return kept;
    });
  }
  return Math.abs(signedArea(shape));
}
const signedArea = (points) => points.reduce((sum, [x, y], k) => {
  const [nextX, nextY] = points[(k + 1) % points.length];
  return sum + x * nextY - nextX * y;
}, 0) / 2;

// Planos das faces da prancha; o fundo entra duas vezes, com os 0,3 m na vertical ou no esquadro.
function plankPlanes(ramp) {
  const axis = ramp.dir[1];
  const across = axis === 'x' ? 'z' : 'x';
  const sign = ramp.dir[0] === '+' ? 1 : -1;
  const length = axis === 'x' ? ramp.maxX - ramp.minX : ramp.maxZ - ramp.minZ;
  const slope = (ramp.yHigh - ramp.yLow) / length;
  const up = new THREE.Vector3(0, 1, 0);
  up[axis] = -sign * slope;
  up.normalize();
  const flat = (key, value) => new THREE.Vector3().setComponent('xyz'.indexOf(key), value);
  const low = pointOn(ramp, 0, 0.5);
  const high = pointOn(ramp, 1, 0.5);
  return [
    [up, low], ...[THICKNESS, thickest(ramp) - 0.02].map((depth) => [up.clone().negate(), { ...low, y: low.y - depth }]),
    [flat(across, -1), pointOn(ramp, 0.5, 0)], [flat(across, 1), pointOn(ramp, 0.5, 1)],
    [flat(axis, -sign), low], [flat(axis, sign), high],
  ].map(([normal, p]) => new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(p.x, p.y, p.z)));
}

test('T-44 comp. 5, Nunca: em todo mapa, o acabamento não divide o plano de uma face da prancha', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const map = MAPS[id];
      const faces = addedTriangles(map).map((face) => ({ face, normal: face.getNormal(new THREE.Vector3()),
        box: new THREE.Box3().setFromPoints([face.a, face.b, face.c]) }));
      const fights = [];
      (map.ramps ?? []).forEach((ramp, index) => {
        const reach = new THREE.Box3(new THREE.Vector3(ramp.minX - 0.06, ramp.yLow - 0.5, ramp.minZ - 0.06),
          new THREE.Vector3(ramp.maxX + 0.06, ramp.yHigh + 0.06, ramp.maxZ + 0.06));
        const own = faces.filter((f) => reach.containsBox(f.box));
        plankPlanes(ramp).forEach((plane, side) => {
          const flush = own.filter((f) => f.normal.dot(plane.normal) > 0.999
            && [f.face.a, f.face.b, f.face.c].every((v) => Math.abs(plane.distanceToPoint(v)) < 0.002));
          const found = flush.some((a, i) => flush.slice(i + 1).some((b) => sharedArea(a.face, b.face, plane.normal) > 1e-4));
          if (found) fights.push(`rampa ${index} face ${['cima', 'baixo', 'baixo', 'lado A', 'lado B', 'ponta baixa', 'ponta alta'][side]}`);
        });
      });
      assert.deepEqual(fights.slice(0, 6), [], `${fights.length} faces disputadas`);
    });
  }
});

test('T-44 comp. 9: folga de 0,03 a 0,6 m entre a ponta alta e o piso de destino fica fechada no desenho', async (t) => {
  for (const gap of [0.03, 0.085, 0.105, 0.3, 0.6]) {
    for (const dir of DIRECTIONS) {
      await t.test(`${dir}, folga ${gap} m`, () => {
        const ramp = makeRamp(dir, 0, 4);
        const axis = dir[1];
        const sign = dir[0] === '+' ? 1 : -1;
        const half = 3;
        const landing = { x: 0, y: 3.8, z: 0, w: 4, h: 0.4, d: 4, mat: 'concrete' };
        landing[axis] = sign * (half + gap + 2);
        const world = build(makeMap([ramp], [landing]));
        const meshes = drawnMeshes(world);
        const holes = [];
        for (const along of [0.15, 0.5, 0.85]) {
          for (const s of [0.1, 0.52, 0.9]) {
            const p = pointOn(ramp, 1, s);
            p[axis] += sign * gap * along;
            raycaster.set(origin.set(p.x, 5, p.z), direction.set(0, -1, 0));
            raycaster.far = 6;
            const [hit] = raycaster.intersectObjects(meshes, false);
            if (!hit || hit.point.y < 3.85) holes.push(`s=${s} a ${(gap * along).toFixed(3)} m: ${hit?.point.y.toFixed(2)}`);
          }
        }
        assert.deepEqual(holes.slice(0, 3), []);
      });
    }
  }
});
