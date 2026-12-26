// Task 45: a Cidade sobre o Labirinto. O Caçador (comp. 16) fica em maze_map_hunter.test.js, porque é lento.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import { MAPS, PLAYABLE_MAP_IDS, PLAYER } from '../src/config.js';
import { findTeamSpawns } from '../src/coup_arena.js';
import { pickCoupPlaces } from '../src/coup_places.js';
import { addFlagTower } from '../src/flag_mode.js';
import { getMapVisual } from '../src/map_visuals.js';
import { buildCollidersFromMap, hasLineOfSight, stepPlayerPhysics } from '../src/physics.js';
import { createMapPreviewDataURL } from '../src/textures.js';
import { World } from '../src/world.js';
import { findZoneSpots } from '../src/zone_spots.js';
import { distanceToBox, groupTouching, isInRect, isStandingRoom, overlap, recordPreviewShapes,
  toBox, walkNetwork } from './map_sightlines.js';
import { CITY_Y, listBridges, listNarrowSpots, listRooms, coverFreeSquares, makeGrid, measureCityFloor,
  measureCitySightlines, measureCuts, measureGroundFloor, measureWalls } from './maze_checks.js';

const map = () => {
  assert.ok(MAPS.maze_city, 'MAPS.maze_city não existe');
  return MAPS.maze_city;
};
const once = (make) => {
  let value;
  return () => (value ??= make());
};
const colliders = once(() => buildCollidersFromMap(map()));
const solids = once(() => colliders().slice(4));
const walls = once(() => measureWalls(map()));
const rooms = once(() => listRooms(walls()));
const ground = once(() => measureGroundFloor(map()));
const city = once(() => measureCityFloor(map()));
const network = once(() => walkNetwork(map()));
const places = once(() => [...network().nodes.values()]);
const idAt = (p, y = p.y) => network().idOf(p.x, y, p.z);
const isWalkable = (x, z, y) => network().nodes.has(network().idOf(x, y, z));
const world = once(() => {
  const scene = new THREE.Scene();
  return { scene, world: new World(scene, map()) };
});
const isAtCity = (p) => Math.abs(p.y - CITY_Y) < 0.05;
const isAtGround = (p) => Math.abs(p.y) < 0.05;
const QUARTERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

// ---- Decisões e comp. 20 ----

test('comp. 20: maze_city é o 12º mapa, no fim da lista, com nome, 100 m e resumo', () => {
  assert.equal(PLAYABLE_MAP_IDS.length, 12);
  assert.equal(PLAYABLE_MAP_IDS.at(-1), 'maze_city');
  assert.deepEqual([map().id, map().name, map().size], ['maze_city', 'Cidade sobre o Labirinto', 100]);
  assert.ok(map().summary.startsWith('100×100'), map().summary);
});

test('decisão: duas cargas do jogo montam o mesmo mapa', () => {
  const script = "const { MAPS } = await import('./src/config.js'); process.stdout.write(JSON.stringify(MAPS.maze_city ?? null));";
  const load = () => execFileSync(process.execPath, ['--input-type=module', '-e', script],
    { cwd: new URL('..', import.meta.url), encoding: 'utf8', maxBuffer: 1 << 26 });
  const first = load();
  assert.ok(first.length > 1000, 'mapa vazio');
  assert.equal(createHash('sha256').update(load()).digest('hex'), createHash('sha256').update(first).digest('hex'));
});

// ---- Provas das medidas, com mapas falsos ----

const fakeMap = (obstacles, size = 40) => ({ id: 'fake', size, wallHeight: 12, wallThickness: 1, ramps: [], obstacles });
const wall = (minX, maxX, minZ, maxZ, h = CITY_Y) => ({ x: (minX + maxX) / 2, y: h / 2, z: (minZ + maxZ) / 2,
  w: maxX - minX, h, d: maxZ - minZ, mat: 'brick' });
// Quatro blocos de 14 m separados por corredores de 4 m: tudo em anel.
const LOOPS = [-16, 2].flatMap((x) => [-16, 2].map((z) => wall(x, x + 14, z, z + 14)));

test('prova: a medida aceita um labirinto em anéis, sem vão estreito e sem sala', () => {
  const fake = fakeMap(LOOPS);
  const cuts = measureCuts(measureGroundFloor(fake));
  assert.ok(cuts.deepest.depth <= 8.5 && cuts.deadEnds.length === 0, JSON.stringify(cuts.deepest));
  assert.deepEqual(listNarrowSpots(measureWalls(fake), 2.9), []);
  assert.equal(listRooms(measureWalls(fake)).length, 0);
});

test('prova: a medida pega o caminho único, o beco longo, o corredor estreito e o muro baixo', () => {
  const single = fakeMap([wall(-1, 1, -20, -2), wall(-1, 1, 2, 20)]);
  assert.ok(measureCuts(measureGroundFloor(single)).deepest.depth > 8.5, 'uma passagem só');
  // Beco de 14 m aberto só para o sul, num mapa de resto livre.
  const deadEnd = fakeMap([wall(-3, -2, -12, 2), wall(2, 3, -12, 2), wall(-3, 3, -13, -12)]);
  assert.ok(measureCuts(measureGroundFloor(deadEnd)).deepest.depth > 8.5, 'beco de 14 m');
  assert.ok(listNarrowSpots(measureWalls(fakeMap([wall(-6, -1, -6, 6), wall(1, 6, -6, 6)])), 2.9).length > 0);
  assert.equal(measureWalls(fakeMap([wall(-5, 5, -1, 1, 3)])).walls.some(Boolean), false);
});

test('prova: a medida da cidade acusa linhas longas e não vê buraco num piso inteiro', () => {
  const slab = { x: 0, y: 6.8, z: 0, w: 40, h: 0.4, d: 40, mat: 'concrete' };
  const floor = fakeMap([slab]);
  assert.ok(measureCitySightlines(floor).farShare > 0.2);
  assert.deepEqual([measureCityFloor(floor).share, measureCityFloor(floor).holes.length], [1, 0]);
});

// ---- O labirinto ----

test('comp. 1: muros do chão ao piso da cidade ocupam os 16 setores do mapa', () => {
  const { grid, walls: mask } = walls();
  for (let sx = 0; sx < 4; sx++) {
    for (let sz = 0; sz < 4; sz++) {
      let total = 0;
      let solid = 0;
      for (let c = 0; c < mask.length; c++) {
        if (Math.floor(grid.at(Math.floor(c / grid.side)) / 25 + 2) !== sx ||
            Math.floor(grid.at(c % grid.side) / 25 + 2) !== sz) continue;
        total++;
        solid += mask[c];
      }
      const share = solid / total;
      assert.ok(share >= 0.08 && share <= 0.7, `setor ${sx},${sz}: ${(share * 100).toFixed(0)}% de muro`);
    }
  }
});

test('comp. 1: fora das rampas e das salas ninguém anda em cima de muro baixo', () => {
  const nearRect = (p, r, margin) => isInRect({ minX: r.minX - margin, maxX: r.maxX + margin,
    minZ: r.minZ - margin, maxZ: r.maxZ + margin }, p.x, p.z);
  const climbed = places().filter((p) => p.y > 0.9 && p.y < 6 &&
    !map().ramps.some((r) => nearRect(p, r, 1)) && !rooms().some((r) => nearRect(p, r, 1)));
  assert.deepEqual(climbed.slice(0, 3), [], `${climbed.length} lugares entre o chão e a cidade`);
});

test('comp. 2: os corredores têm 3 m ou mais e, fora das salas e subidas, 4,5 m ou menos', () => {
  const narrow = listNarrowSpots(walls(), 2.9).filter((spot) => spot.area >= 1 && !rooms().some((r) => isInRect(r, spot.x, spot.z)) &&
    !map().ramps.some((r) => distanceToBox(r, spot.x, spot.z) < 1));
  assert.deepEqual(narrow.slice(0, 3), [], `${narrow.length} trechos estreitos`);
  const { grid, walls: mask } = walls();
  const allowed = grid.blank();
  for (const room of rooms()) grid.paint(allowed, room, 1, 0.5);
  for (const ramp of map().ramps) grid.paint(allowed, ramp, 1, 3);
  const wide = coverFreeSquares(grid, mask, 5.25);
  const outside = [...wide.keys()].filter((c) => wide[c] && !allowed[c]);
  assert.ok(outside.length * grid.cell ** 2 <= 4, `${(outside.length * grid.cell ** 2).toFixed(0)} m² largos demais, ` +
    `perto de ${grid.at(Math.floor(outside[0] / grid.side))},${grid.at(outside[0] % grid.side)}`);
});

test('comp. 2 e 3: há 2 caminhos entre os corredores e no máximo 8 becos de até 8 m', () => {
  const { pockets, deepest, deadEnds } = measureCuts(ground());
  assert.deepEqual(pockets, [], 'áreas do chão fechadas');
  assert.ok(deepest.depth <= 8.5, `fechar ${deepest.x},${deepest.z} separa ${deepest.depth} m de fundo em ${deepest.at}`);
  assert.ok(deadEnds.length <= 8, `${deadEnds.length} becos: ${deadEnds.slice(0, 9).map((r) => `${r.minX},${r.minZ}`)}`);
});

test('comp. 4: há de 5 a 8 salas de 8 m, cada uma com peças diferentes', () => {
  const found = rooms();
  assert.ok(found.length >= 5 && found.length <= 8, `${found.length} salas`);
  const looks = found.map((room) => map().obstacles
    .filter((o) => o.y - o.h / 2 < 6 && isInRect(room, o.x, o.z) && !(o.y + o.h / 2 >= 6.5 && Math.max(o.w, o.d) > 1.6))
    .map((o) => `${o.mat}:${o.color ?? ''}:${o.w.toFixed(1)}x${o.h.toFixed(1)}x${o.d.toFixed(1)}`).sort().join('|'));
  assert.ok(looks.every((look) => look), 'sala vazia');
  assert.equal(new Set(looks).size, looks.length, 'salas iguais');
});

test('comp. 5: cada quarto do labirinto tem uma cor acesa que os outros quase não têm', () => {
  const { world: built } = world();
  built.group.updateMatrixWorld(true);
  const hues = QUARTERS.map(() => new Array(12).fill(0));
  const color = new THREE.Color();
  const point = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  built.group.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.visible || !mesh.material?.isMeshBasicMaterial) return;
    const { position, color: paint } = mesh.geometry.attributes;
    for (let n = 0; n < (mesh.isInstancedMesh ? mesh.count : 1); n++) {
      if (mesh.isInstancedMesh) mesh.getMatrixAt(n, matrix); else matrix.identity();
      matrix.premultiply(mesh.matrixWorld);
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(matrix);
        if (point.y <= 0 || point.y >= 6.5 || Math.abs(point.x) > 50 || Math.abs(point.z) > 50) continue;
        color.copy(mesh.material.color);
        if (mesh.material.vertexColors && paint) color.multiply(new THREE.Color().fromBufferAttribute(paint, i));
        if (mesh.instanceColor) color.multiply(new THREE.Color().fromArray(mesh.instanceColor.array, n * 3));
        const hsl = color.clone().convertLinearToSRGB().getHSL({});
        if (hsl.s < 0.45 || hsl.l < 0.2 || hsl.l > 0.85) continue;
        hues[QUARTERS.findIndex(([sx, sz]) => sx * point.x >= 0 && sz * point.z >= 0)][Math.floor(hsl.h * 12) % 12]++;
      }
    }
  });
  hues.forEach((quarter, q) => assert.ok(quarter.some((count, hue) => count >= 24 &&
    hues.every((other, o) => o === q || other[hue] <= count / 4)), `quarto ${QUARTERS[q]}: ${quarter}`));
});

// ---- A cidade ----

test('comp. 7: a cidade cobre de 60% a 80% do mapa, a 7 m', () => {
  const { share } = city();
  assert.ok(share >= 0.6 && share <= 0.8, `${(share * 100).toFixed(1)}%`);
  assert.ok(places().filter(isAtCity).length * 0.16 >= 2500, 'menos de 2500 m² de piso andável a 7 m');
});

const cityBoxes = once(() => map().obstacles.map(toBox).filter((b) => b.minY >= CITY_Y - 0.05));
const buildings = once(() => groupTouching(cityBoxes().filter((b) => b.maxY >= CITY_Y + 2.3), 0.1));
const boundsXZ = (group) => ({ minX: Math.min(...group.map((b) => b.minX)), maxX: Math.max(...group.map((b) => b.maxX)),
  minZ: Math.min(...group.map((b) => b.minZ)), maxZ: Math.max(...group.map((b) => b.maxZ)) });

test('comp. 7: há 12 casas ou mais, 6 ou mais com telhado e gente dentro', () => {
  const houses = buildings().map(boundsXZ).filter((a) => Math.min(a.maxX - a.minX, a.maxZ - a.minZ) >= 3);
  assert.ok(houses.length >= 12, `${houses.length} casas`);
  const roofs = groupTouching(cityBoxes().filter((b) => b.h <= 1.5 && b.minY >= CITY_Y + 2.2), 0.3)
    .filter((group) => group.reduce((sum, b) => sum + b.w * b.d, 0) >= 12 &&
      places().filter((p) => isAtCity(p) && group.some((b) => isInRect(b, p.x, p.z))).length >= 20);
  assert.ok(roofs.length >= 6, `${roofs.length} casas em que se entra`);
});

test('comp. 7: há torre de 20 m, monumento em praça central e ruas de 4 a 7 m', () => {
  assert.ok(solids().some((b) => b.maxY >= CITY_Y + 20), 'sem torre de 20 m acima do piso');
  const monument = buildings().some((group) => {
    const a = boundsXZ(group);
    const [x, z] = [(a.minX + a.maxX) / 2, (a.minZ + a.maxZ) / 2];
    return Math.abs(x) <= 15 && Math.abs(z) <= 15 && Math.max(a.maxX - a.minX, a.maxZ - a.minZ) <= 7 &&
      Array.from({ length: 16 }, (_, k) => k * (Math.PI / 8))
        .filter((angle) => isWalkable(x + Math.cos(angle) * 6, z + Math.sin(angle) * 6, CITY_Y)).length >= 10;
  });
  assert.ok(monument, 'sem monumento em praça central');
  const blocking = solids().filter((b) => b.maxY >= CITY_Y + 1.5 && b.minY <= CITY_Y + 1.5);
  const span = (p, dx, dz) => blocking.reduce((near, b) => {
    const across = dx ? p.z > b.minZ && p.z < b.maxZ : p.x > b.minX && p.x < b.maxX;
    const ahead = dx ? (dx > 0 ? b.minX - p.x : p.x - b.maxX) : (dz > 0 ? b.minZ - p.z : p.z - b.maxZ);
    return across && ahead >= 0 ? Math.min(near, ahead) : near;
  }, Infinity);
  const streets = places().filter((p, i) => isAtCity(p) && i % 6 === 0).filter((p) => {
    const narrowest = Math.min(span(p, 1, 0) + span(p, -1, 0), span(p, 0, 1) + span(p, 0, -1));
    return narrowest >= 4 && narrowest <= 7;
  });
  assert.ok(streets.length >= 300, `${streets.length} pontos de rua`);
});

test('comp. 8: há 3 pontes ou mais sobre vãos abertos para o labirinto', () => {
  const bridges = listBridges(city(), (x, z) => isWalkable(x, z, CITY_Y));
  assert.ok(bridges.length >= 3, `${bridges.length} pontes`);
});

test('comp. 8: as três pontes se atravessam andando, nos dois sentidos, sem pulo', () => {
  // Tabuleiro: ponte estreita de 10 m ou mais.
  const decks = listBridges(city(), (x, z) => isWalkable(x, z, CITY_Y))
    .filter((r) => Math.max(r.w, r.d) >= 10 && Math.min(r.w, r.d) <= 5);
  assert.ok(decks.length >= 3, `${decks.length} pontes compridas`);
  const blocked = [];
  for (const deck of decks) {
    const alongX = deck.w > deck.d;
    const ends = [alongX ? deck.minX - 0.8 : deck.minZ - 0.8, alongX ? deck.maxX + 0.8 : deck.maxZ + 0.8];
    const middle = alongX ? (deck.minZ + deck.maxZ) / 2 : (deck.minX + deck.maxX) / 2;
    for (const [from, to] of [ends, [ends[1], ends[0]]]) {
      const ahead = Math.sign(to - from);
      const state = { x: alongX ? from : middle, y: CITY_Y, z: alongX ? middle : from,
        yaw: alongX ? -ahead * (Math.PI / 2) : (ahead > 0 ? Math.PI : 0), vx: 0, vy: 0, vz: 0, grounded: true };
      let lowest = state.y;
      const far = () => (alongX ? state.x : state.z);
      for (let i = 0; i < 600 && (to - far()) * ahead > 0; i++) {
        stepPlayerPhysics(state, { moveX: 0, moveZ: 1 }, colliders(), 1 / 60, PLAYER, map().ramps,
          { arenaHalfSize: 50, groundHoles: map().groundHoles });
        lowest = Math.min(lowest, state.y);
      }
      if ((to - far()) * ahead > 0 || lowest < CITY_Y - 0.1) blocked.push({ from, middle, parou: [state.x, state.y, state.z] });
    }
  }
  assert.deepEqual(blocked, []);
});

test('comp. 9: há de 8 a 12 buracos de 3 a 6 m, com borda visível', () => {
  const { holes } = city();
  assert.ok(holes.length >= 8 && holes.length <= 12, `${holes.length} buracos`);
  const all = map().obstacles.map(toBox);
  const floorArea = new Map();
  for (const b of all.filter((b) => Math.abs(b.maxY - CITY_Y) < 0.02)) floorArea.set(b.mat, (floorArea.get(b.mat) ?? 0) + b.w * b.d);
  const [floorMat] = [...floorArea].sort((a, b) => b[1] - a[1])[0] ?? [];
  const rims = all.filter((b) => b.maxY >= CITY_Y - 0.02 && b.maxY <= CITY_Y + 1.6 && b.minY >= CITY_Y - 1 &&
    (b.mat !== floorMat || b.maxY >= CITY_Y + 0.08));
  for (const hole of holes) {
    const strips = [{ ...hole, minX: hole.minX - 0.6, maxX: hole.minX }, { ...hole, minX: hole.maxX, maxX: hole.maxX + 0.6 },
      { ...hole, minZ: hole.minZ - 0.6, maxZ: hole.minZ }, { ...hole, minZ: hole.maxZ, maxZ: hole.maxZ + 0.6 }];
    const edged = strips.filter((s) => rims.some((b) => overlap(s, b, 'X') > 0.05 && overlap(s, b, 'Z') > 0.05));
    assert.ok(edged.length >= 2, `buraco em ${hole.minX},${hole.minZ}: borda em ${edged.length} lados`);
  }
});

test('comp. 9: quem cai em cada buraco chega vivo ao chão do labirinto e anda dali', () => {
  const { grid, holes } = city();
  assert.ok(holes.length >= 8, `${holes.length} buracos`);
  for (const hole of holes) {
    // O ponto aberto mais afastado das bordas.
    const clearance = (c) => {
      const [x, z] = [grid.at(Math.floor(c / grid.side)), grid.at(c % grid.side)];
      return Math.min(...solids().filter((b) => b.minY < CITY_Y && b.maxY > CITY_Y - 0.5).map((b) => distanceToBox(b, x, z)), 3);
    };
    const best = hole.cells.filter((_, i) => i % 4 === 0).map((c) => [clearance(c), c]).sort((a, b) => b[0] - a[0])[0][1];
    const state = { x: grid.at(Math.floor(best / grid.side)), y: CITY_Y + 0.2, z: grid.at(best % grid.side),
      yaw: 0, vx: 0, vy: 0, vz: 0, grounded: false };
    for (let i = 0; i < 240; i++) {
      stepPlayerPhysics(state, { moveX: 0, moveZ: 0 }, colliders(), 1 / 60, PLAYER, map().ramps,
        { arenaHalfSize: 50, groundHoles: map().groundHoles, waterZones: map().waterZones });
    }
    assert.ok(state.grounded && state.y > -0.05 && state.y < 3, `buraco em ${hole.minX},${hole.minZ}: parou a ${state.y}`);
  }
});

test('comp. 10: em cima, no máximo 20% das linhas de visão passam de 30 m', () => {
  const { samples, farShare } = measureCitySightlines(map());
  assert.ok(samples >= 150, `${samples} pontos de amostra`);
  assert.ok(farShare <= 0.2, `${(farShare * 100).toFixed(1)}%`);
});

// ---- Ligação entre os andares ----

const stairs = once(() => {
  const { nodes, out, idOf } = network();
  return map().ramps.filter((r) => Math.abs(r.yLow) <= 0.05).map((ramp) => {
    const [x, z] = { '+x': [ramp.minX - 0.4, (ramp.minZ + ramp.maxZ) / 2], '-x': [ramp.maxX + 0.4, (ramp.minZ + ramp.maxZ) / 2],
      '+z': [(ramp.minX + ramp.maxX) / 2, ramp.minZ - 0.4], '-z': [(ramp.minX + ramp.maxX) / 2, ramp.maxZ + 0.4] }[ramp.dir];
    return { ramp, x, z, foot: idOf(x, 0, z), width: ramp.dir.endsWith('x') ? ramp.maxZ - ramp.minZ : ramp.maxX - ramp.minX };
  }).filter(({ ramp, foot }) => {
    // A subida sai do pé da rampa e chega à cidade sem voltar ao chão.
    const around = { minX: ramp.minX - 0.5, maxX: ramp.maxX + 0.5, minZ: ramp.minZ - 0.5, maxZ: ramp.maxZ + 0.5 };
    const seen = new Set(nodes.has(foot) ? [foot] : []);
    for (const node of seen) {
      if (isAtCity(nodes.get(node))) return true;
      for (const next of out.get(node)) {
        const p = nodes.get(next);
        if (p.y > 0.5 || isInRect(around, p.x, p.z)) seen.add(next);
      }
    }
    return false;
  });
});

test('comp. 11: há 8 subidas largas ou mais, nos quatro quartos', () => {
  const wide = stairs().filter((s) => s.width >= 2.4);
  assert.ok(wide.length >= 8, `${wide.length} subidas de 2,4 m`);
  assert.ok(QUARTERS.every(([sx, sz]) => wide.some((s) => sx * s.x > 0 && sz * s.z > 0)), 'quarto sem subida');
});

test('comp. 11: de qualquer ponto do labirinto a subida fica a 35 m de caminho ou menos', () => {
  assert.ok(stairs().length > 0, 'sem subida');
  const walkTo = network().distancesTo(stairs().map((s) => s.foot));
  const far = [...network().nodes].filter(([node, p]) => isAtGround(p) && !(walkTo.get(node) <= 35));
  assert.deepEqual(far.slice(0, 3).map(([node, p]) => [p.x, p.z, walkTo.get(node)]), [], `${far.length} pontos longe`);
});

test('comp. 11: cada subida leva a pessoa até o alto da rampa, sem pulo', () => {
  const yaws = { '+x': -Math.PI / 2, '-x': Math.PI / 2, '+z': Math.PI, '-z': 0 };
  const stuck = stairs().filter(({ ramp, x, z }) => {
    const state = { x, y: 0, z, yaw: yaws[ramp.dir], vx: 0, vy: 0, vz: 0, grounded: true };
    for (let i = 0; i < 600; i++) {
      stepPlayerPhysics(state, { moveX: 0, moveZ: 1 }, colliders(), 1 / 60, PLAYER, map().ramps,
        { arenaHalfSize: 50, groundHoles: map().groundHoles });
      if (state.grounded && state.y >= ramp.yHigh - 0.2) return false;
    }
    return true;
  });
  assert.deepEqual(stuck.map((s) => [s.x, s.z]), []);
});

test('comp. 12: todo chão livre é alcançável e nenhum lugar fica sem volta', () => {
  const { nodes, out, spawn } = network();
  const unreached = [];
  for (let x = -49; x < 50; x += 2) {
    for (let z = -49; z < 50; z += 2) {
      if (isStandingRoom(colliders(), x, z, 0.65) && map().ramps.every((r) => distanceToBox(r, x, z) > 0.65) &&
          !isWalkable(x, z, 0)) unreached.push([x, z]);
    }
  }
  assert.deepEqual(unreached.slice(0, 3), [], `${unreached.length} pontos do chão fechados`);
  const into = new Map();
  for (const [from, next] of out) for (const to of next) (into.get(to) ?? into.set(to, []).get(to)).push(from);
  const back = new Set([spawn]);
  for (const node of back) for (const from of into.get(node) ?? []) back.add(from);
  const trapped = [...nodes].filter(([node]) => !back.has(node));
  assert.deepEqual(trapped.slice(0, 3).map(([, p]) => p), [], `${trapped.length} lugares sem volta`);
});

// ---- Regras do jogo ----

const teams = once(() => pickCoupPlaces(map().spawns, []));

test('comp. 13: os nascimentos dos times ficam na cidade, opostos, com cobertura e sem se verem', () => {
  const { attack, defense } = teams();
  assert.deepEqual([attack.y, defense.y], [CITY_Y, CITY_Y]);
  assert.ok(attack.x * defense.x + attack.z * defense.z < 0, 'não são lados opostos');
  assert.ok(Math.hypot(attack.x - defense.x, attack.z - defense.z) >= 50, 'times perto');
  const cover = solids().filter((b) => b.minY <= CITY_Y + 0.5 && b.maxY >= CITY_Y + 1);
  for (const team of [attack, defense]) {
    assert.ok(cover.some((b) => distanceToBox(b, team.x, team.z) <= 8), `sem cobertura em ${team.x},${team.z}`);
  }
  assert.ok(!hasLineOfSight(attack.x, attack.y + 1.6, attack.z, defense.x, defense.y + 1.6, defense.z, colliders()));
});

test('comp. 13: os outros nascimentos se dividem entre os andares e todos têm chão', () => {
  const { attack, defense } = teams();
  const others = map().spawns.filter((s) => s !== attack && s !== defense);
  assert.ok(others.some((s) => s.y === 0) && others.some((s) => s.y === CITY_Y), `alturas ${others.map((s) => s.y)}`);
  assert.deepEqual(map().spawns.filter((s) => !network().nodes.has(idAt(s))), []);
});

test('comp. 14: o mata-mata só sorteia nascimentos com chão alcançável', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const points = Array.from({ length: 200 }, () => world().world.getRandomSpawnPoint([], null, random));
  assert.deepEqual(points.filter((p) => !network().nodes.has(idAt(p, p.y ?? 0))).slice(0, 3), []);
});

test('comp. 14: a zona tem 20 lugares ou mais, todos em chão alcançável', () => {
  const spots = findZoneSpots(map());
  assert.ok(spots.length >= 20, `${spots.length} lugares`);
  assert.deepEqual(spots.filter((s) => !network().nodes.has(idAt(s))).slice(0, 3), []);
});

test('comp. 14: a torre da bandeira fica num lugar livre e se sobe nela a pé', () => {
  const flagged = addFlagTower(map());
  const { x, y, z } = flagged.flagTower;
  const base = y - 4.7;
  const added = flagged.obstacles.slice(map().obstacles.length).map(toBox);
  const ramp = flagged.ramps.at(-1);
  const old = map().obstacles.filter((o) => !o.noCollision).map(toBox);
  const hits = old.filter((b) => added.some((a) => ['X', 'Y', 'Z'].every((axis) => overlap(a, b, axis) > 0.05)) ||
    (overlap(ramp, b, 'X') > 0.05 && overlap(ramp, b, 'Z') > 0.05 && b.maxY > base + 0.05 && b.minY < ramp.yHigh - 0.05));
  assert.deepEqual(hits.slice(0, 3).map((b) => b.key), [], `${hits.length} blocos na área da torre`);
  assert.ok(isWalkable(x, z - 10.45, base), `pé da torre sem acesso em ${x},${base},${z - 10.45}`);
  const body = { x, y: base, z: z - 10.45, yaw: Math.PI, grounded: true, vx: 0, vy: 0, vz: 0 };
  const boxes = buildCollidersFromMap(flagged);
  for (let i = 0; i < 180 && body.z < z - 0.5; i++) {
    stepPlayerPhysics(body, { moveX: 0, moveZ: 1 }, boxes, 1 / 60, PLAYER, flagged.ramps);
  }
  assert.ok(Math.abs(body.y - y) < 0.15 && Math.abs(body.z - z) < 1, `parou em ${body.y},${body.z}`);
});

test('comp. 14: no Golpe de Estado cada time nasce junto, na cidade, em chão alcançável', () => {
  const { attack, defense } = teams();
  for (const [team, enemy] of [[attack, defense], [defense, attack]]) {
    const spots = findTeamSpawns(map(), team, 6, enemy);
    assert.equal(new Set(spots.map((s) => `${s.x},${s.z}`)).size, 6);
    assert.deepEqual(spots.filter((s) => s.y !== CITY_Y || !network().nodes.has(idAt(s))), []);
  }
});

test('comp. 15: uma Seção fica na praça e a outra numa sala, com as distâncias medidas a pé', () => {
  const sites = [...(map().coupSites ?? [])].sort((a, b) => b.y - a.y);
  assert.equal(sites.length, 2);
  const [square, room] = sites;
  assert.deepEqual([square.y, room.y], [CITY_Y, 0]);
  assert.ok(Math.hypot(square.x, square.z) <= 20, 'Seção de cima fora da praça central');
  assert.ok(rooms().some((r) => isInRect(r, room.x, room.z)), 'Seção de baixo fora de uma sala');
  const { distancesTo } = network();
  const apart = distancesTo([idAt(room)]).get(idAt(square));
  assert.ok(apart >= 30 && apart <= 80, `${apart} m a pé entre as Seções`);
  const { attack, defense } = teams();
  for (const site of sites) {
    const walkTo = distancesTo([idAt(site)]);
    const gap = Math.abs(walkTo.get(idAt(attack)) - walkTo.get(idAt(defense)));
    assert.ok(gap <= 6, `Seção em ${site.y} m: diferença a pé de ${gap.toFixed(1)}`);
    const near = solids().filter((b) => b.maxY > site.y + 0.05 && b.minY < site.y + PLAYER.HEIGHT &&
      distanceToBox(b, site.x, site.z) < 3.5 - 1e-6 &&
      ![b.minX, b.maxX].every((x) => [b.minZ, b.maxZ].every((z) => Math.hypot(x - site.x, z - site.z) <= 3.5 + 1e-6)));
    assert.equal(near.length, 0, `Seção em ${site.y} m: disco ocupado`);
    for (const team of [attack, defense]) {
      assert.ok(!hasLineOfSight(team.x, team.y + 1.6, team.z, site.x, site.y + 1.6, site.z, colliders()),
        `Seção em ${site.y} m à vista do nascimento`);
    }
  }
});

// Lugares da cidade longe das bordas, para soltar coisas.
const citySamples = () => places().filter((p) => isAtCity(p) && isStandingRoom(
  solids().map((b) => ({ ...b, minY: b.minY - CITY_Y, maxY: b.maxY - CITY_Y })), p.x, p.z, 0.6)).filter((_, i) => i % 700 === 0);

test('comp. 17: corpo, item e bandeira caídos ficam no piso de onde caíram', () => {
  const built = world().world;
  const above = citySamples();
  assert.ok(above.length >= 8, `${above.length} amostras`);
  assert.deepEqual(above.filter((p) => Math.abs(built.getGroundBelow(p).y - CITY_Y - 0.05) > 0.1).slice(0, 3), []);
  const below = places().filter((p) => isAtGround(p) && isStandingRoom(solids(), p.x, p.z, 0.6) &&
    map().ramps.every((r) => distanceToBox(r, p.x, p.z) > 1)).filter((_, i) => i % 700 === 0);
  assert.deepEqual(below.filter((p) => Math.abs(built.getGroundBelow({ ...p, y: 1 }).y - 0.05) > 0.1).slice(0, 3), []);
});

test('comp. 17: granada e foguete param no piso da cidade e passam pelo buraco', () => {
  const built = world().world;
  const throwDown = (p, id) => {
    built.spawnGrenade({ id, shooterId: 'a', grenadeType: 'frag', origin: { x: p.x, y: CITY_Y + 2, z: p.z },
      velocity: { x: 0, y: -12, z: 0 }, fuse: 30 });
    for (let i = 0; i < 240; i++) built.stepGrenades(1 / 60);
    const { y } = built.grenades.get(id);
    built.removeGrenade(id);
    return y;
  };
  const above = citySamples().slice(0, 8);
  above.forEach((p, i) => {
    const y = throwDown(p, `g${i}`);
    assert.ok(y > CITY_Y - 0.05 && y < CITY_Y + 1, `granada em ${p.x},${p.z} parou a ${y}`);
    built.spawnRocket({ id: `r${i}`, shooterId: 'a', ownerDeaths: 0, weaponId: 'rpg', origin: { x: p.x, y: CITY_Y + 1.5, z: p.z },
      direction: { x: 0, y: -1, z: 0 }, speed: 30, splashRadius: 4, damage: 1 });
    let hit;
    for (let step = 0; step < 60 && !hit; step++) built.stepRockets(1 / 60, new Map(), (rocket, point) => { hit = point; });
    built.removeRocket(`r${i}`);
    assert.ok(hit && Math.abs(hit.y - CITY_Y) < 0.35, `foguete em ${p.x},${p.z}: ${hit?.y}`);
  });
  const { holes } = city();
  assert.ok(holes.length >= 8, `${holes.length} buracos`);
  const stopped = holes.flatMap((h) => {
    const [x, z] = [(h.minX + h.maxX) / 2, (h.minZ + h.maxZ) / 2];
    return [[x, z], [x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]];
  }).map(([x, z], i) => ({ x, z, y: throwDown({ x, z }, `fall${i}`) })).filter((drop) => !(drop.y < 3));
  assert.deepEqual(stopped, [], 'granadas que não chegaram ao labirinto');
});

test('blocos com tint e glow ficam com a cor pedida, sem luz nova na cena', () => {
  const block = (x, extra) => ({ x, y: 5, z: 0, w: 2, h: 2, d: 2, mat: 'concrete', ...extra });
  const scene = new THREE.Scene();
  const built = new World(scene, { id: 'fake', size: 40, wallHeight: 7, wallThickness: 1, ramps: [], spawns: [],
    obstacles: [block(-6, {}), block(0, { tint: 0xc04020 }), block(6, { glow: 0x40d0ff, noCollision: true })] });
  built.group.updateMatrixWorld(true);
  // Cor final (material vezes vértice) de cada vértice desenhado dentro do bloco.
  const paintsAt = (x) => {
    const area = new THREE.Box3(new THREE.Vector3(x - 1.01, 3.99, -1.01), new THREE.Vector3(x + 1.01, 6.01, 1.01));
    const found = [];
    built.group.traverseVisible((mesh) => {
      if (!mesh.isMesh || !mesh.material.visible) return;
      const { position, color } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        if (!area.containsPoint(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))) continue;
        const paint = mesh.material.color.clone();
        if (mesh.material.vertexColors && color) paint.multiply(new THREE.Color().fromBufferAttribute(color, i));
        found.push({ paint, lit: mesh.material.isMeshBasicMaterial === true });
      }
    });
    return found;
  };
  const [plain, tinted, glowing] = [-6, 0, 6].map(paintsAt);
  const near = (a, b) => ['r', 'g', 'b'].every((k) => Math.abs(a[k] - b[k]) < 0.02);
  assert.ok(plain.length > 0 && tinted.length === plain.length && glowing.length > 0, 'bloco sem desenho');
  const tint = new THREE.Color(0xc04020);
  // O sombreado assado escurece ou clareia o vértice por igual nos três canais: a cor é a pedida.
  const shadeOf = ({ paint }) => ['r', 'g', 'b'].map((k) => paint[k] / tint[k]);
  const wrong = tinted.map(shadeOf).filter((shade) =>
    Math.max(...shade) - Math.min(...shade) > 0.02 || shade[0] < 0.6 || shade[0] > 1.2);
  assert.deepEqual(wrong.slice(0, 3), [], `${wrong.length} vértices fora da cor`);
  const glow = new THREE.Color(0x40d0ff);
  assert.ok(glowing.every((v) => v.lit && near(v.paint, glow)), `glow: ${glowing[0].paint.getHexString()}`);
  let lights = 0;
  scene.traverse((o) => { if (o.isLight) lights++; });
  assert.equal(lights, 3);
});

// ---- Aparência ----

test('comp. 18: o perfil visual é próprio, com sol quente de fim de tarde', () => {
  map();
  const visual = getMapVisual('maze_city');
  assert.notDeepEqual(visual, getMapVisual('arena_01'));
  const sun = new THREE.Color(visual.sun.color);
  assert.ok(sun.r > sun.b * 1.3, 'sol sem tom quente');
  const { x, y, z } = visual.sun.direction;
  assert.ok(y / Math.hypot(x, y, z) <= 0.75, 'sol alto demais para fim de tarde');
});

test('comp. 19: a miniatura é diferente das dos outros mapas', () => {
  map();
  const shapes = PLAYABLE_MAP_IDS.map((id) => recordPreviewShapes(createMapPreviewDataURL, id));
  assert.ok(shapes.at(-1).length > 100, 'miniatura vazia');
  assert.equal(shapes.filter((shape) => shape === shapes.at(-1)).length, 1);
});

// ---- Nunca ----

test('Nunca: no máximo 200 draw calls e 20.000 triângulos, com as rampas', () => {
  let drawCalls = 0;
  let triangles = 0;
  world().scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isSprite || o.isPoints || o.isLine)) return;
    const instances = o.isInstancedMesh ? o.count : 1;
    if (!instances) return;
    drawCalls += Array.isArray(o.material) ? o.geometry.groups.length : 1;
    if (o.isMesh || o.isSprite) triangles += ((o.geometry.index ?? o.geometry.attributes.position).count / 3) * instances;
  });
  assert.ok(drawCalls <= 200 && triangles <= 20_000, `${drawCalls} draw calls, ${triangles} triângulos`);
});

const sameBoxProblems = (list) => {
  const problems = [];
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    const depth = ['X', 'Y', 'Z'].map((axis) => overlap(a, b, axis));
    if (depth.every((d) => d > 0.05)) problems.push(`${a.key} dentro de ${b.key}`);
    ['X', 'Y', 'Z'].forEach((axis, k) => {
      const across = depth.every((d, other) => other === k || d > 0.05);
      // Face de baixo apoiada no chão não aparece.
      const top = Math.abs(a[`max${axis}`] - b[`max${axis}`]) < 0.004;
      const bottom = Math.abs(a[`min${axis}`] - b[`min${axis}`]) < 0.004 && !(axis === 'Y' && a.minY <= 0.004);
      if (across && (top || bottom)) problems.push(`face no mesmo plano (${axis}): ${a.key} e ${b.key}`);
    });
  }));
  return problems;
};

test('prova: a medida pega bloco dentro de bloco e face no mesmo plano', () => {
  const box = (y, h) => toBox({ x: 0, y, z: 0, w: 2, h, d: 2 });
  assert.ok(sameBoxProblems([box(1, 2), box(2, 2)]).length > 0);
  assert.ok(sameBoxProblems([box(1, 2), box(1.99, 0.02)]).some((p) => p.includes('mesmo plano')));
  assert.deepEqual(sameBoxProblems([box(1, 2), box(2.5, 1)]), []);
});

test('Nunca: sem blocos sobrepostos nem faces no mesmo plano', () => {
  const problems = sameBoxProblems(map().obstacles.map(toBox));
  assert.deepEqual(problems.slice(0, 5), [], `${problems.length} problemas`);
});

test('Nunca: nenhuma luz dinâmica além das três do perfil', () => {
  let lights = 0;
  world().scene.traverse((o) => { if (o.isLight) lights++; });
  assert.equal(lights, 3);
});

// Retrato tirado antes da task; arena_01, pyramid_oasis e cargo_dock são de depois da task 46.
// Os dois mapas do céu mudam na task 41 e ficam fora.
const OTHERS = {
  arena_01: 'd29f90d7fb41d49824303e119b811621cc788d6d6a62cc1689747978299c3343',
  pyramid_ruins: '87e8b94a822e9cadbe94b28b76d09b66b4b1f842ac62c95c75288be02b187051',
  pyramid_oasis: 'ca0ed7a6c35ea7b640aebf872c236e135a970537a8b380574cf0d59149b69f32',
  canyon_fortress: 'c403bd04cf6f04aea7aae9a57aa982710202701dbbfa0e58029ce0f99a6abdda',
  forest_camp: '24a2fad19bcca9d989021d5e0afb32e10ad0ef47b7fc4f12d1fe799d60ba8311',
  desert_town: '85c335dc79d94b4df25775635489915965e76cefb40ba174b9a24451b257eaad',
  cargo_dock: '1509c958e74bc8ed57c69dee294c485b2f075f6772f6f8fb890d11d87b380447',
  snow_fort: '620b73c1b72914e76c7a3669cf11ac4b7524053e08ce6aee736ad845ae944840',
  ice_rink: '844983d2db425465ccfbf122da3b4aff4e2b6fcf25ddd2c57831223bfc0fad4a',
};

test('Nunca: os outros mapas não mudam', () => {
  const changed = Object.keys(OTHERS).filter((id) =>
    createHash('sha256').update(JSON.stringify(MAPS[id])).digest('hex') !== OTHERS[id]);
  assert.deepEqual(changed, []);
});
