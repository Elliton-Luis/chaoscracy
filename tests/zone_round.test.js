import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { createFakeDocument } from './fake_menu_dom.js';
import { MAPS, PLAYABLE_MAP_IDS, PLAYER, WEAPONS } from '../src/config.js';
import { Game } from '../src/game.js';
import { MATCH_OBJECTIVES, normalizeMatchObjective, rankMatchPlayers } from '../src/match_objectives.js';
import { MSG } from '../src/network/protocol.js';
import { StateInterpolator, SyncScheduler } from '../src/network/sync.js';
import { buildCollidersFromMap, getRampHeightAt } from '../src/physics.js';
import { RuleVoteRound } from '../src/rule_vote.js';
import { UI } from '../src/ui.js';
import { Weapon } from '../src/weapon.js';
import { World } from '../src/world.js';

// Import dinâmico: sem o módulo, cada teste falha sozinho e os outros continuam.
const zoneModule = await import('../src/zone_round.js').catch((error) => ({ loadError: error }));
const need = (name) => {
  if (zoneModule.loadError) throw zoneModule.loadError;
  return zoneModule[name];
};
const newRound = (spots, random) => new (need('ZoneRound'))(spots, random);
const findSpots = (map) => need('findZoneSpots')(map);

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const spot = (x, z = 0) => ({ x, y: 0, z });

// ---- Dublês ----

function stub(values = {}) {
  return new Proxy(values, { get: (target, key) => (key in target ? target[key] : () => {}) });
}

function fakeElement() {
  const children = new Map();
  const own = {
    textContent: '', innerHTML: '', className: '', value: '', style: stub(), dataset: {},
    classList: stub({ contains: () => false }),
    querySelector: () => fakeElement(), querySelectorAll: () => [],
    getContext: () => stub({
      createRadialGradient: () => stub(), createLinearGradient: () => stub(), measureText: () => ({ width: 0 }),
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    }),
  };
  return new Proxy(own, {
    get(target, key) {
      if (key in target) return target[key];
      if (!children.has(key)) children.set(key, () => {});
      return children.get(key);
    },
  });
}

function fakeUi() {
  const elements = {};
  const el = new Proxy(elements, { get: (target, key) => (target[key] ??= fakeElement()) });
  const real = Object.assign(Object.create(UI.prototype), { el });
  const ui = new Proxy({}, {
    get: (_, key) => (...args) => {
      try { return UI.prototype[key]?.apply(real, args); } catch { return undefined; }
    },
  });
  return { ui, el, elements };
}

function installBrowser(t) {
  const previous = { document: globalThis.document, window: globalThis.window };
  globalThis.document = {
    pointerLockElement: null, exitPointerLock() {}, createElement: fakeElement,
    createTextNode: fakeElement, createDocumentFragment: fakeElement,
    getElementById: fakeElement, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
  };
  globalThis.window = { addEventListener() {}, innerWidth: 800, innerHeight: 600 };
  t.after(() => Object.assign(globalThis, previous));
}

// Mapa aberto de 60 m com um nascimento em cada canto: os cantos ficam sempre fora da zona.
const CORNERS = [[-27, -27], [27, -27], [-27, 27], [27, 27]];
function openMap(id, reads = { spawns: 0 }) {
  const spawns = CORNERS.map(([x, z]) => ({ x, y: 0, z, yaw: 0 }));
  return {
    id, name: id, size: 60, wallHeight: 7, wallThickness: 1, obstacles: [], ramps: [], trees: [], groundHoles: [],
    get spawns() { reads.spawns += 1; return spawns; },
  };
}

const NAMES = { a: 'Ana', b: 'Bia', c: 'Caio' };

function createGame(t, { objective = 'zone', isHost = true, localId = 'a', ids = ['a', 'b'], reads } = {}) {
  installBrowser(t);
  const sent = [];
  const direct = [];
  const { ui, el, elements } = fakeUi();
  const idle = () => ({ moveX: 0, moveZ: 0, jump: false, sprint: false, crouch: false, fire: false });
  const game = Object.assign(Object.create(Game.prototype), {
    isHost, inMatch: true, _matchObjective: objective, _roomMode: 'democracy', _matchEnded: false,
    _isTestMode: false, _matchDurationMin: 5, _matchRemainingSec: 300, _gameTimeMs: 100_000,
    _ruleRound: new RuleVoteRound(), _ruleVoteOpen: false, _ruleVoteState: null, _ruleRequestCooldowns: new Map(),
    _chaosEffects: {}, _chaosPhysics: PLAYER, _bannedWeapons: new Set(), _swapCooldowns: new Map(),
    _hostLastShotTime: new Map(), _hostAmmo: new Map(), _firePatches: new Map(), _smokeClouds: new Map(),
    _pendingExplosions: [], _mapVotes: new Map(), _lobbyPlayers: new Map(), _lobbyPhase: null, _weaponRequestSeq: 0,
    _grenadeSeq: 0, _rocketSeq: 0, _strikeSeq: 0, _lastUtilityThrowAt: new Map(), _skillCooldowns: new Map(),
    _grenadeCooldowns: { frag: 0, smoke: 0, flash: 0, molotov: 0, recursion: 0 },
    _camBounceVel: 0, _camBounceY: 0, _camRunPhase: 0, _camStrafeRoll: 0, _secretPortalCooldown: 0, _pingTimer: 0,
    equippedUtilities: ['frag', 'smoke'], activeLoadoutSlot: 'primary',
    loadout: { primary: 'ak47', secondary: 'pistol9mm', melee: 'katana' },
    players: new Map(), mapData: openMap('before'), weapon: new Weapon(WEAPONS.ak47),
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), ui,
    audio: stub(), input: stub({ isLocked: false, getMoveInput: idle }),
    interpolator: new StateInterpolator(), syncScheduler: new SyncScheduler(),
    net: stub({
      connections: new Map(), localId, hasConnectedPeers: () => false,
      broadcastEvent: (msg) => sent.push(structuredClone(msg)),
      sendEvent: (peerId, msg) => direct.push({ peerId, msg: structuredClone(msg) }),
    }),
    world: stub({
      hunter: null, company: null, hurricane: null, playerShadows: stub(), rockets: new Map(), grenades: new Map(),
      getRandomSpawnPoint: () => ({ x: -27, y: 0, z: -27, yaw: 0 }),
      getColliders: () => [], getRamps: () => [], getGroundBelow: () => 0,
    }),
    _loadMap(mapId) { this.mapData = openMap(mapId, reads); },
    _positionMenuCamera() {}, _syncCamera() {}, _spawnLocalDeathRagdoll() {},
  });
  for (const id of ids) game._addRemotePlayer({ id, name: NAMES[id], loadout: { melee: 'katana' } });
  const local = game.players.get(localId);
  local.isLocal = true;
  local.loadout = game.loadout;
  game.localPlayer = local;
  game._applyMapChange('arena');
  ids.forEach((id, i) => place(game, id, { x: CORNERS[i][0], z: CORNERS[i][1] }));
  sent.length = 0;
  return { game, sent, direct, el, elements };
}

function place(game, id, { x, z }, y = 0) {
  Object.assign(game.players.get(id), { x, y, z, vx: 0, vy: 0, vz: 0 });
}

// Um passo da simulação real do jogo que termina exatamente `ms` depois do instante atual.
function advance(game, ms = 15.625) {
  game._gameTimeMs += ms - 15.625;
  game._fixedUpdate(1 / 64);
}

// Primeiro passo e aparição da zona; devolve o estado publicado.
function showZone(game) {
  advance(game);
  advance(game, 5000);
  advance(game);
  assert.ok(game.objectiveState.zone, 'a zona apareceu');
  return game.objectiveState.zone;
}

const published = (sent) => sent.filter((m) => m.type === MSG.OBJECTIVE_STATE);
const scoreOf = (game, id) => game.objectiveRound.score(id);

// ---- Lugares (mapas reais de partida) ----

const spotCache = new Map();
function spotsOf(id) {
  if (!spotCache.has(id)) {
    // menor de três medidas, cada uma com uma cópia do mapa: tempo de CPU, porque o relógio conta os outros processos
    const runs = [1, 2, 3].map(() => {
      const start = process.cpuUsage();
      const spots = findSpots({ ...MAPS[id] });
      const { user, system } = process.cpuUsage(start);
      return { spots, ms: (user + system) / 1000 };
    });
    const { spots } = runs[0];
    const ms = Math.min(...runs.map((run) => run.ms));
    spotCache.set(id, { spots, ms });
  }
  return spotCache.get(id);
}

const gapToRect = (p, minX, maxX, minZ, maxZ) =>
  Math.hypot(Math.max(minX - p.x, 0, p.x - maxX), Math.max(minZ - p.z, 0, p.z - maxZ));

// Problema do círculo de 3,5 m, ou null. Blocos inteiros abaixo do chão (galerias) não contam.
function circleProblem(map, p) {
  if (p.y !== 0) return 'fora do chão';
  if (Math.abs(p.x) + 3.5 > map.size / 2 || Math.abs(p.z) + 3.5 > map.size / 2) return 'sai do mapa';
  const hits = (r) => gapToRect(p, r.minX, r.maxX, r.minZ, r.maxZ) < 3.5 - 1e-6;
  const block = map.obstacles.find((o) => !o.noCollision && o.y + o.h / 2 > 0.1 &&
    hits({ minX: o.x - o.w / 2, maxX: o.x + o.w / 2, minZ: o.z - o.d / 2, maxZ: o.z + o.d / 2 }));
  if (block) return `obstáculo ${JSON.stringify(block)}`;
  if ((map.ramps ?? []).some(hits)) return 'rampa';
  if ((map.groundHoles ?? []).some(hits)) return 'buraco';
  const tree = (map.trees ?? []).find((o) => {
    const r = 0.42 * (o.scale ?? 1);
    return hits({ minX: o.x - r, maxX: o.x + r, minZ: o.z - r, maxZ: o.z + r });
  });
  return tree ? 'árvore' : null;
}

const CELL = 0.4;
const STEP_UP = 0.42;

// Busca a pé própria do teste: grade de 0,4 m, raio e altura do jogador, degraus, rampas, quedas e buracos.
function walkGrid(map) {
  const half = map.size / 2;
  const side = Math.floor(map.size / CELL) + 1;
  const center = (i) => -half + i * CELL;
  const index = (v) => Math.round((v + half) / CELL);
  const boxes = Array.from({ length: side * side }, () => []);
  const ramps = Array.from({ length: side * side }, () => []);
  const fill = (buckets, shape) => {
    const r = PLAYER.RADIUS;
    for (let i = Math.max(0, index(shape.minX - r) - 1); i <= Math.min(side - 1, index(shape.maxX + r) + 1); i++) {
      for (let j = Math.max(0, index(shape.minZ - r) - 1); j <= Math.min(side - 1, index(shape.maxZ + r) + 1); j++) {
        const x = center(i);
        const z = center(j);
        const cx = Math.max(shape.minX, Math.min(shape.maxX, x));
        const cz = Math.max(shape.minZ, Math.min(shape.maxZ, z));
        if (Math.hypot(x - cx, z - cz) < r) buckets[i * side + j].push({ shape, cx, cz });
      }
    }
  };
  for (const box of buildCollidersFromMap(map)) fill(boxes, box);
  for (const ramp of map.ramps ?? []) fill(ramps, ramp);
  const holes = map.groundHoles ?? [];
  // Célula lisa: só o chão, sem bloco, rampa ou buraco. É a maioria e não precisa de cálculo.
  const plain = Uint8Array.from(boxes, (list, cell) => {
    const x = center(Math.floor(cell / side));
    const z = center(cell % side);
    const open = !holes.some((h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ);
    return open && list.length === 0 && ramps[cell].length === 0 ? 1 : 0;
  });

  const standAt = (cell, fromY) => {
    if (plain[cell] && fromY >= -STEP_UP) return 0;
    const x = center(Math.floor(cell / side));
    const z = center(cell % side);
    let y = -Infinity;
    const offer = (top) => { if (top <= fromY + STEP_UP && top > y) y = top; };
    if (!holes.some((h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ)) offer(0);
    for (const { shape } of boxes[cell]) offer(shape.maxY);
    for (const { shape, cx, cz } of ramps[cell]) offer(getRampHeightAt(shape, cx, cz));
    if (y === -Infinity) return null;
    const top = y + PLAYER.HEIGHT - 0.01;
    for (const { shape } of boxes[cell]) if (shape.maxY > y + 0.05 && shape.minY < top) return null;
    for (const { shape, cx, cz } of ramps[cell]) {
      if (getRampHeightAt(shape, cx, cz) > y + STEP_UP && shape.yLow < top) return null;
    }
    return y;
  };

  // Com `goal`, expande primeiro as células mais próximas dele e para ao chegar ao chão desse ponto.
  return (start, goal) => {
    const ground = new Uint8Array(side * side);
    const elevated = new Set();
    const goalCell = goal ? index(goal.x) * side + index(goal.z) : -1;
    const stacks = Array.from({ length: goal ? side * 2 : 1 }, () => []);
    let nearest = 0;
    const visit = (cell, y) => {
      if (Math.abs(y) < 0.05) {
        if (ground[cell]) return;
        ground[cell] = 1;
      } else {
        const key = cell * 2048 + Math.round(y * 5) + 512;
        if (elevated.has(key)) return;
        elevated.add(key);
      }
      const far = goal ? Math.abs(Math.floor(cell / side) - index(goal.x)) + Math.abs(cell % side - index(goal.z)) : 0;
      stacks[far].push(cell, y);
      nearest = Math.min(nearest, far);
    };
    visit(index(start.x) * side + index(start.z), start.y);
    while (ground[goalCell] !== 1) {
      while (nearest < stacks.length && stacks[nearest].length === 0) nearest++;
      if (nearest === stacks.length) break;
      const y = stacks[nearest].pop();
      const cell = stacks[nearest].pop();
      const column = cell % side;
      const next = [cell >= side ? cell - side : -1, cell + side < side * side ? cell + side : -1,
        column > 0 ? cell - 1 : -1, column < side - 1 ? cell + 1 : -1];
      for (const neighbor of next) {
        if (neighbor < 0) continue;
        const reached = standAt(neighbor, y);
        if (reached !== null) visit(neighbor, reached);
      }
    }
    return (p) => ground[index(p.x) * side + index(p.z)] === 1;
  };
}

test('comp. 3: cada mapa de partida tem 8 lugares ou mais e a busca leva menos de 200 ms', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { spots, ms } = spotsOf(id);
      assert.ok(spots.length >= 8, `${spots.length} lugares`);
      assert.ok(ms < 200, `${ms.toFixed(0)} ms`);
    });
  }
});

test('comp. 1 e Nunca: o círculo de 3,5 m fica no chão, no mapa e livre em todos os mapas', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const bad = spotsOf(id).spots.map((p) => [p, circleProblem(MAPS[id], p)]).filter(([, problem]) => problem);
      assert.deepEqual(bad.slice(0, 3), [], `${bad.length} lugares ruins`);
    });
  }
});

test('comp. 2: todo lugar fica a 8 m ou mais de cada nascimento', () => {
  for (const id of PLAYABLE_MAP_IDS) {
    const near = spotsOf(id).spots.filter((p) => MAPS[id].spawns.some((s) => flat(p, s) < 8 - 1e-6));
    assert.deepEqual(near.slice(0, 3), [], id);
  }
});

test('comp. 2 e Nunca: a pé, todos os nascimentos chegam a todos os lugares', async (t) => {
  for (const id of PLAYABLE_MAP_IDS) {
    await t.test(id, () => {
      const { spots } = spotsOf(id);
      const walkFrom = walkGrid(MAPS[id]);
      const [first, ...others] = MAPS[id].spawns;
      const reaches = walkFrom(first);
      const lost = spots.filter((p) => !reaches(p));
      assert.deepEqual(lost.slice(0, 3), [], `nascimento 0: ${lost.length} lugares sem caminho`);
      // Quem chega a pé ao primeiro nascimento chega também a todos os lugares que ele alcança.
      others.forEach((spawn, i) => assert.ok(walkFrom(spawn, first)(first), `nascimento ${i + 1} isolado`));
    });
  }
});

test('comp. 1 e Nunca: num mapa com buraco, nenhum círculo passa sobre ele', () => {
  const map = { ...openMap('hole'), groundHoles: [{ minX: -6, maxX: 6, minZ: -6, maxZ: 6 }] };
  const spots = findSpots(map);
  assert.ok(spots.length >= 8);
  assert.deepEqual(spots.filter((p) => circleProblem(map, p)).slice(0, 3), []);
});

test('comp. 2 e Nunca: a zona não aparece em sala fechada', () => {
  const wall = (x, z, w, d) => ({ x, y: 1.5, z, w, h: 3, d });
  const map = { ...openMap('room'), obstacles: [wall(0, -8, 17, 1), wall(0, 8, 17, 1), wall(-8, 0, 1, 17), wall(8, 0, 1, 17)] };
  const spots = findSpots(map);
  assert.ok(spots.length >= 8);
  assert.deepEqual(spots.filter((p) => Math.abs(p.x) < 8 && Math.abs(p.z) < 8).slice(0, 3), []);
});

// ---- Rodada ----

const SPOTS = [spot(0), spot(40)];
const person = (id, at = spot(200), extra = {}) => ({ id, x: at.x, y: at.y, z: at.z, alive: true, isDummy: false, ...extra });

// Rodada com a zona já na tela no instante `shown`, com todos longe.
function running(ids = ['a', 'b'], spots = SPOTS, random = () => 0) {
  const round = newRound(spots, random);
  const players = new Map(ids.map((id) => [id, person(id)]));
  for (const id of ids) round.addPlayer(id);
  round.step(players, 1000);
  round.step(players, 6000);
  round.step(players, 6000);
  const shown = 6000;
  const zone = round.snapshot(shown).zone;
  const enter = (id, offset = {}) => Object.assign(players.get(id),
    { x: zone.x + (offset.x ?? 0), y: offset.y ?? 0, z: zone.z + (offset.z ?? 0), alive: true });
  const leave = (id) => Object.assign(players.get(id), { x: 200, z: 200 });
  const at = (ms) => round.step(players, shown + ms);
  const state = (ms = 0) => round.snapshot(shown + ms);
  return { round, players, zone, enter, leave, at, state };
}

test('interface: constantes, estado inicial e recordKill', () => {
  assert.deepEqual(['ZONE_RADIUS', 'ZONE_MOVE_MS', 'ZONE_WARNING_MS', 'ZONE_FIRST_MS'].map(need),
    [3.5, 45_000, 10_000, 5000]);
  const round = newRound(SPOTS);
  assert.deepEqual(round.snapshot(123), {
    objective: 'zone', scores: [], leaderId: null, winnerId: null,
    zone: null, next: null, holderId: null, holderTeam: null, contested: false, movesInMs: 5000,
  });
  round.addPlayer('b');
  round.addPlayer('a');
  assert.equal(round.recordKill({ attackerId: 'a', victimId: 'b', weaponId: 'ak47' }), false);
  assert.deepEqual(round.snapshot(0).scores, [['b', 0], ['a', 0]]);
  assert.equal(round.score('x'), 0);
});

test('comp. 4: a zona aparece 5 s depois do primeiro step, e antes ninguém pontua', () => {
  const round = newRound([spot(0)]);
  round.addPlayer('a');
  const players = new Map([['a', person('a', spot(0))]]);
  assert.equal(round.step(players, 1000), false);
  assert.equal(round.step(players, 5999), false);
  assert.equal(round.snapshot(5999).zone, null);
  assert.equal(round.snapshot(3000).movesInMs, 3000);
  assert.equal(round.score('a'), 0);
  assert.equal(round.step(players, 6000), true);
  assert.deepEqual(round.snapshot(6000).zone, spot(0));
  assert.equal(round.snapshot(6000).movesInMs, 45_000);
});

test('comp. 5 e 6: aviso nos últimos 10 s, mudança aos 45 s exatamente para o lugar avisado', () => {
  const { at, state, zone } = running();
  at(34_999);
  assert.equal(state(34_999).next, null);
  assert.equal(at(35_000), true);
  const next = state(35_000).next;
  assert.ok(flat(next, zone) >= 20);
  assert.equal(at(44_999), false);
  assert.deepEqual([state(44_999).zone, state(44_999).next, state(44_999).movesInMs], [zone, next, 1]);
  assert.equal(at(45_000), true);
  assert.deepEqual([state(45_000).zone, state(45_000).next, state(45_000).movesInMs], [next, null, 45_000]);
});

test('comp. 5 e 6: em 4 mudanças, o lugar novo fica a 20 m ou mais e é sempre o do aviso', async (t) => {
  const spots = [spot(0), spot(10), spot(19.9), spot(25), spot(50)];
  for (const value of [0, 0.3, 0.6, 0.999]) {
    await t.test(`random ${value}`, () => {
      const { at, state } = running(['a'], spots, () => value);
      for (const move of [1, 2, 3, 4]) {
        const current = state().zone;
        at(move * 45_000 - 10_000);
        const next = state().next;
        at(move * 45_000);
        assert.deepEqual(state().zone, next);
        assert.ok(flat(current, next) >= 20, `${current.x} -> ${next.x}`);
      }
    });
  }
});

test('comp. 6: a zona muda para o lugar avisado, mesmo com o sorteio diferente a cada chamada', () => {
  let calls = 0;
  const sequence = () => [0, 0.99, 0.4, 0.7][calls++ % 4];
  const { at, state } = running(['a'], [spot(0), spot(30), spot(60), spot(90), spot(120)], sequence);
  for (const move of [1, 2, 3, 4]) {
    at(move * 45_000 - 10_000);
    const next = state().next;
    at(move * 45_000);
    assert.deepEqual(state().zone, next, `mudança ${move}`);
  }
});

test('comp. 5: sem lugar a 20 m, vale o mais distante', async (t) => {
  const spots = [spot(0), spot(5), spot(12)];
  const farthestFrom = { 0: 12, 5: 12, 12: 0 };
  for (const value of [0, 0.5, 0.999]) {
    await t.test(`random ${value}`, () => {
      const { at, state, zone } = running(['a'], spots, () => value);
      at(45_000);
      assert.equal(state().zone.x, farthestFrom[zone.x]);
    });
  }
});

test('comp. 7: está na zona quem está vivo, não é boneco, até 3,5 m e com y entre -0,5 e 3', async (t) => {
  const cases = [
    ['no centro', {}, {}, true], ['a 3,5 m', { x: 3.5 }, {}, true], ['a 3,51 m', { x: 3.51 }, {}, false],
    ['diagonal dentro', { x: 2.4, z: 2.4 }, {}, true], ['diagonal fora', { x: 2.6, z: 2.6 }, {}, false],
    ['y -0,5', { y: -0.5 }, {}, true], ['y -0,51', { y: -0.51 }, {}, false],
    ['y 3', { y: 3 }, {}, true], ['y 3,01', { y: 3.01 }, {}, false],
    ['morto', {}, { alive: false }, false], ['boneco', {}, { isDummy: true }, false],
  ];
  for (const [label, offset, extra, inside] of cases) {
    await t.test(label, () => {
      const { players, enter, at, state } = running();
      enter('a', offset);
      Object.assign(players.get('a'), extra);
      at(100);
      assert.equal(state().holderId, inside ? 'a' : null);
    });
  }
});

test('comp. 8 e 10: 1 ponto a cada segundo completo, e true só quando algo muda', () => {
  const { round, enter, leave, at, state } = running();
  assert.equal(at(3000), false);
  enter('a');
  assert.equal(at(3500), true);
  assert.equal(state().holderId, 'a');
  assert.equal(at(4499), false);
  assert.equal(round.score('a'), 0);
  assert.equal(at(4500), true);
  assert.equal(round.score('a'), 1);
  assert.equal(at(5499), false);
  assert.equal(at(5500), true);
  assert.equal(round.score('a'), 2);
  leave('a');
  assert.equal(at(5600), true);
  assert.equal(state().holderId, null);
  assert.equal(at(5700), false);
});

test('comp. 8: sair, morrer e ser disputado zeram a fração de segundo', async (t) => {
  const breaks = [
    ['sair', (r) => r.leave('a'), (r) => r.enter('a')],
    ['morrer', (r) => { r.players.get('a').alive = false; }, (r) => r.enter('a')],
    ['disputa', (r) => r.enter('b'), (r) => r.leave('b')],
  ];
  for (const [label, interrupt, resume] of breaks) {
    await t.test(label, () => {
      const r = running();
      r.enter('a');
      r.at(0);
      r.at(900);
      interrupt(r);
      r.at(950);
      resume(r);
      r.at(1000);
      r.at(1999);
      assert.equal(r.round.score('a'), 0);
      r.at(2000);
      assert.equal(r.round.score('a'), 1);
    });
  }
});

test('comp. 8: a mudança da zona zera a fração de segundo', () => {
  const { round, players, enter, at, state } = running();
  enter('a');
  at(44_500);
  at(45_000);
  const zone = state().zone;
  Object.assign(players.get('a'), { x: zone.x, z: zone.z });
  at(45_000);
  at(45_999);
  assert.equal(round.score('a'), 0);
  at(46_000);
  assert.equal(round.score('a'), 1);
});

test('comp. 8: a mudança zera a fração mesmo para quem fica dentro da zona nova', () => {
  const { round, players, at, state } = running(['a'], [spot(0), spot(2)]);
  Object.assign(players.get('a'), { x: 1, z: 0 });
  at(44_500);
  at(45_000);
  assert.equal(state().holderId, 'a');
  at(45_999);
  assert.equal(round.score('a'), 0);
  at(46_000);
  assert.equal(round.score('a'), 1);
});

test('corrida: o segundo se completa no passo em que a zona muda; o ponto conta e depois ela muda', () => {
  const { round, zone, enter, at, state } = running();
  enter('a');
  at(44_000);
  assert.equal(at(45_000), true);
  assert.equal(round.score('a'), 1);
  assert.notDeepEqual(state().zone, zone);
});

test('comp. 9 e 10: com dois ou mais há disputa, sem dono e sem ponto', () => {
  const { round, enter, leave, at, state } = running(['a', 'b', 'c']);
  enter('a');
  enter('b');
  assert.equal(at(0), true);
  assert.deepEqual([state().contested, state().holderId], [true, null]);
  assert.equal(at(5000), false);
  enter('c');
  assert.equal(at(8000), false);
  assert.deepEqual(state().scores, [['a', 0], ['b', 0], ['c', 0]]);
  leave('a');
  leave('c');
  assert.equal(at(9000), true);
  assert.deepEqual([state().contested, state().holderId], [false, 'b']);
  at(9999);
  assert.equal(round.score('b'), 0);
  at(10_000);
  assert.equal(round.score('b'), 1);
});

test('comp. 10: um salto de vários segundos dá todos os pontos devidos', () => {
  const { round, enter, at } = running();
  enter('a');
  at(0);
  assert.equal(at(5500), true);
  assert.equal(round.score('a'), 5);
  at(6000);
  assert.equal(round.score('a'), 6);
});

test('comp. 10 e corrida: um salto que passa da mudança dá os pontos até ela', () => {
  const { round, zone, enter, at, state } = running();
  enter('a');
  at(41_500);
  at(55_000);
  assert.equal(round.score('a'), 3);
  assert.notDeepEqual(state().zone, zone);
});

test('corrida: quem domina morre no mesmo passo em que outro entra; o outro começa um segundo novo', () => {
  const { round, players, enter, at, state } = running();
  enter('a');
  at(0);
  at(900);
  players.get('a').alive = false;
  enter('b');
  at(950);
  assert.equal(state().holderId, 'b');
  at(1949);
  assert.deepEqual([round.score('a'), round.score('b')], [0, 0]);
  at(1950);
  assert.equal(round.score('b'), 1);
});

test('corrida: quem domina sai da sala; a zona fica livre e os pontos saem', () => {
  const { round, players, enter, at, state } = running();
  enter('a');
  at(0);
  at(2000);
  players.delete('a');
  round.removePlayer('a');
  assert.equal(state().holderId, null);
  assert.deepEqual(state().scores, [['b', 0]]);
  at(5000);
  assert.equal(state().holderId, null);
  assert.equal(round.score('a'), 0);
});

test('interface: addPlayer repetido não zera o placar', () => {
  const { round, enter, at } = running();
  enter('a');
  at(0);
  at(2000);
  round.addPlayer('a');
  assert.equal(round.score('a'), 2);
});

// ---- Jogo: host ----

test('comp. 10: o host publica só quando algo muda', (t) => {
  const { game, sent } = createGame(t);
  for (let i = 0; i < 20; i++) advance(game, 100);
  assert.equal(published(sent).length, 0);
  advance(game, 5000);
  assert.equal(published(sent).length, 1);
  const [message] = published(sent);
  assert.equal(message.mapId, 'arena');
  assert.ok(message.state.zone);
  for (let i = 0; i < 20; i++) advance(game, 100);
  assert.equal(published(sent).length, 1);
  place(game, 'b', message.state.zone);
  advance(game);
  assert.equal(published(sent).at(-1).state.holderId, 'b');
  advance(game, 1000);
  assert.equal(new Map(published(sent).at(-1).state.scores).get('b'), 1);
  assert.equal(published(sent).length, 3);
});

test('comp. 3: a busca de lugares roda só no host, uma vez por partida', (t) => {
  const clientReads = { spawns: 0 };
  const client = createGame(t, { isHost: false, localId: 'b', reads: clientReads });
  for (let i = 0; i < 10; i++) advance(client.game, 1000);
  assert.equal(clientReads.spawns, 0);
  const hostReads = { spawns: 0 };
  const { game } = createGame(t, { reads: hostReads });
  showZone(game);
  const afterStart = hostReads.spawns;
  assert.ok(afterStart > 0);
  for (let i = 0; i < 20; i++) advance(game, 10_000);
  assert.equal(hostReads.spawns, afterStart);
});

test('Decisões: eliminação não dá ponto na zona', (t) => {
  const { game } = createGame(t);
  showZone(game);
  game.players.get('b').spawnProtectionTimer = 0;
  game._hostProcessHit('a', 'b', 500, false, false, 'ak47');
  assert.equal(game.players.get('b').alive, false);
  assert.equal(scoreOf(game, 'a'), 0);
});

test('corrida: a votação de regras para o tempo do jogo e a contagem segue depois', (t) => {
  const { game } = createGame(t);
  place(game, 'b', showZone(game));
  advance(game);
  advance(game, 600);
  game._ruleVoteOpen = true;
  for (let i = 0; i < 200; i++) game._fixedUpdate(1 / 64);
  assert.equal(scoreOf(game, 'b'), 0);
  game._ruleVoteOpen = false;
  advance(game, 400);
  assert.equal(scoreOf(game, 'b'), 1);
});

test('comp. 10 e corrida: a saída de quem domina é publicada com a zona livre e sem os pontos', (t) => {
  const { game, sent } = createGame(t, { ids: ['a', 'b', 'c'] });
  place(game, 'b', showZone(game));
  advance(game);
  advance(game, 2000);
  sent.length = 0;
  game._onPeerDisconnected('b');
  const { state } = published(sent).at(-1);
  assert.equal(state.holderId, null);
  assert.deepEqual(state.scores.map(([id]) => id), ['a', 'c']);
});

test('corrida e cuidado: quem entra recebe zona, aviso, placar e movesInMs atual no WELCOME', (t) => {
  const { game, sent, direct } = createGame(t);
  const zone = showZone(game);
  place(game, 'b', zone);
  advance(game);
  advance(game, 2000);
  place(game, 'b', spot(27, -27));
  advance(game);
  advance(game, 35_000);
  sent.length = 0;
  game._gameTimeMs += 3000; // sem passo e sem mudança desde a última publicação
  game._onEventMessage('c', { type: MSG.HELLO, name: 'Caio' });
  const { objectiveState } = direct.find((d) => d.msg.type === MSG.WELCOME).msg;
  assert.deepEqual(objectiveState.zone, zone);
  assert.ok(objectiveState.next);
  assert.equal(new Map(objectiveState.scores).get('b'), 2);
  assert.equal(new Map(objectiveState.scores).get('c'), 0);
  // 45 s menos 2 s dominando, 35 s e 3 s parados, menos os passos curtos.
  assert.ok(Math.abs(objectiveState.movesInMs - 5000) < 100, String(objectiveState.movesInMs));
  assert.equal(new Map(published(sent).at(-1).state.scores).get('c'), 0);
});

test('Nunca: o host ignora o placar e a zona enviados por um cliente', (t) => {
  const { game, sent } = createGame(t);
  showZone(game);
  const before = structuredClone(game.objectiveState);
  sent.length = 0;
  game._onEventMessage('b', { type: MSG.OBJECTIVE_STATE, mapId: 'arena',
    state: { ...before, scores: [['b', 99]], zone: spot(1, 1), holderId: 'b' } });
  assert.deepEqual(game.objectiveState, before);
  assert.equal(scoreOf(game, 'b'), 0);
  assert.equal(sent.length, 0);
});

test('Nunca: nos outros modos não há zona nem publicação por tempo', async (t) => {
  for (const objective of ['deathmatch', 'gungame', 'leader_hunt']) {
    await t.test(objective, (sub) => {
      const { game, sent } = createGame(sub, { objective });
      for (let i = 0; i < 10; i++) advance(game, 6000);
      assert.equal(game.objectiveState?.zone, undefined);
      assert.equal(published(sent).length, 0);
    });
  }
});

// ---- Jogo: cliente e telas ----

const zoneState = (extra = {}) => ({
  objective: 'zone', scores: [['a', 3], ['b', 7]], leaderId: null, winnerId: null,
  zone: spot(32, 0), next: null, holderId: null, contested: false, movesInMs: 40_000, ...extra,
});

const receive = (game, state) => game._onEventMessage('a', { type: MSG.OBJECTIVE_STATE, mapId: 'arena', state });

function clientGame(t, gameTimeMs = 100_000) {
  const context = createGame(t, { isHost: false, localId: 'b' });
  context.game._gameTimeMs = gameTimeMs;
  place(context.game, 'b', spot(0));
  return context;
}

// Laço de quadros real do jogo, com simulação; devolve uma função que avança `seconds`.
function frameRunner(t, game) {
  let tick;
  let now = 1000;
  globalThis.requestAnimationFrame = (callback) => { tick = callback; };
  t.after(() => { delete globalThis.requestAnimationFrame; });
  Object.assign(game, {
    settings: { autoFps: false, debug: false }, renderer: stub(), _lastTime: now, _accumulator: 0,
    _cameraKick: 0, _screenShake: 0, _flashBlind: 0,
    _updateLook() {}, _updateScopeFov() {}, _updateRemotePlayers() {}, _updateFirstPersonWeaponSprite() {},
  });
  game._startLoop();
  return (seconds = 0.05) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) tick((now += 50));
  };
}

test('comp. 13: os textos do HUD', async (t) => {
  const cases = [
    [{ zone: null, movesInMs: 5000 }, '📍 Zona em 5 s'],
    [{}, '📍 Zona livre · 32 m · muda em 40 s · 7 pts'],
    [{ holderId: 'b' }, '📍 Você domina · muda em 40 s · 7 pts'],
    [{ holderId: 'a' }, '📍 Ana domina · 32 m · muda em 40 s · 7 pts'],
    [{ contested: true }, '📍 Zona disputada · 32 m · muda em 40 s · 7 pts'],
  ];
  for (const [extra, text] of cases) {
    await t.test(text, (sub) => {
      const { game, el } = clientGame(sub);
      receive(game, zoneState(extra));
      assert.equal(el.flagHud.textContent, text);
    });
  }
});

test('comp. 13 e cuidado: o tempo desce com o relógio do cliente e para na votação', async (t) => {
  for (const clock of [0, 100_000, 900_000]) {
    await t.test(`relógio do cliente em ${clock}`, (sub) => {
      const { game, el } = clientGame(sub, clock);
      const run = frameRunner(sub, game);
      const seconds = () => Number(el.flagHud.textContent.match(/muda em (\d+) s/)?.[1]);
      receive(game, zoneState());
      run();
      assert.equal(seconds(), 40, el.flagHud.textContent);
      run(3.45);
      assert.ok([36, 37].includes(seconds()), el.flagHud.textContent);
      const paused = seconds();
      game._ruleVoteOpen = true;
      run(10);
      assert.equal(seconds(), paused);
      game._ruleVoteOpen = false;
      run(3);
      assert.ok([33, 34].includes(seconds()), el.flagHud.textContent);
    });
  }
});

test('Nunca: o tempo que passa no cliente não muda o placar nem o lugar', (t) => {
  const { game, sent } = clientGame(t);
  const run = frameRunner(t, game);
  receive(game, zoneState({ zone: spot(0), holderId: 'b' }));
  run(1);
  game._gameTimeMs += 120_000; // passa de duas mudanças de zona
  run(1);
  assert.deepEqual(game.objectiveState.scores, [['a', 3], ['b', 7]]);
  assert.deepEqual(game.objectiveState.zone, spot(0));
  assert.equal(published(sent).length, 0);
});

test('corrida: o WELCOME no meio da partida mostra a zona e o placar no cliente', (t) => {
  const { game, el } = createGame(t, { isHost: false, localId: 'b' });
  game._clearPlayers();
  Object.assign(game, { inMatch: false, _lobbyPhase: 'waiting', objectiveState: null,
    _localPendingInfo: { localId: 'b', playerName: 'Bia', skinId: 'casual', appearance: null, weaponId: 'ak47' } });
  const state = zoneState({ zone: spot(32, 0), next: spot(-10), movesInMs: 8000 });
  game._onEventMessage('a', { type: MSG.WELCOME, objective: 'zone', mapId: 'arena', yourSpawnIndex: 1,
    yourSpawn: { x: 0, y: 0, z: 0, yaw: 0 }, objectiveState: state,
    players: ['a', 'b'].map((id, spawnIndex) => ({ id, name: NAMES[id], spawnIndex, x: 0, y: 0, z: 0, yaw: 0, pitch: 0 })) });
  assert.deepEqual(game.objectiveState, state);
  assert.equal(el.flagHud.textContent, '📍 Zona livre · 32 m · muda em 8 s · 7 pts');
});

test('comp. 14: nome, coluna, salas, ordem e opção no menu', () => {
  assert.deepEqual([MATCH_OBJECTIVES.zone?.label, MATCH_OBJECTIVES.zone?.scoreLabel], ['Zona Móvel', 'Pontos']);
  for (const room of ['democracy', 'chaos', 'normal']) assert.equal(normalizeMatchObjective(room, 'zone'), 'zone', room);
  const entry = (id, objectiveScore, kills) => ({ id, objectiveScore, kills, damageDealt: 0, deaths: 0 });
  assert.deepEqual(rankMatchPlayers([entry('a', 1, 9), entry('b', 2, 0)], 'zone').map((p) => p.id), ['b', 'a']);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const radio = createFakeDocument(html).querySelector('#match-objective-options input[value="zone"]');
  assert.equal(radio?.closest('label').querySelector('strong').textContent, 'Zona Móvel');
});

test('comp. 14: o lobby, o código da sala e a coluna do placar mostram o modo', (t) => {
  const { elements } = createGame(t);
  assert.ok(Object.values(elements).some((e) => e.textContent === 'Pontos'), 'coluna do placar');
  const ui = fakeUi();
  ui.ui.showLobby('D-ABC234', false, 'democracy', 5, 'zone');
  ui.ui.showGame('D-ABC234', WEAPONS.ak47, 'democracy', false, 'zone');
  assert.ok(ui.el.lobbyRoomCode.textContent.includes('Zona Móvel'));
  assert.ok(ui.el.hudRoomCode.textContent.includes('Zona Móvel'));
});

test('comp. 14: o tempo decide o fim e o vencedor mostra pontos e kills', (t) => {
  const { game, sent, el } = createGame(t);
  place(game, 'a', showZone(game));
  advance(game);
  advance(game, 42_000);
  assert.equal(game._matchEnded, false);
  game.players.get('a').kills = 5;
  game.players.get('b').kills = 9;
  game._hostEndMatch();
  const end = sent.find((m) => m.type === MSG.MATCH_END);
  assert.deepEqual([end.winnerId, end.rankings[0].id, end.rankings[0].objectiveScore], [null, 'a', 42]);
  assert.match(el.matchEndWinner.textContent, /Ana \(42 pontos · 5 kills\)/);
});

// ---- Visual ----

function visible(scene) {
  const found = [];
  const visit = (object) => {
    if (!object.visible) return;
    if (object.isMesh || object.isSprite || object.isLine || object.isPoints) found.push(object);
    object.children.forEach(visit);
  };
  visit(scene);
  return found;
}

const ZONE_AT = spot(5, 7);
const NEXT_AT = spot(-15, -12);

function visualGame(t) {
  const context = clientGame(t);
  const { game } = context;
  game.world = new World(new THREE.Scene(), openMap('arena')); // mapa vazio: criar o mundo fica barato
  game.world.playerShadows = stub();
  const scenery = new Set(visible(game.world.scene));
  const run = frameRunner(t, game);
  const show = (extra) => {
    receive(game, zoneState({ zone: ZONE_AT, ...extra }));
    run();
  };
  const added = () => {
    game.world.scene.updateMatrixWorld(true);
    return visible(game.world.scene).filter((object) => !scenery.has(object));
  };
  const addedAt = (point) => added().filter((object) =>
    flat(new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3()), point) < 1);
  return { ...context, run, show, added, addedAt };
}

const sizeOf = (object) => new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());

function colorName(object) {
  const hex = object.material.color.getHex();
  const [r, g, b] = [hex >> 16, (hex >> 8) & 255, hex & 255];
  if (r > 200 && g > 200 && b > 200) return 'branco';
  if (r > 180 && g > 140 && b < 120) return 'amarelo';
  if (g > r + 40 && g > b) return 'verde';
  if (r > g + 80 && r > b + 80) return 'vermelho';
  return `#${hex.toString(16)}`;
}

test('comp. 11: anel de 3,5 m, coluna translúcida e losango através das paredes', (t) => {
  const { show, added, addedAt } = visualGame(t);
  show();
  const parts = addedAt(ZONE_AT);
  assert.equal(parts.length, added().length);
  assert.ok(parts.some((o) => sizeOf(o).y < 0.5 && Math.abs(sizeOf(o).x - 7) < 0.6), 'anel no chão');
  assert.ok(parts.some((o) => sizeOf(o).y > 2 && o.material.transparent && o.material.opacity < 1), 'coluna');
  assert.ok(parts.some((o) => o.material.depthTest === false), 'losango');
});

test('comp. 11: as cores são branco, verde, vermelho e amarelo', (t) => {
  const { show, addedAt } = visualGame(t);
  for (const [extra, color] of [
    [{}, 'branco'], [{ holderId: 'b' }, 'verde'], [{ holderId: 'a' }, 'vermelho'],
    [{ contested: true }, 'amarelo'], [{}, 'branco'],
  ]) {
    show(extra);
    const colors = addedAt(ZONE_AT).map(colorName);
    assert.ok(colors.length > 0);
    assert.deepEqual([...new Set(colors)], [color]);
  }
});

test('comp. 11 e 12: o lugar seguinte é só uma coluna branca mais fraca, com 4 draw calls no máximo', (t) => {
  const { show, added, addedAt } = visualGame(t);
  show({ holderId: 'a', next: NEXT_AT });
  const next = addedAt(NEXT_AT);
  assert.equal(next.length, 1);
  assert.equal(colorName(next[0]), 'branco');
  assert.ok(sizeOf(next[0]).y > 2);
  const column = addedAt(ZONE_AT).find((o) => sizeOf(o).y > 2 && o.material.transparent);
  assert.ok(next[0].material.transparent && next[0].material.opacity < column.material.opacity);
  assert.ok(added().length <= 4, `${added().length} objetos`);
  show();
  assert.equal(addedAt(NEXT_AT).length, 0);
});

test('comp. 12: o visual some sem zona, ao sair e na votação de mapa da revanche', async (t) => {
  const exits = [
    ['sem zona', (game) => receive(game, zoneState({ zone: null }))],
    ['sair', (game) => game._leaveMatch()],
    ['revanche', (game) => game._onEventMessage('a', { type: MSG.LOBBY_TO_VOTE })],
  ];
  for (const [label, exit] of exits) {
    await t.test(label, (sub) => {
      const { game, run, show, added } = visualGame(sub);
      show({ next: NEXT_AT });
      assert.ok(added().length > 0);
      exit(game);
      run();
      assert.equal(added().length, 0);
    });
  }
});

test('comp. 12: nenhum objeto do Three.js nasce nos quadros seguintes', (t) => {
  const { game, run, show } = visualGame(t);
  const resources = () => {
    const found = [];
    game.world.scene.traverse((o) => found.push(o.uuid, o.geometry?.uuid, o.material?.uuid));
    return found;
  };
  show({ next: NEXT_AT });
  const before = resources();
  run(1);
  show({ holderId: 'b' });
  show({ contested: true, next: NEXT_AT, zone: spot(10, 10) });
  run(1);
  assert.deepEqual(resources(), before);
});
