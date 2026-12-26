// Task 37: floresta, vila, porto e neve ganham peças; o lago é refeito.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { isFlagSpotFree, isInRect, isStandingRoom, distanceToBox, measureSightlines, walkGrid } from './map_sightlines.js';
import { match, openMap, place, player } from './fake_party_game.js';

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

const { MAPS, PLAYER } = await import('../src/config.js');
const { buildCollidersFromMap, hasLineOfSight, stepPlayerPhysics } = await import('../src/physics.js');
const { pickCoupPlaces } = await import('../src/coup_places.js');
const { COUP_SITE_TABLE } = await import('../src/coup_site_table.js');
const { addFlagTower } = await import('../src/flag_mode.js');
const { createMapPreviewDataURL } = await import('../src/textures.js');
const { World } = await import('../src/world.js');

// Retrato de antes da task: obstáculos sem os murinhos [x,y,z,w,h,d], peças apagadas pelas rampas e miniatura.
const BEFORE = JSON.parse(readFileSync(new URL('./classic_maps_before.json', import.meta.url), 'utf8'));
const IDS = ['forest_camp', 'desert_town', 'cargo_dock', 'snow_fort', 'ice_rink'];
const KEPT_IDS = IDS.slice(0, 4);

const round = (v) => Math.round(v * 100) / 100;
const keyOf = (o) => [o.x, o.y, o.z, o.w, o.h, o.d].map(round).join(',');
const toBox = (o) => ({ minX: o.x - o.w / 2, maxX: o.x + o.w / 2, minY: o.y - o.h / 2, maxY: o.y + o.h / 2,
  minZ: o.z - o.d / 2, maxZ: o.z + o.d / 2, w: o.w, h: o.h, d: o.d, mat: o.mat, key: keyOf(o) });
const fromSnapshot = ([x, y, z, w, h, d]) => toBox({ x, y, z, w, h, d });
const overlap = (a, b, axis) => Math.min(a[`max${axis}`], b[`max${axis}`]) - Math.max(a[`min${axis}`], b[`min${axis}`]);
const near = (limit) => (b) => Math.abs((b.minX + b.maxX) / 2) <= limit && Math.abs((b.minZ + b.maxZ) / 2) <= limit;
const boundsOf = (list, margin = 0) => Object.fromEntries(['X', 'Y', 'Z'].flatMap((a) => [
  [`min${a}`, Math.min(...list.map((b) => b[`min${a}`])) - margin],
  [`max${a}`, Math.max(...list.map((b) => b[`max${a}`])) + margin]]));
const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

const cache = (make) => {
  const made = new Map();
  return (id) => made.get(id) ?? made.set(id, make(id)).get(id);
};
const solids = cache((id) => MAPS[id].obstacles.filter((o) => !o.noCollision).map(toBox));
// Peças do retrato; o lago não tem retrato, porque é novo inteiro.
const oldKeys = cache((id) => new Set((BEFORE[id].obstacles ?? []).map((values) => values.join(','))));
const newSolids = cache((id) => solids(id).filter((b) => !oldKeys(id).has(b.key)));

// Uma busca a pé por mapa, do primeiro nascimento, com todos os passos possíveis.
const walked = cache((id) => {
  const map = MAPS[id];
  const walk = walkGrid(map);
  const nodeOf = (p) => `${p.x.toFixed(1)},${Math.round(p.y * 5)},${p.z.toFixed(1)}`;
  const into = new Map();
  const onStep = (from, to) => {
    const key = nodeOf(to);
    if (!into.has(key)) into.set(key, []);
    into.get(key).push(nodeOf(from));
  };
  const reach = walk(map.spawns[0], null, { onStep });
  return { walk, reach, places: reach.places, into, nodeOf };
});

// Alturas em que há 6 m² ou mais de piso alcançável na área, a 2 m umas das outras.
function listFloors(places, area, from) {
  const cells = new Map();
  for (const p of places) {
    if (p.y >= from && isInRect(area, p.x, p.z)) cells.set(Math.round(p.y * 10), (cells.get(Math.round(p.y * 10)) ?? 0) + 1);
  }
  return [...cells].filter(([, count]) => count >= 40).map(([y]) => y / 10).sort((a, b) => a - b)
    .filter((y, i, list) => i === 0 || y - list[i - 1] >= 2);
}

// Blocos que se tocam (com folga `gap`) formam um grupo; `axes` diz o que conta.
function groupTouching(list, gap = 0.1, axes = ['X', 'Y', 'Z']) {
  let groups = [];
  for (const item of list) {
    const touching = groups.filter((group) => group.some((other) => axes.every((a) => overlap(item, other, a) >= -gap)));
    groups = [...groups.filter((group) => !touching.includes(group)), [item, ...touching.flat()]];
  }
  return groups;
}

// Janela de tiro: um vão de 0,3 a 1,6 m entre um bloco de baixo e uma viga, numa parede fina.
function listWindows(boxes) {
  const windows = [];
  for (const sill of boxes) {
    for (const lintel of boxes) {
      const gap = lintel.minY - sill.maxY;
      if (gap < 0.3 || gap > 1.6) continue;
      const [w, d] = [overlap(sill, lintel, 'X'), overlap(sill, lintel, 'Z')];
      if (Math.min(w, d) <= 0.05 || Math.min(w, d) > 1.2 || Math.max(w, d) < 0.5) continue;
      const x = (Math.max(sill.minX, lintel.minX) + Math.min(sill.maxX, lintel.maxX)) / 2;
      const z = (Math.max(sill.minZ, lintel.minZ) + Math.min(sill.maxZ, lintel.maxZ)) / 2;
      const y = sill.maxY + gap / 2;
      if (boxes.some((b) => isInRect(b, x, z) && y > b.minY && y < b.maxY)) continue;
      windows.push({ x, z, sill, lintel });
    }
  }
  return windows;
}

test('comp. intro: os cinco mapas mantêm id, nome e tamanho e mudam o summary', async (t) => {
  const names = { forest_camp: 'Acampamento Floresta', desert_town: 'Vila do Deserto', cargo_dock: 'Porto de Contêineres',
    snow_fort: 'Base na Neve', ice_rink: 'Lago Congelado' };
  const sizes = { forest_camp: 96, desert_town: 100, cargo_dock: 102, snow_fort: 98, ice_rink: 100 };
  for (const id of IDS) {
    await t.test(id, () => {
      assert.deepEqual([MAPS[id].id, MAPS[id].name, MAPS[id].size], [id, names[id], sizes[id]]);
      assert.notEqual(MAPS[id].summary, BEFORE[id].summary);
    });
  }
  assert.deepEqual([MAPS.ice_rink.icePhysics, MAPS.ice_rink.groundFriction], [true, 0.065]);
});

// Um obstáculo antigo continua se 70% do volume dele ainda é sólido (subir parede ou abrir janela não o tira).
test('decisão: floresta, vila, porto e neve perdem no máximo 10% dos obstáculos de antes', async (t) => {
  for (const id of KEPT_IDS) {
    await t.test(id, () => {
      const now = MAPS[id].obstacles.map(toBox);
      const gone = BEFORE[id].obstacles.map(fromSnapshot).filter((old) => {
        const filled = now.reduce((sum, b) =>
          sum + ['X', 'Y', 'Z'].reduce((v, a) => v * Math.max(0, overlap(old, b, a)), 1), 0);
        return filled < 0.7 * old.w * old.h * old.d;
      });
      const limit = Math.floor(BEFORE[id].obstacles.length * 0.1);
      assert.ok(gone.length <= limit, `${gone.length} saíram (limite ${limit}): ${gone.slice(0, 5).map((b) => `${b.minX},${b.minY},${b.minZ}`).join(' | ')}`);
    });
  }
});

// ---- Floresta ----

const center = (half) => ({ minX: -half, maxX: half, minZ: -half, maxZ: half });

test('comp. 1: a floresta tem torre central de madeira de 14 m, com 3 plataformas e rampa até o topo', () => {
  assert.ok(newSolids('forest_camp').filter(near(12)).some((b) => b.mat === 'wood' && b.maxY >= 14), 'sem torre de 14 m');
  const floors = listFloors(walked('forest_camp').places, center(10), 2.5);
  assert.ok(floors.length >= 3 && floors.at(-1) >= 10, `plataformas em ${floors}`);
  assert.ok(MAPS.forest_camp.ramps.some((r) => isInRect(center(12), (r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2) &&
    r.yHigh >= floors.at(-1) - 0.1), 'sem rampa até o topo');
});

test('comp. 1: a torre tem janelas de tiro nos quatro lados', () => {
  const windows = listWindows(newSolids('forest_camp').filter(near(12)));
  const sides = { leste: (w) => w.x > Math.abs(w.z), oeste: (w) => -w.x > Math.abs(w.z),
    sul: (w) => w.z > Math.abs(w.x), norte: (w) => -w.z > Math.abs(w.x) };
  assert.deepEqual(Object.keys(sides).filter((side) => !windows.some(sides[side])), []);
});

// As 16 paredes de madeira do acampamento, por onde passam: [x, z, eixo, comprimento].
const CAMP_WALLS = [[0, -10, 'x', 12], [0, 10, 'x', 12], [-10, 0, 'z', 11], [10, 0, 'z', 11],
  [-18, -8, 'z', 10], [-11, -18, 'x', 10], [-26, -2, 'x', 8], [18, -8, 'z', 10], [11, -18, 'x', 10], [26, -2, 'x', 8],
  [-18, 10, 'z', 10], [-12, 19, 'x', 9], [-26, 14, 'x', 7], [18, 10, 'z', 10], [12, 19, 'x', 9], [26, 14, 'x', 7]];

// Altura da parede num ponto: blocos empilhados do chão, com vãos de janela de até 1,6 m.
const wallTop = (boxes, x, z) => boxes.filter((b) => isInRect(b, x, z)).sort((a, b) => a.minY - b.minY)
  .reduce((top, b) => (b.minY <= top + (top ? 1.6 : 0.1) ? Math.max(top, b.maxY) : top), 0);

test('comp. 2: o muro da floresta tem 9 m e as paredes do acampamento 3,5 m, com janelas em metade', () => {
  assert.ok(MAPS.forest_camp.wallHeight >= 9, `muro de ${MAPS.forest_camp.wallHeight}`);
  const boxes = solids('forest_camp');
  const windows = listWindows(boxes);
  let present = 0;
  let windowed = 0;
  const low = [];
  for (const [x, z, axis, length] of CAMP_WALLS) {
    const tops = range(-length / 2 + 0.2, length / 2 - 0.2, 0.2)
      .map((o) => (axis === 'x' ? wallTop(boxes, x + o, z) : wallTop(boxes, x, z + o))).filter((top) => top > 0);
    if (tops.length < 5) continue;
    present++;
    if (tops.filter((top) => top >= 3.5 - 1e-6).length < tops.length * 0.8) low.push(`${x},${z}`);
    const [hx, hz] = axis === 'x' ? [length / 2, 0.6] : [0.6, length / 2];
    windowed += Number(windows.some((w) => Math.abs(w.x - x) <= hx && Math.abs(w.z - z) <= hz));
  }
  assert.ok(present >= 14, `${present} paredes`);
  assert.deepEqual(low, [], 'paredes baixas');
  assert.ok(windowed * 2 >= present, `${windowed} de ${present} com janela`);
});

test('comp. 3: 2 pontes a 4 m ou mais ligam a torre às guaritas ou ao caminho elevado', () => {
  const { walk, places } = walked('forest_camp');
  const posts = [[-24, -24], [24, -24], [0, 25], [-12, -24], [0, -24], [12, -24]];
  const seen = new Set();
  let best = 0;
  let linked = false;
  for (const start of places.filter((p) => p.y >= 4 && isInRect(center(8), p.x, p.z))) {
    if (seen.has(`${start.x},${start.y.toFixed(1)},${start.z}`)) continue;
    const deck = walk(start, null, { allow: (p) => p.y >= 2.9 }).places;
    deck.forEach((p) => seen.add(`${p.x},${p.y.toFixed(1)},${p.z}`));
    const angles = deck.filter((p) => p.y >= 4 && Math.abs(Math.hypot(p.x, p.z) - 12) <= 0.4)
      .map((p) => (Math.atan2(p.z, p.x) * 180) / Math.PI).sort((a, b) => a - b);
    const exits = angles.filter((a, i) => (i ? a - angles[i - 1] : a + 360 - angles.at(-1)) > 20).length;
    best = Math.max(best, exits);
    linked ||= exits >= 2 && deck.some((p) => posts.some(([x, z]) => Math.hypot(p.x - x, p.z - z) <= 4));
  }
  assert.ok(linked, `${best} pontes a 4 m a partir da torre`);
});

// ---- Vila ----

// Construções altas: partes com 1,5 m ou mais de altura e topo a `from` ou mais, unidas na planta.
const tallGroups = (id, from) => {
  const fresh = new Set(newSolids(id));
  return groupTouching(solids(id).filter((b) => b.maxY >= from && b.h >= 1.5), 0.5, ['X', 'Z'])
    .filter((group) => group.some((b) => fresh.has(b)));
};
const climbed = (id, group, from) => walked(id).places.some((p) => p.y >= from && isInRect(boundsOf(group, 3), p.x, p.z));

test('comp. 4: a vila tem 4 construções de 9 m, uma delas torre de 16 m com rampa', () => {
  const groups = tallGroups('desert_town', 9);
  assert.ok(groups.length >= 4, `${groups.length} construções altas`);
  assert.ok(groups.some((g) => boundsOf(g).maxY >= 16 && climbed('desert_town', g, 9)), 'sem torre de 16 m com subida');
});

test('comp. 5: os muros novos de 3 m da vila têm 6 janelas de tiro', () => {
  const windows = listWindows(newSolids('desert_town')).filter((w) => w.sill.minY <= 0.1 && w.lintel.maxY >= 3 - 1e-6);
  assert.ok(windows.length >= 6, `${windows.length} janelas`);
});

test('comp. 6: 3 terraços ligados por passarelas têm parapeito para atirar agachado', () => {
  const { walk, places } = walked('desert_town');
  const boxes = solids('desert_town');
  const terraces = boxes.filter((b) => b.w * b.d >= 16 && b.maxY >= 2.9);
  const on = (roof, p) => Math.abs(p.y - roof.maxY) < 0.05 && isInRect(roof, p.x, p.z);
  const hasParapet = (roof) => boxes.some((b) => Math.abs(b.minY - roof.maxY) <= 0.1 && b.maxY - roof.maxY >= 0.5 &&
    b.maxY - roof.maxY <= 1.05 + 1e-6 && overlap(b, roof, 'X') > -0.1 && overlap(b, roof, 'Z') > -0.1);
  let best = 0;
  const done = new Set();
  for (const roof of terraces) {
    const start = !done.has(roof) && places.find((p) => on(roof, p));
    if (!start) continue;
    const deck = walk(start, null, { allow: (p) => p.y >= 2.9 }).places;
    const linked = terraces.filter((other) => deck.some((p) => on(other, p)));
    linked.forEach((other) => done.add(other));
    best = Math.max(best, linked.filter(hasParapet).length);
  }
  assert.ok(best >= 3, `${best} terraços ligados com parapeito`);
});

// ---- Porto ----

const cranes = () => {
  const fresh = new Set(newSolids('cargo_dock'));
  return groupTouching(solids('cargo_dock').filter((b) => b.maxY >= 17), 0.5, ['X', 'Z'])
    .filter((g) => g.some((b) => fresh.has(b)) && boundsOf(g).maxY >= 18 && g.some((b) => b.minY >= 8 && Math.max(b.w, b.d) >= 8));
};

test('comp. 7: o porto tem 2 guindastes de 18 m, um com rampa até a cabine', () => {
  const groups = cranes();
  assert.ok(groups.length >= 2, `${groups.length} guindastes`);
  assert.ok(groups.some((g) => climbed('cargo_dock', g, 8)), 'nenhuma cabine com acesso');
});

test('comp. 7: o porto tem pilhas de contêineres de 3 e 4 andares com 10 m', () => {
  const containers = solids('cargo_dock').filter((b) => b.h >= 2.2 && b.h <= 4 && Math.min(b.w, b.d) >= 2.2 && Math.max(b.w, b.d) >= 5);
  const sameSpot = (a, b) => overlap(a, b, 'X') > a.w / 2 && overlap(a, b, 'Z') > a.d / 2;
  const stacks = containers.filter((b) => Math.abs(b.minY) <= 0.1).map((base) => {
    const stack = [base];
    for (;;) {
      const next = containers.find((b) => Math.abs(b.minY - stack.at(-1).maxY) <= 0.1 && sameSpot(stack.at(-1), b));
      if (!next) return stack;
      stack.push(next);
    }
  }).filter((stack) => stack.length >= 3 && stack.at(-1).maxY >= 10);
  const floors = stacks.map((stack) => stack.length);
  assert.ok(floors.length >= 2 && floors.includes(3) && floors.some((n) => n >= 4), `andares: ${floors}`);
});

test('comp. 8: de 3 a 5 contêineres são abertos nas duas pontas e se passa por dentro', () => {
  const boxes = solids('cargo_dock');
  const { walk } = walked('cargo_dock');
  const solidAt = (x, z) => boxes.some((b) => isInRect(b, x, z) && b.minY < 1 && b.maxY > 1);
  const open = boxes.filter((roof) => {
    const short = Math.min(roof.w, roof.d);
    const long = Math.max(roof.w, roof.d);
    if (short < 2 || short > 4.5 || long < 5 || roof.h > 0.6 || roof.minY < 2 || roof.minY > 3.6) return false;
    const at = (along, across) => {
      const [cx, cz] = [(roof.minX + roof.maxX) / 2, (roof.minZ + roof.maxZ) / 2];
      return roof.w > roof.d ? { x: cx + along, y: 0, z: cz + across } : { x: cx + across, y: 0, z: cz + along };
    };
    const walled = [-1, 1].every((side) => range(-0.5, 0.3, 0.1).some((o) => {
      const p = at(0, side * (short / 2 + o));
      return solidAt(p.x, p.z);
    }));
    const [from, to] = [at(-long / 2 - 0.8, 0), at(long / 2 + 0.8, 0)];
    const inside = boundsOf([roof], 0);
    const lane = (p) => Math.abs(p.y) < 0.45 && (roof.w > roof.d
      ? p.z > inside.minZ && p.z < inside.maxZ && p.x > from.x - 0.6 && p.x < to.x + 0.6
      : p.x > inside.minX && p.x < inside.maxX && p.z > from.z - 0.6 && p.z < to.z + 0.6);
    return walled && isStandingRoom(boxes, from.x, from.z, PLAYER.RADIUS) && isStandingRoom(boxes, to.x, to.z, PLAYER.RADIUS) &&
      walk(from, to, { allow: lane })(to);
  });
  assert.ok(open.length >= 3 && open.length <= 5, `${open.length} contêineres abertos`);
});

// ---- Neve ----

const SIDES = { norte: (r, o) => [o, -r], sul: (r, o) => [o, r], leste: (r, o) => [r, o], oeste: (r, o) => [-r, o] };

test('comp. 9: o forte da neve tem muralha de 6 m, de pedra e gelo, com 4 portões', () => {
  const boxes = solids('snow_fort');
  const { reach } = walked('snow_fort');
  const solidAt = (x, y, z) => boxes.some((b) => isInRect(b, x, z) && y > b.minY && y < b.maxY);
  const closed = Object.entries(SIDES).filter(([, at]) => !range(8, 27, 0.25).some((r) => {
    const offsets = range(-r, r, 0.25);
    if (offsets.filter((o) => solidAt(at(r, o)[0], 5.9, at(r, o)[1])).length < offsets.length / 2) return false;
    const free = offsets.map((o) => [0.2, 1, 1.7].every((y) => !solidAt(at(r, o)[0], y, at(r, o)[1])));
    return free.some((_, i) => free.slice(i, i + 8).length === 8 && free.slice(i, i + 8).every(Boolean) &&
      free.slice(0, i).includes(false) && free.slice(i + 8).includes(false) &&
      reach({ x: at(r, offsets[i + 4])[0], z: at(r, offsets[i + 4])[1] }));
  }));
  assert.deepEqual(closed.map(([name]) => name), [], 'sem muralha de 6 m com portão');
  const mats = new Set(newSolids('snow_fort').filter(near(27)).filter((b) => b.maxY >= 6).map((b) => b.mat));
  assert.ok(mats.has('ice') && (mats.has('concrete') || mats.has('darkStone')), `materiais: ${[...mats]}`);
});

test('comp. 9: a torre de radar tem 16 m e rampa', () => {
  const tops = newSolids('snow_fort').filter(near(16)).filter((b) => b.maxY >= 16);
  assert.ok(tops.length > 0, 'sem torre de 16 m');
  assert.ok(climbed('snow_fort', tops, 9), 'torre sem subida');
});

test('comp. 10: a neve tem um hangar de 9 m em que se entra', () => {
  const slabs = newSolids('snow_fort').filter((b) => b.h <= 1.2 && b.minY >= 4);
  const roofs = groupTouching(slabs, 0.3).filter((g) => boundsOf(g).maxY >= 9 && g.reduce((sum, b) => sum + b.w * b.d, 0) >= 80);
  const { places } = walked('snow_fort');
  assert.ok(roofs.some((roof) => places.filter((p) => Math.abs(p.y) < 0.05 &&
    roof.some((b) => isInRect(b, p.x, p.z))).length >= 100), `${roofs.length} coberturas altas, nenhuma com chão dentro`);
});

test('comp. 10: trincheiras de neve de 1,2 a 2,5 m vão aos quatro cantos', () => {
  const walls = newSolids('snow_fort').filter((b) => b.mat === 'snow' && b.minY <= 0.1 && b.maxY >= 1.2 - 1e-6 &&
    b.maxY <= 2.5 + 1e-6 && Math.max(b.w, b.d) >= 2);
  const counts = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) =>
    walls.filter((b) => sx * (b.minX + b.maxX) > 8 && sz * (b.minZ + b.maxZ) > 8).length);
  assert.ok(counts.every((n) => n >= 2), `muros por canto: ${counts}`);
});

// ---- Lago ----

// O navio: tudo o que se toca, a partir da peça mais alta perto do meio.
const ship = () => {
  const boxes = solids('ice_rink');
  const [mast] = boxes.filter(near(14)).sort((a, b) => b.maxY - a.maxY);
  return groupTouching(boxes).find((group) => group.includes(mast)) ?? [];
};

test('comp. 11: no centro há um quebra-gelo de 28 m, com porão, convés, ponte de 11 m e rampas', () => {
  const hull = ship();
  const area = boundsOf(hull);
  assert.ok(isInRect(area, 0, 0), 'fora do centro');
  assert.ok(Math.max(area.maxX - area.minX, area.maxZ - area.minZ) >= 28, `comprimento ${area.maxX - area.minX} × ${area.maxZ - area.minZ}`);
  assert.ok(area.maxY >= 11, `altura ${area.maxY}`);
  const { places } = walked('ice_rink');
  const hold = places.filter((p) => p.y <= 0.5 && hull.some((b) => b.minY >= p.y + 1.7 && isInRect(b, p.x, p.z)));
  assert.ok(hold.length >= 40, `porão com ${hold.length} lugares`);
  const floors = listFloors(places, area, 2);
  assert.ok(floors.length >= 2, `convés e ponte: ${floors}`);
  assert.ok(MAPS.ice_rink.ramps.filter((r) => isInRect(area, (r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2)).length >= 2);
});

test('comp. 12: há icebergs em degraus de 6 a 14 m e um arco de gelo', () => {
  const hull = new Set(ship());
  const frozen = solids('ice_rink').filter((b) => !hull.has(b) && (b.mat === 'ice' || b.mat === 'snow'));
  const bergs = groupTouching(frozen).filter((g) => boundsOf(g).maxY >= 6 && boundsOf(g).maxY <= 14 &&
    new Set(g.map((b) => b.maxY.toFixed(1))).size >= 3);
  assert.ok(bergs.length >= 2, `${bergs.length} icebergs`);
  const { places } = walked('ice_rink');
  assert.ok(frozen.some((b) => b.minY >= 2.2 && places.some((p) => Math.abs(p.y) < 0.05 && isInRect(b, p.x, p.z))), 'sem arco');
});

const waterHoles = () => groupTouching((MAPS.ice_rink.waterZones ?? []).map((z) => ({ ...z, minY: 0, maxY: 0 })))
  .map((group) => ({ zones: group, area: boundsOf(group) }));

test('comp. 13: 3 buracos com água e rampa, a 8 m ou mais dos nascimentos e das Seções', () => {
  const map = MAPS.ice_rink;
  const holes = waterHoles();
  assert.ok(holes.length >= 3, `${holes.length} buracos`);
  for (const { zones, area } of holes) {
    const where = `buraco ${area.minX},${area.minZ}`;
    assert.ok(map.ramps.some((r) => r.yHigh >= -0.05 && zones.some((z) => r.yLow <= z.floorY + 0.1 &&
      overlap(r, z, 'X') > 0 && overlap(r, z, 'Z') > 0)), `${where} sem rampa`);
    assert.ok([...map.spawns, ...map.coupSites].every((p) => distanceToBox(area, p.x, p.z) >= 8), `${where} perto`);
  }
});

const inRamp = (map, p) => map.ramps.some((r) => isInRect({ minX: r.minX - 0.3, maxX: r.maxX + 0.3,
  minZ: r.minZ - 0.3, maxZ: r.maxZ + 0.3 }, p.x, p.z));

// Não escorrega: faixa de gripZones, ou em cima de um obstáculo que não é de gelo nem de neve.
const gripAt = () => {
  const map = MAPS.ice_rink;
  const firm = solids('ice_rink').filter((b) => b.mat !== 'ice' && b.mat !== 'snow');
  return (p) => (map.gripZones ?? []).some((z) => isInRect(z, p.x, p.z)) ||
    firm.some((b) => Math.abs(b.maxY - p.y) < 0.05 && isInRect(b, p.x, p.z));
};

test('comp. 14: 25% ou mais da área livre do lago não escorrega, em faixas de um lado ao outro', () => {
  const map = MAPS.ice_rink;
  const grips = gripAt();
  const { walk, places } = walked('ice_rink');
  const flat = places.filter((p) => p.y >= -0.05 && !inRamp(map, p));
  const firm = flat.filter(grips);
  assert.ok(firm.length >= flat.length * 0.25, `${((firm.length / flat.length) * 100).toFixed(1)}%`);
  const seen = new Set();
  const far = map.size / 4;
  const crosses = firm.some((start) => {
    if (seen.has(`${start.x},${start.y.toFixed(1)},${start.z}`)) return false;
    const strip = walk(start, null, { allow: (p) => inRamp(map, p) || grips(p) }).places;
    strip.forEach((p) => seen.add(`${p.x},${p.y.toFixed(1)},${p.z}`));
    return ['x', 'z'].some((a) => strip.some((p) => p[a] <= -far) && strip.some((p) => p[a] >= far));
  });
  assert.ok(crosses, 'nenhuma faixa vai de um lado ao outro');
});

// Mapa de gelo com uma faixa e três obstáculos; o host "a" é o jogador local e o "b" é um boneco.
const GRIP_CASES = [
  ['no gelo, fora da faixa, escorrega', 0, -20, 0, true],
  ['na faixa de gripZones não escorrega', 0, 0, 0, false],
  ['em cima de um obstáculo de madeira não escorrega', -15, 15, 1, false],
  ['em cima de um obstáculo de gelo escorrega', 0, 15, 1, true],
  ['em cima de um obstáculo de neve escorrega', 15, 15, 1, true],
];

// Partida no mapa de teste, com o "b" como boneco.
async function gripMatch(t, rules = []) {
  const host = await match(t);
  const block = (x, mat) => ({ x, y: 0.5, z: 15, w: 12, h: 1, d: 12, mat });
  const map = openMap('grip', 'deathmatch', { icePhysics: true, groundFriction: 0.065,
    gripZones: [{ minX: -30, maxX: 30, minZ: -6, maxZ: 6 }],
    obstacles: [block(-15, 'wood'), block(0, 'ice'), block(15, 'snow')] });
  host.game._applyChaosEffects(rules);
  Object.assign(host.game, { mapData: map, world: new World(host.game.scene, map) });
  t.after(() => host.game.world.dispose());
  player(host, 'b').isDummy = true;
  return host;
}

// Velocidade que sobra de 6 m/s depois de meio segundo sem tecla.
function slideSpeed(host, id, x, z, y) {
  place(host, id, x - 3, z, y);
  Object.assign(player(host, id), { vx: 6, grounded: true });
  for (let i = 0; i < 30; i++) host.game._fixedUpdate(1 / 60);
  return player(host, id).vx;
}

// Os dois lugares que não escorregam sem regra nem arma.
const FIRM_SPOTS = [['na faixa de gripZones', 0, 0, 0], ['sobre as tábuas', -15, 15, 1]];

for (const [who, id] of [['o jogador local', 'a'], ['o boneco que o host move', 'b']]) {
  test(`comp. 14: ${who} segue o atrito da faixa e do obstáculo`, async (t) => {
    const host = await gripMatch(t);
    for (const [name, x, z, y, slides] of GRIP_CASES) {
      const speed = slideSpeed(host, id, x, z, y);
      assert.ok(slides ? speed > 2 : speed < 0.5, `${name}: ${speed.toFixed(2)} m/s`);
    }
  });

  test(`comp. 14: com a regra de atrito da votação, ${who} escorrega na faixa e nas tábuas`, async (t) => {
    const host = await gripMatch(t, ['ice']);
    for (const [name, x, z, y] of FIRM_SPOTS) {
      const speed = slideSpeed(host, id, x, z, y);
      assert.ok(speed > 2, `${name}: ${speed.toFixed(2)} m/s`);
    }
  });

  test(`comp. 14: com o efeito slip de uma arma, ${who} escorrega na faixa e nas tábuas`, async (t) => {
    const host = await gripMatch(t);
    player(host, id).oddStatus.slip = host.game._gameTimeMs + 60_000;
    for (const [name, x, z, y] of FIRM_SPOTS) {
      const speed = slideSpeed(host, id, x, z, y);
      assert.ok(speed > 2, `${name}: ${speed.toFixed(2)} m/s`);
    }
  });
}

// ---- Nos cinco ----

for (const id of IDS) {
  test(`comp. 15: ${id} tem até 15% das linhas acima de 30 m e mediana de até 13 m`, () => {
    const { median, farShare } = measureSightlines(MAPS[id]);
    assert.ok(farShare <= 0.15 && median <= 13, `mediana ${median.toFixed(1)}, ${(farShare * 100).toFixed(1)}%`);
  });

  test(`comp. 16: os 4 nascimentos de ${id} se ligam a pé e têm cobertura a 8 m`, () => {
    const map = MAPS[id];
    const { walk, reach } = walked(id);
    const cover = buildCollidersFromMap(map).slice(4).filter((b) => b.minY <= 0.5 && b.maxY >= 1);
    assert.equal(map.spawns.length, 4);
    map.spawns.forEach((spawn, i) => {
      assert.ok(cover.some((b) => distanceToBox(b, spawn.x, spawn.z) <= 8), `nascimento ${i} sem cobertura`);
      if (i) assert.ok(reach(spawn) && walk(spawn, map.spawns[0])(map.spawns[0]), `nascimento ${i} isolado`);
    });
  });

  test(`comp. 17: as Seções de ${id} são do mapa, a 30 m, equilibradas, livres e sem visão dos nascimentos`, () => {
    const map = MAPS[id];
    assert.equal(COUP_SITE_TABLE[id], undefined, 'ainda está em coup_site_table');
    const sites = map.coupSites ?? [];
    assert.equal(sites.length, 2);
    assert.ok(Math.hypot(sites[0].x - sites[1].x, sites[0].z - sites[1].z) >= 30);
    const { attack, defense } = pickCoupPlaces(map.spawns, []);
    const colliders = buildCollidersFromMap(map);
    for (const site of sites) {
      const where = `Seção ${site.x},${site.z}`;
      const gap = Math.abs(Math.hypot(site.x - attack.x, site.z - attack.z) - Math.hypot(site.x - defense.x, site.z - defense.z));
      assert.ok(gap <= 6, `${where}: diferença ${gap.toFixed(1)}`);
      // Dentro do disco só o murinho, inteiro.
      const intruders = solids(id).filter((b) => b.maxY > 0.05 && b.minY < PLAYER.HEIGHT &&
        distanceToBox(b, site.x, site.z) < 3.5 - 1e-6 &&
        ![b.minX, b.maxX].every((x) => [b.minZ, b.maxZ].every((z) => Math.hypot(x - site.x, z - site.z) <= 3.5 + 1e-6)));
      assert.equal(intruders.length, 0, `${where}: disco ocupado`);
      assert.ok([...map.ramps, ...(map.groundHoles ?? [])].every((r) => distanceToBox(r, site.x, site.z) >= 3.5), `${where}: rampa ou buraco`);
      assert.ok(walked(id).reach(site), `${where}: sem acesso`);
      for (const team of [attack, defense]) {
        assert.ok(!hasLineOfSight(team.x, 1.6, team.z, site.x, 1.6, site.z, colliders), `${where}: vista de ${team.x},${team.z}`);
      }
    }
  });

  test(`comp. 18: a miniatura de ${id} mudou`, () => {
    const log = [];
    const gradient = { addColorStop: (...args) => log.push(['stop', ...args]) };
    const context = new Proxy({}, {
      get: (_, key) => (...args) => { log.push([key, ...args]); return gradient; },
      set: (_, key, value) => { if (typeof value !== 'object') log.push([key, value]); return true; },
    });
    const previous = globalThis.document;
    globalThis.document = { createElement: () => ({ getContext: () => context, toDataURL: () => 'data:' }) };
    createMapPreviewDataURL(id);
    globalThis.document = previous;
    let hash = 2166136261;
    for (const c of JSON.stringify(log)) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
    assert.notEqual((hash >>> 0).toString(36), BEFORE[id].preview);
  });

  test(`comp. 19: toda rampa de ${id} sobe a pé, sem pulo`, () => {
    const map = MAPS[id];
    const colliders = buildCollidersFromMap(map);
    const starts = { '+x': (r) => [r.minX, (r.minZ + r.maxZ) / 2, -Math.PI / 2], '-x': (r) => [r.maxX, (r.minZ + r.maxZ) / 2, Math.PI / 2],
      '+z': (r) => [(r.minX + r.maxX) / 2, r.minZ, Math.PI], '-z': (r) => [(r.minX + r.maxX) / 2, r.maxZ, 0] };
    const stuck = map.ramps.filter((ramp) => {
      const [x, z, yaw] = starts[ramp.dir](ramp);
      const state = { x, y: ramp.yLow, z, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
      for (let i = 0; i < 600; i++) {
        stepPlayerPhysics(state, { moveX: 0, moveZ: 1 }, colliders, 1 / 60, PLAYER, map.ramps,
          { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles, waterZones: map.waterZones });
        if (state.grounded && state.y >= ramp.yHigh - 0.2) return false;
      }
      return true;
    });
    assert.deepEqual(stuck.map((r) => `${r.minX},${r.minZ} até ${r.yHigh}`), []);
  });

  test(`Nunca: ${id} não tem obstáculo novo sobreposto`, () => {
    const all = MAPS[id].obstacles.map(toBox);
    const isNew = (b) => !oldKeys(id).has(b.key);
    assert.ok(all.some(isNew), 'nenhum obstáculo novo');
    const hits = [];
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
      if (overlap(a, b, 'X') > 0.05 && overlap(a, b, 'Y') > 0.05 && overlap(a, b, 'Z') > 0.05 && (isNew(a) || isNew(b))) {
        hits.push(`${a.minX},${a.minY},${a.minZ} em ${b.minX},${b.minY},${b.minZ}`);
      }
    }));
    assert.deepEqual(hits.slice(0, 5), [], `${hits.length} sobreposições`);
  });

  test(`Nunca: ensureRampFrontClearance não apaga peça nova de ${id}`, () => {
    // O lago é novo inteiro: nada dele pode sumir.
    const known = new Set(id === 'ice_rink' ? [] : BEFORE[id].cleared.map((values) => values.join(',')));
    assert.deepEqual((globalThis.clearedByRamps[id] ?? []).map(keyOf).filter((key) => !known.has(key)), []);
  });

  test(`Nunca: ${id} não tem área alcançável sem volta a pé`, () => {
    const { places, into, nodeOf } = walked(id);
    const back = new Set([nodeOf(places[0])]);
    const queue = [...back];
    for (let head = 0; head < queue.length; head++) {
      for (const from of into.get(queue[head]) ?? []) {
        if (!back.has(from)) { back.add(from); queue.push(from); }
      }
    }
    const trapped = places.filter((p) => !back.has(nodeOf(p)));
    assert.deepEqual(trapped.slice(0, 3), [], `${trapped.length} lugares sem volta`);
  });

  test(`Nunca: a bandeira da CTF tem um lugar livre em ${id}`, () => {
    assert.ok(isFlagSpotFree(MAPS[id], addFlagTower(MAPS[id]).flagTower));
  });
}

test('Nunca: o porto não tem árvore', () => {
  assert.equal((MAPS.cargo_dock.trees ?? []).length, 0);
});
