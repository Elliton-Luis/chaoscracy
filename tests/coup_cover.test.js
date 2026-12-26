// Task 31: o murinho das Seções do Golpe de Estado.
import assert from 'node:assert/strict';
import test from 'node:test';
import { MAPS, PLAYABLE_MAP_IDS, PLAYER } from '../src/config.js';
import { pickCoupPlaces } from '../src/coup_places.js';
import { addFlagTower } from '../src/flag_mode.js';
import { buildCollidersFromMap } from '../src/physics.js';
import { findZoneSpots } from '../src/zone_spots.js';
import { distanceToBox, rayDistance } from './map_sightlines.js';

// Import dinâmico: sem o módulo, só o teste dele falha.
const coverModule = await import('../src/coup_cover.js').catch((error) => ({ loadError: error }));

const OWN_SITES = ['pyramid_ruins', 'pyramid_oasis', 'canyon_fortress',
  'forest_camp', 'desert_town', 'cargo_dock', 'snow_fort', 'ice_rink', 'sky_foundry', 'sky_citadel', 'maze_city'];
const SECTION_RADIUS = 3.5;

const sitesOf = (map) => {
  assert.equal(map.coupSites?.length, 2, `${map.id}: coupSites`);
  return map.coupSites;
};
const toBox = (o) => ({ minX: o.x - o.w / 2, maxX: o.x + o.w / 2, minY: o.y - o.h / 2, maxY: o.y + o.h / 2,
  minZ: o.z - o.d / 2, maxZ: o.z + o.d / 2 });
const isInside = (o, site) => [-1, 1].every((sx) => [-1, 1].every((sz) =>
  Math.hypot(o.x + (sx * o.w) / 2 - site.x, o.z + (sz * o.d) / 2 - site.z) <= SECTION_RADIUS + 1e-6));
// Murinho: bloco sobre o chão, inteiro dentro do raio da Seção.
const coverOf = (map, site) => map.obstacles.filter((o) =>
  !o.noCollision && o.y + o.h / 2 > site.y + 0.05 && o.y - o.h / 2 < site.y + 1.9 && isInside(o, site));
const allCover = (map) => new Set(sitesOf(map).flatMap((site) => coverOf(map, site)));

const eachSection = async (t, check) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => sitesOf(MAPS[id]).forEach((site, i) =>
      check(MAPS[id], site, coverOf(MAPS[id], site), `${id} Seção ${'AB'[i]}`)));
  }
};

// Só o mapa de dois andares (task 45) tem uma Seção a 7 m e a outra no chão.
const SITE_HEIGHTS = { maze_city: [0, 7] };

test('comp. 1: todo mapa tem duas Seções no chão, a 30 m ou mais', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const [a, b] = sitesOf(MAPS[id]);
      assert.deepEqual([a.y, b.y].sort((x, y) => x - y), SITE_HEIGHTS[id] ?? [0, 0]);
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 30);
    });
  }
});

test('comp. 2: cada Seção tem de 3 a 5 blocos, inteiros no raio e com o centro a até 3,3 m', async (t) => {
  await eachSection(t, (map, site, cover, where) => {
    assert.ok(cover.length >= 3 && cover.length <= 5, `${where}: ${cover.length} blocos`);
    assert.ok(cover.every((o) => Math.hypot(o.x - site.x, o.z - site.z) <= 3.3 + 1e-6), `${where}: centro longe`);
  });
});

test('comp. 3: o murinho tem de 1,0 a 1,2 m e no máximo um bloco chega a 1,9 m', async (t) => {
  await eachSection(t, (map, site, cover, where) => {
    const tops = cover.map((o) => o.y + o.h / 2 - site.y);
    assert.ok(cover.every((o) => Math.abs(o.y - o.h / 2 - site.y) < 0.01), `${where}: bloco fora do chão`);
    assert.ok(tops.every((top) => top >= 1 - 1e-6 && top <= 1.9 + 1e-6), `${where}: alturas ${tops}`);
    assert.ok(tops.filter((top) => top > 1.2 + 1e-6).length <= 1, `${where}: alturas ${tops}`);
  });
});

test('comp. 4: o murinho cobre de 40% a 65% da volta e fica dos dois lados de onde os times vêm', async (t) => {
  await eachSection(t, (map, site, cover, where) => {
    const boxes = cover.map(toBox).filter((box) => box.minY <= site.y + 0.8 && box.maxY >= site.y + 0.8);
    let hits = 0;
    for (let deg = 0; deg < 360; deg++) {
      const angle = (deg * Math.PI) / 180;
      hits += Number(boxes.some((box) =>
        rayDistance(box, site.x, site.z, Math.cos(angle), Math.sin(angle)) <= SECTION_RADIUS));
    }
    assert.ok(hits >= 0.4 * 360 && hits <= 0.65 * 360, `${where}: ${(hits / 3.6).toFixed(0)}% da volta`);
    const { attack, defense } = pickCoupPlaces(map.spawns, []);
    for (const team of [attack, defense]) {
      assert.ok(cover.some((o) => (o.x - site.x) * (team.x - site.x) + (o.z - site.z) * (team.z - site.z) > 0),
        `${where}: nada do lado de ${team.x},${team.z}`);
    }
  });
});

// Direções em que um vão de 1,2 m sai do ponto em linha reta, agrupadas em passagens.
function countPassages(boxes, site) {
  const open = Array.from({ length: 360 }, (_, deg) => {
    const angle = (deg * Math.PI) / 180;
    return Array.from({ length: 41 }, (_, i) => i / 10).every((t) => boxes.every((box) =>
      distanceToBox(box, site.x + Math.cos(angle) * t, site.z + Math.sin(angle) * t) >= 0.6 - 1e-6));
  });
  return open.filter((isOpen, deg) => isOpen && !open[(deg + 359) % 360]).length;
}

test('comp. 5: o ponto fica livre em 1,2 m e sobram duas passagens de 1,2 m', async (t) => {
  await eachSection(t, (map, site, cover, where) => {
    const boxes = buildCollidersFromMap(map).filter((box) => box.minY < site.y + PLAYER.HEIGHT && box.maxY > site.y + 0.05);
    assert.ok(boxes.every((box) => distanceToBox(box, site.x, site.z) >= 1.2 - 1e-6), `${where}: ponto apertado`);
    const passages = countPassages(boxes.filter((box) => box.maxY > site.y + 0.42 && distanceToBox(box, site.x, site.z) < 5), site);
    assert.ok(passages >= 2, `${where}: ${passages} passagens`);
  });
});

test('comp. 6: o murinho usa um material que o mapa já usa', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const map = MAPS[id];
      const cover = allCover(map);
      const used = new Set([map.perimeterMat, map.floorMat, ...(map.ramps ?? []).map((r) => r.mat),
        ...map.obstacles.filter((o) => !cover.has(o)).map((o) => o.mat)]);
      assert.deepEqual([...cover].filter((o) => !used.has(o.mat)).map((o) => o.mat), []);
    });
  }
});

test('comp. 7: a CTF mantém as mesmas Seções do mapa', () => {
  for (const id of PLAYABLE_MAP_IDS) {
    assert.deepEqual(addFlagTower(MAPS[id]).coupSites, sitesOf(MAPS[id]), id);
  }
});

test('Nunca: o murinho não encosta em obstáculo, rampa, buraco, árvore ou nascimento', async (t) => {
  await eachSection(t, (map, site, cover, where) => {
    const own = allCover(map);
    const others = [
      ...map.obstacles.filter((o) => !own.has(o) && !o.noCollision).map(toBox),
      ...(map.ramps ?? []).map((r) => ({ ...r, minY: r.yLow, maxY: r.yHigh })),
      ...(map.groundHoles ?? []), ...(map.waterZones ?? []).map((zone) => ({ ...zone, minY: undefined })),
      ...buildCollidersFromMap({ ...map, obstacles: [] }).slice(4),
      ...map.spawns.map((p) => ({ minX: p.x, maxX: p.x, minZ: p.z, maxZ: p.z, minY: p.y, maxY: p.y + PLAYER.HEIGHT })),
    ];
    const touching = cover.flatMap((o) => {
      const a = toBox(o);
      return others.filter((b) => a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ &&
        (b.minY === undefined || (a.minY < b.maxY - 0.01 && a.maxY > b.minY)))
        .map((b) => ({ murinho: o, other: b }));
    });
    assert.deepEqual(touching.slice(0, 2), [], where);
  });
});

test('Nunca: os murinhos não mudam as Seções sorteadas do mapa', async (t) => {
  for (const id of PLAYABLE_MAP_IDS.filter((id) => !OWN_SITES.includes(id))) {
    await t.test(id, () => {
      const map = MAPS[id];
      const cover = allCover(map);
      const before = { ...map, obstacles: map.obstacles.filter((o) => !cover.has(o)) };
      assert.ok(cover.size > 0, 'mapa sem murinho');
      assert.deepEqual(map.coupSites, pickCoupPlaces(before.spawns, findZoneSpots(before)).sites);
    });
  }
});

test('Nunca: a Zona Móvel continua com 20 lugares ou mais', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { length } = findZoneSpots(MAPS[id]);
      assert.ok(length >= 20, `${length} lugares`);
    });
  }
});

test('addCoupCover mantém as coupSites que o mapa define e põe o murinho nelas', () => {
  if (coverModule.loadError) throw coverModule.loadError;
  const coupSites = [{ x: -20, y: 0, z: 0 }, { x: 20, y: 0, z: 0 }];
  const map = { id: 'open', size: 80, wallHeight: 7, wallThickness: 1, ramps: [], trees: [], groundHoles: [],
    obstacles: [{ x: 0, y: 1, z: 30, w: 2, h: 2, d: 2, mat: 'brick' }], coupSites: structuredClone(coupSites),
    spawns: [{ x: -36, y: 0, z: -36 }, { x: 36, y: 0, z: 36 }, { x: -36, y: 0, z: 36 }, { x: 36, y: 0, z: -36 }] };
  coverModule.addCoupCover(map);
  assert.deepEqual(map.coupSites, coupSites);
  assert.ok(coupSites.every((site) => coverOf(map, site).length >= 3));
});
