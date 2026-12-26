// Task 41: Fundição Celeste e Cidadela Suspensa. Cada arquivo de teste roda um mapa, para rodarem em paralelo:
// sky_maps.test.js (fundição) e sky_maps_citadel.test.js. O Caçador (comp. 18) fica nos arquivos *hunter*.
// Peça nova é a que não está no retrato de antes (sky_maps_before.json).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { boundsOf, distanceToBox, groupTouching, HIGH_FROM, HIGH_TO, isFlagSpotFree, isInRect, isStandingRoom,
  listWindows, measureSightlines, overlap, rayDistance, recordPreviewShapes, toBox, walkNetwork } from './map_sightlines.js';

// Anota o que ensureRampFrontClearance apaga, de qualquer módulo que a chame.
const structures = new URL('../src/map_structures.js', import.meta.url).href;
globalThis.clearedByRamps = {};
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith('data:') || !specifier.endsWith('/map_structures.js')) return next(specifier, context);
    const code = `export * from '${structures}';
      import { ensureRampFrontClearance as run } from '${structures}';
      export function ensureRampFrontClearance(map, clearance) {
        const before = map.obstacles ?? [];
        const count = run(map, clearance);
        const kept = new Set(map.obstacles);
        (globalThis.clearedByRamps[map.id] ??= []).push(...before.filter((o) => !kept.has(o)));
        return count;
      }`;
    return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(code)}` };
  },
});

const { MAPS, PLAYABLE_MAP_IDS, PLAYER } = await import('../src/config.js');
const { buildCollidersFromMap, hasLineOfSight, stepPlayerPhysics } = await import('../src/physics.js');
const { pickCoupPlaces } = await import('../src/coup_places.js');
const { COUP_SITE_TABLE } = await import('../src/coup_site_table.js');
const { addFlagTower } = await import('../src/flag_mode.js');
const { findBlockedRampFronts, findRampProximityOverlaps } = await import('../src/map_structures.js');
const { createMapPreviewDataURL } = await import('../src/textures.js');

const BEFORE = JSON.parse(readFileSync(new URL('./sky_maps_before.json', import.meta.url), 'utf8'));
const BOTH = ['sky_foundry', 'sky_citadel'];
const IDS = [globalThis.skyMapId];
// Teste que vale para um mapa só (ou que roda uma vez).
const only = (id, name, run) => { if (globalThis.skyMapId === id) test(name, run); };
const PLATEAU = { minX: -8, maxX: 8, minZ: -20, maxZ: -4 };
const TOWERS = [-43, 43].map((x) => ({ minX: x - 5, maxX: x + 5, minZ: -36, maxZ: -26 }));
const METAL = ['rust', 'metal', 'steel', 'darkMetal'];
const STONE = ['brick', 'concrete', 'darkStone', 'sandstone', 'stone'];

const cache = (make) => {
  const made = new Map();
  return (id) => made.get(id) ?? made.set(id, make(id)).get(id);
};
const oldKeys = cache((id) => new Set(BEFORE[id].obstacles.map((values) => values.join(','))));
const solids = cache((id) => MAPS[id].obstacles.filter((o) => !o.noCollision).map(toBox));
const newSolids = cache((id) => solids(id).filter((b) => !oldKeys(id).has(b.key)));
const rampKey = (r) => [r.minX, r.maxX, r.minZ, r.maxZ, r.yLow, r.yHigh].map((v) => Math.round(v * 100) / 100).join(',');
const colliders = cache((id) => buildCollidersFromMap(MAPS[id]));
const network = cache((id) => walkNetwork(MAPS[id]));
const places = cache((id) => [...network(id).nodes.values()]);
const highPlaces = cache((id) => [...network(id).high].map((node) => network(id).nodes.get(node)));
const groundPlaces = cache((id) => places(id).filter((p) => Math.abs(p.y) < 0.05));

// Blocos por quadrado de 4 m, para procurar só perto do ponto.
const buckets = cache((id) => {
  const found = new Map();
  for (const box of colliders(id).slice(4)) {
    for (let i = Math.floor((box.minX - 8) / 4); i <= Math.floor((box.maxX + 8) / 4); i++) {
      for (let j = Math.floor((box.minZ - 8) / 4); j <= Math.floor((box.maxZ + 8) / 4); j++) {
        if (!found.has(`${i},${j}`)) found.set(`${i},${j}`, []);
        found.get(`${i},${j}`).push(box);
      }
    }
  }
  return found;
});
const nearBoxes = (id, x, z) => buckets(id).get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? [];

// Lugares do andar alto pisados numa peça nova (bloco ou rampa que não existia antes).
const newFloor = cache((id) => {
  const fresh = newSolids(id);
  const oldRamps = new Set(BEFORE[id].ramps.map((values) => values.join(',')));
  const ramps = MAPS[id].ramps.filter((r) => !oldRamps.has(rampKey(r)));
  const slabs = fresh.filter((b) => b.maxY >= HIGH_FROM && b.maxY <= HIGH_TO);
  return highPlaces(id).map((p) => ({ p, slab: slabs.find((b) => Math.abs(b.maxY - p.y) < 0.05 && isInRect(b, p.x, p.z)) }))
    .filter(({ p, slab }) => slab || ramps.some((r) => isInRect(r, p.x, p.z) && p.y > r.yLow + 0.1));
});

// Bordas do piso novo, em 4 direções: com parapeito ou parede, ou abertas para a queda.
const edges = cache((id) => {
  const { nodes, out, idOf } = network(id);
  const list = [];
  for (const { p } of newFloor(id)) {
    const next = out.get(idOf(p.x, p.y, p.z)).map((node) => nodes.get(node));
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const goesOn = next.some((q) => Math.abs(q.x - p.x - dx * 0.4) < 0.1 && Math.abs(q.z - p.z - dz * 0.4) < 0.1 &&
        Math.abs(q.y - p.y) <= 0.45);
      if (goesOn) continue;
      const cover = [0.35, 0.55, 0.75].flatMap((far) => nearBoxes(id, p.x, p.z).filter((b) =>
        isInRect(b, p.x + dx * far, p.z + dz * far) && b.minY <= p.y + 0.45 && b.maxY >= p.y + 0.9))[0];
      list.push({ p, dx, dz, cover });
    }
  }
  return list;
});

const roofGroups = (list, gap = 0.3) => groupTouching(list, gap)
  .map((group) => ({ group, area: group.reduce((sum, b) => sum + b.w * b.d, 0) }));
const under = (list, group, clearance = 1.75) => {
  if (!group.length) return [];
  const area = boundsOf(group);
  return list.filter((p) => isInRect(area, p.x, p.z) &&
    group.some((b) => b.minY >= p.y + clearance && isInRect(b, p.x, p.z)));
};
const highNear = (id, rect, margin) => highPlaces(id).some((p) => distanceToBox(rect, p.x, p.z) <= margin);

// ---- Decisões ----

only('sky_foundry', 'decisão: id, nome e tamanho não mudam e o summary muda', () => {
  const names = { sky_foundry: 'Fundição Celeste', sky_citadel: 'Cidadela Suspensa' };
  for (const id of BOTH) {
    assert.deepEqual([MAPS[id].id, MAPS[id].name, MAPS[id].size], [id, names[id], 144]);
    assert.notEqual(MAPS[id].summary, BEFORE[id].summary, id);
  }
});

for (const id of IDS) {
  test(`decisão: ${id} perde no máximo 10% dos obstáculos de antes`, () => {
    const now = MAPS[id].obstacles.map(toBox);
    // Um obstáculo antigo continua se 70% do volume dele ainda é sólido.
    const gone = BEFORE[id].obstacles.map(([x, y, z, w, h, d]) => toBox({ x, y, z, w, h, d })).filter((old) =>
      now.filter((b) => overlap(old, b, 'X') > 0 && overlap(old, b, 'Z') > 0).reduce((sum, b) => sum + ['X', 'Y', 'Z'].reduce((v, a) => v * Math.max(0, overlap(old, b, a)), 1), 0) <
        0.7 * old.w * old.h * old.d);
    const limit = Math.floor(BEFORE[id].obstacles.length * 0.1);
    assert.ok(gone.length <= limit, `${gone.length} saíram (limite ${limit}): ${gone.slice(0, 5).map((b) => b.key).join(' | ')}`);
  });
}

// ---- Fundição ----

// Corpos grandes apoiados no chão: blocos de 1,5 m ou mais nas três medidas que se tocam.
const machines = () => groupTouching(newSolids('sky_foundry').filter((b) => Math.min(b.w, b.d, b.h) >= 1.5), 0.1)
  .filter((g) => boundsOf(g).minY <= 0.1).map(boundsOf)
  .filter((a) => Math.min(a.maxX - a.minX, a.maxZ - a.minZ) >= 3);
const furnaces = () => machines().filter((a) => a.maxY >= 16 && Math.min(a.maxX - a.minX, a.maxZ - a.minZ) >= 5);

only('sky_foundry', 'comp. 1: a fundição tem 2 altos-fornos de 16 m, 2 chaminés de 24 m e 4 máquinas de 5 m', () => {
  const all = machines();
  const chimneys = all.filter((a) => a.maxY >= 24 && Math.max(a.maxX - a.minX, a.maxZ - a.minZ) <= 8);
  const big = all.filter((a) => a.maxY >= 5 && a.maxY < 16);
  assert.ok(furnaces().length >= 2, `altos-fornos: ${furnaces().length}`);
  assert.ok(chimneys.length >= 2, `chaminés: ${chimneys.length}`);
  assert.ok(all.filter((a) => a.maxY >= 16).length >= 4, 'fornos e chaminés não são 4 peças');
  assert.ok(big.length >= 4, `máquinas: ${big.length}`);
});

only('sky_foundry', 'comp. 1: a fundição tem uma esteira elevada de 12 m ou mais, abaixo do andar alto', () => {
  const belts = groupTouching(newSolids('sky_foundry').filter((b) => b.h <= 1 && b.minY >= 2 && b.maxY < HIGH_FROM))
    .map(boundsOf).filter((a) => Math.max(a.maxX - a.minX, a.maxZ - a.minZ) >= 12 &&
      Math.min(a.maxX - a.minX, a.maxZ - a.minZ) <= 4);
  assert.ok(belts.length >= 1, 'sem esteira');
});

const tallWalls = (id) => newSolids(id).filter((b) => b.minY <= 0.1 && b.maxY >= 4 && Math.min(b.w, b.d) <= 1.5 &&
  Math.max(b.w, b.d) >= 4);

only('sky_foundry', 'comp. 2: a fundição tem 8 muros ou mais de 4 m, nos quatro quartos do pátio', () => {
  const walls = tallWalls('sky_foundry');
  const quarters = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) =>
    walls.filter((b) => sx * (b.minX + b.maxX) > 0 && sz * (b.minZ + b.maxZ) > 0).length);
  assert.ok(walls.length >= 8 && quarters.every((n) => n >= 1), `${walls.length} muros, por quarto ${quarters}`);
});

only('sky_foundry', 'comp. 3: o andar alto da fundição liga os altos-fornos, o platô e as duas torres', () => {
  assert.ok(furnaces().filter((a) => highNear('sky_foundry', a, 4)).length >= 2, 'altos-fornos fora do andar alto');
  assert.ok(highPlaces('sky_foundry').some((p) => isInRect(PLATEAU, p.x, p.z) && Math.abs(p.y - 12.4) < 0.05), 'platô fora');
  TOWERS.forEach((tower, i) => assert.ok(highPlaces('sky_foundry')
    .some((p) => isInRect(tower, p.x, p.z) && Math.abs(p.y - 8) < 0.05), `torre ${i} fora`));
});

only('sky_foundry', 'comp. 4: a fundição tem um galpão com ponte rolante, em que se entra pelo chão e pelo andar alto', () => {
  const slabs = newSolids('sky_foundry').filter((b) => b.h <= 1.2 && b.minY >= HIGH_FROM + 1.75);
  const sheds = roofGroups(slabs).filter(({ group, area }) => area >= 80 &&
    under(groundPlaces('sky_foundry'), group).length >= 100 && under(highPlaces('sky_foundry'), group).length >= 40);
  assert.ok(sheds.length >= 1, 'sem galpão com chão e andar alto dentro');
  const hasCrane = sheds.some(({ group }) => {
    const roof = boundsOf(group);
    return newSolids('sky_foundry').some((b) => !group.includes(b) && Math.max(b.w, b.d) >= 8 && Math.min(b.w, b.d) <= 2 &&
      b.h <= 1.5 && b.minY >= 5 && b.maxY <= roof.maxY && isInRect(roof, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2) &&
      !highPlaces('sky_foundry').some((p) => Math.abs(p.y - b.maxY) < 0.05 && isInRect(b, p.x, p.z)));
  });
  assert.ok(hasCrane, 'sem ponte rolante');
});

// ---- Cidadela ----

only('sky_citadel', 'comp. 5: a cidade tem 4 casas novas em que se entra', () => {
  const roofs = roofGroups(newSolids('sky_citadel').filter((b) => b.h <= 1.2 && b.minY >= 2.2 && b.minY < 7))
    .filter(({ group, area }) => area >= 12 && under(groundPlaces('sky_citadel'), group).length >= 20);
  assert.ok(roofs.length >= 4, `${roofs.length} casas`);
});

only('sky_citadel', 'comp. 5: a cidade tem ruas estreitas, de até 5 m entre paredes', () => {
  const walls = newSolids('sky_citadel').filter((b) => b.minY <= 1.6 && b.maxY >= 2.5);
  const reach = (p, dx, dz) => walls.reduce((near, b) => Math.min(near, rayDistance(b, p.x, p.z, dx, dz)), Infinity);
  const narrow = groundPlaces('sky_citadel').filter((p, i) => i % 4 === 0 &&
    (reach(p, 1, 1e-9) + reach(p, -1, 1e-9) <= 5 || reach(p, 1e-9, 1) + reach(p, 1e-9, -1) <= 5));
  assert.ok(narrow.length >= 150, `${narrow.length} pontos de rua (mínimo 150, cerca de 96 m²)`);
});

only('sky_citadel', 'comp. 5: há uma praça com monumento, 2 arcos e 6 muros de 4 m', () => {
  const fresh = newSolids('sky_citadel');
  const monument = fresh.some((b) => b.minY <= 0.1 && Math.min(b.w, b.d) >= 1.5 && Math.max(b.w, b.d) <= 6 &&
    groupTouching(fresh.filter((o) => distanceToBox(b, (o.minX + o.maxX) / 2, (o.minZ + o.maxZ) / 2) < 1), 0.1)
      .some((g) => g.includes(b) && boundsOf(g).maxY >= 4) &&
    Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8).filter((angle) => isStandingRoom(colliders('sky_citadel'),
      (b.minX + b.maxX) / 2 + Math.cos(angle) * 6, (b.minZ + b.maxZ) / 2 + Math.sin(angle) * 6, PLAYER.RADIUS)).length >= 10);
  assert.ok(monument, 'sem monumento em praça (10 de 16 pontos livres a 6 m)');
  const arches = fresh.filter((b) => {
    const long = b.w >= b.d ? 'X' : 'Z';
    const [cx, cz] = [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
    if (b.minY < 2.2 || b.minY > 12 || Math.min(b.w, b.d) > 2 || Math.max(b.w, b.d) < 2 || Math.max(b.w, b.d) > 10) return false;
    const legs = [b[`min${long}`] + 0.2, b[`max${long}`] - 0.2].every((end) => fresh.some((leg) => leg !== b &&
      leg.minY <= 0.1 && leg.maxY >= b.minY - 0.1 && distanceToBox(leg, long === 'X' ? end : cx, long === 'X' ? cz : end) <= 0.4));
    return legs && groundPlaces('sky_citadel').some((p) => Math.hypot(p.x - cx, p.z - cz) < 0.4);
  });
  assert.ok(arches.length >= 2, `${arches.length} arcos`);
  assert.ok(tallWalls('sky_citadel').length >= 6, `${tallWalls('sky_citadel').length} muros`);
});

only('sky_citadel', 'comp. 6: há catedral de 18 m junto ao platô, com nave em que se entra e galeria alta', () => {
  const vault = newSolids('sky_citadel').filter((b) => b.maxY >= 18 && b.minY >= 5 && distanceToBox(b, 0, -12) <= 35);
  const nave = under(groundPlaces('sky_citadel'), vault).length;
  const gallery = under(highPlaces('sky_citadel'), vault).length;
  assert.ok(nave >= 100 && gallery >= 40, `nave ${nave} lugares, galeria ${gallery}`);
});

only('sky_citadel', 'comp. 7: o andar alto da cidadela é de pedra e liga catedral, platô e as duas torres', () => {
  const vault = newSolids('sky_citadel').filter((b) => b.maxY >= 18 && b.minY >= 5 && distanceToBox(b, 0, -12) <= 35);
  assert.ok(under(highPlaces('sky_citadel'), vault).length >= 40, 'catedral fora do andar alto');
  assert.ok(highPlaces('sky_citadel').some((p) => isInRect(PLATEAU, p.x, p.z) && Math.abs(p.y - 12.4) < 0.05), 'platô fora');
  TOWERS.forEach((tower, i) => assert.ok(highPlaces('sky_citadel')
    .some((p) => isInRect(tower, p.x, p.z) && Math.abs(p.y - 8) < 0.05), `torre ${i} fora`));
});

only('sky_citadel', 'comp. 8: há 2 torres novas de 16 m, com janelas de tiro e subida por dentro', () => {
  const towers = groupTouching(newSolids('sky_citadel').filter((b) => b.maxY >= 16), 0.5, ['X', 'Z']).map(boundsOf)
    .filter((a) => [a.maxX - a.minX, a.maxZ - a.minZ].every((side) => side >= 3 && side <= 16))
    .filter((a) => {
      const inside = (b) => isInRect(a, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2);
      return listWindows(newSolids('sky_citadel').filter(inside)).length >= 2 && MAPS.sky_citadel.ramps.some(inside) &&
        places('sky_citadel').some((p) => p.y >= HIGH_FROM && isInRect(a, p.x, p.z));
    });
  assert.ok(towers.length >= 2, `${towers.length} torres`);
});

// ---- Materiais, cobertura e subidas ----

for (const [id, mats, kind] of [['sky_foundry', METAL, 'metal'], ['sky_citadel', STONE, 'pedra']]
  .filter(([id]) => IDS.includes(id))) {
  test(`comp. ${kind === 'metal' ? 3 : 7}: o piso novo do andar alto de ${id} é de ${kind}`, () => {
    const floor = newFloor(id).filter(({ slab }) => slab);
    const right = floor.filter(({ slab }) => mats.includes(slab.mat));
    assert.ok(floor.length >= 500, `piso novo: ${floor.length} lugares (mínimo 500, 80 m²)`);
    assert.ok(right.length >= floor.length * 0.8, `${((right.length / floor.length) * 100).toFixed(0)}% de ${kind}`);
  });
}

for (const id of IDS) {
  const comp = id === 'sky_foundry' ? 3 : 7;

  test(`comp. ${comp}: metade ou mais das bordas do piso novo de ${id} tem guarda-corpo ou parede`, () => {
    const all = edges(id);
    const covered = all.filter((e) => e.cover);
    assert.ok(all.length > 0 && covered.length >= all.length * 0.5, `${covered.length} de ${all.length} bordas`);
    if (id !== 'sky_foundry') return;
    const rails = covered.filter((e) => e.cover.maxY - e.p.y >= 0.89 && e.cover.maxY - e.p.y <= 1.11);
    assert.ok(rails.length >= all.length * 0.25, `guarda-corpo de 0,9 a 1,1 m em ${rails.length} de ${all.length} bordas`);
  });

  test(`comp. ${comp}: no piso novo de ${id} há cobertura a cada 12 m ou menos`, () => {
    assert.ok(newFloor(id).length > 0, 'sem piso novo');
    const bare = newFloor(id).filter(({ p }) => !nearBoxes(id, p.x, p.z).some((b) =>
      b.minY <= p.y + 0.45 && b.maxY >= p.y + 0.9 && distanceToBox(b, p.x, p.z) <= 6.5));
    assert.deepEqual(bare.slice(0, 3).map(({ p }) => p), [], `${bare.length} lugares a mais de 6,5 m de cobertura`);
  });

  test(`comp. 9: ${id} tem 6 subidas ou mais, a 30 m ou menos de qualquer ponto do chão`, () => {
    const { nodes, out, idOf, high, distancesTo } = network(id);
    const feet = MAPS[id].ramps.filter((r) => Math.abs(r.yLow) <= 0.05).map((r) => {
      const [x, z] = { '+x': [r.minX - 0.4, (r.minZ + r.maxZ) / 2], '-x': [r.maxX + 0.4, (r.minZ + r.maxZ) / 2],
        '+z': [(r.minX + r.maxX) / 2, r.minZ - 0.4], '-z': [(r.minX + r.maxX) / 2, r.maxZ + 0.4] }[r.dir];
      return { ramp: r, foot: idOf(x, 0, z) };
    }).filter(({ ramp, foot }) => {
      // A subida sai do pé da rampa e chega ao andar alto sem voltar ao chão.
      const around = { minX: ramp.minX - 0.5, maxX: ramp.maxX + 0.5, minZ: ramp.minZ - 0.5, maxZ: ramp.maxZ + 0.5 };
      const seen = new Set(nodes.has(foot) ? [foot] : []);
      for (const node of seen) {
        if (high.has(node)) return true;
        for (const next of out.get(node)) {
          const p = nodes.get(next);
          if (p.y > 0.5 || isInRect(around, p.x, p.z)) seen.add(next);
        }
      }
      return false;
    });
    assert.ok(feet.length >= 6, `${feet.length} subidas`);
    const walkTo = distancesTo(feet.map(({ foot }) => foot));
    const far = [...nodes].filter(([node, p]) => Math.abs(p.y) < 0.05 && !(walkTo.get(node) <= 30));
    assert.deepEqual(far.slice(0, 3).map(([node, p]) => [p.x, p.z, walkTo.get(node)]), [], `${far.length} pontos a mais de 30 m`);
  });

  test(`comp. 9: de cada nascimento de ${id} se chega ao andar alto em 70 m a pé ou menos`, () => {
    const { idOf, high, distancesTo } = network(id);
    assert.ok(high.size > 0, 'sem andar alto');
    const walkUp = distancesTo([...high]);
    const lengths = MAPS[id].spawns.map((spawn) => Math.round(walkUp.get(idOf(spawn.x, spawn.y, spawn.z)) ?? Infinity));
    assert.ok(lengths.every((length) => length <= 70), `caminhos: ${lengths} m`);
  });

  test(`comp. 10: ${id} leva a pé ao platô e ao piso de 8 m das duas torres`, () => {
    for (const [rect, y] of [[PLATEAU, 12.4], [TOWERS[0], 8], [TOWERS[1], 8]]) {
      assert.ok(places(id).some((p) => Math.abs(p.y - y) < 0.05 && isInRect(rect, p.x, p.z)), `${rect.minX},${y}`);
    }
  });

  test(`comp. 11 e Nunca: em ${id} se desce do andar alto e nenhuma área alcançável fica sem volta a pé`, () => {
    const { nodes, out, spawn, high } = network(id);
    assert.ok(high.size > 0 && [...high].some((node) => out.get(node).some((next) => nodes.get(next).y < nodes.get(node).y)),
      'sem descida do andar alto');
    const into = new Map();
    for (const [from, next] of out) for (const to of next) (into.get(to) ?? into.set(to, []).get(to)).push(from);
    const back = new Set([spawn]);
    for (const node of back) for (const from of into.get(node) ?? []) back.add(from);
    const trapped = [...nodes].filter(([node]) => !back.has(node));
    assert.deepEqual(trapped.slice(0, 3).map(([, p]) => p), [], `${trapped.length} lugares sem volta`);
  });

  test(`comp. 12: ${id} tem até 18% das linhas acima de 30 m e mediana de até 14 m`, () => {
    const { median, farShare } = measureSightlines(MAPS[id]);
    assert.ok(farShare <= 0.18 && median <= 14, `mediana ${median.toFixed(1)}, ${(farShare * 100).toFixed(1)}%`);
  });

  test(`comp. 13: em ${id} o agachado atrás do parapeito fica coberto contra o chão`, () => {
    const guarded = edges(id).filter((e) => e.cover && e.cover.minY <= e.p.y + 0.15 && e.cover.maxY - e.p.y <= 1.45);
    assert.ok(guarded.length >= 100, `${guarded.length} bordas com parapeito (mínimo 100, 40 m)`);
    const sample = guarded.filter((_, i) => i % Math.ceil(guarded.length / 200) === 0);
    const seen = sample.filter(({ p, dx, dz }) => [0.5, PLAYER.CROUCH_EYE_HEIGHT].some((height) =>
      hasLineOfSight(p.x + dx * 15, PLAYER.EYE_HEIGHT, p.z + dz * 15, p.x, p.y + height, p.z, colliders(id))));
    assert.ok(seen.length <= sample.length * 0.05, `${seen.length} de ${sample.length} à vista`);
  });

  test(`comp. 14: os 4 nascimentos de ${id} se ligam a pé e têm cobertura a 8 m`, () => {
    const { nodes, idOf } = network(id);
    const cover = colliders(id).slice(4).filter((b) => b.minY <= 0.5 && b.maxY >= 1);
    assert.equal(MAPS[id].spawns.length, 4);
    MAPS[id].spawns.forEach((spawn, i) => {
      assert.ok(cover.some((b) => distanceToBox(b, spawn.x, spawn.z) <= 8), `nascimento ${i} sem cobertura`);
      assert.ok(nodes.has(idOf(spawn.x, spawn.y, spawn.z)), `nascimento ${i} isolado`);
    });
  });

  test(`comp. 15: as Seções de ${id} são do mapa, de 30 a 80 m, equilibradas, livres e sem visão dos nascimentos`, () => {
    const map = MAPS[id];
    assert.equal(COUP_SITE_TABLE[id], undefined, 'ainda está em coup_site_table');
    const sites = map.coupSites ?? [];
    assert.equal(sites.length, 2);
    const apart = Math.hypot(sites[0].x - sites[1].x, sites[0].z - sites[1].z);
    assert.ok(apart >= 30 && apart <= 80, `${apart.toFixed(1)} m entre as Seções`);
    const { attack, defense } = pickCoupPlaces(map.spawns, []);
    for (const site of sites) {
      const where = `Seção ${site.x},${site.z}`;
      const gap = Math.abs(Math.hypot(site.x - attack.x, site.z - attack.z) - Math.hypot(site.x - defense.x, site.z - defense.z));
      assert.ok(gap <= 6, `${where}: diferença ${gap.toFixed(1)}`);
      // Dentro do disco só o murinho, inteiro.
      const intruders = solids(id).filter((b) => b.maxY > 0.05 && b.minY < PLAYER.HEIGHT &&
        distanceToBox(b, site.x, site.z) < 3.5 - 1e-6 &&
        ![b.minX, b.maxX].every((x) => [b.minZ, b.maxZ].every((z) => Math.hypot(x - site.x, z - site.z) <= 3.5 + 1e-6)));
      assert.equal(intruders.length, 0, `${where}: disco ocupado`);
      assert.ok([...map.ramps, ...(map.groundHoles ?? [])].every((r) => distanceToBox(r, site.x, site.z) >= 3.5),
        `${where}: rampa ou buraco`);
      assert.ok(network(id).nodes.has(network(id).idOf(site.x, 0, site.z)), `${where}: sem acesso`);
      for (const team of [attack, defense]) {
        assert.ok(!hasLineOfSight(team.x, 1.6, team.z, site.x, 1.6, site.z, colliders(id)), `${where}: vista de ${team.x},${team.z}`);
      }
    }
  });

  test(`comp. 17: toda rampa de ${id} sobe a pé, sem pulo`, () => {
    const map = MAPS[id];
    const starts = { '+x': (r) => [r.minX, (r.minZ + r.maxZ) / 2, -Math.PI / 2], '-x': (r) => [r.maxX, (r.minZ + r.maxZ) / 2, Math.PI / 2],
      '+z': (r) => [(r.minX + r.maxX) / 2, r.minZ, Math.PI], '-z': (r) => [(r.minX + r.maxX) / 2, r.maxZ, 0] };
    const stuck = map.ramps.filter((ramp) => {
      const [x, z, yaw] = starts[ramp.dir](ramp);
      const state = { x, y: ramp.yLow, z, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
      for (let i = 0; i < 600; i++) {
        stepPlayerPhysics(state, { moveX: 0, moveZ: 1 }, colliders(id), 1 / 60, PLAYER, map.ramps,
          { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles, waterZones: map.waterZones });
        if (state.grounded && state.y >= ramp.yHigh - 0.2) return false;
      }
      return true;
    });
    assert.deepEqual(stuck.map(rampKey), []);
  });

  // ---- Nunca ----

  test(`Nunca: ${id} não tem obstáculo novo sobreposto`, () => {
    const all = MAPS[id].obstacles.map(toBox);
    const isNew = (b) => !oldKeys(id).has(b.key);
    assert.ok(all.some(isNew), 'nenhum obstáculo novo');
    const hits = [];
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
      if (overlap(a, b, 'X') > 0.05 && overlap(a, b, 'Y') > 0.05 && overlap(a, b, 'Z') > 0.05 && (isNew(a) || isNew(b))) {
        hits.push(`${a.key} em ${b.key}`);
      }
    }));
    assert.deepEqual(hits.slice(0, 5), [], `${hits.length} sobreposições`);
  });

  test(`Nunca: ${id} não tem rampa com obstáculo encostado nem com a frente bloqueada`, () => {
    const oldRamps = new Set(BEFORE[id].ramps.map((values) => values.join(',')));
    const involvesNew = ({ ramp, obstacle }) => !oldRamps.has(rampKey(ramp)) || !oldKeys(id).has(toBox(obstacle).key);
    const describe = ({ ramp, obstacle }) => `rampa ${rampKey(ramp)} com ${toBox(obstacle).key}`;
    assert.deepEqual(findRampProximityOverlaps(MAPS[id]).filter(involvesNew).slice(0, 5).map(describe), []);
    assert.deepEqual(findBlockedRampFronts(MAPS[id], 1.8).filter(involvesNew).slice(0, 5).map(describe), []);
  });

  test(`Nunca: ${id} não tem peça nova no caminho dos 16 saltos nem dos saltos da torre de parkour`, () => {
    const { pads, base } = MAPS[id].skyRoute;
    const parkour = BEFORE[id].obstacles.filter(([, , , w, h, d]) => w === 2.2 && d === 2.2 && h === 0.4)
      .map(([x, y, z]) => ({ x, z, top: y + 0.2 })).sort((a, b) => a.top - b.top);
    assert.equal(parkour.length, 16);
    const jumps = [pads.concat(base), [{ ...parkour[0], top: 0 }, ...parkour]]
      .flatMap((route) => route.slice(1).map((to, i) => [route[i], to]));
    const blocking = newSolids(id).filter((b) => jumps.some(([from, to]) =>
      Array.from({ length: 11 }, (_, i) => i / 10).some((t) => {
        const top = from.top + (to.top - from.top) * t;
        return distanceToBox(b, from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t) < 0.6 &&
          b.maxY > Math.min(from.top, to.top) + 0.05 && b.minY < top + PLAYER.HEIGHT + 1.6;
      })));
    assert.deepEqual(blocking.slice(0, 5).map((b) => b.key), []);
  });

  test(`Nunca: ensureRampFrontClearance não apaga peça nova de ${id}`, () => {
    const known = new Set(BEFORE[id].cleared.map((values) => values.join(',')));
    assert.deepEqual((globalThis.clearedByRamps[id] ?? []).map((o) => toBox(o).key).filter((key) => !known.has(key)), []);
  });

  test(`Nunca: a bandeira da CTF tem um lugar livre em ${id}`, () => {
    const tower = addFlagTower(MAPS[id]).flagTower;
    // Só ocupa o lugar o que começa na altura da torre: até 1,8 m acima da bandeira. Passarela mais alta passa por cima.
    const inBand = MAPS[id].obstacles.filter((o) => o.y - o.h / 2 < tower.y + 1.8);
    assert.ok(isFlagSpotFree({ ...MAPS[id], obstacles: inBand }, tower));
  });
}

only('sky_foundry', 'comp. 16: as duas miniaturas mudam o desenho e são diferentes entre si', () => {
  const [foundry, citadel] = BOTH.map((id) => recordPreviewShapes(createMapPreviewDataURL, id));
  assert.notEqual(foundry, BEFORE.sky_foundry.preview);
  assert.notEqual(citadel, BEFORE.sky_citadel.preview);
  assert.notEqual(foundry, citadel);
});

only('sky_foundry', 'Nunca: os outros mapas não mudam', () => {
  const known = Object.keys(BEFORE.others);
  assert.ok(known.length > 0);
  assert.deepEqual(known.filter((id) => !PLAYABLE_MAP_IDS.includes(id)), [], 'mapa sumiu');
  const changed = known.filter((id) =>
    createHash('sha256').update(JSON.stringify(MAPS[id])).digest('hex') !== BEFORE.others[id]);
  assert.deepEqual(changed, []);
});

// ---- Itens 19 e 20 ----

for (const id of IDS) {
  test(`comp. 19: a torre da bandeira de ${id} fica a 25 m do centro, equilibrada entre os times e se sobe a pé`, () => {
    const map = addFlagTower(MAPS[id]);
    const { x, y, z } = map.flagTower;
    assert.ok(Math.hypot(x, z) <= 25, `torre em ${x},${z}: ${Math.hypot(x, z).toFixed(1)} m do centro`);
    const floor = y - 4.7;
    const { idOf, distancesTo } = walkNetwork(map);
    const walkTo = distancesTo([idOf(x, floor, z - 10.4)]);
    const { attack, defense } = pickCoupPlaces(map.spawns, []);
    const [a, b] = [attack, defense].map((team) => walkTo.get(idOf(team.x, team.y, team.z)) ?? Infinity);
    assert.ok(Math.abs(a - b) <= 10, `caminhos dos times: ${a.toFixed(1)} e ${b.toFixed(1)} m`);
    const colliders = buildCollidersFromMap(map);
    const body = { x, y: floor, z: z - 10.4, yaw: Math.PI, vx: 0, vy: 0, vz: 0, grounded: true };
    let climbed = false;
    for (let i = 0; i < 600 && !climbed; i++) {
      stepPlayerPhysics(body, { moveX: 0, moveZ: 1 }, colliders, 1 / 60, PLAYER, map.ramps,
        { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles });
      climbed = body.grounded && body.y >= y - 0.2 && Math.hypot(body.x - x, body.z - z) <= 2;
    }
    assert.ok(climbed, `parou em y ${body.y.toFixed(2)}, z ${body.z.toFixed(1)}`);
  });

  test(`comp. 20: toda peça nova de ${id} se liga ao chão por peças que se tocam`, () => {
    // As plataformas de salto antigas flutuam: não contam nem como apoio.
    const { pads } = MAPS[id].skyRoute;
    const isJumpPad = (b) => oldKeys(id).has(b.key) && b.h <= 0.41 &&
      (pads.some((p) => Math.abs(b.maxY - p.top) < 0.01 && isInRect(b, p.x, p.z)) || (b.w === 2.2 && b.d === 2.2));
    const oldRamps = new Set(BEFORE[id].ramps.map((values) => values.join(',')));
    const pieces = [
      ...MAPS[id].obstacles.map(toBox).filter((b) => !isJumpPad(b)).map((b) => ({ ...b, isNew: !oldKeys(id).has(b.key) })),
      ...MAPS[id].ramps.map((r) => ({ ...r, minY: r.yLow, maxY: r.yHigh, key: `rampa ${rampKey(r)}`,
        isNew: !oldRamps.has(rampKey(r)) })),
    ];
    assert.ok(pieces.some((p) => p.isNew), 'nenhuma peça nova');
    const supported = pieces.filter((p) => p.minY <= 0.1);
    let loose = pieces.filter((p) => p.minY > 0.1);
    for (const base of supported) {
      const rest = [];
      for (const piece of loose) {
        (['X', 'Y', 'Z'].every((axis) => overlap(base, piece, axis) >= -0.1 - 1e-6) ? supported : rest).push(piece);
      }
      loose = rest;
    }
    const floating = loose.filter((p) => p.isNew);
    assert.deepEqual(floating.slice(0, 5).map((p) => p.key), [], `${floating.length} peças soltas`);
  });
}

// Plataforma com o topo a 7 m, para o ponto da torre declarado no andar alto.
const DECK = { x: 0, y: 6.75, z: 1, w: 12, h: 0.5, d: 30, mat: 'concrete' };
const flagMap = (flagSpot, obstacles) => ({ id: 'flag_spot', size: 80, obstacles, ramps: [], trees: [], groundHoles: [],
  spawns: [{ x: -36, y: 0, z: -36 }, { x: 36, y: 0, z: 36 }], ...(flagSpot && { flagSpot }) });

for (const [floor, obstacles] of [[0, []], [7, [DECK]]]) {
  only('sky_foundry', `comp. 19: com o flagSpot livre a torre usa o ponto e o piso de ${floor} m`, () => {
    const map = addFlagTower(flagMap({ x: 2, y: floor, z: 1 }, obstacles));
    assert.deepEqual(map.flagTower, { x: 2, y: floor + 4.7, z: 1 });
    const [ramp] = map.ramps;
    assert.deepEqual([ramp.yLow, ramp.yHigh], [floor, floor + 4.7]);
    assert.equal(Math.min(...map.obstacles.slice(obstacles.length).map((o) => Math.round((o.y - o.h / 2) * 100) / 100)), floor);
  });

  only('sky_foundry', `comp. 19: com o flagSpot ocupado no piso de ${floor} m a torre faz a busca comum`, () => {
    const crate = { x: 2, y: floor + 1, z: 1, w: 2, h: 2, d: 2, mat: 'crate' };
    const taken = addFlagTower(flagMap({ x: 2, y: floor, z: 1 }, [...obstacles, crate]));
    assert.deepEqual(taken.flagTower, addFlagTower(flagMap(null, [...obstacles, crate])).flagTower);
  });
}

only('sky_foundry', 'comp. 19: sem flagSpot, a torre dos outros nove mapas fica onde está hoje', () => {
  const today = { arena_01: [-14.5, 5], pyramid_ruins: [-17, -0.5], pyramid_oasis: [15.5, 17], canyon_fortress: [-17, -0.5],
    forest_camp: [-22, 26], desert_town: [10.5, -16.5], cargo_dock: [18.5, 12.5], snow_fort: [-39.5, 31], ice_rink: [10.5, 16.5] };
  for (const [id, [x, z]] of Object.entries(today)) {
    assert.equal(MAPS[id].flagSpot, undefined, id);
    assert.deepEqual(addFlagTower(MAPS[id]).flagTower, { x, y: 4.7, z }, id);
  }
});
