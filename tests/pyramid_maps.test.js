// Task 34: as duas pirâmides com cobertura e com cara própria.
import assert from 'node:assert/strict';
import test from 'node:test';
import { MAPS } from '../src/config.js';
import { pickCoupPlaces } from '../src/coup_places.js';
import { addFlagTower } from '../src/flag_mode.js';
import { buildCollidersFromMap, hasLineOfSight } from '../src/physics.js';
import { distanceToBox, isFlagSpotFree, isInRect, measureSightlines, walkGrid } from './map_sightlines.js';

const giza = MAPS.pyramid_ruins;
const temple = MAPS.pyramid_oasis;

// Retrato de Gizé antes da task 34: um código por obstáculo (x,y,z,w,h,d em cm).
const OLD_OBSTACLES = `
1f1cf7u 1t8rbur 1pf5d2h qrjafy 1h1i7ua 1kzeioy 1gif2a4 1rka4e1 1iiimdj 1t3vhs9 mxqkra f9hsvq 1ir68on womx34 
pdo052 19ft0co 11kxtag 1swr4hy 1ddgoe7 lh3fgg s0hwtt v15sme 1tz420c 1aeyh42 rqkl2s ogvf38 1c9s8ea de9sxm 
1psm5zr ikqy1o 5osft1 1mtlvui 1fyf0un 1wsb5b6 9bbrmi 19z01vm 1kyc1s vsvd63 1yblm7h 1o8bhwn 1657zxv 1or1qyr 
5ivnxa bgbmt cc3bt lqx9o5 1nhm1vn 10aa4o2 je5264 1gy7pj egek95 me90jt 16hbvl9 uclsy2 11ynn46 1uyzm0o 7ufqyc 
1l2cd8n 1ixnmcb 1di3r15 f8dpmd pdzv1q 15flxr6 ris0oq 1fopnvj cfqtzk tworcc ece5bn 1fcr102 1ijl0mo 13sy6uy 
irbein 7abwrm h81yho 11vi9f1 1dii6vd qi3hs e7lvq4 1t1q8bc 1owhous rtxgco jr47zj 1ljrplb pppm45 1epiwn0 z5bs8v 
1d8ikli utzvz8 nymi7q 5cnagy vc7xr1 n14nf5 lgwfv3 xctev7 1f8wpcg jvl8ss 1q7m0kh t8v911 1gedrte ftktum 1wm352o 
1yj07tp 7zzffj 11648kz 1gqeulo 15u1n4m 1qhkjpy oqoify 19kl8gn 13gkpnw 1x53xk6 4lqckm 1tcvp11 na1hok rgk0p4 
bpxjxl i0669k 1mw2jdv 17e5wsd w0b45b t709k2 1rqnymn l1cqer 1vgk0r 112jr4y imm3uu 1gadowa 1rl7gg4 13zbtf4 
16xrisu 1wten88 z1q70b sxg1yc 1qk9kv3 e8oakk 9qrbol vjs3ki fnyumv 1vbdj1f c79lyb 127a2gf h9dgjd 15lyuq 
1yfmbiz 5pn0vk 1ub9ky5 1aaomri 1bwcxj5 13zse26 syoa6e u0xa45 ak77ax 1iundzl 1dxbvbf 15pop1y 1dwv8dq 25p2tu 
2ik81q 16oba90 1jvdx49 hyhfes 1ps6xoj aeq9lz ikp2xj 1qqodlz 1am4xyp 16qrq68 1j9x9gj o4b10o 1h14f2h 18dqrc3 
1fskxvu s4v863 69i4pt lga4lv 19y8v13 p8a1jg 1x3vl11 t7ypot eeh61g 7thhic qa3r2u 6zudza 1wyklow bb9m87 13hd2qf 
l35hhd 10onesm hnkzys 1m6dcwp fhygta 1t3ppcb eapwsm 1ws4kn jp1ypf 1u13t76 11wvhhx 1b470x2 1ghwyhn 5jv30w 
1y0ov6q 1hphtwb 1ulfrbo 1gopd9s v2yhy8 66v319 1vvld3n 1nd0rcm 7c4bjz n6ddfz uqj9pp n02inm z5onf4 wqwyed 
k1tkp6 1g0nisf 2pns6c 1oo81mj 1vxppo7 1h703y4 1oz9tpk 10470f9 1wycvoa 15ly22l 1ys4g8k 6zrokl 1spq7n3 8jqnh2 
1ew68j 48nppf 142ypiq nxcd3r kiy97e 131bwhp 1ixdtkm 12cp3ut 1ssmt0o 14pkp1p jtry4j thbmum kfovab 1j94he7 
c2txif 6bcq22 qug58 15dwo5s 1em39i5 15vczzp iaw2kz 14kwkji gymzs s1z313 qc7avn iv28c2 1rb0wyq 47abrw 1xb8eqk 
h4x53c 1sr7q4o 1ucbe80 rjeqpp 1hvn9i5 vfnc1q stfefh 105qpyf rw7f1r 1s2huog 140vge l8pj39 xk028i 1kjq988 
1nd6c1b j7r6e bnnjov yk8rxf ko8lm9 yxe1hz u5ry86 1uzpmxx 1qi262o 1avekdq 11jgfze 1wia4hl 17uep2n 19ohtx4 
qaa1p 1ctgt9l`.trim().split(/\s+/);
const SOUTH_TUNNEL = [
  '0,-430,3400,3580,60,600',
  '0,-21,3400,2000,32,480',
  '0,-202,3121,3500,395,60',
  '0,-202,3679,3500,395,60',
  '-1375,32,3122,750,64,52',
  '-1375,32,3678,750,64,52',
  '1375,32,3122,750,64,52',
  '1375,32,3678,750,64,52',
  '-280,-340,3320,140,120,140',
  '280,-340,3480,140,120,140',
];
const OLD_RAMPS = [
  '-210,210,-1598,-268,0,1400,+z',
  '-210,210,268,1598,0,1400,-z',
  '-3610,-3190,-3943,-3268,0,1000,+z',
  '-3610,-3190,-2732,-2057,0,1000,-z',
  '3190,3610,2057,2732,0,1000,+z',
  '3190,3610,3268,3943,0,1000,-z',
  '-1750,-1000,3160,3640,-400,0,-x',
  '1000,1750,3160,3640,-400,0,+x',
  '-1750,-1000,-3640,-3160,-400,0,-x',
  '1000,1750,-3640,-3160,-400,0,+x',
  '-4164,-3633,233,714,0,360,-z',
  '3086,3567,433,864,0,360,-z',
];
const OLD_HOLES = [
  '-1750,-1000,3160,3640',
  '1000,1750,3160,3640',
  '-1750,-1000,-3640,-3160',
  '1000,1750,-3640,-3160',
];

const cm = (values) => values.map((v) => (typeof v === 'number' ? Math.round(v * 100) : v)).join(',');
const obstacleKey = (o) => cm([o.x, o.y, o.z, o.w, o.h, o.d]);
const hash = (text) => {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
};
const newObstacles = () => giza.obstacles.filter((o) => !OLD_OBSTACLES.includes(hash(obstacleKey(o))));

const walks = new Map();
const walkOf = (map) => {
  if (!walks.has(map.id)) {
    const walk = walkGrid(map);
    walks.set(map.id, { walk, reach: walk(map.spawns[0]) });
  }
  return walks.get(map.id);
};

test('comp. 1: Gizé ganha muros de alturas diferentes e 12 cactos', () => {
  const walls = newObstacles().filter((o) => Math.abs(o.y - o.h / 2) < 0.05 && o.h >= 1.2 && o.h <= 5 &&
    Math.max(o.w, o.d) >= 2 * Math.min(o.w, o.d));
  const heights = new Set(walls.map((o) => o.h.toFixed(1)));
  assert.ok(heights.size >= 3, `alturas novas: ${[...heights]}`);
  assert.ok((giza.trees ?? []).filter((tree) => tree.kind === 'cactus').length >= 12);
});

test('comp. 2: Gizé mantém as rampas, os buracos e ao menos 95% dos obstáculos', () => {
  const now = new Set(giza.obstacles.map((o) => hash(obstacleKey(o))));
  const missing = OLD_OBSTACLES.filter((code) => !now.has(code));
  assert.ok(missing.length <= Math.floor(OLD_OBSTACLES.length * 0.05), `${missing.length} sumiram`);
  const ramps = new Set(giza.ramps.map((r) => cm([r.minX, r.maxX, r.minZ, r.maxZ, r.yLow, r.yHigh, r.dir])));
  assert.deepEqual(OLD_RAMPS.filter((r) => !ramps.has(r)), []);
  const holes = new Set(giza.groundHoles.map((h) => cm([h.minX, h.maxX, h.minZ, h.maxZ])));
  assert.deepEqual(OLD_HOLES.filter((h) => !holes.has(h)), []);
});

test('Nunca: o túnel sul de Gizé não muda', () => {
  const near = giza.obstacles.filter((o) => Math.abs(o.z - 34) <= 3.5 && Math.abs(o.x) <= 18 && o.y - o.h / 2 < 0);
  assert.deepEqual(near.map(obstacleKey).sort(), SOUTH_TUNNEL.filter((key) => {
    const [, y, , , h] = key.split(',').map(Number);
    return y - h / 2 < 0;
  }).sort());
  const all = new Set(giza.obstacles.map(obstacleKey));
  assert.deepEqual(SOUTH_TUNNEL.filter((key) => !all.has(key)), []);
});

test('comp. 1 e 3: os summaries mudam e o templo mantém id, nome e tamanho', () => {
  assert.notEqual(giza.summary, '104×104 · Pirâmides, catacumbas, pilares e torres 22m só parkour');
  assert.notEqual(temple.summary, '108×108 · 3 pirâmides, torres 24m só parkour, casa 2 andares e pilares');
  assert.deepEqual([temple.id, temple.name, temple.size], ['pyramid_oasis', 'Templo das Pirâmides', 108]);
});

test('comp. 3: o templo tem uma pirâmide ao norte e nenhuma ao sul', () => {
  const blocks = temple.obstacles.filter((o) => o.w >= 8 && o.d >= 8 && o.h >= 1.5 && o.y > 0);
  assert.ok(blocks.some((o) => o.z < 0 && o.w >= 12 && o.d >= 12), 'sem a pirâmide do norte');
  assert.deepEqual(blocks.filter((o) => o.z > 0), []);
});

const lake = () => {
  const zones = temple.waterZones ?? [];
  assert.ok(zones.length > 0, 'sem lago');
  const edge = (key, pick) => pick(...zones.map((zone) => zone[key]));
  return { zones, minX: edge('minX', Math.min), maxX: edge('maxX', Math.max), minZ: edge('minZ', Math.min), maxZ: edge('maxZ', Math.max) };
};

test('comp. 4: o lago central tem 14×10 m, 1,8 m de fundo e 2 rampas de saída', () => {
  const { zones, minX, maxX, minZ, maxZ } = lake();
  const sides = [maxX - minX, maxZ - minZ].sort((a, b) => b - a);
  assert.ok(sides[0] >= 14 && sides[1] >= 10, `${sides}`);
  assert.ok(minX < 0 && maxX > 0 && minZ < 8 && maxZ > -8, 'fora do centro');
  assert.ok(zones.every((zone) => zone.floorY <= -1.8));
  const exits = temple.ramps.filter((r) => r.yHigh >= -0.05 && zones.some((zone) => r.yLow <= zone.floorY + 0.05 &&
    r.minX < zone.maxX && r.maxX > zone.minX && r.minZ < zone.maxZ && r.maxZ > zone.minZ));
  assert.ok(exits.length >= 2, `${exits.length} rampas`);
});

test('comp. 4: uma ponte de chão firme atravessa o lago', () => {
  const { zones, minX, maxX, minZ, maxZ } = lake();
  const dry = (x, z) => !zones.some((zone) => isInRect(zone, x, z));
  const steps = (from, to) => Array.from({ length: Math.floor((to - from) * 5) + 1 }, (_, i) => from + i / 5);
  const alongZ = steps(minX + 0.5, maxX - 0.5).some((x) => steps(minZ, maxZ).every((z) => dry(x, z)));
  const alongX = steps(minZ + 0.5, maxZ - 0.5).some((z) => steps(minX, maxX).every((x) => dry(x, z)));
  assert.ok(alongZ || alongX);
});

test('comp. 4: 8 palmeiras ou mais cercam o lago', () => {
  const { minX, maxX, minZ, maxZ } = lake();
  const palms = (temple.trees ?? []).filter((tree) => tree.kind === 'palm');
  assert.ok(palms.length >= 8, `${palms.length}`);
  const [x, z] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
  assert.ok(palms.some((p) => p.x < x) && palms.some((p) => p.x > x) && palms.some((p) => p.z < z) && palms.some((p) => p.z > z));
});

test('comp. 5: ao sul há um muro de 6 m e um teto de salão com acesso', () => {
  assert.ok(temple.obstacles.some((o) => o.z > 0 && o.y - o.h / 2 <= 0.05 && o.y + o.h / 2 >= 6 && Math.max(o.w, o.d) >= 8));
  const roofs = temple.obstacles.filter((o) => o.z > 0 && o.y - o.h / 2 >= 3 && o.h <= 1.5 && o.w * o.d >= 30);
  assert.ok(roofs.length > 0, 'sem teto');
  const { reach } = walkOf(temple);
  assert.ok(reach.places.some((p) => roofs.some((o) => Math.abs(p.y - (o.y + o.h / 2)) < 0.05 &&
    Math.abs(p.x - o.x) <= o.w / 2 && Math.abs(p.z - o.z) <= o.d / 2)), 'teto sem acesso');
});

for (const map of [giza, temple]) {
  test(`comp. 8: ${map.id} tem até 18% das linhas acima de 30 m e mediana de até 14 m`, () => {
    const { median, farShare } = measureSightlines(map);
    assert.ok(farShare <= 0.18 && median <= 14, `mediana ${median.toFixed(1)}, ${(farShare * 100).toFixed(1)}%`);
  });

  test(`comp. 9: os 4 nascimentos de ${map.id} se ligam a pé e têm cobertura a 8 m`, () => {
    assert.equal(map.spawns.length, 4);
    const { walk, reach } = walkOf(map);
    const cover = buildCollidersFromMap(map).slice(4).filter((b) => b.minY <= 0.5 && b.maxY >= 1);
    map.spawns.forEach((spawn, i) => {
      assert.ok(cover.some((b) => distanceToBox(b, spawn.x, spawn.z) <= 8), `nascimento ${i} sem cobertura`);
      if (i) assert.ok(reach(spawn) && walk(spawn, map.spawns[0])(map.spawns[0]), `nascimento ${i} isolado`);
    });
  });

  test(`comp. 10: as Seções de ${map.id} ficam a 30 m, equilibradas e sem visão dos nascimentos`, () => {
    const sites = map.coupSites ?? [];
    assert.equal(sites.length, 2);
    assert.ok(Math.hypot(sites[0].x - sites[1].x, sites[0].z - sites[1].z) >= 30);
    const { attack, defense } = pickCoupPlaces(map.spawns, []);
    const colliders = buildCollidersFromMap(map);
    for (const s of sites) {
      const gap = Math.abs(Math.hypot(s.x - attack.x, s.z - attack.z) - Math.hypot(s.x - defense.x, s.z - defense.z));
      assert.ok(gap <= 6, `diferença ${gap.toFixed(1)}`);
      for (const team of [attack, defense]) {
        assert.ok(!hasLineOfSight(team.x, 1.6, team.z, s.x, 1.6, s.z, colliders), `visão de ${team.x},${team.z}`);
      }
    }
  });

  test(`Nunca: a bandeira da CTF tem um lugar livre em ${map.id}`, () => {
    assert.ok(isFlagSpotFree(map, addFlagTower(map).flagTower));
  });
}
