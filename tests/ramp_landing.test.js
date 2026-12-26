// Task 46: patamar na ponta alta das rampas soltas. O jogador anda com a física real.
import assert from 'node:assert/strict';
import test from 'node:test';
import { MAPS, PLAYER } from '../src/config.js';
import { addFlagTower } from '../src/flag_mode.js';
import { buildCollidersFromMap, getRampHeightAt, stepPlayerPhysics } from '../src/physics.js';
import { findEndGap } from '../src/ramp_supports.js';
import { findZoneSpots } from '../src/zone_spots.js';
import { overlap, toBox } from './map_sightlines.js';

const DT = 1 / 60;
const rect = (minX, maxX, minY, maxY, minZ, maxZ) => ({ minX, maxX, minY, maxY, minZ, maxZ });
const centerX = (r) => (r.minX + r.maxX) / 2;
const centerZ = (r) => (r.minZ + r.maxZ) / 2;

// up: sentido em z em que a rampa sobe. Medidas escritas a partir do contrato.
function warehouse(map, x, z, w, d) {
  const ramp = MAPS[map].ramps.find((r) => Math.abs(centerX(r) - x) < w / 2 && Math.abs(centerZ(r) - z) < d / 2 && r.yHigh === 3.2);
  const west = x + w / 2 - 0.6 - w * 0.38; // borda oeste do mezanino
  const landing = rect(ramp.minX, west, 2.84, 3.2, ramp.minZ - 2.2, ramp.minZ);
  const pillar = rect(ramp.minX, ramp.minX + 0.4, 0, 2.84, ramp.minZ - 2.2, ramp.minZ - 1.8);
  const [halfW, halfD] = [w / 2 - 0.25, d / 2 - 0.25];
  const doors = [[x, z - halfD, 'z'], [x, z + halfD, 'z'], [x - halfW, z, 'x'], [x + halfW, z, 'x']];
  return { name: `galpão de ${map} em x=${x}`, map, ramp, up: -1, top: 3.2, west, landing, pillar, doors, walkZ: ramp.minZ - 0.7 };
}

function mudHouse(x, z) {
  const west = x - 5.5;
  const ramp = MAPS.pyramid_oasis.ramps.find((r) => r.maxX <= west && r.maxX > west - 0.3 && Math.abs(centerZ(r) - z) < 5);
  const landing = rect(ramp.minX, west, 3.4, 3.76, z + 2, z + 5);
  const pillar = rect(ramp.minX, ramp.minX + 0.4, 0, 3.4, z + 4.6, z + 5);
  const doors = [[x - 2, z - 4.775, 'z'], [x + 2, z + 4.775, 'z'], [x + 5.275, z, 'x']];
  return { name: `casa de barro em z=${z}`, map: 'pyramid_oasis', ramp, up: 1, top: 3.76, west, landing, pillar, doors, walkZ: z + 3.5 };
}

const WAREHOUSES = [
  warehouse('arena_01', 28, -45, 13, 10),
  warehouse('cargo_dock', 0, 42, 13.5, 10.5),
  warehouse('sky_foundry', -52, -50, 14.5, 12),
  warehouse('sky_foundry', 52, 50, 14.5, 12),
];
// Já antes da task 46, uma rampa da Fundição fecha a porta leste deste galpão.
WAREHOUSES[2].doors.pop();
const SITES = [...WAREHOUSES, mudHouse(-37, -11), mudHouse(-37, 15)];

const isSameBox = (a, b) => ['minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ'].every((k) => Math.abs(a[k] - b[k]) < 0.02);
const show = (p) => `x=${p.x.toFixed(2)} y=${p.y.toFixed(2)} z=${p.z.toFixed(2)}`;
const bodyAt = (x, y, z) => ({ x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true });

// Anda até `to` (só x e z), sem pular; solta a tecla ao chegar e deixa o corpo parar.
function walkTo(mapId, body, to) {
  const map = MAPS[mapId];
  const colliders = buildCollidersFromMap(map);
  const options = { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles };
  const trail = [];
  const step = (moveX, moveZ) => {
    stepPlayerPhysics(body, { moveX, moveZ, jump: false, sprint: false, crouch: false }, colliders, DT, PLAYER, map.ramps, options);
    trail.push({ x: body.x, y: body.y, z: body.z });
  };
  for (let i = 0; i < 600 && Math.hypot(to.x - body.x, to.z - body.z) > 0.35; i++) {
    const length = Math.hypot(to.x - body.x, to.z - body.z);
    step((to.x - body.x) / length, -(to.z - body.z) / length);
  }
  for (let i = 0; i < 40; i++) step(0, 0);
  return trail;
}

function rampPath(site) {
  const stop = { x: centerX(site.ramp), z: centerZ(site.landing) };
  const low = site.up > 0 ? site.ramp.minZ : site.ramp.maxZ;
  return { foot: { x: stop.x, z: low - site.up }, stop, inside: { x: site.west + 1, z: site.walkZ } };
}
const assertAt = (body, to, y, label) => assert.ok(Math.hypot(body.x - to.x, body.z - to.z) < 0.7 &&
  Math.abs(body.y - y) < 0.05 && body.grounded, `${label}: parou em ${show(body)}`);

for (const site of SITES) {
  test(`T-46 comp. 2 e 5: ${site.name}, sobe a rampa, para no patamar e passa ao piso de cima`, () => {
    const { foot, stop, inside } = rampPath(site);
    const body = bodyAt(foot.x, 0, foot.z);
    walkTo(site.map, body, stop);
    assertAt(body, stop, site.top, 'patamar');
    const across = walkTo(site.map, body, { x: inside.x, z: body.z });
    const fell = across.find((p) => Math.abs(p.y - site.top) > 0.05);
    assert.ok(!fell, `saiu do piso em ${fell && show(fell)}`);
    assert.ok(body.x > site.west + 0.5 && body.grounded, `não entrou no piso: ${show(body)}`);
  });

  test(`T-46 comp. 3: ${site.name}, volta ao patamar e desce até o chão sem pular`, () => {
    const { foot, stop, inside } = rampPath(site);
    const body = bodyAt(inside.x, site.top, inside.z);
    walkTo(site.map, body, { x: stop.x, z: inside.z });
    walkTo(site.map, body, stop);
    assertAt(body, stop, site.top, 'patamar');
    const down = walkTo(site.map, body, foot);
    const off = down.find((p) => p.z > site.ramp.minZ && p.z < site.ramp.maxZ &&
      p.y < getRampHeightAt(site.ramp, p.x, p.z) - 0.1);
    assert.ok(!off, `atravessou a rampa em ${off && show(off)}`);
    assertAt(body, foot, 0, 'pé da rampa');
  });

  test(`T-46 comp. 5: ${site.name}, as portas continuam a dar passagem`, () => {
    for (const [x, z, axis] of site.doors) {
      for (const side of [-1, 1]) {
        const at = (s) => ({ x: x + (axis === 'x' ? s * 0.9 : 0), z: z + (axis === 'z' ? s * 0.9 : 0) });
        const body = bodyAt(at(side).x, 0, at(side).z);
        walkTo(site.map, body, at(-side));
        // Dentro do galpão o pé da rampa fica junto da porta: subir um degrau ainda é passar.
        assert.ok(Math.hypot(body.x - at(-side).x, body.z - at(-side).z) < 0.7 && body.y < 0.42,
          `porta em ${x},${z} lado ${side}: parou em ${show(body)}`);
      }
    }
  });

  test(`T-46 Nunca: ${site.name}, patamar e pilar não sobrepõem peça, rampa, nascimento, bomba, bandeira ou zona`, () => {
    const map = MAPS[site.map];
    const all = map.obstacles.map(toBox);
    const spots = [...map.spawns, ...(map.coupSites ?? []), addFlagTower(map).flagTower, ...findZoneSpots(map),
      ...(map.flagSpot ? [map.flagSpot] : [])];
    for (const piece of [site.landing, site.pillar]) {
      assert.equal(all.filter((box) => isSameBox(box, piece)).length, 1, `falta a peça ${JSON.stringify(piece)}`);
      const clash = all.filter((box) => !isSameBox(box, piece) && ['X', 'Y', 'Z'].every((a) => overlap(piece, box, a) > 0.005));
      assert.deepEqual(clash.map((box) => box.key), []);
      assert.deepEqual(map.ramps.filter((r) => overlap(piece, r, 'X') > 0.005 && overlap(piece, r, 'Z') > 0.005), []);
      const caught = spots.filter((p) => p.x > piece.minX && p.x < piece.maxX && p.z > piece.minZ && p.z < piece.maxZ &&
        (p.y ?? 0) < piece.maxY && (p.y ?? 0) + PLAYER.HEIGHT > piece.minY);
      assert.deepEqual(caught, []);
    }
  });
}

for (const site of WAREHOUSES) {
  test(`T-46 comp. 4: ${site.name}, um jogador em pé passa embaixo do patamar`, () => {
    assert.ok(MAPS[site.map].obstacles.some((o) => isSameBox(toBox(o), site.landing)), 'falta o patamar');
    const to = { x: site.west + 1.2, z: centerZ(site.landing) };
    const body = bodyAt(site.ramp.minX - 1, 0, to.z);
    const trail = walkTo(site.map, body, to);
    assert.ok(trail.every((p) => Math.abs(p.y) < 0.05), 'saiu do chão');
    assertAt(body, to, 0, 'outro lado');
  });
}

// Lateral encostada: um piso colado à rampa, na altura da ponta alta.
function touchesSideways(ramp, colliders) {
  const [along, across] = ramp.dir[1] === 'x' ? ['X', 'Z'] : ['Z', 'X'];
  const high = ramp.dir[0] === '+' ? ramp[`max${along}`] : ramp[`min${along}`];
  return colliders.some((box) => box[`min${along}`] < high + 0.05 && box[`max${along}`] > high - 0.05 &&
    (Math.abs(box[`min${across}`] - ramp[`max${across}`]) < 0.02 || Math.abs(box[`max${across}`] - ramp[`min${across}`]) < 0.02) &&
    Math.abs(box.maxY - ramp.yHigh) <= 0.3);
}

function endGapOf(ramp, surroundings) {
  const along = ramp.dir[1] === 'x' ? 'X' : 'Z';
  const across = along === 'X' ? 'Z' : 'X';
  const sign = ramp.dir[0] === '+' ? 1 : -1;
  const start = sign > 0 ? ramp[`min${along}`] : ramp[`max${along}`];
  const area = (u0, u1, v0, v1) => {
    const ends = [start + sign * u0, start + sign * u1];
    return { [`min${along}`]: Math.min(...ends), [`max${along}`]: Math.max(...ends),
      [`min${across}`]: ramp[`min${across}`] + v0, [`max${across}`]: ramp[`min${across}`] + v1 };
  };
  const length = ramp[`max${along}`] - ramp[`min${along}`];
  const width = ramp[`max${across}`] - ramp[`min${across}`];
  return findEndGap({ length, width, yHigh: ramp.yHigh, area }, ramp, surroundings).size;
}

test('T-46 comp. 1: em todo mapa, a ponta alta de toda rampa toca um piso, outra rampa ou o chão', () => {
  const loose = Object.entries(MAPS).flatMap(([id, map]) => {
    const surroundings = { colliders: buildCollidersFromMap(map), ramps: map.ramps ?? [], groundHoles: map.groundHoles };
    return (map.ramps ?? []).flatMap((ramp, index) => (endGapOf(ramp, surroundings) <= 0.62 ||
      touchesSideways(ramp, surroundings.colliders) ? [] : [`${id} #${index}`]));
  });
  assert.deepEqual(loose, []);
});
