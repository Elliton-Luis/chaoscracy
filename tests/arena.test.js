import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { COSMETICS, DEFAULT_UTILITIES, GRAPHICS_PRESETS, GRENADES, MAPS, PLAYABLE_MAP_IDS, PLAYER, UTILITY_IDS, WEAPONS, WEAPON_CATEGORIES, WEAPON_LIST } from '../src/config.js';
import { AudioEngine } from '../src/audio.js';
import { Player } from '../src/player.js';
import { addFlagTower, FlagRound, normalizeMatchObjective, rankMatchPlayers } from '../src/flag_mode.js';
import { ODD_WEAPONS } from '../src/odd_weapons.js';
import { ODD_WEAPON_ART } from '../src/odd_weapon_art.js';
import { Weapon } from '../src/weapon.js';
import { RELOAD_PROFILES, createReloadVisual, reloadPose, updateReloadVisual } from '../src/reload_visual.js';
import { ACCUMULATE_RULE, CHOOSE_RULE, MYSTERY_RULE, RuleVoteRound, TEST_RULE_IDS, getChaosEffects } from '../src/rule_vote.js';
import { buildCollidersFromMap, stepPlayerPhysics } from '../src/physics.js';
import { PracticeBot } from '../src/practice_bot.js';
import { PRACTICE_COURSES, PRACTICE_VOID, PracticeChallenges, practiceCourseObstacles } from '../src/practice_challenges.js';
import { batchStaticMeshes, DenseInstances, SpatialMeshGrid } from '../src/render_optimization.js';
import { World } from '../src/world.js';
import { findBlockedRampFronts, findRampProximityOverlaps, makeIceHouse, makeIgloo, makeIndustrialBuilding, makeIndustrialSilos, makeMultiStoryHouse } from '../src/map_structures.js';
import { applyHurricaneWind } from '../src/hurricane.js';
import { createRoomInviteUrl, createShotMessage, createStateMessage, roomCodeFromSearch } from '../src/network/protocol.js';
import { ImmortalHunter, HUNTER_ID } from '../src/hunter.js';
import { CompanyEncounter, CRYSTAL_BOSS_HEALTH, CRYSTAL_BOSS_ID, GHOST_ID } from '../src/company.js';
import { StateInterpolator } from '../src/network/sync.js';
import { Game, computeWeaponDamage, computeDistanceFalloff } from '../src/game.js';
import { EXTRA_CHAOS_RULES, adjustChaosMovement } from '../src/extra_chaos.js';
import { makeUndergroundTunnel } from '../src/map_structures.js';
import { match, openMap, place, run } from './fake_party_game.js';

test('link de convite preenche o código e aceita links antigos', () => {
  const invite = new URL(createRoomInviteUrl({ origin: 'https://example.com', pathname: '/jogo/' }, 'k7pm4'));
  assert.equal(invite.pathname, '/jogo/');
  assert.equal(roomCodeFromSearch(invite.search), 'K7PM4');
  assert.equal(roomCodeFromSearch('?sala=xyz78'), 'XYZ78');
  assert.equal(roomCodeFromSearch('?outro=valor'), '');
});

test('votos de regras e mapas são enviados apenas ao próprio eleitor', () => {
  const round = new RuleVoteRound();
  round.openStage('rules', ['moon', 'ice'], 1000);
  const voters = new Set(['a', 'b', 'c']);
  assert.equal(round.cast(round.id, 'a', 'moon', 1, voters), true);
  assert.equal(round.cast(round.id, 'b', 'ice', 1, voters), true);
  assert.deepEqual(round.snapshot(2, 3, 'a').votes, [['a', 'moon']]);
  assert.deepEqual(round.snapshot(2, 3, 'b').votes, [['b', 'ice']]);
  assert.deepEqual(round.snapshot(2, 3, 'c').votes, []);
  assert.equal(round.snapshot(2, 3, 'c').totalVotes, 2);

  const sent = [];
  const game = Object.create(Game.prototype);
  Object.assign(game, {
    isHost: true, _roomMode: 'democracy', _mapVoteActive: true, _mapVoteTimer: 10,
    _mapVotes: new Map([['a', 'arena_01'], ['b', 'forest_camp']]),
    _applyMapVoteState: () => {},
    net: { connections: new Map([['a', {}], ['b', {}], ['c', {}]]), sendEvent: (id, msg) => sent.push([id, msg]) },
  });
  game._hostBroadcastMapVoteState();
  assert.deepEqual(sent.map(([id, msg]) => [id, msg.votes, msg.totalVotes]), [
    ['a', { a: 'arena_01' }, 2], ['b', { b: 'forest_camp' }, 2], ['c', {}, 2],
  ]);
});

test('Rei da Torre tem uma rota de subida acessível em cada arena', () => {
  assert.equal(normalizeMatchObjective('chaos', 'ctf'), 'ctf');
  assert.equal(normalizeMatchObjective('democracy', 'ctf'), 'ctf');
  assert.equal(normalizeMatchObjective('normal', 'ctf'), 'deathmatch');
  for (const id of PLAYABLE_MAP_IDS) {
    const map = addFlagTower(MAPS[id]);
    const { x, y, z } = map.flagTower;
    // A torre tem 4,7 m: o pé dela é o piso em que ela está (chão ou cidade).
    const body = { x, y: y - 4.7, z: z - 10.45, yaw: Math.PI, grounded: true, vx: 0, vy: 0, vz: 0 };
    const colliders = buildCollidersFromMap(map);
    for (let i = 0; i < 180 && body.z < z - 0.5; i++) {
      stepPlayerPhysics(body, { moveX: 0, moveZ: 1 }, colliders, 1 / 60, PLAYER, map.ramps);
    }
    assert.ok(Math.abs(body.y - y) < 0.15 && Math.abs(body.z - z) < 1, id);
  }
});

test('posse da bandeira pontua por segundo, a queda interrompe a posse e a bandeira retorna', () => {
  const flag = new FlagRound({ x: 0, y: 4.7, z: 0 });
  const a = { id: 'a', alive: true, x: 0, y: 0, z: 0 };
  const b = { id: 'b', alive: true, x: 10, y: 0, z: 0 };
  const players = new Map([[a.id, a], [b.id, b]]);
  const ground = ({ x, z }) => ({ x, y: 0, z });
  assert.equal(flag.step(players, 0, ground), false);
  a.y = 4.7;
  assert.equal(flag.step(players, 100, ground), true);
  assert.equal(flag.step(players, 1099, ground), false);
  flag.step(players, 2100, ground);
  assert.equal(flag.scores.get('a'), 2);
  assert.equal(flag.drop(a, 2200, ground), true);
  a.alive = false;
  b.x = 0;
  assert.equal(flag.step(players, 2400, ground), true);
  assert.equal(flag.carrierId, 'b');
  flag.drop(b, 2600, ground);
  b.alive = false;
  assert.equal(flag.step(players, 12599, ground), false);
  assert.equal(flag.step(players, 12600, ground), true);
  assert.deepEqual(flag.snapshot().position, flag.home);
  const entries = [{ id: 'a', flagPoints: 2, kills: 0 }, { id: 'b', flagPoints: 0, kills: 5 }];
  assert.equal(rankMatchPlayers(entries, 'ctf')[0].id, 'a');
  assert.equal(rankMatchPlayers(entries, 'deathmatch')[0].id, 'b');
});

test('os saltos longos dos dois percursos têm uma aterrissagem possível sobre o vazio', () => {
  const colliders = buildCollidersFromMap(MAPS.shooting_range);
  for (const { id, pads } of PRACTICE_COURSES) {
    for (let i = 1; i < pads.length; i++) {
      const [x, y, z] = pads[i - 1];
      const [tx, ty, tz, size] = pads[i];
      const yaw = Math.atan2(x - tx, z - tz);
      let reachable = false;
      for (let release = 14; release <= 42 && !reachable; release += 2) {
        const player = { x, y, z, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
        for (let tick = 0; tick < 65 && !reachable; tick++) {
          stepPlayerPhysics(player, { moveX: 0, moveZ: tick < release ? 1 : 0, jump: tick === 0, sprint: true }, colliders, 1 / 60,
            PLAYER, [], { arenaHalfSize: 22, groundHoles: MAPS.shooting_range.groundHoles });
          reachable = player.grounded && Math.abs(player.y - ty) < 0.02 &&
            Math.abs(player.x - tx) <= size / 2 && Math.abs(player.z - tz) <= size / 2;
        }
      }
      assert.ok(reachable, `${id} · salto ${i}`);
    }
  }
});

test('os novos mapas permitem subir a base flutuante por todos os saltos', () => {
  for (const id of ['sky_foundry', 'sky_citadel']) {
    const map = MAPS[id];
    const colliders = buildCollidersFromMap(map);
    const { pads, base } = map.skyRoute;
    for (let i = 0; i < pads.length; i++) {
      const from = pads[i];
      const target = pads[i + 1] || base;
      const yaw = Math.atan2(from.x - target.x, from.z - target.z);
      let reachable = false;
      for (let release = 6; release <= 42 && !reachable; release += 2) {
        const player = { x: from.x, y: from.top, z: from.z, yaw, vx: 0, vy: 0, vz: 0, grounded: true };
        for (let tick = 0; tick < 65 && !reachable; tick++) {
          stepPlayerPhysics(player, { moveX: 0, moveZ: tick < release ? 1 : 0, jump: tick === 0, sprint: true },
            colliders, 1 / 60, PLAYER, map.ramps, { arenaHalfSize: map.size / 2 });
          reachable = player.grounded && Math.abs(player.y - target.top) < 0.03 &&
            Math.abs(player.x - target.x) <= target.size / 2 && Math.abs(player.z - target.z) <= target.size / 2;
        }
      }
      assert.ok(reachable, `${id} · salto ${i + 1}`);
    }
  }
});

test('as rampas das torres dos novos mapas chegam aos três andares', () => {
  const climbs = (ramp, colliders, ramps, arenaHalfSize) => {
    const x = (ramp.minX + ramp.maxX) / 2;
    const z = (ramp.minZ + ramp.maxZ) / 2;
    const start = { '+x': { x: ramp.minX, z, yaw: -Math.PI / 2 }, '-x': { x: ramp.maxX, z, yaw: Math.PI / 2 },
      '+z': { x, z: ramp.minZ, yaw: Math.PI }, '-z': { x, z: ramp.maxZ, yaw: 0 } }[ramp.dir];
    const body = { ...start, y: ramp.yLow, vx: 0, vy: 0, vz: 0, grounded: true };
    for (let i = 0; i < 300; i++) {
      stepPlayerPhysics(body, { moveX: 0, moveZ: 1 }, colliders, 1 / 60, PLAYER, ramps, { arenaHalfSize });
      if (body.grounded && body.y >= ramp.yHigh - 0.2) return true;
    }
    return false;
  };
  for (const id of ['sky_foundry', 'sky_citadel']) {
    const map = MAPS[id];
    const colliders = buildCollidersFromMap(map);
    for (const ramp of map.ramps) {
      assert.ok(climbs(ramp, colliders, map.ramps, map.size / 2), `${id} · rampa ${ramp.dir} até ${ramp.yHigh} m`);
    }
  }
  // Controle: a mesma subida passa numa rampa em x livre e reprova com um muro no meio.
  const wall = { minX: 3.8, maxX: 4.2, minY: 0, maxY: 5, minZ: -2, maxZ: 2 };
  for (const dir of ['+x', '-x']) {
    const ramp = { minX: 0, maxX: 8, minZ: -2, maxZ: 2, yLow: 0, yHigh: 3, dir };
    assert.ok(climbs(ramp, [], [ramp], 20), `rampa ${dir} livre`);
    assert.ok(!climbs(ramp, [wall], [ramp], 20), `rampa ${dir} bloqueada`);
  }
});

test('são três percursos de 12 a 20 saltos, com um bloco no mapa para cada laje', () => {
  const obstacles = practiceCourseObstacles();
  assert.equal(PRACTICE_COURSES.length, 3);
  let offset = 0;
  for (const { id, pads } of PRACTICE_COURSES) {
    assert.ok(pads.length >= 13 && pads.length <= 21, `${id}: ${pads.length - 1} saltos`);
    for (const [i, [x, top, z, size]] of pads.entries()) {
      const block = obstacles[offset + i];
      assert.deepEqual([block.x, block.z, block.w, block.d], [x, z, size, size], `${id} · laje ${i}`);
      assert.ok(Math.abs(block.y + block.h / 2 - top) < 1e-9, `${id} · laje ${i}`);
    }
    offset += pads.length;
  }
  assert.equal(obstacles.length, offset);
});

test('o vazio deixa o jogador cair e retomar da última laje em que pousou', () => {
  const [hole] = PRACTICE_VOID;
  const player = { x: (hole.minX + hole.maxX) / 2, y: 0.05, z: (hole.minZ + hole.maxZ) / 2,
    yaw: 0, vx: 0, vy: -4, vz: 0, grounded: false };
  stepPlayerPhysics(player, { moveX: 0, moveZ: 0 }, [], 1 / 60, PLAYER, [], { groundHoles: MAPS.shooting_range.groundHoles });
  assert.ok(!player.grounded && player.y < 0);
  const progress = new PracticeChallenges();
  const { pads } = PRACTICE_COURSES[0];
  const saved = 5;
  for (const [x, y, z] of pads.slice(0, saved + 1)) progress.step({ x, y, z, grounded: true, alive: true }, 'knife');
  const recovered = progress.retryFromCheckpoint();
  assert.deepEqual([recovered.x, recovered.y, recovered.z], pads[saved].slice(0, 3));
});

test('remover um efeito intermediário preserva os efeitos visíveis e suas cores', () => {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 4);
  const pool = new DenseInstances(mesh, true);
  for (const slot of [0, 2, 3]) {
    pool.setMatrix(slot, new THREE.Matrix4().makeTranslation(slot, 0, 0));
    pool.setColor(slot, new THREE.Color(slot === 3 ? 0xff0000 : 0xffffff));
  }
  pool.remove(2);
  assert.equal(mesh.count, 2);
  const color = new THREE.Color();
  mesh.getColorAt(1, color);
  assert.equal(color.getHex(), 0xff0000);
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(1, matrix);
  assert.equal(matrix.elements[12], 3);
  pool.remove(3);
  pool.remove(0);
  assert.equal(mesh.visible, false);
});

test('agrupar a geometria visual mantém alcance e normais dos raycasts nas malhas originais', () => {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial();
  const objects = [5, 8].map((z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
    mesh.position.set(1, 1, z);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    return mesh;
  });
  group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(1.3, 1, 0), new THREE.Vector3(0, 0, 1));
  const before = ray.intersectObjects(objects)[0];
  const batches = batchStaticMeshes(group, objects);
  assert.equal(batches.length, 1);
  assert.ok(objects.every((object) => !object.visible));
  const after = ray.intersectObjects(objects)[0];
  assert.equal(after.object, before.object);
  assert.equal(after.distance, before.distance);
  assert.deepEqual(after.face.normal, before.face.normal);
  const visual = ray.intersectObjects(batches)[0];
  assert.equal(visual.distance, before.distance);
});

test('a conquista de parkour exige todas as lajes e chegar com outra arma', () => {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) };
  const challenge = new PracticeChallenges(storage);
  const { id, pads } = PRACTICE_COURSES[0];
  const land = ([x, y, z], weapon) => challenge.step({ x, y, z, alive: true, grounded: true }, weapon);
  assert.equal(land(pads.at(-1), 'knife'), null);
  land(pads[0], 'knife');
  assert.equal(land(pads.at(-1), 'knife'), null);
  for (const pad of pads.slice(1, -1)) land(pad, 'knife');
  assert.equal(land(pads.at(-1), 'minigun'), null);
  assert.match(challenge.courseHint, /Minigun/);
  assert.equal(land(pads.at(-1), 'knife'), id);
  assert.ok(new PracticeChallenges(storage).unlocked.has(id));
});

test('um acerto distante no estande registra conquistas de mira por alvo e trajeto', () => {
  const challenges = new PracticeChallenges();
  assert.deepEqual(challenges.recordShot({ distance: 34.9, movingBot: false, weaponId: 'prism_pistol', bounces: 1 }), []);
  assert.deepEqual(challenges.recordShot({ distance: 36, movingBot: true, weaponId: 'prism_pistol', bounces: 2 }),
    ['long_shot', 'moving_shot', 'prism_shot']);
});

test('as 20 regras extras estão disponíveis na votação e no estande', () => {
  const ids = Object.keys(EXTRA_CHAOS_RULES);
  assert.equal(ids.length, 20);
  const pool = new RuleVoteRound().effectCandidates();
  for (const id of ids) {
    assert.ok(pool.includes(id) && TEST_RULE_IDS.includes(id), id);
    assert.ok(Object.keys(getChaosEffects([id])).length > 0, id);
  }
});

test('Carrossel muda a direção e a Ré acelera apenas movimentos para trás', () => {
  const effects = getChaosEffects(['key_carousel', 'reverse_gear']);
  const input = (time) => {
    const move = { moveX: 0, moveZ: 1, speedMult: 1 };
    adjustChaosMovement(move, effects, time);
    return move;
  };
  assert.equal(input(5000).moveX, 1);
  assert.equal(input(5000).speedMult, 1);
  assert.equal(input(10000).moveZ, -1);
  assert.equal(input(10000).speedMult, 2.2);
});

test('Chute no Ar exige soltar o botão e só funciona uma vez por pouso', () => {
  const dt = 1 / 60;
  const cfg = { ...PLAYER, ...getChaosEffects(['double_jump']) };
  const body = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true };
  const step = (jump) => stepPlayerPhysics(body, { moveX: 0, moveZ: 0, jump }, [], dt, cfg);
  step(true);
  const firstSpeed = body.vy;
  step(true);
  assert.ok(body.vy < firstSpeed && !body._chaosAirJumpUsed);
  for (let i = 0; i < 20; i++) step(false);
  const before = body.vy;
  step(true);
  assert.ok(body.vy > before && body._chaosAirJumpUsed);
  step(false);
  step(true);
  assert.ok(body.vy < cfg.JUMP_SPEED * 0.86);
});

test('segunda chance evita uma única morte e Boleto de Sangue não aplica dano em cascata', () => {
  const attacker = { id: 'a', alive: true, health: 100, oddStatus: {} };
  const victim = { id: 'v', alive: true, health: 100, oddStatus: {} };
  const killed = [];
  const game = Object.assign(Object.create(Game.prototype), {
    isHost: true, players: new Map([[attacker.id, attacker], [victim.id, victim]]),
    _chaosEffects: getChaosEffects(['second_chance', 'blood_debt']),
    _applyDamageEvent() {}, net: { broadcastEvent() {} },
    _hostKillPlayer(player) { player.alive = false; killed.push(player.id); },
  });
  game._hostProcessHit(attacker.id, victim.id, 120, false, false, 'ak47');
  assert.equal(victim.health, 1);
  assert.equal(attacker.health, 75.25);
  game._hostProcessHit(attacker.id, victim.id, 120, false, false, 'ak47');
  assert.deepEqual(killed, ['v']);
  assert.equal(attacker.health, 75);
});

test('munição infinita permite disparar sem consumir munição nem recarregar', () => {
  for (const cfg of WEAPON_LIST.filter((weapon) => !weapon.melee)) {
    const weapon = new Weapon(cfg);
    weapon.ammo = 0;
    weapon.setInfiniteAmmo(true);
    for (let i = 0; i < 3; i++) {
      weapon.update(10);
      weapon.tryFire(false);
      assert.equal(weapon.tryFire(true).fired, true, cfg.id);
      assert.equal(weapon.reloading, false, cfg.id);
      assert.equal(weapon.startReload(), false, cfg.id);
    }
    assert.equal(weapon.ammo, 0, cfg.id);
    weapon.setInfiniteAmmo(false);
    assert.equal(weapon.hasInfiniteAmmo, false, cfg.id);
  }
});

test('explosão impulsiona granadas próximas e sincroniza posição e velocidade', () => {
  const makeGrenade = (id, x) => ({ id, x, y: 1, z: 0, vx: 1, vy: 0, vz: 0, fuse: 1.2,
    group: { position: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } } } });
  const source = { x: 0, y: 1, z: 0 };
  const near = makeGrenade('near', 1);
  const far = makeGrenade('far', 8);
  const blocked = makeGrenade('blocked', -3);
  const game = Object.create(Game.prototype);
  game.world = {
    grenades: new Map([['near', near], ['far', far], ['blocked', blocked]]),
    getColliders: () => [{ minX: -2, maxX: -1.5, minY: 0, maxY: 2, minZ: -1, maxZ: 1 }],
    removeGrenade() {}, addExplosion() {}, addFragDebris() {},
  };
  game.audio = { playExplosion() {} };
  const impulses = game._grenadeBlastImpulses(source, 5.5);
  assert.deepEqual(impulses.map((i) => i.id), ['near']);
  assert.ok(impulses[0].vx > near.vx && impulses[0].vy > 0);
  near.x = 2;
  near.vx = 0;
  game._applyGrenadeExplode({ id: 'source', grenadeType: 'frag', point: source, radius: 5.5, grenadeImpulses: impulses });
  assert.equal(near.x, 1);
  assert.equal(near.group.position.x, 1);
  assert.equal(near.vx, impulses[0].vx);
  assert.equal(near.fuse, 1.2);
  assert.equal(far.vx, 1);
});

test('cada arma recarregável tem suprimento visual e animação sincronizada', () => {
  for (const weapon of WEAPON_LIST.filter((cfg) => (!cfg.melee || cfg.usesBattery) && cfg.reloadTime > 0)) {
    assert.ok(RELOAD_PROFILES[weapon.id], weapon.id);
    const visual = createReloadVisual(weapon.id, 0xc69373);
    assert.ok(visual && !visual.visible, weapon.id);
    updateReloadVisual(visual, 0.25, true);
    assert.ok(visual.visible, weapon.id);
    const before = visual.position.clone();
    updateReloadVisual(visual, 0.7, true);
    assert.ok(visual.position.distanceTo(before) > 0.01, weapon.id);
    updateReloadVisual(visual, 0, false);
    assert.equal(visual.visible, false, weapon.id);
    assert.equal(reloadPose(RELOAD_PROFILES[weapon.id][0], 1).envelope, 0);
  }
  assert.equal(RELOAD_PROFILES.chainsaw[0], 'battery');
  assert.equal(RELOAD_PROFILES.prism_pistol[0], 'prism');
  assert.equal(RELOAD_PROFILES.espresso_pistol[0], 'coffee');
});

test('os bots de teste completam a patrulha e pulam com a física do estande', () => {
  const map = MAPS.shooting_range;
  const colliders = buildCollidersFromMap(map);
  const dt = 1 / 60;
  for (const spawn of map.practiceBots) {
    const bot = new PracticeBot(spawn);
    const player = { ...spawn, vx: 0, vy: 0, vz: 0, grounded: true };
    const visited = new Set();
    let peak = 0;
    for (let tick = 0; tick < 1_200; tick++) {
      const input = bot.step(player, dt);
      stepPlayerPhysics(player, input, colliders, dt, PLAYER);
      visited.add(bot.waypoint);
      peak = Math.max(peak, player.y);
      assert.ok(Math.abs(player.x) < map.size / 2 && Math.abs(player.z) < map.size / 2);
    }
    assert.equal(visited.size, spawn.route.length, spawn.id);
    assert.ok(peak > 1, spawn.id);
  }
});

test('os itens alternativos selecionados entram no arsenal com silhuetas próprias e podem ser usados', () => {
  assert.equal(new Set(ODD_WEAPONS.map(({ id }) => id)).size, ODD_WEAPONS.length);
  assert.equal(WEAPONS.smoke_pistol, undefined);
  assert.equal(WEAPONS.disco_pistol, undefined);
  assert.ok(WEAPONS.espresso_pistol.rpm >= 140 && WEAPONS.espresso_pistol.reloadTime <= 1.5);
  const silhouettes = new Set();
  for (const cfg of ODD_WEAPONS) {
    assert.ok(WEAPON_CATEGORIES[cfg.category].includes(cfg.id));
    assert.ok(WEAPON_LIST.includes(WEAPONS[cfg.id]));
    const shape = [];
    ODD_WEAPON_ART[cfg.id]((...rect) => shape.push(rect));
    assert.ok(shape.length > 0);
    silhouettes.add(JSON.stringify(shape));
    const weapon = new Weapon(cfg);
    weapon.update(0.2);
    assert.equal(weapon.tryFire(true).fired, true);
    if (cfg.melee) assert.ok(cfg.skill.cooldown > 0);
  }
  assert.equal(silhouettes.size, ODD_WEAPONS.length);
});

test('Pé de Chumbo só acelera o rival atingido e o host sorteia a duração de 1 a 5s', (t) => {
  const shooter = { id: 'source', alive: true, oddStatus: {} };
  const rival = { id: 'rival', alive: true, oddStatus: {} };
  const game = Object.assign(Object.create(Game.prototype), {
    players: new Map([[shooter.id, shooter], [rival.id, rival]]),
    world: { addWindBurst() {} }, net: { broadcastEvent() {} }, _gameTimeMs: 100,
  });
  const hit = (id) => game._resolveUtilityImpact({ point: {} }, WEAPONS.overdrive_pistol, { shooterId: shooter.id }, id);
  const random = t.mock.method(Math, 'random', () => 0);
  hit(shooter.id);
  hit(null);
  assert.equal(shooter.oddStatus.overdrive, undefined);
  assert.equal(rival.oddStatus.overdrive, undefined);
  hit(rival.id);
  assert.deepEqual(rival.oddStatus.overdrive, { until: 1100, speedBoost: 3 });
  random.mock.mockImplementation(() => 0.999);
  hit(rival.id);
  assert.equal(rival.oddStatus.overdrive.until, 5100);
});

test('Prisma atinge um alvo pelo reflexo de uma parede e transmite o ponto da quicada', () => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(20, 6, 0.2), new THREE.MeshBasicMaterial());
  wall.position.set(0, 1, -4.1);
  wall.updateMatrixWorld();
  const player = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2, 0.8), new THREE.MeshBasicMaterial());
  player.position.set(7, 1, -1);
  player.userData.playerId = 'alvo';
  player.updateMatrixWorld();
  const origin = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3(1, 0, -1).normalize();
  const weapon = new Weapon(WEAPONS.prism_pistol);
  const [pellet] = weapon.performHitscan(origin, direction, [wall], [player], true);
  assert.equal(pellet.hitPlayerId, 'alvo');
  assert.ok(pellet.bouncePoints[0].x > 3.9 && pellet.bouncePoints[0].x < 4.1);
  const msg = createShotMessage('atirador', 'prism_pistol', origin, [pellet]);
  assert.equal(msg.pellets[0].bouncePoints[0].z, -4);
  assert.ok(pellet.distance > origin.distanceTo(pellet.hitPoint));
});

test('Prisma pode atingir um alvo depois de cinco ricochetes num corredor', () => {
  const walls = [-2.1, 2.1].map((z) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(60, 6, 0.2));
    wall.position.set(15, 1, z);
    wall.updateMatrixWorld();
    return wall;
  });
  const target = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2, 0.6));
  target.position.set(20, 1, 0);
  target.userData.playerId = 'alvo';
  target.updateMatrixWorld();
  const origin = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3(1, 0, -1).normalize();
  const weapon = new Weapon(WEAPONS.prism_pistol);
  const [pellet] = weapon.performHitscan(origin, direction, walls, [target], true);
  assert.equal(pellet.hitPlayerId, 'alvo');
  const [serialized] = createShotMessage('atirador', 'prism_pistol', origin, [pellet]).pellets;
  assert.deepEqual(serialized.bouncePoints.map(({ z }) => z), [-2, 2, -2, 2, -2]);
  const [miss] = weapon.performHitscan(origin, direction, walls, [], true);
  assert.equal(miss.bouncePoints.length, 5);
  assert.ok(Math.abs(miss.hitPoint.z - 2) < 0.001);
});

test('espuma transforma o próximo pouso em um único salto', () => {
  const body = { x: 0, y: 0.01, z: 0, vx: 0, vy: -3, vz: 0, yaw: 0, grounded: false, foamBounce: true };
  stepPlayerPhysics(body, { moveX: 0, moveZ: 0 }, [], 1 / 60, PLAYER);
  assert.ok(body.vy >= 7 && !body.grounded);
  assert.equal(body.foamBounce, false);
  Object.assign(body, { y: 0.01, vy: -3 });
  stepPlayerPhysics(body, { moveX: 0, moveZ: 0 }, [], 1 / 60, PLAYER);
  assert.ok(body.grounded && body.vy === 0);
});

test('dano cai conforme a distância, exceto na Carabina Relâmpago', () => {
  const akNear = computeWeaponDamage(WEAPONS.ak47, false, 10);
  const akMid = computeWeaponDamage(WEAPONS.ak47, false, 50);
  const akFar = computeWeaponDamage(WEAPONS.ak47, false, 100);
  assert.ok(akNear > akMid && akMid > akFar, `AK falloff: ${akNear} > ${akMid} > ${akFar}`);

  const smgNear = computeWeaponDamage(WEAPONS.smg, false, 8);
  const smgFar = computeWeaponDamage(WEAPONS.smg, false, 90);
  assert.ok(smgNear > smgFar);

  const arcNear = computeWeaponDamage(WEAPONS.arc_carbine, false, 5);
  const arcMid = computeWeaponDamage(WEAPONS.arc_carbine, false, 45);
  const arcFar = computeWeaponDamage(WEAPONS.arc_carbine, false, 85);
  assert.equal(arcNear, arcMid);
  assert.equal(arcMid, arcFar);
  assert.equal(computeDistanceFalloff(WEAPONS.arc_carbine, 120), 1);

  assert.equal(computeWeaponDamage(WEAPONS.railgun, true, 130), 113);
  assert.ok(computeWeaponDamage(WEAPONS.railgun, false, 130) < WEAPONS.railgun.damage);
  assert.equal(WEAPONS.mark_pistol.mark.duration, 8);

  const game = Object.create(Game.prototype);
  game.players = new Map([['p1', { id: 'p1', alive: true, x: 0, y: 0, z: 0, yaw: 0, crouching: false }]]);
  const [imp] = game._computeWindImpulses(
    { dx: 0, dy: -0.95, dz: -0.31, splashRadius: 6 },
    { x: 0, y: 0, z: 0 },
    null,
    WEAPONS.wind_launcher.windImpulse
  );
  assert.ok(imp.y > 0);
  assert.ok(Math.hypot(imp.x, imp.z) >= imp.y - 0.01);
});

test('Serra Elétrica consome bateria ao cortar e exige troca de bateria ao descarregar', () => {
  const saw = new Weapon(WEAPONS.chainsaw);
  const full = WEAPONS.chainsaw.magSize;
  saw.update(1);
  for (let i = 0; i < full; i++) {
    saw.update(1);
    assert.equal(saw.tryFire(true).fired, true);
  }
  assert.equal(saw.ammo, 0);
  assert.equal(saw.reloading, true);
  saw.update(0.5);
  assert.equal(saw.tryFire(true).fired, false);
  saw.update(WEAPONS.chainsaw.reloadTime);
  assert.equal(saw.reloading, false);
  assert.equal(saw.ammo, full);
});

test('dozes têm dano aumentado, foice/pistolas têm cooldown maior e novas pistolas dão dano com comportamentos distintos', () => {
  assert.ok(WEAPONS.shotgun.damage >= 18 && WEAPONS.shorty.damage >= 17);
  assert.ok(60 / WEAPONS.scythe.rpm >= 1.1);
  assert.ok(WEAPONS.pistol9mm.rpm <= 260 && WEAPONS.revolver.rpm <= 120 && WEAPONS.deagle.rpm <= 105);
  assert.equal(WEAPONS.burst_pistol.burstCount, 3);
  assert.equal(WEAPONS.flare_pistol.utilityImpact, 'flare');
  assert.ok(WEAPONS.plasma_pistol.penetration && WEAPONS.plasma_pistol.chain);
  assert.ok(WEAPONS.mortar_pistol.explosive && WEAPONS.mortar_pistol.projectileBounces >= 2);
  for (const id of ['burst_pistol', 'flare_pistol', 'plasma_pistol', 'mortar_pistol']) {
    const cfg = WEAPONS[id];
    assert.ok(cfg && cfg.damage > 0 && WEAPON_CATEGORIES.secondary.includes(id), id);
    assert.ok(RELOAD_PROFILES[id], id);
    const shape = [];
    ODD_WEAPON_ART[id]((...rect) => shape.push(rect));
    assert.ok(shape.length > 0, id);
  }
  for (const id of ['machete', 'baseball_bat', 'crowbar', 'brass_knuckles']) {
    const cfg = WEAPONS[id];
    assert.ok(cfg && cfg.melee && cfg.damage >= 40, id);
    assert.ok(WEAPON_CATEGORIES.melee.includes(id), id);
    assert.ok(WEAPON_LIST.includes(cfg), id);
    const shape = [];
    ODD_WEAPON_ART[id]((...rect) => shape.push(rect));
    assert.ok(shape.length > 0, id);
  }
});

test('lançador de recursão, balanceamento primárias/secundárias, reset ao morrer e cooldown de 2s ao errar', () => {
  const rec = WEAPONS.recursion_launcher;
  assert.ok(rec && rec.isGrenadeLauncher && rec.grenadeType === 'recursion');
  assert.ok(WEAPON_CATEGORIES.primary.includes('recursion_launcher'));
  assert.ok(RELOAD_PROFILES.recursion_launcher);
  assert.ok(WEAPONS.pistol9mm.damage >= 25 && WEAPONS.revolver.damage >= 52 && WEAPONS.deagle.damage >= 48 && WEAPONS.shorty.damage >= 20);
  assert.ok(WEAPONS.ak47.rpm <= 390 && WEAPONS.smg.rpm <= 460 && WEAPONS.m4a1.rpm <= 520 && WEAPONS.sniper.rpm <= 38);

  // Reset de utilitárias e troca de arma ao morrer
  const victim = {
    id: 'v', name: 'V', x: 0, y: 0, z: 0, yaw: 0, alive: true, health: 100,
    weaponSwitchReadyAt: 99_000, abilityReadyAt: new Map([['spring_staff', 99_000]]),
    oddSkillReady: new Map([['plunger', 99_000]]), setAlive(a) { this.alive = a; },
  };
  const game = Object.assign(Object.create(Game.prototype), {
    localPlayer: victim, players: new Map([[victim.id, victim]]),
    _chaosEffects: { invisible: true }, _grenadeCooldowns: { frag: 25, flash: 40, recursion: 50, molotov: 20 },
    _lastUtilityThrowAt: new Map([['frag', 1000]]), _skillCooldowns: new Map([['plunger', 8]]),
    _setScoped() {}, input: { resetCrouch() {} }, _updateWeaponSwitchHud() {}, _refreshScoreboard() {},
    ui: { addKillFeed() {}, updateGrenadeCooldowns() {}, updateHealth() {}, setSpawnProtection() {}, setDeathState() {} },
    audio: { playDeath() {} },
  });
  game._applyDeathEvent({ victimId: 'v', attackerId: 'a', respawnTime: 3, cause: 'void' });
  assert.equal(victim.weaponSwitchReadyAt, 0);
  assert.equal(Object.values(game._grenadeCooldowns).every((v) => v === 0), true);
  assert.equal(Object.keys(game._grenadeCooldowns).length, UTILITY_IDS.length);
  assert.equal(game._skillCooldowns.size, 0);

  // Desentupidor errando (sem superfície no alcance) cai para cooldown de 2s
  const grappleGame = Object.assign(Object.create(Game.prototype), {
    isHost: false, localPlayer: {
      id: 'p', isLocal: true, alive: true, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0,
      oddStatus: {}, triggerMeleeSwing() {}, getEyePosition: () => new THREE.Vector3(0, 1.6, 0),
    },
    players: new Map(), weapon: new Weapon(WEAPONS.plunger), _skillCooldowns: new Map(), _gameTimeMs: 1000,
    camera: new THREE.PerspectiveCamera(), _syncCamera() {}, _spawnMeleeSkillVfx() {},
    world: { getSolidMeshes: () => [], getColliders: () => [], rockets: new Map(), grenades: new Map() },
    audio: { playMeleeSkill() {}, playEmptyClick() {} }, net: { broadcastEvent() {} },
  });
  grappleGame._performMeleeSkill();
  assert.equal(grappleGame._skillCooldowns.get('plunger'), 2.0);
});

test('getRandomSpawnPoint sorteia locais seguros livres de obstáculos em todas as arenas jogáveis', () => {
  for (const id of PLAYABLE_MAP_IDS) {
    const map = MAPS[id];
    const world = Object.assign(Object.create(World.prototype), {
      mapData: map,
      colliders: buildCollidersFromMap(map),
      ramps: map.ramps || [],
    });
    const samples = new Set();
    for (let i = 0; i < 12; i++) {
      const pt = world.getRandomSpawnPoint();
      // Só o mapa de dois andares nasce também na cidade, a 7 m.
      assert.ok((id === 'maze_city' ? [0, 7] : [0]).includes(pt.y), `${id}: nascimento a ${pt.y} m`);
      assert.ok(Math.abs(pt.x) < map.size / 2 && Math.abs(pt.z) < map.size / 2, id);
      samples.add(`${pt.x},${pt.z}`);
    }
    assert.ok(samples.size > 1, `${id} deve variar o ponto de nascimento`);
  }
});

test('Hub de Armas (M) em partida permite escolher as 3 armas antes de confirmar e só aplica cooldown ao confirmar', () => {
  const local = {
    id: 'p1', alive: true, weaponId: 'ak47', weaponSwitchReadyAt: 0,
    loadout: { primary: 'ak47', secondary: 'pistol9mm', melee: 'knife' },
    setWeaponModel(id) { this.weaponId = id; },
  };
  let pointerLocked = false;
  const game = Object.assign(Object.create(Game.prototype), {
    inMatch: true, isHost: true, _isTestMode: false, _ruleVoteOpen: false, _gameTimeMs: 5000,
    _chaosEffects: {}, _bannedWeapons: new Set(), _weaponRequestSeq: 0, _pendingWeaponChoice: null,
    localPlayer: local, loadout: local.loadout, activeLoadoutSlot: 'primary',
    players: new Map([['p1', local]]), weapon: new Weapon(WEAPONS.ak47),
    _setMapVoteOpen() {}, _setScoped() {}, _updateWeaponSwitchHud() {},
    ui: {
      setArsenalVisible() {}, updateHubDraft() {}, setPaused() {},
      setActiveWeapon() {}, updateWeapon() {}, updateLoadoutDisplay() {},
    },
    audio: { playWeaponSwitch() {} },
    input: { requestPointerLock() { pointerLocked = true; } },
    net: { broadcastEvent() {}, sendEvent() {} },
  });

  game._setArsenalOpen(true);
  game._stageArsenalWeapon('primary', 'sniper');
  game._stageArsenalWeapon('secondary', 'deagle');
  game._stageArsenalWeapon('melee', 'katana');

  // Ainda aberto: nenhuma arma foi aplicada nem cooldown ativado antes de confirmar
  assert.equal(game._arsenalOpen, true);
  assert.equal(local.weaponSwitchReadyAt, 0);
  assert.equal(pointerLocked, false);

  // Ao confirmar, aplica as 3 armas de uma vez e entra em cooldown uma única vez
  game._confirmArsenalDraft();
  assert.equal(game._arsenalOpen, false);
  assert.equal(pointerLocked, true);
  assert.deepEqual(local.loadout, { primary: 'sniper', secondary: 'deagle', melee: 'katana' });
  assert.equal(local.weaponSwitchReadyAt, 5000 + PLAYER.WEAPON_SWITCH_COOLDOWN_MS);
});

test('crossbow é hitkill na cabeça, sniper nerfada, lançadores dão dano de impacto, flash cega só quem acerta e camuflagem some ao trocar de arma', () => {
  // 1. Crossbow hitkill headshot em qualquer distância
  assert.ok(computeWeaponDamage(WEAPONS.crossbow, true, 10) >= 100);
  assert.ok(computeWeaponDamage(WEAPONS.crossbow, true, 80) >= 100);

  // 2. Sniper nerfada para favorecer trocação
  assert.ok(WEAPONS.sniper.damage <= 41 && WEAPONS.sniper.rpm <= 30 && WEAPONS.sniper.headshotFarDamage <= 68);

  // 3. Granadas de lançadores (MGL e Recursão) têm dano de impacto direto
  assert.ok(WEAPONS.grenade_launcher.directImpactDamage >= 30);
  assert.ok(WEAPONS.recursion_launcher.directImpactDamage >= 25);
  const world = Object.assign(Object.create(World.prototype), {
    scene: new THREE.Scene(), mapData: { size: 40 }, colliders: [], ramps: [], grenades: new Map(),
  });
  const target = { id: 't', alive: true, x: 1, y: 0, z: 0 };
  const players = new Map([['t', target]]);
  const g = world.spawnGrenade({
    id: 'g1', shooterId: 's', grenadeType: 'mgl',
    origin: { x: 0.9, y: 1.0, z: 0 }, velocity: { x: 4, y: 0, z: 0 },
    fuse: 2, color: 0xf97316, directImpactDamage: 35, weaponId: 'grenade_launcher',
  });
  const impacts = [];
  world.stepGrenades(1 / 60, null, null, players, (gr, victim) => impacts.push([gr.directImpactDamage, victim.id]));
  assert.deepEqual(impacts, [[35, 't']]);
  world.removeGrenade(g.id);

  // 4. Pistola Clarão cega por 3s APENAS o alvo atingido
  assert.equal(WEAPONS.flash_pistol.hitEffect, 'flash');
  assert.equal(WEAPONS.flash_pistol.blindDuration, 3.0);
  const hitVictim = { id: 'v', alive: true, x: 0, y: 0, z: 0, oddStatus: {} };
  const flashGame = Object.assign(Object.create(Game.prototype), {
    localPlayer: hitVictim, players: new Map([['v', hitVictim]]), _flashBlind: 0,
    ui: { setFlashBlind() {} }, audio: { playFlashbang() {} }, world: { addImpactSparks() {} },
  });
  flashGame._applyOddWeaponEffect({ kind: 'flash', targetId: 'v', weaponId: 'flash_pistol' });
  assert.equal(flashGame._flashBlind, 1.0);

  // 5. Camuflagem Óptica (secundária): invisível 10s, cooldown 30s, aparece imediatamente ao trocar de arma
  assert.ok(WEAPONS.cloak_device.isCloak && WEAPON_CATEGORIES.secondary.includes('cloak_device'));
  assert.equal(WEAPONS.cloak_device.cloakDuration, 10);
  assert.equal(WEAPONS.cloak_device.cloakCooldown, 30);
  const cloaker = {
    id: 'c', alive: true, weaponId: 'cloak_device', x: 0, y: 0, z: 0,
    cloakUntil: 0, cloakInvisible: false,
    setWeaponModel(id) { this.weaponId = id; },
  };
  const cloakGame = Object.assign(Object.create(Game.prototype), {
    isHost: true, localPlayer: cloaker, players: new Map([['c', cloaker]]),
    weapon: new Weapon(WEAPONS.cloak_device), _gameTimeMs: 1000, _cloakReadyAt: 0,
    _setScoped() {}, ui: { setActiveWeapon() {}, updateWeapon() {} },
    audio: { playWindBurst() {}, playWeaponSwitch() {}, playEmptyClick() {} },
    world: { addSmokePuff() {} }, net: { broadcastEvent() {} },
  });
  cloakGame._performLocalShot();
  assert.equal(cloaker.cloakInvisible, true);
  assert.equal(cloaker.cloakUntil, 11_000);
  assert.equal(cloakGame._cloakReadyAt, 31_000);
  // Trocou de arma -> aparece na hora independente do tempo restante!
  cloakGame._switchLocalWeapon('ak47');
  assert.equal(cloaker.cloakInvisible, false);
  assert.equal(cloaker.cloakUntil, 0);
});

test('Pistola Morteiro tem 5 tiros, pulo menor, explode no contato e dá alto dano no 1º ou último toque; Morteiro Pesado quica infinito no chão e explode em parede/player', () => {
  // 1. Pistola Morteiro: 5 munições, pulo reduzido, dano escalonado por quique
  const mp = WEAPONS.mortar_pistol;
  assert.equal(mp.magSize, 5);
  assert.ok(mp.bounceVerticalMult < 0.7);
  const hits = [];
  const detGame = Object.assign(Object.create(Game.prototype), {
    isHost: true,
    world: { company: null, hunter: null, getColliders: () => [] },
    players: new Map([['v', { id: 'v', alive: true, x: 0, y: 0, z: 0 }]]),
    _applyRocketExplode() {},
    net: { broadcastEvent() {} },
    _hostProcessHit(_, __, dmg) { hits.push(dmg); },
  });
  const baseRocket = { id: 'r', shooterId: 's', weaponId: 'mortar_pistol', damage: mp.damage, splashRadius: mp.splashRadius, originX: 0, originY: 1, originZ: 0 };
  detGame._hostDetonateRocket({ ...baseRocket, bounceCount: 0, bouncesLeft: 2 }, { x: 0, y: 1, z: 0 }, 'v');
  detGame._hostDetonateRocket({ ...baseRocket, bounceCount: 1, bouncesLeft: 1 }, { x: 0, y: 1, z: 0 }, 'v');
  detGame._hostDetonateRocket({ ...baseRocket, bounceCount: 2, bouncesLeft: 0 }, { x: 0, y: 1, z: 0 }, 'v');
  assert.ok(hits[0] > hits[1] && hits[2] > hits[1], `1º=${hits[0]}, meio=${hits[1]}, último=${hits[2]}`);

  // 2. Morteiro Pesado: primária, 1 tiro, explosão enorme, quica infinito no chão e explode na parede
  const hm = WEAPONS.heavy_mortar;
  assert.ok(WEAPON_CATEGORIES.primary.includes('heavy_mortar'));
  assert.equal(hm.magSize, 1);
  assert.ok(hm.splashRadius >= 7 && hm.damage >= 125 && hm.infiniteFloorBounce);
  assert.ok(RELOAD_PROFILES.heavy_mortar);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(140, 140));
  floor.rotation.x = -Math.PI / 2;
  floor.updateMatrixWorld(true);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 12, 20));
  wall.position.set(45, 6, 0);
  wall.updateMatrixWorld(true);

  const world = Object.assign(Object.create(World.prototype), {
    scene: new THREE.Scene(), mapData: { size: 140 }, colliders: [], ramps: [],
    solidMeshes: [floor, wall], _rocketRay: new THREE.Raycaster(),
    rockets: new Map(), grenades: new Map(),
    addImpactSparks() {}, addSmokePuff() {},
  });
  world.spawnRocket({
    id: 'hm1', shooterId: 's', weaponId: 'heavy_mortar',
    origin: { x: 0, y: 2, z: 0 }, direction: { x: 1, y: -0.35, z: 0 },
    speed: 28, splashRadius: hm.splashRadius, damage: hm.damage, gravity: hm.projectileGravity,
  });
  let detonated = null;
  for (let i = 0; i < 450 && !detonated; i++) {
    world.stepRockets(1 / 60, new Map(), (r, pt) => { detonated = { bounces: r.bounceCount, x: pt.x }; });
  }
  assert.ok(detonated && detonated.bounces >= 3 && detonated.x > 43, `bounces=${detonated?.bounces}, x=${detonated?.x}`);
});

test('novas utilitárias com escolha de 2 (Q/Z), áudio espacial por distância, Estilingue de Gude (30 tiros + dano crescente) e Carimbo (10 tiros)', () => {
  // 1. Estilingue de Gude: 30 munições e dano maior quanto mais longe
  const sling = WEAPONS.slingshot;
  assert.equal(sling.magSize, 30);
  const nearMult = computeDistanceFalloff(sling, 4);
  const midMult = computeDistanceFalloff(sling, 22);
  const farMult = computeDistanceFalloff(sling, 45);
  assert.ok(nearMult < midMult && midMult < farMult, `near=${nearMult}, mid=${midMult}, far=${farMult}`);

  // 2. Pistola Carimbo: 10 munições
  assert.equal(WEAPONS.mark_pistol.magSize, 10);

  // 3. Novas utilitárias (8 no total) e escolha de exatamente 2 slots (Q e Z)
  assert.ok(UTILITY_IDS.length >= 8);
  for (const id of ['smoke', 'impulse', 'heal', 'vortex']) {
    assert.ok(GRENADES[id] && UTILITY_IDS.includes(id), id);
  }
  const healed = [];
  const hits = [];
  const events = [];
  const pLocal = { id: 'a', alive: true, x: 2, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, weaponSwitchReadyAt: 0 };
  const pEnemy = { id: 'b', alive: true, x: 3, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true };
  const g = Object.assign(Object.create(Game.prototype), {
    isHost: true, inMatch: true, _isTestMode: false, _gameTimeMs: 5000,
    _ruleVoteOpen: false, _pendingWeaponChoice: null, _chaosEffects: {},
    loadout: { primary: 'ak47', secondary: 'pistol9mm', melee: 'knife' },
    activeLoadoutSlot: 'primary',
    equippedUtilities: [...DEFAULT_UTILITIES],
    _grenadeCooldowns: {},
    _smokeClouds: new Map(),
    localPlayer: pLocal,
    players: new Map([['a', pLocal], ['b', pEnemy]]),
    world: {
      removeGrenade() {}, getGroundBelow: (pt) => pt, addSmokePuff() {}, addWindBurst() {},
      getColliders: () => [], grenades: new Map(),
    },
    audio: { playWindBurst() {} },
    input: { requestPointerLock() {} },
    ui: { setArsenalVisible() {}, updateHubDraft() {}, updateLoadoutDisplay() {}, updateGrenadeCooldowns() {}, setPaused() {} },
    net: { broadcastEvent(ev) { events.push(ev); } },
    _setMapVoteOpen() {}, _setScoped() {}, _addScreenShake() {},
    _hostHeal(p, amt) { healed.push([p.id, amt]); },
    _hostProcessHit(s, v, dmg) { hits.push([s, v, dmg]); },
  });
  g._setArsenalOpen(true);
  g._stageArsenalWeapon('utility', 'smoke');
  g._stageArsenalWeapon('utility', 'impulse');
  g._confirmArsenalDraft();
  assert.deepEqual(g.equippedUtilities, ['smoke', 'impulse']);

  // Detonações das 4 novas utilitárias
  g._hostDetonateGrenade({ id: 'g1', shooterId: 'a', grenadeType: 'smoke' }, { x: 0, y: 1, z: 0 });
  assert.ok(g._smokeClouds.has('g1'));
  g._hostDetonateGrenade({ id: 'g2', shooterId: 'a', grenadeType: 'impulse' }, { x: 0, y: 0, z: 0 });
  assert.ok(pLocal.vx > 0 && pLocal.vy > 0);
  g._hostDetonateGrenade({ id: 'g3', shooterId: 'a', grenadeType: 'heal' }, { x: 2, y: 0, z: 0 });
  assert.ok(healed.some(([id, amt]) => id === 'a' && amt === GRENADES.heal.healAmount));
  g._hostDetonateGrenade({ id: 'g4', shooterId: 'a', grenadeType: 'vortex' }, { x: 0, y: 0, z: 0 });
  assert.ok(hits.some(([, v, dmg]) => v === 'b' && dmg === GRENADES.vortex.damage));

  // 4. Áudio espacial por distância: quanto mais perto maior, mais longe menor
  const audio = Object.assign(Object.create(AudioEngine.prototype), {
    listenerPos: { x: 0, y: 1.6, z: 0 }, listenerYaw: 0, _spatialGain: 1, _spatialPan: 0,
  });
  audio.setListener({ x: 0, y: 1.6, z: 0 }, 0);
  const gNear = audio.computeDistanceGain({ x: 3, y: 1.6, z: 0 });
  const gMid = audio.computeDistanceGain({ x: 30, y: 1.6, z: 0 });
  const gFar = audio.computeDistanceGain({ x: 65, y: 1.6, z: 0 });
  const gOut = audio.computeDistanceGain({ x: 100, y: 1.6, z: 0 });
  assert.ok(gNear === 1 && gNear > gMid && gMid > gFar && gFar > 0 && gOut === 0,
    `near=${gNear}, mid=${gMid}, far=${gFar}, out=${gOut}`);
});

test('Minigun consegue decolar e voar mirando para o chão', () => {
  const cfg = WEAPONS.minigun;
  const shotsPerSec = cfg.rpm / 60;
  assert.ok(shotsPerSec * cfg.recoilImpulse > PLAYER.GRAVITY * 1.25,
    `empuxo=${shotsPerSec * cfg.recoilImpulse}, grav=${PLAYER.GRAVITY}`);
  const body = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true };
  const interval = 60 / cfg.rpm;
  let fireAcc = 0;
  for (let i = 0; i < 90; i++) {
    fireAcc += 1 / 60;
    while (fireAcc >= interval) {
      fireAcc -= interval;
      body.vy = Math.min(18, body.vy + cfg.recoilImpulse * 0.96);
      if (body.vy > 0.55) body.grounded = false;
    }
    stepPlayerPhysics(body, { moveX: 0, moveZ: 0 }, [], 1 / 60, PLAYER);
  }
  assert.ok(!body.grounded && body.y > 2.5, `grounded=${body.grounded}, y=${body.y}`);
});

test('Placa de Trânsito PARE arremessa o alvo muito longe horizontalmente', () => {
  const cfg = WEAPONS.stop_sign;
  assert.ok(cfg.horizontalKnockback >= 70);
  const attacker = { id: 'a', alive: true, x: 0, y: 0, z: 0, yaw: 0 };
  const victim = { id: 'v', alive: true, x: 2, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true, health: 100 };
  const g = Object.assign(Object.create(Game.prototype), {
    localPlayer: victim,
    _chaosEffects: {},
    players: new Map([['a', attacker], ['v', victim]]),
    world: { addWindBurst() {}, addImpactSparks() {} },
    ui: { updateHealth() {}, showDamageFlash() {}, showHitmarker() {} },
    audio: { playHitmarker() {} },
    _refreshScoreboard() {},
    _addScreenShake() {},
  });
  g._applyDamageEvent({ attackerId: 'a', victimId: 'v', damage: 34, health: 66, isHead: false, weaponId: 'stop_sign' });
  assert.ok(victim.vx >= 70 && !victim.grounded, `vx=${victim.vx}, grounded=${victim.grounded}`);
  const startX = victim.x;
  for (let i = 0; i < 90; i++) {
    stepPlayerPhysics(victim, { moveX: 0, moveZ: 0 }, [], 1 / 60, PLAYER);
  }
  assert.ok(victim.x - startX > 15, `deslocamento horizontal=${(victim.x - startX).toFixed(2)}m`);
});

test('bolinha de gude quica infinito por 10s em chão e paredes sempre aumentando o dano até atingir um player', () => {
  const cfg = WEAPONS.slingshot;
  assert.equal(cfg.projectileLifetime, 10);
  assert.equal(cfg.infiniteBounce, true);
  assert.ok(cfg.bounceDamageBonus > 0);

  // Simula uma caixa fechada (chão + 2 paredes) e verifica vários quiques sem detonar antes de 10s
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60));
  floor.rotation.x = -Math.PI / 2;
  floor.updateMatrixWorld(true);
  const wallR = new THREE.Mesh(new THREE.BoxGeometry(1, 14, 40));
  wallR.position.set(10, 7, 0);
  wallR.updateMatrixWorld(true);
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(1, 14, 40));
  wallL.position.set(-10, 7, 0);
  wallL.updateMatrixWorld(true);

  const world = Object.assign(Object.create(World.prototype), {
    scene: new THREE.Scene(), mapData: { size: 120 }, colliders: [], ramps: [],
    solidMeshes: [floor, wallR, wallL], _rocketRay: new THREE.Raycaster(),
    rockets: new Map(), grenades: new Map(),
    addImpactSparks() {}, addSmokePuff() {},
  });
  const orb = world.spawnRocket({
    id: 'gude1', shooterId: 's', weaponId: 'slingshot',
    origin: { x: 0, y: 2, z: 0 }, direction: { x: 1, y: -0.25, z: 0 },
    speed: 24, splashRadius: cfg.splashRadius, damage: cfg.damage, gravity: cfg.projectileGravity,
  });
  let hit = null;
  // 3 segundos (180 ticks) sem player: deve quicar várias vezes (chão + paredes) e continuar viva
  for (let i = 0; i < 180 && !hit; i++) {
    world.stepRockets(1 / 60, new Map(), (r, pt, pid) => { hit = { r, pt, pid }; });
  }
  assert.equal(hit, null);
  assert.ok(orb.bounceCount >= 5, `bounceCount=${orb.bounceCount}`);

  // Dano cresce a cada quique
  const dmgList = [];
  const detGame = Object.assign(Object.create(Game.prototype), {
    isHost: true,
    world: { company: null, hunter: null, getColliders: () => [] },
    players: new Map([['v', { id: 'v', alive: true, x: 5, y: 0, z: 0 }]]),
    _applyRocketExplode() {},
    net: { broadcastEvent() {} },
    _hostProcessHit(_, __, dmg) { dmgList.push(dmg); },
  });
  const base = { id: 'g', shooterId: 's', weaponId: 'slingshot', damage: cfg.damage, splashRadius: cfg.splashRadius, originX: 0, originY: 1, originZ: 0 };
  detGame._hostDetonateRocket({ ...base, bounceCount: 0 }, { x: 5, y: 1, z: 0 }, 'v');
  detGame._hostDetonateRocket({ ...base, bounceCount: 3 }, { x: 5, y: 1, z: 0 }, 'v');
  detGame._hostDetonateRocket({ ...base, bounceCount: 8 }, { x: 5, y: 1, z: 0 }, 'v');
  assert.ok(dmgList[0] < dmgList[1] && dmgList[1] < dmgList[2], `dmgs=${dmgList.join(',')}`);
});

test('fumaça/fogo usam InstancedMesh com opacidade densa e preset Ultra Leve reduz escala e partículas', () => {
  assert.ok(GRAPHICS_PRESETS.ultra_low && GRAPHICS_PRESETS.ultra_low.scale < GRAPHICS_PRESETS.low.scale);
  assert.ok(GRAPHICS_PRESETS.ultra_low.particleScale < 0.6);

  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial();
  const mesh = new THREE.InstancedMesh(geo, mat, 4);
  const inst = new DenseInstances(mesh, true, true);
  inst.setOpacity(0, 0.8);
  inst.setOpacity(1, 0.35);
  assert.equal(mesh.count, 2);
  assert.equal(mesh.visible, true);
  inst.remove(0);
  assert.equal(mesh.count, 1);
  assert.ok(Math.abs(inst.opacityAttr.array[0] - 0.35) < 1e-5);
  inst.remove(1);
  assert.equal(mesh.count, 0);
  assert.equal(mesh.visible, false);
});

test('SpatialMeshGrid retorna resultados idênticos ao raycast completo e projéteis reutilizam geometria/material em cache', () => {
  const scene = new THREE.Scene();
  const world = new World(scene, MAPS.pyramid_ruins);
  assert.ok(world.spatialGrid instanceof SpatialMeshGrid);

  // 1. Equivalência exata de raycasts (com grid vs todos os solidMeshes) em 48 direções
  const ray = new THREE.Raycaster();
  const origin = new THREE.Vector3(0, 2.2, 0);
  const dir = new THREE.Vector3();
  let totalCandidates = 0;
  const dirs = 48;
  for (let i = 0; i < dirs; i++) {
    const yaw = (i / dirs) * Math.PI * 2;
    const pitch = ((i % 5) - 2) * 0.16;
    dir.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)).normalize();
    ray.set(origin, dir);
    ray.near = 0.05;
    ray.far = 110;
    const fullHit = ray.intersectObjects(world.solidMeshes, false)[0] || null;
    const candidates = world.getSolidMeshesForRay(origin, dir, 110);
    totalCandidates += candidates.length;
    const gridHit = ray.intersectObjects(candidates, false)[0] || null;
    assert.equal(Boolean(gridHit), Boolean(fullHit), `dir ${i}`);
    if (fullHit && gridHit) {
      assert.ok(Math.abs(gridHit.distance - fullHit.distance) < 1e-4, `dist mismatch ${gridHit.distance} vs ${fullHit.distance}`);
      assert.equal(gridHit.object, fullHit.object);
    }
  }
  assert.ok(totalCandidates / dirs < world.solidMeshes.length * 0.5,
    `avgCandidates=${(totalCandidates / dirs).toFixed(1)} vs total=${world.solidMeshes.length}`);

  // 2. Cache de geometria e material em spawnRocket / spawnGrenade
  const r1 = world.spawnRocket({
    id: 'c1', shooterId: 's', weaponId: 'slingshot',
    origin: { x: 0, y: 2, z: 0 }, direction: { x: 1, y: 0, z: 0 }, speed: 20, splashRadius: 0.45, damage: 46,
  });
  const r2 = world.spawnRocket({
    id: 'c2', shooterId: 's', weaponId: 'slingshot',
    origin: { x: 0, y: 2, z: 0 }, direction: { x: -1, y: 0, z: 0 }, speed: 20, splashRadius: 0.45, damage: 46,
  });
  assert.equal(r1.group.children[0].geometry, r2.group.children[0].geometry);
  assert.equal(r1.group.children[0].material, r2.group.children[0].material);
  world.removeRocket('c1');
  assert.ok(world.rockets.has('c2'));

  const g1 = world.spawnGrenade({ id: 'gr1', shooterId: 's', grenadeType: 'frag', origin: { x: 0, y: 2, z: 0 }, velocity: { x: 1, y: 2, z: 0 } });
  const g2 = world.spawnGrenade({ id: 'gr2', shooterId: 's', grenadeType: 'frag', origin: { x: 0, y: 2, z: 0 }, velocity: { x: -1, y: 2, z: 0 } });
  assert.equal(g1.group.children[0].geometry, g2.group.children[0].geometry);
  assert.equal(g1.group.children[0].material, g2.group.children[0].material);
  world.dispose();
});

test('Pistola Levitadora é secundária e faz o alvo levitar lentamente por 5s ao ser atingido', () => {
  const cfg = WEAPONS.levitate_pistol;
  assert.ok(cfg && WEAPON_CATEGORIES.secondary.includes('levitate_pistol'));
  assert.equal(cfg.levitateDuration, 5);
  assert.ok(RELOAD_PROFILES.levitate_pistol);
  const shape = [];
  ODD_WEAPON_ART.levitate_pistol((...rect) => shape.push(rect));
  assert.ok(shape.length > 0);

  const victim = { id: 'v', alive: true, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true, oddStatus: {} };
  const g = Object.assign(Object.create(Game.prototype), {
    _gameTimeMs: 1000,
    localPlayer: victim,
    players: new Map([['v', victim]]),
    world: { addWindBurst() {}, addSmokePuff() {} },
    audio: { playWindBurst() {} },
    _weaponEffectCenter: (p) => ({ x: p.x, y: p.y + 1, z: p.z }),
  });
  g._applyOddWeaponEffect({ kind: 'levitate', targetId: 'v', weaponId: 'levitate_pistol', durationMs: 5000 });
  assert.equal(victim.oddStatus.levitate, 6000);
  assert.equal(victim.grounded, false);

  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(victim, { moveX: 0, moveZ: 0 }, [], 1 / 60, PLAYER, [], { levitating: true });
  }
  // Em 1s de levitação lenta (~2.3 m/s), deve subir suavemente entre 1.5m e 3.2m
  assert.ok(victim.y > 1.5 && victim.y < 3.2 && !victim.grounded, `y=${victim.y.toFixed(2)}`);
});

test('túneis subterrâneos dos mapas permitem descer abaixo de y=0 sem cair no vazio', () => {
  assert.ok(MAPS.pyramid_ruins && MAPS.pyramid_oasis && MAPS.canyon_fortress);
  const map = MAPS.pyramid_ruins;
  const colliders = buildCollidersFromMap(map);
  // Entra pela rampa Oeste do túnel Sul (x = -17.5 -> 0 em z = 34)
  const body = { x: -17.0, y: 0, z: 34, yaw: -Math.PI / 2, vx: 0, vy: 0, vz: 0, grounded: true };
  let minY = 0;
  for (let i = 0; i < 240; i++) {
    stepPlayerPhysics(body, { moveX: 0, moveZ: 1 }, colliders, 1 / 60, PLAYER, map.ramps,
      { arenaHalfSize: map.size / 2, groundHoles: map.groundHoles });
    minY = Math.min(minY, body.y);
  }
  assert.ok(minY <= -3.5 && minY > PLAYER.VOID_DEATH_Y, `minY=${minY}`);
  assert.ok(body.grounded);
});

test('rampa bloqueia entrada pela lateral e não deixa atravessar ao subir pulando', () => {
  const ramp = { minX: -2, maxX: 2, minZ: 0, maxZ: 10, yLow: 0, yHigh: 4, dir: '+z' };
  // 1. Em z=3 o fundo da prancha está a menos de 1 m e o corpo não cabe -> deve bloquear em x <= -2 - RADIUS
  const sideWalker = { x: -3.2, y: 0, z: 3, yaw: -Math.PI / 2, vx: 0, vy: 0, vz: 0, grounded: true };
  for (let i = 0; i < 90; i++) {
    stepPlayerPhysics(sideWalker, { moveX: 0, moveZ: 1 }, [], 1 / 60, PLAYER, [ramp]);
  }
  assert.ok(sideWalker.x <= ramp.minX - PLAYER.RADIUS + 0.02, `atravessou lateral da rampa: x=${sideWalker.x}`);

  // Em z=6 o fundo está a 2,1 m: o jogador passa por baixo, sem subir
  const passer = { x: -3.2, y: 0, z: 6, yaw: -Math.PI / 2, vx: 0, vy: 0, vz: 0, grounded: true };
  for (let i = 0; i < 90; i++) {
    stepPlayerPhysics(passer, { moveX: 0, moveZ: 1 }, [], 1 / 60, PLAYER, [ramp]);
    assert.ok(passer.y < 0.05, `subiu na rampa: y=${passer.y}`);
  }
  assert.ok(passer.x > ramp.maxX + PLAYER.RADIUS, `não passou por baixo: x=${passer.x}`);

  // 2. Subir a rampa pulando repetidamente -> nunca deve cair abaixo da superfície inclinada!
  const jumper = { x: 0, y: 0, z: -0.5, yaw: Math.PI, vx: 0, vy: 0, vz: 0, grounded: true };
  for (let i = 0; i < 150; i++) {
    const jump = i % 18 === 0;
    stepPlayerPhysics(jumper, { moveX: 0, moveZ: 1, jump, sprint: true }, [], 1 / 60, PLAYER, [ramp]);
    if (jumper.z >= ramp.minZ && jumper.z <= ramp.maxZ) {
      const surfaceY = ((jumper.z - ramp.minZ) / (ramp.maxZ - ramp.minZ)) * ramp.yHigh;
      assert.ok(jumper.y >= surfaceY - 0.15, `atravessou rampa pulando em z=${jumper.z}: y=${jumper.y} < ${surfaceY}`);
    }
  }
});

test('novos mapas de pirâmides, fortaleza e novas estruturas não têm obstáculos sobrepostos (sem Z-fighting)', () => {
  const countOverlaps = (obs) => {
    let overlaps = 0;
    for (let i = 0; i < obs.length; i++) {
      const a = obs[i];
      for (let j = i + 1; j < obs.length; j++) {
        const b = obs[j];
        const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
        const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
        const oz = Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2);
        if (ox > 0.05 && oy > 0.05 && oz > 0.05) overlaps++;
      }
    }
    return overlaps;
  };
  for (const id of ['pyramid_ruins', 'pyramid_oasis', 'canyon_fortress']) {
    const overlaps = countOverlaps(MAPS[id].obstacles);
    assert.equal(overlaps, 0, `${id} tem ${overlaps} sobreposições`);
  }
  const samples = [
    ['industrial', makeIndustrialBuilding({ x: 0, z: 0 }).obstacles],
    ['silos', makeIndustrialSilos({ x: 0, z: 0 }).obstacles],
    ['ice_house', makeIceHouse({ x: 0, z: 0 }).obstacles],
    ['igloo', makeIgloo({ x: 0, z: 0 }).obstacles],
    ['building_3f', makeMultiStoryHouse({ x: 0, z: 0, floors: 3 }).obstacles],
  ];
  for (const [name, obs] of samples) {
    assert.equal(countOverlaps(obs), 0, `${name} tem sobreposição`);
  }
  for (const id of PLAYABLE_MAP_IDS) {
    assert.equal(findRampProximityOverlaps(MAPS[id], 0.08).length, 0, `${id} tem obstáculo encostando na rampa`);
    assert.equal(findBlockedRampFronts(MAPS[id], 1.8).length, 0, `${id} tem rampa com frente bloqueada`);
  }
});

test('nenhuma skin, capacete, colete ou rosto do jogador tem faces coplanares (sem Z-fighting)', () => {
  const countCoplanar = (appearance) => {
    const p = new Player({ id: 'ztest', isLocal: false, appearance });
    p.meshGroup.updateMatrixWorld(true);
    const boxes = [];
    p.meshGroup.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.material?.visible) return;
      if (o === p.hitMesh || o === p.headHitMesh || p.armHitMeshes?.includes(o) || o.parent === p.shieldGroup) return;
      if (o.geometry?.type !== 'BoxGeometry') return;
      boxes.push(new THREE.Box3().setFromObject(o));
    });
    const eps = 0.004;
    let hits = 0;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
        const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
        const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
        if (ox <= 0 || oy <= 0 || oz <= 0) continue;
        const cx = (Math.abs(a.min.x - b.min.x) < eps || Math.abs(a.max.x - b.max.x) < eps) && oy > 0.01 && oz > 0.01;
        const cy = (Math.abs(a.min.y - b.min.y) < eps || Math.abs(a.max.y - b.max.y) < eps) && ox > 0.01 && oz > 0.01;
        const cz = (Math.abs(a.min.z - b.min.z) < eps || Math.abs(a.max.z - b.max.z) < eps) && ox > 0.01 && oy > 0.01;
        if (cx || cy || cz) hits++;
      }
    }
    return hits;
  };

  for (const outfit of Object.keys(COSMETICS.outfits)) {
    assert.equal(countCoplanar({ outfit, headgear: 'none', vest: 'none', face: 'none', skinTone: 'medio' }), 0, `outfit:${outfit}`);
  }
  for (const headgear of Object.keys(COSMETICS.headgears)) {
    assert.equal(countCoplanar({ outfit: 'comum_urbano', headgear, vest: 'none', face: 'none', skinTone: 'medio' }), 0, `headgear:${headgear}`);
  }
  for (const vest of Object.keys(COSMETICS.vests)) {
    assert.equal(countCoplanar({ outfit: 'comum_urbano', headgear: 'none', vest, face: 'none', skinTone: 'medio' }), 0, `vest:${vest}`);
  }
  for (const face of Object.keys(COSMETICS.faces)) {
    assert.equal(countCoplanar({ outfit: 'comum_urbano', headgear: 'none', vest: 'none', face, skinTone: 'medio' }), 0, `face:${face}`);
  }
});

test('mapas de gelo e neve têm casas de pedra escura/neve e iglus sem sobreposição, e mapas sem árvores têm caixas', () => {
  assert.ok(MAPS.ice_rink.obstacles.some((o) => o.mat === 'darkStone'));
  assert.ok(MAPS.ice_rink.obstacles.some((o) => o.mat === 'snow'));
  assert.ok(MAPS.snow_fort.obstacles.some((o) => o.mat === 'snow'));
  assert.ok(MAPS.snow_fort.obstacles.some((o) => o.mat === 'ice'));
  for (const id of ['cargo_dock', 'sky_foundry', 'sky_citadel']) {
    assert.equal((MAPS[id].trees || []).length, 0, `${id} não deve ter árvores`);
    const crates = MAPS[id].obstacles.filter((o) => o.mat === 'crate');
    assert.ok(crates.length >= 20, `${id} deveria ter bastante caixas (tem ${crates.length})`);
  }
});

test('lança, mola, desentupidor e revanche pós-partida funcionam conforme esperado', () => {
  assert.ok(WEAPONS.spear.skill.dashSpeed >= 40);
  assert.ok(WEAPONS.spring_staff.skill.push >= 20);
  assert.ok(WEAPONS.spring_staff.skill.selfLift > 10 && WEAPONS.spring_staff.skill.selfLift < 18);
  const plunger = ODD_WEAPONS.find((w) => w.id === 'plunger');
  assert.equal(plunger.skill.range, 39);
  assert.equal(plunger.skill.pullSpeed, 27);

  // Desentupidor puxa em direção ao alvo e solta imediatamente ao bater na parede
  const wall = [{ minX: 4, maxX: 6, minY: 0, maxY: 6, minZ: -2, maxZ: 2 }];
  const body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: false, grapple: { x: 5, y: 2, z: 0, speed: 27, ttl: 1.4 } };
  for (let i = 0; i < 20 && body.grapple; i++) {
    stepPlayerPhysics(body, { moveX: 0, moveZ: 0 }, wall, 1 / 60, PLAYER);
  }
  assert.equal(body.grapple, null);
  assert.ok(body.x > 2.5);

  // Revanche após fim de partida preserva identidade local para votar no próximo mapa
  const game = Object.create(Game.prototype);
  let votedMap = null;
  Object.assign(game, {
    isHost: true,
    inMatch: true,
    _matchEnded: true,
    _roomMode: 'democracy',
    _isTestMode: false,
    _lobbyPhase: null,
    _lobbyPlayers: new Map(),
    _mapVotes: new Map(),
    nextMatch: new Proxy({}, { get: () => () => {} }),
    mapData: { id: 'arena_01' },
    _ruleRound: { reset: () => {} },
    _ruleRequestCooldowns: new Map(),
    _applyChaosEffects: () => {},
    input: { setRuleVoteOpen: () => {} },
    ui: {
      hideMatchEnd: () => {},
      hideLobby: () => {},
      setMapVoteVisible: () => {},
      setRuleVoteState: () => {},
      updateMapVote: () => {},
    },
    net: { broadcastEvent: () => {}, connections: new Map() },
    localPlayer: { id: 'host-1', name: 'Host', skinId: 'casual', appearance: null, weaponId: 'ak47', spawnIndex: 0 },
    players: new Map([['host-1', { id: 'host-1', name: 'Host', skinId: 'casual', appearance: null, weaponId: 'ak47' }]]),
    _clearPlayers() { this.players.clear(); this.localPlayer = null; },
    _hostRecordMapVote(id, mapId) { votedMap = [id, mapId]; },
  });
  game._hostRematchToMapVote();
  game._castMapVote('ice_rink');
  assert.deepEqual(votedMap, ['host-1', 'ice_rink']);
});

test('momentum cresce ao correr e pular, mantém em curvas até 90° e cai acima de 90°', () => {
  const body = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true };
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(body, { moveX: 0, moveZ: 1, sprint: true, jump: i === 10 }, [], 1 / 60, PLAYER);
  }
  const afterRunAndJump = body.momentum;
  assert.ok(afterRunAndJump > 0.08, `momentum esperado > 0.08, obtido ${afterRunAndJump}`);

  // Virar até ~80° (< 90°) continua ganhando momentum
  body.yaw = (80 * Math.PI) / 180;
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(body, { moveX: 0, moveZ: 1, sprint: true }, [], 1 / 60, PLAYER);
  }
  assert.ok(body.momentum > afterRunAndJump, 'curva <= 90° deve continuar ganhando momentum');

  // Virar mais de 90° (150°) perde momentum por inércia
  const peak = body.momentum;
  body.yaw += (150 * Math.PI) / 180;
  for (let i = 0; i < 15; i++) {
    stepPlayerPhysics(body, { moveX: 0, moveZ: 1, sprint: true }, [], 1 / 60, PLAYER);
  }
  assert.ok(body.momentum < peak, 'curva > 90° deve perder momentum por inércia');

  // Altura de pulo reduzida em 15% sem momentum, voltando a 100% no momentum máximo
  const idleJump = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true, momentum: 0 };
  stepPlayerPhysics(idleJump, { moveX: 0, moveZ: 0, jump: true }, [], 1 / 60, PLAYER);
  const fullJump = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, grounded: true, momentum: 0.24 };
  stepPlayerPhysics(fullJump, { moveX: 0, moveZ: 1, sprint: true, jump: true }, [], 1 / 60, PLAYER);
  assert.ok(idleJump.vy < fullJump.vy);
  assert.ok(Math.abs(idleJump.vy - (PLAYER.JUMP_SPEED * Math.sqrt(0.85) - PLAYER.GRAVITY / 60)) < 0.02);
  assert.ok(Math.abs(fullJump.vy - (PLAYER.JUMP_SPEED - PLAYER.GRAVITY / 60)) < 0.02);
});

test('estado de mira da sniper é sincronizado para exibir o brilho de luneta', () => {
  const states = new StateInterpolator(0);
  const pose = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 };
  states.pushSnapshot('sniper', createStateMessage('sniper', { ...pose, aiming: true }), 100);
  states.pushSnapshot('sniper', createStateMessage('sniper', { ...pose, aiming: false }), 160);
  assert.equal(states.sample('sniper', 100).aiming, true);
  assert.equal(states.sample('sniper', 170).aiming, false);
});

function closeVote(round, choice) {
  round.openStage('rules', [choice ?? 'moon', 'ice'], 100);
  if (choice) assert.equal(round.cast(round.id, 'player', choice, 1, new Set(['player'])), true);
  round.finish(2);
}

test('o furacão termina quando uma votação em branco sorteia outra regra acumulada', () => {
  const round = new RuleVoteRound(() => 0);
  round.accumulating = true;
  round.activeRules = ['turbo'];
  closeVote(round, 'hurricane');
  assert.equal(getChaosEffects(round.activeRules).hurricane, true);
  closeVote(round, null);
  assert.deepEqual(round.activeRules, ['turbo', 'moon']);
});

test('Acumular Regras e a troca normal encerram o furacão', () => {
  for (const next of [ACCUMULATE_RULE, 'moon']) {
    const round = new RuleVoteRound();
    closeVote(round, 'hurricane');
    closeVote(round, next);
    assert.equal(getChaosEffects(round.activeRules).hurricane, undefined);
  }
});

test('o vento puxa jogadores, desvia granadas e projéteis e remove a malha ao terminar', () => {
  const world = Object.assign(Object.create(World.prototype), {
    scene: new THREE.Scene(), mapData: { size: 40 }, colliders: [], ramps: [], solidMeshes: [],
    _rocketRay: new THREE.Raycaster(), grenades: new Map(), rockets: new Map(), fireSlots: [],
    addSmokePuff() {},
  });
  world.setHurricane(true);
  assert.equal(world.scene.children.length, 1);
  assert.equal(world.hurricane.mesh.geometry.getAttribute('position').count / 3, 144);
  const dt = 1 / 60;
  const player = { x: 2, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true };
  stepPlayerPhysics(player, { moveX: 0, moveZ: 0 }, [], dt, PLAYER, [], { applyWind: (body, step) => world.applyPlayerWind(body, step) });
  assert.ok(player.x < 2 && player.y > 0 && !player.grounded);

  const origin = { x: 5, y: 2, z: 0 };
  const velocity = { x: 0, y: 0, z: 16 };
  const grenade = world.spawnGrenade({ id: 'grenade', grenadeType: 'frag', origin, velocity, fuse: 1, color: 0 });
  const rocket = world.spawnRocket({ id: 'rocket', weaponId: 'bazooka', origin,
    direction: { x: 0, y: 0, z: 1 }, speed: 20, splashRadius: 2, damage: 10 });
  world.stepGrenades(dt);
  world.stepRockets(dt, new Map());
  assert.ok(grenade.vx < 0 && grenade.x < origin.x);
  assert.ok(rocket.dx < 0 && rocket.x < origin.x);

  const { x, z, radius } = world.hurricane;
  const outside = { x: x + radius + 0.1, y: 1, z, vx: 0, vy: 0, vz: 0 };
  world.applyPlayerWind(outside, dt);
  assert.deepEqual([outside.vx, outside.vy, outside.vz], [0, 0, 0]);
  for (let frame = 0; frame < 60; frame++) world.stepHurricane(dt);
  assert.ok(Math.hypot(world.hurricane.x - x, world.hurricane.z - z) > 1);
  assert.equal(world.hurricane.mesh.position.x, world.hurricane.x);
  world.applyPlayerWind(outside, dt);
  assert.ok(outside.vx < 0, 'um jogador fora do alcance passa a sentir o vento quando o furacão se aproxima');

  const { mesh } = world.hurricane;
  world.setHurricane(false);
  assert.ok(!world.scene.children.includes(mesh));
  assert.equal(world.hurricane, null);
});

test('guarda-chuva aberto preserva a subida, freia a descida e fecha ao pousar', () => {
  const dt = 1 / 60;
  const input = { moveX: 0, moveZ: 0 };
  const body = { x: 0, y: 0, z: 0, vx: 0, vy: WEAPONS.spring_umbrella.skill.liftSpeed,
    vz: 0, yaw: 0, grounded: false, umbrellaOpen: true };
  const withoutUmbrella = { ...body, umbrellaOpen: false };
  let normalLanded = false;
  for (let tick = 0; tick < 120; tick++) {
    stepPlayerPhysics(body, input, [], dt, PLAYER);
    stepPlayerPhysics(withoutUmbrella, input, [], dt, PLAYER);
    normalLanded ||= withoutUmbrella.grounded || withoutUmbrella.landImpact > 0;
    if (tick === 20) assert.equal(body.y, withoutUmbrella.y);
  }
  assert.ok(normalLanded);
  assert.ok(body.y > 1 && body.umbrellaOpen);
  for (let tick = 0; tick < 120; tick++) stepPlayerPhysics(body, input, [], dt, PLAYER);
  assert.ok(body.grounded && !body.umbrellaOpen);
});

test('o vento puxa mais em altitude e com o guarda-chuva aberto', () => {
  const vortex = { x: 0, y: 0.05, z: 0, radius: 13 };
  const low = { x: 4, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  const high = { ...low, y: 7 };
  const open = { ...high, umbrellaOpen: true };
  for (const body of [low, high, open]) applyHurricaneWind(vortex, body, 1 / 60, true);
  assert.ok(open.vx < high.vx && high.vx < low.vx && low.vx < 0);
});

test('outros clientes recebem a abertura e o fechamento do guarda-chuva', () => {
  const states = new StateInterpolator(0);
  const pose = { x: 0, y: 2, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 };
  states.pushSnapshot('p', createStateMessage('p', { ...pose, umbrellaOpen: true }), 100);
  states.pushSnapshot('p', createStateMessage('p', { ...pose, umbrellaOpen: false }), 150);
  assert.equal(states.sample('p', 130).umbrellaOpen, true);
  assert.equal(states.sample('p', 170).umbrellaOpen, false);
});

test('modo Caos troca a regra após cada minuto sem abrir votação', () => {
  const round = new RuleVoteRound(() => 0);
  assert.equal(round.stepAutomatic(100), false);
  assert.equal(round.stepAutomatic(60_099), false);
  assert.equal(round.stepAutomatic(60_100), true);
  const first = round.snapshot(60_100, 2);
  assert.equal(first.stage, 'automatic');
  assert.deepEqual(first.options, []);
  assert.deepEqual(first.activeRules, ['company']);
  assert.equal(round.stepAutomatic(120_100), true);
  assert.equal(round.activeRules.length, 1);
  assert.notEqual(round.activeRules[0], first.activeRules[0]);
});

test('o intervalo configurado de Caos vale para a primeira regra e as seguintes', () => {
  const round = new RuleVoteRound(() => 0);
  assert.equal(round.stepAutomatic(500, 15), false);
  assert.equal(round.snapshot(500, 2).remainingMs, 15_000);
  assert.equal(round.stepAutomatic(15_499, 15), false);
  assert.equal(round.stepAutomatic(15_500, 15), true);
  assert.equal(round.stepAutomatic(30_499, 15), false);
  assert.equal(round.stepAutomatic(30_500, 15), true);
});

test('o estande aceita todos os efeitos e mantém o arsenal livre', () => {
  assert.ok(!TEST_RULE_IDS.includes(CHOOSE_RULE));
  const full = getChaosEffects(TEST_RULE_IDS, { unrestrictedWeapons: true });
  assert.ok(full.hunter && full.hurricane && full.infiniteAmmo);
  assert.equal(full.forcedWeapon, undefined);
  assert.deepEqual(getChaosEffects([], { unrestrictedWeapons: true }), {});
  assert.equal(getChaosEffects(['knives_only']).forcedWeapon, 'knife');
});

test('Companhia sorteia um monstro por ativação e só reúne os três no Acúmulo', () => {
  const round = new RuleVoteRound(() => 0.5);
  closeVote(round, 'company');
  assert.deepEqual(round.snapshot(3, 2).companyRoster, ['crystal']);
  closeVote(round, ACCUMULATE_RULE);
  assert.deepEqual(round.snapshot(3, 2).companyRoster, ['hunter', 'crystal', 'ghost']);
  round.openStage('remove_rule', [ACCUMULATE_RULE], 100);
  round.cast(round.id, 'player', ACCUMULATE_RULE, 1, new Set(['player']));
  round.finish(2);
  assert.deepEqual(round.snapshot(3, 2).companyRoster, ['crystal']);
  closeVote(round, 'moon');
  assert.deepEqual(round.snapshot(3, 2).companyRoster, []);
});

test('efeitos percentuais acumulam quando voltam a vencer e Formiguinhas foi removida', () => {
  const round = new RuleVoteRound(() => 0);
  assert.equal(TEST_RULE_IDS.includes('tiny_players'), false);
  closeVote(round, 'turbo');
  closeVote(round, 'turbo');
  assert.equal(getChaosEffects(round.activeRules).speed, 1.5);
  closeVote(round, ACCUMULATE_RULE);
  round.start(0);
  assert.ok(round.options.includes('turbo'));
  round.cast(round.id, 'player', 'turbo', 1, new Set(['player']));
  round.finish(2);
  assert.ok(getChaosEffects(round.activeRules).speed > 1.5);
});

test('??? revela uma regra aplicável sem sortear Companhia ou uma arma banida', () => {
  const round = new RuleVoteRound(() => 0);
  round.bannedWeapons = ['knife', 'pistol9mm'];
  closeVote(round, MYSTERY_RULE);
  assert.equal(round.result.mystery, true);
  assert.deepEqual(round.activeRules, ['hurricane']);
});

test('Escolher Qualquer Regra abre o catálogo e aplica o voto da segunda etapa', () => {
  const round = new RuleVoteRound(() => 0);
  const eligible = new Set(['player']);
  round.bannedWeapons = ['knife'];
  round.start(100);
  assert.ok(round.options.includes(CHOOSE_RULE));
  const firstBallot = round.id;
  assert.equal(round.cast(firstBallot, 'player', CHOOSE_RULE, 101, eligible), true);
  round.finish(102);
  assert.equal(round.stage, CHOOSE_RULE);
  assert.ok(round.options.length > 4);
  assert.ok(round.options.includes('company'));
  assert.ok(!round.options.includes('knives_only') && !round.options.includes(CHOOSE_RULE));
  assert.equal(round.cast(firstBallot, 'player', 'company', 103, eligible), false);
  assert.equal(round.cast(round.id, 'player', 'company', 103, eligible), true);
  round.finish(104);
  assert.deepEqual(round.activeRules, ['company']);
  assert.equal(getChaosEffects(round.activeRules).hunter, true);
  assert.equal(round.open, false);
});

test('Caçador ignora mortos, sofre recuo e cola e contorna a parede pelo chão', () => {
  const scene = new THREE.Scene();
  const hunter = new ImmortalHunter(scene, { x: 0, y: 0, z: 0 });
  const close = { x: 0, y: 0, z: 3, alive: true };
  const players = new Map([
    ['dead', { x: -0.1, y: 0, z: 0, alive: false }],
    ['far', { x: -13, y: 0, z: 0, alive: true }], ['close', close],
  ]);
  const wall = { minX: -4, maxX: 4, minY: 0, maxY: 4, minZ: 2.3, maxZ: 2.55 };
  hunter.wakeTime = 0;
  hunter.repel(close, 12);
  hunter.step(0.05, players, 15, [wall]);
  assert.ok(hunter.z < 0);
  hunter.vz = 0;
  hunter.slowTime = 1;
  const before = { x: hunter.x, z: hunter.z };
  hunter.step(0.1, players, 15, [wall]);
  const travel = Math.hypot(hunter.x - before.x, hunter.z - before.z);
  assert.ok(travel > 0 && travel < 0.25);
  let victim = null;
  for (let i = 0; i < 600 && !victim; i++) {
    victim = hunter.step(1 / 60, players, 15, [wall]);
    assert.equal(hunter.y, 0);
    if (hunter.z > wall.minZ && hunter.z < wall.maxZ) assert.ok(Math.abs(hunter.x) > 4);
  }
  assert.equal(victim, close);
  assert.equal(hunter.hitMesh.userData.playerId, HUNTER_ID);
  hunter.dispose();
  assert.equal(scene.children.length, 0);
});

test('Caçador pula um caixote baixo e usa uma rampa para alcançar um piso alto', () => {
  const scene = new THREE.Scene();
  const crate = { minX: -1, maxX: 1, minY: 0, maxY: 0.75, minZ: 1.8, maxZ: 2.5 };
  const hunter = new ImmortalHunter(scene, { x: 0, y: 0, z: 0 });
  hunter.wakeTime = 0;
  const player = { alive: true, x: 0, y: 0, z: 4 };
  const players = new Map([['player', player]]);
  let reached = null;
  let peak = 0;
  for (let i = 0; i < 240 && !reached; i++) {
    reached = hunter.step(1 / 60, players, 15, [crate]);
    peak = Math.max(peak, hunter.y);
  }
  assert.equal(reached, player);
  assert.ok(peak > 0.75 && peak < 2.1);
  hunter.dispose();

  const climber = new ImmortalHunter(scene, { x: 0, y: 0, z: 0 });
  climber.wakeTime = 0;
  const ramp = { minX: -1.8, maxX: 1.8, minZ: 2, maxZ: 8, yLow: 0, yHigh: 3, dir: '+z' };
  const deck = { minX: -3, maxX: 3, minY: 0, maxY: 3, minZ: 8, maxZ: 14 };
  Object.assign(player, { y: 3, z: 11 });
  reached = null;
  for (let i = 0; i < 420 && !reached; i++) reached = climber.step(1 / 60, players, 15, [deck], [ramp]);
  assert.equal(reached, player);
  assert.ok(climber.y >= 2.8);
  climber.dispose();
});

// Task 36: o Caçador pelo caminho do jogo (World real e quadros do host), num mapa com buraco.
const MOAT = { minZ: -3, maxZ: 3, surfaceY: -0.7, floorY: -2.8 };
const stone = (x, y, z, w, h, d) => ({ x, y, z, w, h, d, mat: 'darkStone' });
// Fosso de um lado ao outro, com a ponte em x 15..19 e uma rampa de saída que sobe até ela.
function moatMap() {
  const zones = [{ ...MOAT, minX: -30, maxX: 15 }, { ...MOAT, minX: 19, maxX: 30 }];
  return {
    groundHoles: zones, waterZones: zones,
    obstacles: [stone(0, -3.1, 0, 60, 0.6, 6.8), stone(0, -1.425, -3.2, 60, 2.75, 0.4), stone(0, -1.425, 3.2, 60, 2.75, 0.4),
      stone(15.2, -1.425, 0, 0.4, 2.75, 6), stone(18.8, -1.425, 0, 0.4, 2.75, 6)],
    ramps: [{ minX: 8, maxX: 15, minZ: 0.6, maxZ: 3, yLow: -2.8, yHigh: 0, dir: '+x' }],
  };
}

// O alvo é o "b"; os outros ficam protegidos, e o Caçador os ignora.
async function hunt(t, terrain, start, target) {
  const host = await match(t);
  const spawns = Array.from({ length: 4 }, () => ({ x: start.x, y: 0, z: start.z, yaw: 0 }));
  const map = openMap('hunt', 'deathmatch', { ...terrain, spawns });
  Object.assign(host.game, { mapData: map, world: new World(host.game.scene, map) });
  t.after(() => host.game.world.dispose());
  for (const id of ['a', 'c', 'd']) {
    place(host, id, -27, 27);
    host.game.players.get(id).spawnProtectionTimer = 1e9;
  }
  place(host, 'b', target.x, target.z, target.y);
  host.game.world.setCompanyRoster(['hunter'], host.game.players);
  // As regras da sala Caos trocam a lista de monstros; aqui só o Caçador do teste fica em campo.
  host.game.world.setCompanyRoster = () => {};
  const { hunter } = host.game.world;
  Object.assign(hunter, { x: start.x, y: start.y, z: start.z });
  return { host, hunter, victim: host.game.players.get('b') };
}

// Anda até o alvo morrer, chamando `watch` a cada quadro.
function chase({ host, hunter, victim }, watch = () => {}, seconds = 30) {
  for (let i = 0; i < seconds * 20 && victim.alive; i++) {
    run(host, 50);
    assert.ok(hunter.y > -4.3, `Caçador no vazio: ${hunter.x.toFixed(1)},${hunter.y.toFixed(1)},${hunter.z.toFixed(1)}`);
    watch(hunter);
  }
  return !victim.alive;
}

test('T-36 comp. 5: o Caçador não anda sobre o fosso e dá a volta pela ponte', async (t) => {
  const scene = await hunt(t, moatMap(), { x: 0, y: 0, z: -12 }, { x: 0, y: 0, z: 12 });
  const overAir = [];
  const reached = chase(scene, ({ x, y, z }) => {
    if (Math.abs(z) < 2.5 && (x < 14.5 || x > 19.5 || y < -0.1)) overAir.push(`${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`);
  });
  assert.deepEqual(overAir.slice(0, 3), []);
  assert.ok(reached, `parou em ${scene.hunter.x.toFixed(1)},${scene.hunter.z.toFixed(1)}`);
});

const tunnel = makeUndergroundTunnel({ x: 0, z: 0, axis: 'x', chamberLen: 20, rampLen: 7.5, width: 4.8, depth: 3.8 });
for (const [name, terrain, inside] of [
  ['no fosso', moatMap(), { x: -10, y: -2.8, z: -1 }],
  ['no túnel', tunnel, { x: 0, y: -3.8, z: 0 }],
]) {
  test(`T-36 comp. 6: o Caçador desce pela rampa, alcança o alvo ${name} e depois sai`, async (t) => {
    const scene = await hunt(t, terrain, { x: 0, y: 0, z: -12 }, inside);
    assert.ok(chase(scene), `não alcançou: ${scene.hunter.x.toFixed(1)},${scene.hunter.y.toFixed(1)},${scene.hunter.z.toFixed(1)}`);
    assert.ok(scene.hunter.y < -2, `matou de ${scene.hunter.y}`);
    const next = scene.host.game.players.get('c');
    place(scene.host, 'c', 0, 14);
    assert.ok(chase({ ...scene, victim: next }), `preso em ${scene.hunter.x.toFixed(1)},${scene.hunter.y.toFixed(1)},${scene.hunter.z.toFixed(1)}`);
    assert.ok(Math.abs(scene.hunter.y) < 0.1);
  });
}

test('T-36 comp. 7: na água o Caçador anda a 55% da velocidade', async (t) => {
  // Metros andados em 1 s, depois de 2 s para acordar e pegar velocidade.
  const travel = async (start, target) => {
    const { host, hunter } = await hunt(t, moatMap(), start, target);
    run(host, 2000);
    const from = { x: hunter.x, z: hunter.z };
    run(host, 1000);
    return Math.hypot(hunter.x - from.x, hunter.z - from.z);
  };
  const wet = await travel({ x: -28, y: -2.8, z: -1.5 }, { x: 5, y: -2.8, z: -1.5 });
  const dry = await travel({ x: -28, y: 0, z: -12 }, { x: 5, y: 0, z: -12 });
  assert.ok(Math.abs(wet / dry - 0.55) < 0.06, `${(wet / dry).toFixed(2)} (${wet.toFixed(2)} e ${dry.toFixed(2)} m)`);
});

const stepGame = (host, steps) => { for (let i = 0; i < steps; i++) host.game._fixedUpdate(1 / 60); };
// Passos de jogo até a rota do Caçador terminar no alvo; Infinity se passar do limite.
function stepsUntilRoute({ host, hunter, victim }, limit) {
  for (let step = 1; step <= limit; step++) {
    stepGame(host, 1);
    const end = hunter.route.at(-1);
    if (end && Math.hypot(end.x - victim.x, end.z - victim.z) < 1.5) return step;
  }
  return Infinity;
}

test('T-36 comp. 9: com o trecho livre o Caçador anda direto para o alvo logo que acorda', async (t) => {
  const { host, hunter } = await hunt(t, {}, { x: 0, y: 0, z: -12 }, { x: 0, y: 0, z: 12 });
  stepGame(host, 90);
  assert.ok(hunter.z > -11.5 && Math.abs(hunter.x) < 0.5, `${hunter.x.toFixed(2)},${hunter.z.toFixed(2)}`);
});

test('T-36 comp. 9 e 10: no castelo a primeira rota sai em 3 s, a seguinte em 1 s, sem o Caçador parar', async (t) => {
  const castle = MAPS.canyon_fortress;
  const [north, south] = [...castle.coupSites].sort((a, b) => a.z - b.z);
  const scene = await hunt(t, castle, castle.spawns[0], north);
  const first = stepsUntilRoute(scene, 180);
  assert.ok(first <= 180, 'a primeira rota não saiu em 180 passos');
  stepGame(scene.host, 90);
  place(scene.host, 'b', south.x, south.z);
  const stalled = [];
  let next = Infinity;
  for (let step = 1; step <= 60 && next === Infinity; step++) {
    const from = { x: scene.hunter.x, z: scene.hunter.z };
    if (stepsUntilRoute(scene, 1) === 1) next = step;
    if (Math.hypot(scene.hunter.x - from.x, scene.hunter.z - from.z) < 0.02) stalled.push(step);
  }
  assert.ok(next <= 60, 'a rota nova não saiu em 60 passos');
  assert.deepEqual(stalled, [], 'parado enquanto a rota nova não ficava pronta');
});

test('T-36 comp. 11: o jogo passa o mapData ao step do Caçador', async (t) => {
  const { host, hunter } = await hunt(t, {}, { x: 0, y: 0, z: -12 }, { x: 0, y: 0, z: 12 });
  const step = t.mock.method(hunter, 'step');
  stepGame(host, 1);
  assert.ok(step.mock.calls[0]?.arguments.includes(host.game.mapData));
});

test('Guardião mira no mais próximo e seu cristal marca outro jogador antes do impacto', () => {
  const scene = new THREE.Scene();
  const encounter = new CompanyEncounter(scene, { x: 0, y: 0, z: 0 }, () => 0.99);
  const arena = { mapData: { size: 50 }, getGroundBelow: ({ x, z }) => ({ x, y: 0, z }), getColliders: () => [] };
  const near = { id: 'near', alive: true, x: 4, y: 0, z: 0, yaw: 0 };
  const far = { id: 'far', alive: true, x: 14, y: 0, z: 4, yaw: 0 };
  const bystander = { id: 'bystander', alive: true, x: 13, y: 0, z: 4, yaw: 0 };
  const players = new Map([[near.id, near], [bystander.id, bystander], [far.id, far]]);
  const hits = [];
  const step = (dt) => encounter.step(dt, arena, players, (p, damage) => hits.push([p.id, damage]));
  step(2.8);
  assert.equal(encounter.mark.kind, 'lance');
  assert.equal(encounter.mark.x, near.x);
  assert.deepEqual(hits, []);
  step(0.83);
  assert.deepEqual(hits.splice(0), [['near', 48]]);
  step(0.56);
  step(1.4);
  assert.equal(encounter.mark.kind, 'pulse');
  step(1.11);
  assert.deepEqual(hits.splice(0), [['near', 38]]);
  step(0.56);
  step(1.4);
  assert.equal(encounter.mark.kind, 'crystal');
  assert.equal(encounter.mark.x, far.x);
  far.x += 6;
  step(1.54);
  assert.deepEqual(hits, []);
  step(0.02);
  assert.deepEqual(hits, [['bystander', 90]]);
  assert.ok(encounter.tower);
  encounter.update(0);
  assert.equal(encounter.towerRoot.visible, true);
  hits.length = 0;
  step(0.9);
  assert.deepEqual(hits, [['bystander', 22]]);
  encounter.hit(CRYSTAL_BOSS_ID, CRYSTAL_BOSS_HEALTH);
  assert.equal(encounter.hp, 0);
  assert.equal(encounter.mark, null);
  assert.equal(encounter.tower, null);
  assert.equal(encounter.getTarget(CRYSTAL_BOSS_ID), null);
  encounter.dispose();
});

test('fantasma copia um jogador, dispara só o efeito visual e some com um tiro', () => {
  const scene = new THREE.Scene();
  const encounter = new CompanyEncounter(scene, { x: 0, y: 0, z: 0 }, () => 0);
  const arena = { mapData: { size: 50 }, getGroundBelow: ({ x, z }) => ({ x, y: 0, z }), getColliders: () => [] };
  const copied = { id: 'player', name: 'Eco', alive: true, x: 3, y: 0, z: 0, yaw: 0, weaponId: 'ak47' };
  const players = new Map([[copied.id, copied]]);
  const noDamage = () => assert.fail('o disparo do fantasma nunca chama a função de dano');
  encounter.step(0.65, arena, players, noDamage);
  encounter.update(0);
  assert.equal(encounter.copy.name, copied.name);
  assert.equal(encounter.copy.weaponId, copied.weaponId);
  encounter.step(0.7, arena, players, noDamage);
  let shotCount = 0;
  encounter.update(0, ({ to }) => { assert.equal(to.x, copied.x); shotCount++; });
  encounter.update(0, () => shotCount++);
  assert.equal(shotCount, 1);
  assert.ok(encounter.hit(GHOST_ID, 1));
  encounter.update(0);
  assert.equal(encounter.getTarget(GHOST_ID), null);
  assert.equal(encounter.copy.meshGroup.visible, false);
  encounter.dispose();
  assert.equal(scene.children.length, 0);
});

test('os monstros ignoram a proteção de respawn, inclusive no impacto de um ataque já marcado', () => {
  const scene = new THREE.Scene();
  const player = { id: 'player', alive: true, x: 0, y: 0, z: 0.2, yaw: 0, spawnProtectionTimer: 2 };
  const players = new Map([[player.id, player]]);
  const hunter = new ImmortalHunter(scene, { x: 0, y: 0, z: 0 });
  hunter.wakeTime = 0;
  assert.equal(hunter.step(0.1, players, 15, []), null);
  assert.equal(hunter.z, 0);
  const encounter = new CompanyEncounter(scene, { x: 0, y: 0, z: 3 }, () => 0);
  const arena = { mapData: { size: 50 }, getGroundBelow: ({ x, z }) => ({ x, y: 0, z }), getColliders: () => [] };
  encounter.setMonsters(true, false);
  encounter.mark = { x: 0, y: 0, z: 0.2, kind: 'crystal', time: 0.05, impact: false };
  encounter.step(0.1, arena, players, () => assert.fail('cristal feriu um jogador protegido'));
  assert.equal(encounter.ghost, null);
  player.spawnProtectionTimer = 0;
  assert.equal(hunter.step(0.1, players, 15, []), player);
  hunter.dispose();
  encounter.dispose();
});
