import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS, PLAYABLE_MAP_IDS } from '../src/config.js';
import { buildCollidersFromMap } from '../src/physics.js';
import { World } from '../src/world.js';
import { getMapVisual } from '../src/map_visuals.js';
import { computeGroundShadows } from '../src/ground_shadows.js';
import { StateInterpolator } from '../src/network/sync.js';
import { Game } from '../src/game.js';

const SILHOUETTES = ['mountains', 'dunes', 'forest', 'city', 'harbor'];
const spawnsBefore = JSON.stringify(PLAYABLE_MAP_IDS.map((id) => MAPS[id].spawns));

const worlds = new Map();
function worldFor(id) {
  if (!worlds.has(id)) {
    const scene = new THREE.Scene();
    worlds.set(id, { scene, world: new World(scene, MAPS[id]) });
  }
  return worlds.get(id);
}

function descendants(root) {
  const out = [];
  root.traverse((obj) => out.push(obj));
  return out;
}

function isShown(obj) {
  for (let node = obj; node; node = node.parent) if (!node.visible) return false;
  return true;
}

// Uma draw call por malha visível; InstancedMesh vazio não desenha.
function renderCost(root) {
  let drawCalls = 0;
  let triangles = 0;
  for (const obj of descendants(root)) {
    if (!(obj.isMesh || obj.isSprite || obj.isPoints || obj.isLine) || !isShown(obj)) continue;
    const instances = obj.isInstancedMesh ? obj.count : 1;
    if (!instances) continue;
    const geo = obj.geometry;
    drawCalls += Array.isArray(obj.material) ? geo.groups.length : 1;
    if (obj.isMesh || obj.isSprite) triangles += ((geo.index ?? geo.attributes.position).count / 3) * instances;
  }
  return { drawCalls, triangles };
}

test('comp. 1: getMapVisual devolve todos os campos da interface nos 12 mapas, com sol acima do horizonte', async (t) => {
  assert.equal(PLAYABLE_MAP_IDS.length, 12);
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const v = getMapVisual(id);
      const colors = [v.sky.top, v.sky.horizon, v.sun.color, v.hemisphere.sky, v.hemisphere.ground, v.fill.color, v.accent];
      assert.ok(colors.every((c) => Number.isInteger(c) && c >= 0 && c <= 0xffffff), `cores: ${colors}`);
      const intensities = [v.sun.intensity, v.hemisphere.intensity, v.fill.intensity];
      assert.ok(intensities.every((n) => Number.isFinite(n) && n > 0), `intensidades: ${intensities}`);
      const { x, y, z } = v.sun.direction;
      assert.ok([x, y, z].every(Number.isFinite) && y > 0);
      assert.ok(v.fog !== undefined && v.fog !== null);
      assert.ok(v.clouds !== undefined && v.clouds !== null);
      assert.ok(SILHOUETTES.includes(v.silhouette), v.silhouette);
    });
  }
});

test('comp. 2: mapa sem perfil próprio e id desconhecido recebem o perfil da arena_01', () => {
  assert.deepEqual(getMapVisual('shooting_range'), getMapVisual('arena_01'));
  assert.deepEqual(getMapVisual('mapa_que_nao_existe'), getMapVisual('arena_01'));
  assert.deepEqual(getMapVisual(undefined), getMapVisual('arena_01'));
});

test('comp. 3: os 12 mapas têm pares distintos de céu e destaque', () => {
  const pairs = PLAYABLE_MAP_IDS.map((id) => `${getMapVisual(id).sky.top}/${getMapVisual(id).accent}`);
  assert.equal(new Set(pairs).size, 12);
});

test('comp. 4: luzes do mapa e material rust usam o perfil', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { world } = worldFor(id);
      const visual = getMapVisual(id);
      assert.deepEqual(world.visual, visual);
      const lights = world.mapLights.map(([light]) => light);
      const hemi = lights.find((light) => light.isHemisphereLight);
      assert.equal(hemi.color.getHex(), visual.hemisphere.sky);
      assert.equal(hemi.groundColor.getHex(), visual.hemisphere.ground);
      assert.equal(hemi.intensity, visual.hemisphere.intensity);
      const sunDir = new THREE.Vector3().copy(visual.sun.direction).normalize();
      const sun = lights.find((light) => light.isDirectionalLight && light.position.clone().normalize().distanceTo(sunDir) < 1e-3);
      assert.ok(sun, 'nenhuma luz direcional na direção do sol');
      assert.equal(sun.color.getHex(), visual.sun.color);
      assert.equal(sun.intensity, visual.sun.intensity);
      assert.equal(world.materials.rust.color.getHex(), visual.accent);
    });
  }
});

test('comp. 4: o disco solar fica na mesma direção da luz do sol', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { world } = worldFor(id);
      const sunDir = new THREE.Vector3().copy(getMapVisual(id).sun.direction).normalize();
      const horizonParts = new Set(descendants(world.horizon));
      world.group.updateMatrixWorld(true);
      const discs = descendants(world.group).filter((obj) => obj.geometry?.type === 'CircleGeometry' && !horizonParts.has(obj));
      const far = discs.map((disc) => disc.getWorldPosition(new THREE.Vector3())).filter((p) => p.length() > 100);
      assert.ok(far.length > 0, 'disco solar ausente');
      assert.ok(far.every((p) => p.normalize().distanceTo(sunDir) < 1e-2));
    });
  }
});

test('comp. 5: o piso desenhado é uma malha só, com vértices compartilhados e sem cobrir buracos', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { world } = worldFor(id);
      const { size, groundHoles = [] } = MAPS[id];
      const floor = world.floorMesh;
      assert.ok(floor.isMesh && isShown(floor) && descendants(world.group).includes(floor));
      floor.updateMatrixWorld(true);
      const { index, attributes: { position } } = floor.geometry;
      assert.ok(index, 'geometria sem índice');
      const vertices = Array.from({ length: position.count }, (_, i) =>
        new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(floor.matrixWorld));
      assert.equal(new Set(vertices.map((v) => `${v.x.toFixed(3)},${v.z.toFixed(3)}`)).size, position.count);

      let area = 0;
      let inHole = 0;
      let facingDown = 0;
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => vertices[index.getX(i + k)]);
        const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
        area += normal.length() / 2;
        facingDown += Number(normal.y < 0);
        const x = (a.x + b.x + c.x) / 3;
        const z = (a.z + b.z + c.z) / 3;
        inHole += Number(groundHoles.some((h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ));
      }
      const holeArea = groundHoles.reduce((sum, h) => sum + (h.maxX - h.minX) * (h.maxZ - h.minZ), 0);
      assert.ok(Math.abs(area - (size * size - holeArea)) < 0.1, `área ${area}`);
      assert.equal(inHole, 0);
      assert.equal(facingDown, 0);
    });
  }
});

test('comp. 5 e Nunca: os ladrilhos ficam invisíveis e o raycast do chão não muda', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { world } = worldFor(id);
      const { size, groundHoles = [] } = MAPS[id];
      assert.ok(world.floors.length > 0);
      assert.ok(world.floors.every((floor) => !floor.visible && world.solidMeshes.includes(floor)));
      const ray = new THREE.Raycaster();
      const down = new THREE.Vector3(0, -1, 0);
      const centers = groundHoles.map((h) => [(h.minX + h.maxX) / 2, (h.minZ + h.maxZ) / 2, 0]);
      const edge = size / 2 - 0.37;
      for (const [x, z, expected] of [...centers, [edge, edge, 1], [-edge, -edge, 1], [0.37, 0.41, 1]]) {
        ray.set(new THREE.Vector3(x, 5, z), down);
        const hits = ray.intersectObjects(world.floors, false);
        assert.equal(hits.length, expected, `${x},${z}`);
        assert.ok(hits.every((hit) => Math.abs(hit.point.y) < 1e-6));
      }
    });
  }
});

test('comp. 6: setChaosIce troca o piso pelo gelo e devolve o material original', () => {
  const { world } = worldFor('arena_01');
  const original = world.floorMesh.material;
  assert.notEqual(original, world.materials.ice);
  world.setChaosIce(true);
  assert.equal(world.floorMesh.material, world.materials.ice);
  world.setChaosIce(false);
  assert.equal(world.floorMesh.material, original);
});

const EAST_SUN = { x: 1, y: 1, z: 0 };
const box = (over) => ({ x: 0, y: 1, z: 0, w: 2, h: 2, d: 2, ...over });
const shadowsOf = (obstacles, sun = EAST_SUN, trees = []) => computeGroundShadows({ size: 40, obstacles, trees }, sun);
const xs = (shadow) => shadow.points.map((p) => p.x);
const zs = (shadow) => shadow.points.map((p) => p.z);

test('comp. 7: há um polígono por obstáculo e por árvore que projeta sombra', () => {
  assert.deepEqual(shadowsOf([]), []);
  const shadows = shadowsOf([box({ x: -5 }), box({ x: 5 })], EAST_SUN, [{ x: 0, z: 8, scale: 1 }]);
  assert.equal(shadows.length, 3);
  assert.ok(shadows.every((s) => s.points.length >= 3 && s.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z))));
});

test('comp. 7: a sombra do obstáculo se afasta no sentido oposto ao sol', async (t) => {
  const cases = [['leste', { x: 1, y: 1, z: 0 }, -1, 0], ['oeste', { x: -1, y: 1, z: 0 }, 1, 0],
    ['sul', { x: 0, y: 1, z: 1 }, 0, -1], ['norte', { x: 0, y: 1, z: -1 }, 0, 1]];
  for (const [name, sun, sx, sz] of cases) {
    await t.test(name, () => {
      const [shadow] = shadowsOf([box()], sun);
      const along = shadow.points.map((p) => p.x * sx + p.z * sz);
      assert.ok(Math.max(...along) > 1.5, 'não se afasta do obstáculo');
      assert.ok(Math.min(...along) >= -1.01, 'avança na direção do sol');
    });
  }
});

test('comp. 7: a sombra da árvore se afasta no sentido oposto ao sol', () => {
  const [shadow] = shadowsOf([], EAST_SUN, [{ x: 5, z: 5, scale: 1 }]);
  assert.ok(5 - Math.min(...xs(shadow)) > Math.max(...xs(shadow)) - 5 + 1);
  assert.ok(Math.abs((Math.min(...zs(shadow)) + Math.max(...zs(shadow))) / 2 - 5) < 0.5);
});

test('comp. 7: obstáculo mais alto projeta sombra mais longa', () => {
  const [low] = shadowsOf([box()]);
  const [high] = shadowsOf([box({ y: 2, h: 4 })]);
  assert.ok(Math.min(...xs(high)) < Math.min(...xs(low)) - 1);
});

test('comp. 8: túnel e obstáculo com base acima de 6 m não projetam sombra', async (t) => {
  const cases = [['topo em 0', { y: -1 }, 0], ['topo abaixo de 0', { y: -3 }, 0], ['topo em 0,1', { y: -0.9 }, 1],
    ['base em 6', { y: 7 }, 1], ['base em 6,01', { y: 7.01 }, 0]];
  for (const [name, over, expected] of cases) {
    await t.test(name, () => assert.equal(shadowsOf([box(over)]).length, expected));
  }
});

test('comp. 8: nenhum ponto de sombra passa do limite do mapa', () => {
  const tall = { y: 3, h: 6 };
  const corners = [[{ x: -19, z: -19 }, { x: 1, y: 0.2, z: 1 }], [{ x: 19, z: 19 }, { x: -1, y: 0.2, z: -1 }]];
  for (const [at, sun] of corners) {
    const points = shadowsOf([box({ ...tall, ...at })], sun, [{ ...at, scale: 1 }]).flatMap((s) => s.points);
    assert.ok(points.length > 0);
    assert.ok(points.every((p) => Math.abs(p.x) <= 20 && Math.abs(p.z) <= 20));
  }
  for (const id of PLAYABLE_MAP_IDS) {
    const half = MAPS[id].size / 2;
    const points = computeGroundShadows(MAPS[id], getMapVisual(id).sun.direction).flatMap((s) => s.points);
    assert.ok(points.length > 0, id);
    assert.ok(points.every((p) => Math.abs(p.x) <= half && Math.abs(p.z) <= half), id);
  }
});

test('comp. 9: groundDetailMesh é uma malha só sobre a geometria do piso, fora do raycast', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { world } = worldFor(id);
      const detail = world.groundDetailMesh;
      assert.ok(detail.isMesh && isShown(detail) && descendants(world.group).includes(detail));
      assert.equal(detail.geometry, world.floorMesh.geometry);
      assert.equal(Array.isArray(detail.material), false);
      detail.updateMatrixWorld(true);
      world.floorMesh.updateMatrixWorld(true);
      const [d, f] = [detail, world.floorMesh].map((mesh) => new THREE.Box3().setFromObject(mesh));
      assert.ok(d.min.distanceTo(f.min) < 0.1 && d.max.distanceTo(f.max) < 0.1, 'deslocada do piso');
      assert.equal(world.solidMeshes.includes(detail), false);
    });
  }
});

test('comp. 10: o horizonte é filho do céu, respeita o orçamento e fica fora do raycast', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { world } = worldFor(id);
      assert.equal(world.horizon.parent, world.skyDome);
      const { drawCalls, triangles } = renderCost(world.horizon);
      assert.ok(drawCalls >= 1 && drawCalls <= 3, `draw calls ${drawCalls}`);
      assert.ok(triangles <= 3000, `triângulos ${triangles}`);
      assert.ok(descendants(world.horizon).every((obj) => !world.solidMeshes.includes(obj)));
    });
  }
});

test('comp. 10: o horizonte some junto com o céu no Apagão e na Companhia', () => {
  const { world } = worldFor('arena_01');
  assert.equal(isShown(world.horizon), true);
  world.setChaosBlackout(true);
  assert.equal(isShown(world.horizon), false);
  world.setChaosBlackout(false);
  assert.equal(isShown(world.horizon), true);
  world.company = { bossEnabled: true, hp: 1 };
  world.updateAtmosphere();
  assert.equal(isShown(world.horizon), false);
  world.company = null;
  world.updateAtmosphere();
  assert.equal(isShown(world.horizon), true);
});

// A sombra é achada pela cena: o contrato não fixa o nome da malha dentro de PlayerShadows.
function shadowStage() {
  const { scene, world } = worldFor('arena_01');
  const effects = new Set([world.tracerMesh, world.holeMesh, world.slashMesh, world.dentMesh,
    world.sparkMesh, world.smokeMesh, world.fireMesh, ...descendants(world.horizon)]);
  const meshes = () => descendants(scene).filter((obj) => obj.isInstancedMesh && !effects.has(obj));
  const drawn = () => meshes().filter((mesh) => isShown(mesh) && mesh.count > 0);
  const shadows = () => {
    scene.updateMatrixWorld(true);
    return drawn().flatMap((mesh) => {
      mesh.geometry.computeBoundingBox();
      const matrix = new THREE.Matrix4();
      return Array.from({ length: mesh.count }, (_, row) => {
        mesh.getMatrixAt(row, matrix);
        const bounds = mesh.geometry.boundingBox.clone().applyMatrix4(matrix.premultiply(mesh.matrixWorld));
        const center = bounds.getCenter(new THREE.Vector3());
        return { x: center.x, y: center.y, z: center.z, width: bounds.max.x - bounds.min.x };
      });
    }).filter((shadow) => shadow.width > 1e-3).sort((a, b) => a.x - b.x);
  };
  const calls = [];
  const update = (players, groundY = 0) => world.playerShadows.update(new Map(players.map((p) => [p.id, p])),
    (point) => { calls.push(point); return { x: point.x, y: groundY, z: point.z }; });
  return { scene, world, meshes, drawn, shadows, update, calls };
}
const player = (id, over) => ({ id, alive: true, x: 0, y: 0, z: 0, grounded: true,
  chaosInvisible: false, cloakInvisible: false, ...over });

test('comp. 11: uma sombra por jogador vivo, em uma draw call, no y do jogador no chão e sem raycast', () => {
  const stage = shadowStage();
  stage.update([player('a', { x: -3, z: 2 }), player('b', { x: 4, y: 2.5, z: -1 })]);
  const shadows = stage.shadows();
  assert.equal(shadows.length, 2);
  assert.equal(stage.drawn().length, 1);
  assert.equal(stage.calls.length, 0);
  const expected = [[-3, 0, 2], [4, 2.5, -1]];
  shadows.forEach((s, i) => assert.ok(Math.hypot(s.x - expected[i][0], s.z - expected[i][2]) < 0.05 &&
    Math.abs(s.y - expected[i][1]) < 0.15, JSON.stringify(s)));
});

test('comp. 11: no ar a sombra fica no chão, encolhe com a altura e some a partir de 6 m', () => {
  const stage = shadowStage();
  const at = (height) => {
    stage.update([player('a', { y: 1 + height, grounded: height === 0 })], 1);
    return stage.shadows();
  };
  const [onGround] = at(0);
  const [low] = at(2);
  const [high] = at(5.5);
  assert.ok(Math.abs(low.y - 1) < 0.15 && Math.abs(high.y - 1) < 0.15);
  assert.ok(low.width < onGround.width && high.width < low.width);
  assert.equal(at(6).length, 0);
  assert.equal(at(9).length, 0);
  assert.equal(at(0).length, 1);
});

test('Nunca: jogador morto ou invisível não tem sombra, nem a sombra do quadro anterior', async (t) => {
  for (const [name, hidden] of [['morto', { alive: false }], ['chaosInvisible', { chaosInvisible: true }],
    ['cloakInvisible', { cloakInvisible: true }]]) {
    await t.test(name, () => {
      const stage = shadowStage();
      const visible = player('b', { x: 5 });
      stage.update([player('a', { x: -5 }), visible]);
      assert.equal(stage.shadows().length, 2);
      stage.update([player('a', { x: -5, ...hidden }), visible]);
      const shadows = stage.shadows();
      assert.equal(shadows.length, 1);
      assert.ok(Math.abs(shadows[0].x - 5) < 0.05);
    });
  }
});

test('comp. 11 e Nunca: jogador que sai perde a sombra e a atualização não cria objetos na cena', () => {
  const stage = shadowStage();
  const players = [player('a'), player('b', { x: 3, y: 2, grounded: false })];
  stage.update(players);
  const objects = descendants(stage.scene);
  const [mesh] = stage.drawn();
  const { geometry, material } = mesh;
  for (let frame = 0; frame < 5; frame++) stage.update(players);
  assert.deepEqual(descendants(stage.scene), objects);
  assert.ok(mesh.geometry === geometry && mesh.material === material);
  stage.update([]);
  assert.equal(stage.shadows().length, 0);
});

test('comp. 12: o renderizador da partida usa NeutralToneMapping', () => {
  const source = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  assert.match(source, /this\.renderer\.toneMapping\s*=\s*THREE\.NeutralToneMapping/);
});

test('comp. 13: cada mapa respeita 200 draw calls e 20.000 triângulos sem jogadores', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { drawCalls, triangles } = renderCost(worldFor(id).world.group);
      assert.ok(drawCalls <= 200, `draw calls ${drawCalls}`);
      assert.ok(triangles <= 20000, `triângulos ${triangles}`);
    });
  }
});

test('comp. 14: sem document o World monta as malhas novas sem textura', () => {
  assert.equal(typeof document, 'undefined');
  const { world } = worldFor('arena_01');
  assert.ok(world.floorMesh.isMesh && world.groundDetailMesh.isMesh);
  assert.ok(world.horizon.isObject3D && world.playerShadows);
  assert.ok(!world.floorMesh.material.map && !world.groundDetailMesh.material.map);
});

test('comp. 15: dispose libera as geometrias e os materiais novos', () => {
  const scene = new THREE.Scene();
  const world = new World(scene, MAPS.arena_01);
  world.playerShadows.update(new Map([['a', player('a')]]), (p) => ({ ...p, y: 0 }));
  const shadowMeshes = descendants(scene).filter((obj) => obj.isInstancedMesh && obj.count > 0 &&
    !descendants(world.horizon).includes(obj));
  const meshes = [world.floorMesh, world.groundDetailMesh, ...shadowMeshes,
    ...descendants(world.horizon).filter((obj) => obj.geometry)];
  const resources = new Set(meshes.flatMap((mesh) => [mesh.geometry, mesh.material]));
  const pending = new Set(resources);
  for (const resource of resources) resource.addEventListener('dispose', () => pending.delete(resource));
  world.dispose();
  assert.equal(shadowMeshes.length, 1);
  assert.deepEqual([...pending].map((resource) => resource.type), []);
  assert.deepEqual(descendants(scene).filter((obj) => obj.isMesh), []);
});

test('Nunca: colisores, rampas e spawns não mudam e nenhuma luz liga sombra dinâmica', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { scene, world } = worldFor(id);
      assert.deepEqual(world.getColliders(), buildCollidersFromMap(MAPS[id]));
      assert.deepEqual(world.getRamps(), MAPS[id].ramps ?? []);
      assert.ok(descendants(scene).every((obj) => !obj.castShadow && !obj.receiveShadow));
    });
  }
  assert.equal(JSON.stringify(PLAYABLE_MAP_IDS.map((id) => MAPS[id].spawns)), spawnsBefore);
});

// Atraso de 100 ms: sample(id, agora) lê o instante agora - 100.
function remotePlayer(...states) {
  const interpolator = new StateInterpolator(100);
  for (const [time, y, vy] of states) {
    interpolator.pushSnapshot('a', { x: 0, y, z: 0, vx: 0, vy, vz: 0, yaw: 0, pitch: 0 }, time);
  }
  return interpolator;
}

test('comp. 11 vy remoto: sample devolve o vy com um só estado', () => {
  assert.equal(remotePlayer([1000, 2, 5]).sample('a', 1100).vy, 5);
});

test('comp. 11 vy remoto: sample devolve o vy antes, entre e depois dos estados', async (t) => {
  const cases = [['antes do mais antigo', 1050], ['interpolação', 1150], ['no último estado', 1200], ['extrapolação', 1250]];
  for (const [name, now] of cases) {
    await t.test(name, () => assert.equal(remotePlayer([1000, 2, 5], [1100, 2.5, 5]).sample('a', now).vy, 5));
  }
});

test('comp. 11 vy remoto: jogador parado no chão devolve vy 0', async (t) => {
  const cases = [['um só estado', [[1000, 0, 0]], 1100], ['interpolação', [[1000, 0, 0], [1100, 0, 0]], 1150],
    ['extrapolação', [[1000, 0, 0], [1100, 0, 0]], 1250]];
  for (const [name, states, now] of cases) {
    await t.test(name, () => assert.equal(remotePlayer(...states).sample('a', now).vy, 0));
  }
});

test('comp. 11 vy remoto: entre dois estados vale o vy de b; se o de b é 0, vale o de a', async (t) => {
  const cases = [['pouso: b parado usa o de a', -5, 0, -5], ['b diferente de 0 vale o de b', 3, 7, 7], ['os dois 0', 0, 0, 0]];
  for (const [name, a, b, expected] of cases) {
    await t.test(name, () => assert.equal(remotePlayer([1000, 2, a], [1100, 2, b]).sample('a', 1150).vy, expected));
  }
});

test('comp. 11: jogador remoto airborne com grounded verdadeiro tem a sombra no chão', () => {
  const stage = shadowStage();
  stage.update([player('a', { y: 3, grounded: true, airborne: true })]);
  const shadows = stage.shadows();
  assert.equal(shadows.length, 1);
  assert.ok(Math.abs(shadows[0].y) < 0.15, `sombra em y ${shadows[0].y}`);
});

test('comp. 11: _updateRemotePlayers marca airborne com vy diferente de 0 e desmarca com vy 0', () => {
  let vy = 0;
  const remote = { id: 'a', alive: true, isLocal: false, setGlueVisual: () => {}, updateVisuals: () => {} };
  const game = Object.create(Game.prototype);
  Object.assign(game, {
    camera: new THREE.PerspectiveCamera(), world: { getColliders: () => [] }, players: new Map([['a', remote]]),
    interpolator: { sample: () => ({ x: 0, y: 2, z: 0, vx: 0, vy, vz: 0, yaw: 0, pitch: 0 }) }, _gameTimeMs: 0,
  });
  for (const [speed, expected] of [[4, true], [0, false], [-4, true], [0, false]]) {
    vy = speed;
    game._updateRemotePlayers(1000, 1 / 60);
    assert.equal(Boolean(remote.airborne), expected, `vy ${speed}`);
  }
});

// _startLoop precisa de navegador; o teste confere o texto do método, não a execução.
test('comp. 11: o laço da partida atualiza as sombras dos jogadores', () => {
  assert.match(Game.prototype._startLoop.toString(), /playerShadows\.update\(\s*this\.players\b/);
});

test('comp. 11: Game._clearPlayers apaga todas as sombras', () => {
  const stage = shadowStage();
  const players = [player('a', { disposeVisuals: () => {} }), player('b', { x: 3, disposeVisuals: () => {} })];
  stage.update(players);
  assert.equal(stage.shadows().length, 2);
  const game = Object.create(Game.prototype);
  Object.assign(game, { world: stage.world, players: new Map(players.map((p) => [p.id, p])),
    _clearLocalDeathRagdoll: () => {} });
  game._clearPlayers();
  assert.equal(stage.shadows().length, 0);
});

function installFakeDocument(t) {
  const gradient = { addColorStop: () => {} };
  const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.abs(w * h) * 4) });
  const context = () => new Proxy({ getImageData: (x, y, w, h) => pixels(w, h), createImageData: pixels,
    measureText: () => ({ width: 0 }) }, { get: (target, key) => (key in target ? target[key] : () => gradient) });
  globalThis.document = { createElement: () => ({ width: 300, height: 150, getContext: context, toDataURL: () => '' }) };
  t.after(() => { delete globalThis.document; });
}

const luminance = (color) => 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;

test('comp. 9, 12 e 15: com textura, o chão cabe em 1024x1024, darkStone clareia e dispose descarta a textura', (t) => {
  installFakeDocument(t);
  const world = new World(new THREE.Scene(), MAPS.arena_01);
  const texture = world.groundDetailMesh.material.map;
  assert.ok(texture?.isTexture, 'chão sem textura');
  assert.ok(texture.image.width <= 1024 && texture.image.height <= 1024, `${texture.image.width}x${texture.image.height}`);
  assert.ok(luminance(world.materials.darkStone.color) > luminance(new THREE.Color(0x465260)),
    `darkStone ${world.materials.darkStone.color.getHexString()}`);
  let disposed = 0;
  texture.addEventListener('dispose', () => { disposed++; });
  world.dispose();
  assert.ok(disposed >= 1, 'textura do chão não descartada');
});

test('comp. 10: o disco solar é filho de skyDome e some com ele no Apagão', () => {
  const { world } = worldFor('arena_01');
  world.group.updateMatrixWorld(true);
  const discs = descendants(world.group).filter((obj) => obj.geometry?.type === 'CircleGeometry' &&
    obj.getWorldPosition(new THREE.Vector3()).length() > 100 && !descendants(world.horizon).includes(obj));
  assert.ok(discs.length > 0 && discs.every((disc) => descendants(world.skyDome).includes(disc)));
  world.setChaosBlackout(true);
  const hidden = discs.every((disc) => !isShown(disc));
  world.setChaosBlackout(false);
  assert.ok(hidden, 'disco solar visível no Apagão');
  assert.ok(discs.every(isShown));
});
