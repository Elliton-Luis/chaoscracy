import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { createFakeDocument, isVisible, mountMenu } from './fake_menu_dom.js';
import { MAPS, MATCH, WEAPONS } from '../src/config.js';
import * as flagMode from '../src/flag_mode.js';
import { Game } from '../src/game.js';
import { GUN_GAME_EXCLUDED_RULES, GUN_GAME_WEAPONS, GunGameRound } from '../src/gun_game.js';
import { LeaderHuntRound } from '../src/leader_hunt.js';
import { MATCH_OBJECTIVES, normalizeMatchObjective, rankMatchPlayers } from '../src/match_objectives.js';
import { MSG } from '../src/network/protocol.js';
import { CHOOSE_RULE, MYSTERY_RULE, RULE_VOTE_DURATION_MS, RuleVoteRound, TEST_RULE_IDS } from '../src/rule_vote.js';
import { StateInterpolator, SyncScheduler } from '../src/network/sync.js';
import { UI } from '../src/ui.js';
import { Weapon } from '../src/weapon.js';
import { World } from '../src/world.js';

const ORDER = ['minigun', 'bazooka', 'railgun', 'sniper', 'ak47', 'm4a1', 'shotgun', 'crossbow',
  'flamethrower', 'smg', 'grenade_launcher', 'deagle', 'uzi', 'pistol9mm', 'knife'];
const EXCLUDED = ['rocket_fiesta', 'knives_only', 'random_weapon_kill', 'ban_weapon'];

// ---- Dublês ----

// Qualquer propriedade não definida vira uma função vazia; atribuições ficam guardadas.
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

// UI real sobre elementos falsos: o teste não precisa saber o nome do método de HUD.
function fakeUi() {
  const elements = {};
  const el = new Proxy(elements, { get: (target, key) => (target[key] ??= fakeElement()) });
  const real = Object.assign(Object.create(UI.prototype), { el });
  const ui = new Proxy({}, {
    get: (_, key) => (...args) => {
      // Métodos que exigem um navegador de verdade são ignorados.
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

const NAMES = { a: 'Ana', b: 'Bia', c: 'Caio' };

function createGame(t, { objective = 'gungame', isHost = true, localId = 'a', ids = ['a', 'b'] } = {}) {
  installBrowser(t);
  const sent = [];
  const direct = [];
  const spawned = { grenades: 0 };
  const { ui, el, elements } = fakeUi();
  const game = Object.assign(Object.create(Game.prototype), {
    isHost, inMatch: true, _matchObjective: objective, _roomMode: 'democracy', _matchEnded: false,
    _isTestMode: false, _matchDurationMin: 5, _matchRemainingSec: 300, _gameTimeMs: 100_000,
    nextMatch: new Proxy({}, { get: () => () => {} }), _ruleRound: new RuleVoteRound(), _ruleVoteOpen: false, _ruleVoteState: null, _ruleRequestCooldowns: new Map(),
    _chaosEffects: {}, _bannedWeapons: new Set(), _swapCooldowns: new Map(), _hostLastShotTime: new Map(),
    _hostAmmo: new Map(), _firePatches: new Map(), _smokeClouds: new Map(), _pendingExplosions: [],
    _mapVotes: new Map(), _lobbyPlayers: new Map(), _lobbyPhase: null, _weaponRequestSeq: 0,
    _grenadeSeq: 0, _rocketSeq: 0, _lastUtilityThrowAt: new Map(), _skillCooldowns: new Map(),
    _grenadeCooldowns: { frag: 0, smoke: 0, flash: 0, molotov: 0, recursion: 0 },
    equippedUtilities: ['frag', 'smoke'], activeLoadoutSlot: 'primary',
    loadout: { primary: 'ak47', secondary: 'pistol9mm', melee: 'katana' },
    players: new Map(), mapData: { id: 'arena', name: 'Arena', size: 40, obstacles: [] },
    weapon: new Weapon(WEAPONS.ak47), scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
    ui,
    audio: stub(), input: stub({ isLocked: false }),
    interpolator: new StateInterpolator(), syncScheduler: new SyncScheduler(),
    net: stub({
      connections: new Map(), localId,
      broadcastEvent: (msg) => sent.push(structuredClone(msg)),
      sendEvent: (peerId, msg) => direct.push({ peerId, msg: structuredClone(msg) }),
    }),
    world: stub({
      hunter: null, company: null, hurricane: null, playerShadows: stub(), rockets: new Map(), grenades: new Map(),
      getRandomSpawnPoint: () => ({ x: 0, y: 0, z: 0, yaw: 0 }),
      getColliders: () => [], getGroundBelow: () => 0,
      spawnGrenade: () => { spawned.grenades += 1; },
    }),
    _loadMap(mapId) { this.mapData = { id: mapId, name: mapId, size: 40, obstacles: [] }; },
    _positionMenuCamera() {}, _syncCamera() {}, _spawnLocalDeathRagdoll() {},
  });
  for (const id of ids) game._addRemotePlayer({ id, name: NAMES[id], loadout: { melee: 'katana' } });
  const local = game.players.get(localId);
  local.isLocal = true;
  local.loadout = game.loadout;
  game.localPlayer = local;
  game._applyMapChange('arena');
  shield(game, 0);
  sent.length = 0;
  return { game, sent, direct, spawned, el, elements };
}

function shield(game, seconds) {
  for (const player of game.players.values()) player.spawnProtectionTimer = seconds;
}

function revive(game, id) {
  const player = game.players.get(id);
  player.setAlive(true);
  player.health = 100;
  player.spawnProtectionTimer = 0;
}

function hit(game, attackerId, victimId, weaponId) {
  revive(game, victimId);
  game._hostProcessHit(attackerId, victimId, 500, false, false, weaponId);
}

function advance(round, id, count, victimId = 'b') {
  for (let i = 0; i < count; i++) {
    round.recordKill({ attackerId: id, victimId, weaponId: round.weaponFor(id) });
  }
}

// Avança direto na rodada e publica, para o host ver a arma nova.
function promote(game, id, count, victimId) {
  advance(game.objectiveRound, id, count, victimId);
  game.objective.publish();
}

function roundWith(Round, ...ids) {
  const round = new Round();
  for (const id of ids) round.addPlayer(id);
  return round;
}

const kill = (round, attackerId, victimId, weaponId = 'ak47') =>
  round.recordKill({ attackerId, victimId, weaponId });

const scoreOf = (game, id) => game.objectiveRound.score(id);

const shot = (game, peerId, weaponId) => game._handleIncomingShot(peerId,
  { type: MSG.SHOT, weaponId, origin: { x: 0, y: 1, z: 0 }, pellets: [] });

// Entrada de rede do golpe de faca.
const stab = (game, attackerId, ...victimIds) => game._handleIncomingMelee(attackerId,
  { type: MSG.MELEE_ATTACK, weaponId: 'knife', hits: victimIds.map((victimId) => ({ victimId, isHead: true })) });

const types = (sent) => sent.map((m) => m.type)
  .filter((type) => [MSG.DEATH, MSG.OBJECTIVE_STATE, MSG.MATCH_END].includes(type));

// ---- Regras comuns ----

test('comp. 1: gungame e leader_hunt valem nas três salas, ctf só fora da sala FPS', () => {
  for (const room of ['democracy', 'chaos', 'normal']) {
    assert.equal(normalizeMatchObjective(room, 'gungame'), 'gungame', room);
    assert.equal(normalizeMatchObjective(room, 'leader_hunt'), 'leader_hunt', room);
    assert.equal(normalizeMatchObjective(room, undefined), 'deathmatch', room);
    assert.equal(normalizeMatchObjective(room, ''), 'deathmatch', room);
    assert.equal(normalizeMatchObjective(room, 'outro'), 'deathmatch', room);
  }
  assert.equal(normalizeMatchObjective('democracy', 'ctf'), 'ctf');
  assert.equal(normalizeMatchObjective('chaos', 'ctf'), 'ctf');
  assert.equal(normalizeMatchObjective('normal', 'ctf'), 'deathmatch');
});

test('interface: flag_mode reexporta as funções e MATCH_OBJECTIVES tem os quatro nomes', () => {
  assert.equal(flagMode.normalizeMatchObjective, normalizeMatchObjective);
  assert.equal(flagMode.rankMatchPlayers, rankMatchPlayers);
  assert.deepEqual(['deathmatch', 'ctf', 'gungame', 'leader_hunt'].map((id) => MATCH_OBJECTIVES[id].label),
    ['Mata-mata', 'CTF — Rei da Torre', 'Gun Game', 'Caça ao Líder']);
  assert.equal(MATCH_OBJECTIVES.gungame.scoreLabel, 'Armas');
  assert.equal(MATCH_OBJECTIVES.leader_hunt.scoreLabel, 'Pontos');
  assert.equal(MSG.OBJECTIVE_STATE, 'objective_state');
});

test('comp. 2: recordKill recusa atacante nulo, suicídio e jogador de fora, nas duas rodadas', () => {
  for (const Round of [GunGameRound, LeaderHuntRound]) {
    const round = roundWith(Round, 'a', 'b');
    const before = round.snapshot();
    for (const [attackerId, victimId] of [[null, 'b'], [undefined, 'b'], ['a', 'a'], ['x', 'b'], ['a', 'x'], ['a', null]]) {
      assert.equal(kill(round, attackerId, victimId, 'minigun'), false, `${Round.name} ${attackerId}->${victimId}`);
    }
    assert.deepEqual(round.snapshot(), before);
  }
});

test('interface: snapshot lista todos na ordem de entrada e addPlayer repetido não zera', () => {
  for (const [Round, objective, weapon] of [[GunGameRound, 'gungame', 'minigun'], [LeaderHuntRound, 'leader_hunt', 'ak47']]) {
    const round = roundWith(Round, 'b', 'a');
    kill(round, 'a', 'b', weapon);
    round.addPlayer('a');
    const state = round.snapshot();
    assert.equal(state.objective, objective);
    assert.deepEqual(state.scores, [['b', 0], ['a', 1]]);
    assert.equal(state.winnerId, null);
    assert.equal(state.leaderId, Round === LeaderHuntRound ? 'a' : null);
    assert.equal(round.score('desconhecido'), 0);
  }
});

test('comp. 3: os modos novos ordenam por objectiveScore e desempatam por kills, dano e menos mortes', () => {
  const entry = (id, objectiveScore, kills, damageDealt, deaths) => ({ id, objectiveScore, kills, damageDealt, deaths });
  const entries = [
    entry('mortes', 2, 5, 100, 3), entry('placar', 3, 0, 0, 9), entry('dano', 2, 5, 200, 9),
    entry('melhor', 2, 5, 100, 1), entry('kills', 2, 6, 0, 9),
  ];
  for (const objective of ['gungame', 'leader_hunt']) {
    assert.deepEqual(rankMatchPlayers(entries, objective).map((p) => p.id),
      ['placar', 'kills', 'dano', 'melhor', 'mortes'], objective);
  }
  assert.equal(rankMatchPlayers(entries, 'deathmatch')[0].id, 'kills');
  const flags = [{ ...entry('a', 9, 9, 0, 0), flagPoints: 0 }, { ...entry('b', 0, 0, 0, 0), flagPoints: 1 }];
  assert.equal(rankMatchPlayers(flags, 'ctf')[0].id, 'b');
  assert.equal(rankMatchPlayers(flags, 'deathmatch')[0].id, 'a');
});

// ---- Gun Game: regra pura ----

test('decisão: as 15 armas seguem a ordem do contrato e desconhecido usa a primeira', () => {
  assert.deepEqual(GUN_GAME_WEAPONS.map((w) => w.id ?? w), ORDER);
  const round = roundWith(GunGameRound, 'a', 'b');
  assert.equal(round.weaponFor('a'), 'minigun');
  assert.equal(round.weaponFor('x'), 'minigun');
});

test('comp. 6 e 9: só a arma atual avança; outra arma, utilitária ou null não mudam', () => {
  const round = roundWith(GunGameRound, 'a', 'b');
  for (const weaponId of ['bazooka', 'ak47', 'knife', null, 'frag']) {
    assert.equal(kill(round, 'a', 'b', weaponId), false, String(weaponId));
  }
  assert.equal(round.score('a'), 0);
  assert.equal(kill(round, 'a', 'b', 'minigun'), true);
  assert.equal(round.score('a'), 1);
  assert.equal(round.weaponFor('a'), 'bazooka');
  assert.equal(kill(round, 'a', 'b', 'minigun'), false);
});

test('T-25 comp. 5 e 7: a faca antes da última arma não muda o placar de ninguém', () => {
  for (const score of [0, 1, 13]) {
    const round = roundWith(GunGameRound, 'a', 'b');
    advance(round, 'a', score);
    advance(round, 'b', 2, 'a');
    assert.equal(kill(round, 'a', 'b', 'knife'), false, `com ${score}`);
    assert.deepEqual([round.score('a'), round.score('b')], [score, 2], `com ${score}`);
  }
});

test('T-25 comp. 4, 6 e 7: com 14 a faca leva a 15, vence e a vítima não perde arma', () => {
  const round = roundWith(GunGameRound, 'a', 'b');
  advance(round, 'b', 3, 'a');
  advance(round, 'a', 14);
  assert.equal(round.weaponFor('a'), 'knife');
  assert.equal(kill(round, 'a', 'b', 'knife'), true);
  assert.deepEqual([round.score('a'), round.score('b')], [15, 3]);
  assert.equal(round.snapshot().winnerId, 'a');
  assert.equal(kill(round, 'b', 'a', 'minigun'), false);
  assert.equal(round.score('a'), 15);
});

test('T-25 comp. 6: com 14, outra arma não vence', () => {
  const round = roundWith(GunGameRound, 'a', 'b');
  advance(round, 'a', 14);
  assert.equal(kill(round, 'a', 'b', 'pistol9mm'), false);
  assert.equal(round.score('a'), 14);
  assert.equal(round.snapshot().winnerId, null);
});

// ---- Caça ao Líder: regra pura ----

test('comp. 12 e 13: eliminação vale 1, líder é quem lidera sozinho e derrubá-lo vale 3', () => {
  const round = roundWith(LeaderHuntRound, 'a', 'b', 'c');
  assert.equal(round.leaderId, null);
  assert.equal(kill(round, 'a', 'b'), true);
  assert.deepEqual([round.score('a'), round.leaderId], [1, 'a']);
  kill(round, 'b', 'c');
  assert.equal(round.leaderId, null, 'empate no topo');
  kill(round, 'c', 'a');
  assert.equal(round.score('c'), 1, 'no empate ninguém é líder');
  kill(round, 'a', 'b');
  kill(round, 'b', 'a');
  assert.equal(round.score('b'), 4, 'eliminar o líder vale 3');
  assert.equal(round.leaderId, 'b');
  assert.equal(round.snapshot().leaderId, 'b');
});

test('corrida: líder que perde a liderança na própria morte ainda vale 3', () => {
  const round = roundWith(LeaderHuntRound, 'a', 'b', 'c');
  kill(round, 'a', 'b');
  kill(round, 'c', 'a');
  assert.equal(round.score('c'), 3);
});

test('comp. 13: a saída do líder remove os pontos e recalcula o líder', () => {
  const round = roundWith(LeaderHuntRound, 'a', 'b', 'c');
  kill(round, 'b', 'c');
  kill(round, 'a', 'c');
  kill(round, 'a', 'c');
  assert.equal(round.leaderId, 'a');
  round.removePlayer('a');
  assert.equal(round.leaderId, 'b');
  assert.deepEqual(round.snapshot().scores, [['b', 1], ['c', 0]]);
  assert.equal(round.score('a'), 0);
  round.removePlayer('b');
  assert.equal(round.leaderId, null);
});

// ---- Host ----

test('comp. 4: a partida começa com estado vazio e sem mensagem; fora dos modos é null', (t) => {
  for (const objective of ['gungame', 'leader_hunt']) {
    const { game, sent } = createGame(t, { objective });
    assert.deepEqual(game.objectiveState.scores, []);
    assert.equal(game.objectiveState.leaderId, null);
    assert.equal(game.objectiveState.winnerId, null);
    game._applyMapChange('outro');
    assert.equal(sent.some((m) => m.type === MSG.OBJECTIVE_STATE), false, objective);
  }
  const { game } = createGame(t, { objective: 'deathmatch' });
  assert.equal(game.objectiveRound, null);
  assert.equal(game.objectiveState, null);
});

test('comp. 4: eliminação que muda o estado é publicada com mapId; a que não muda, não', (t) => {
  const { game, sent } = createGame(t);
  hit(game, 'a', 'b', 'ak47');
  assert.deepEqual(types(sent), [MSG.DEATH]);
  sent.length = 0;
  hit(game, 'a', 'b', 'minigun');
  assert.deepEqual(types(sent), [MSG.DEATH, MSG.OBJECTIVE_STATE]);
  const message = sent.find((m) => m.type === MSG.OBJECTIVE_STATE);
  assert.equal(message.mapId, 'arena');
  assert.deepEqual(message.state, game.objectiveRound.snapshot());
  assert.deepEqual(game.objectiveState, message.state);
});

test('comp. 4: quem entra começa com 0, recebe o estado no WELCOME e todos recebem a publicação', (t) => {
  const { game, sent, direct } = createGame(t);
  hit(game, 'a', 'b', 'minigun');
  sent.length = 0;
  game._onEventMessage('c', { type: MSG.HELLO, name: 'Caio' });
  const welcome = direct.find((d) => d.msg.type === MSG.WELCOME).msg;
  const scores = new Map(welcome.objectiveState.scores);
  assert.deepEqual([scores.get('a'), scores.get('c') ?? 0], [1, 0]);
  const published = sent.filter((m) => m.type === MSG.OBJECTIVE_STATE).at(-1);
  assert.equal(new Map(published.state.scores).get('c'), 0);
  hit(game, 'c', 'b', 'minigun');
  assert.equal(scoreOf(game, 'c'), 1);
});

test('comp. 4 e 13: a saída do líder é publicada sem os pontos dele', (t) => {
  const { game, sent } = createGame(t, { objective: 'leader_hunt', ids: ['a', 'b', 'c'] });
  hit(game, 'b', 'c', 'ak47');
  assert.equal(game.objectiveState.leaderId, 'b');
  sent.length = 0;
  game._onPeerDisconnected('b');
  const published = sent.find((m) => m.type === MSG.OBJECTIVE_STATE);
  assert.equal(published.state.leaderId, null);
  assert.deepEqual(published.state.scores.map(([id]) => id), ['a', 'c']);
});

test('comp. 5: trocar de mapa zera a rodada e sair da partida limpa tudo', (t) => {
  const { game } = createGame(t);
  hit(game, 'a', 'b', 'minigun');
  game._applyMapChange('outro');
  assert.equal(scoreOf(game, 'a'), 0);
  assert.deepEqual(game.objectiveState.scores, []);
  assert.equal(game.weapon.config.id, 'minigun');
  game._leaveMatch();
  assert.equal(game.objectiveRound, null);
  assert.equal(game.objectiveState, null);
});

test('comp. 4, 5 e Nunca: o cliente aplica o estado do mapa atual, mesmo na votação, e ignora outro mapa', (t) => {
  const { game } = createGame(t, { isHost: false, localId: 'b' });
  assert.equal(game.objectiveRound, null);
  assert.deepEqual(game.objectiveState.scores, []);
  const state = { objective: 'gungame', scores: [['a', 0], ['b', 2]], leaderId: null, winnerId: null };
  game._onEventMessage('a', { type: MSG.OBJECTIVE_STATE, mapId: 'outro', state });
  assert.deepEqual(game.objectiveState.scores, []);
  game._ruleVoteOpen = true;
  game._onEventMessage('a', { type: MSG.OBJECTIVE_STATE, mapId: 'arena', state });
  assert.deepEqual(game.objectiveState, state);
  assert.equal(game.weapon.config.id, 'railgun');
});

test('Nunca: o host ignora objective_state enviado por um cliente', (t) => {
  const { game, sent } = createGame(t);
  const before = structuredClone(game.objectiveState);
  game._onEventMessage('b', { type: MSG.OBJECTIVE_STATE, mapId: 'arena',
    state: { objective: 'gungame', scores: [['b', 15]], leaderId: null, winnerId: 'b' } });
  assert.deepEqual(game.objectiveState, before);
  assert.equal(scoreOf(game, 'b'), 0);
  assert.equal(game.weapon.config.id, 'minigun');
  assert.equal(game._matchEnded, false);
  assert.equal(sent.length, 0);
});

test('comp. 6 e Nunca: a segunda vítima da arma antiga conta kill, mas não avança', (t) => {
  const { game } = createGame(t, { ids: ['a', 'b', 'c'] });
  hit(game, 'a', 'b', 'minigun');
  hit(game, 'a', 'c', 'minigun');
  assert.equal(scoreOf(game, 'a'), 1);
  assert.equal(game.players.get('a').kills, 2);
});

test('comp. 9 e cuidado: dano sem arma original (granada) não conta como a arma atual', (t) => {
  const { game } = createGame(t);
  game._hostProcessHit('a', 'b', 500, false, false, null, 'Granada');
  assert.equal(game.players.get('b').alive, false);
  assert.equal(scoreOf(game, 'a'), 0);
});

test('T-25 comp. 5: eliminação com a faca no host antes da última arma não muda o placar', (t) => {
  const { game, sent } = createGame(t);
  advance(game.objectiveRound, 'a', 2);
  advance(game.objectiveRound, 'b', 2, 'a');
  sent.length = 0;
  hit(game, 'a', 'b', 'knife');
  assert.deepEqual([scoreOf(game, 'a'), scoreOf(game, 'b')], [2, 2]);
  assert.equal(sent.some((m) => m.type === MSG.OBJECTIVE_STATE), false);
});

test('T-25 comp. 6: a 14ª arma concluída põe a faca na mão, local e remota', (t) => {
  const { game } = createGame(t);
  advance(game.objectiveRound, 'a', 13);
  advance(game.objectiveRound, 'b', 13, 'a');
  hit(game, 'a', 'b', 'pistol9mm');
  assert.equal(scoreOf(game, 'a'), 14);
  assert.equal(game.weapon.config.id, 'knife');
  assert.equal(game.players.get('a').weaponId, 'knife');
  revive(game, 'a');
  hit(game, 'b', 'a', 'pistol9mm');
  assert.equal(game.players.get('b').weaponId, 'knife');
});

test('T-25 comp. 9: um disparo que elimina duas pessoas avança uma arma só', (t) => {
  const { game } = createGame(t, { ids: ['a', 'b', 'c'] });
  advance(game.objectiveRound, 'a', 2);
  game.players.get('b').health = 10;
  game.players.get('c').health = 10;
  game._hostResolveShotDamage('a', WEAPONS.railgun, [{ piercedPlayers: [
    { playerId: 'b', distance: 5 }, { playerId: 'c', distance: 8 }] }]);
  assert.deepEqual(['b', 'c'].map((id) => game.players.get(id).alive), [false, false]);
  assert.equal(scoreOf(game, 'a'), 3);
});

test('comp. 8: golpe vencedor publica DEATH, OBJECTIVE_STATE e MATCH_END e poupa a outra vítima', (t) => {
  const { game, sent, el, elements } = createGame(t, { ids: ['a', 'b', 'c'] });
  promote(game, 'a', 14);
  game.players.get('a').setWeaponModel('knife');
  sent.length = 0;
  stab(game, 'a', 'b', 'c');
  assert.deepEqual(types(sent), [MSG.DEATH, MSG.OBJECTIVE_STATE, MSG.MATCH_END]);
  assert.equal(game.players.get('c').health, 100);
  assert.equal(game.players.get('c').deaths, 0);
  const end = sent.find((m) => m.type === MSG.MATCH_END);
  assert.equal(end.winnerId, 'a');
  assert.equal(end.rankings[0].id, 'a');
  assert.equal(end.rankings[0].objectiveScore, 15);
  assert.equal(end.rankings.find((p) => p.id === 'b').deaths, 1, 'a última morte entra no ranking');
  assert.match(el.matchEndWinner.textContent, /Ana \(15 armas · 1 kills\)/);
  assert.match(el.matchEndStatus.textContent, /Gun Game concluído!/);
  assert.doesNotMatch(el.matchEndStatus.textContent, /Tempo esgotado/);
  assert.ok(Object.values(elements).some((e) => e.textContent === 'Armas'), 'coluna Armas');

  game._hostProcessHit('a', 'c', 500, false, false, 'knife');
  assert.equal(game.players.get('c').health, 100);
  game._hostEndMatch();
  assert.equal(sent.filter((m) => m.type === MSG.MATCH_END).length, 1);
});

test('comp. 8 e Nunca: nos outros modos o dano depois do fim continua como hoje', (t) => {
  for (const objective of ['deathmatch', 'leader_hunt']) {
    const { game } = createGame(t, { objective });
    game._hostEndMatch();
    game._hostProcessHit('a', 'b', 40, false, false, 'ak47');
    assert.equal(game.players.get('b').health, 60, objective);
  }
});

test('comp. 18: tempo esgotado dá a vitória a quem tem mais armas, com winnerId null', (t) => {
  const { game, sent, el } = createGame(t);
  hit(game, 'b', 'a', 'minigun');
  game.players.get('a').kills = 9;
  game._hostEndMatch();
  const end = sent.find((m) => m.type === MSG.MATCH_END);
  assert.equal(end.winnerId, null);
  assert.equal(end.rankings[0].id, 'b');
  assert.match(el.matchEndStatus.textContent, /Tempo esgotado!/);
  assert.match(el.matchEndWinner.textContent, /Bia \(1 armas · 1 kills\)/);
});

test('comp. 17: empate exige placar, kills, dano e mortes iguais; o modo mostra Pontos', (t) => {
  const { game, el, elements } = createGame(t, { objective: 'leader_hunt' });
  game._hostEndMatch();
  assert.match(el.matchEndWinner.textContent, /Empate/);
  assert.ok(Object.values(elements).some((e) => e.textContent === 'Pontos'), 'coluna Pontos');
  game._matchEnded = false;
  game.objectiveRound.recordKill({ attackerId: 'b', victimId: 'a', weaponId: 'ak47' });
  game._hostEndMatch();
  assert.match(el.matchEndWinner.textContent, /Bia \(1 pontos · 0 kills\)/);
});

test('comp. 18: MATCH_END leva winnerId null nos outros modos', (t) => {
  for (const objective of ['deathmatch', 'ctf', 'leader_hunt']) {
    const { game, sent } = createGame(t, { objective });
    game._hostEndMatch();
    assert.equal(sent.find((m) => m.type === MSG.MATCH_END).winnerId, null, objective);
  }
});

// ---- Gun Game: armas na mão e recusas do host ----

test('comp. 10: avançar põe a arma nova na mão com o pente cheio e limpa o pente do host', (t) => {
  const { game } = createGame(t);
  assert.equal(game.weapon.config.id, 'minigun');
  assert.equal(game.players.get('b').weaponId, 'minigun');
  shot(game, 'a', 'minigun');
  assert.ok(game._hostAmmo.has('a'));
  hit(game, 'a', 'b', 'minigun');
  assert.equal(game.weapon.config.id, 'bazooka');
  assert.equal(game.weapon.ammo, WEAPONS.bazooka.magSize);
  assert.equal(game._hostAmmo.has('a'), false);
  hit(game, 'b', 'a', 'minigun');
  assert.equal(game.players.get('b').weaponId, 'bazooka');
});

test('comp. 10: renascer devolve a arma atual com o pente cheio, inclusive o avanço feito morto', (t) => {
  const { game } = createGame(t);
  game.players.get('a').setAlive(false);
  game.objectiveRound.recordKill({ attackerId: 'b', victimId: 'a', weaponId: 'minigun' });
  hit(game, 'a', 'b', 'minigun');
  game.weapon.ammo = 0;
  game._applyRespawnEvent({ playerId: 'a', spawn: { x: 0, y: 0, z: 0, yaw: 0 } });
  assert.equal(game.weapon.config.id, 'bazooka');
  assert.equal(game.weapon.ammo, WEAPONS.bazooka.magSize);
});

test('comp. 10 e corrida: o host recusa tiro de arma antiga ou de fora e aceita a atual', (t) => {
  const { game, sent } = createGame(t);
  hit(game, 'b', 'a', 'minigun');
  game._gameTimeMs += 10_000;
  sent.length = 0;
  shot(game, 'b', 'minigun');
  shot(game, 'b', 'ak47');
  assert.equal(sent.some((m) => m.type === MSG.SHOT), false);
  shot(game, 'b', 'bazooka');
  assert.equal(sent.filter((m) => m.type === MSG.SHOT).length, 1);
});

test('T-25 comp. 5: antes da última arma o host recusa troca, golpe, poder e arremesso com a faca', (t) => {
  const { game, sent } = createGame(t);
  promote(game, 'b', 13, 'a');
  const b = game.players.get('b');
  b.setWeaponModel('pistol9mm');
  for (const weaponId of ['knife', 'ak47', 'katana']) {
    game._hostSwitchWeapon('b', weaponId, 1);
    assert.equal(b.weaponId, 'pistol9mm', weaponId);
  }
  game._hostSwitchWeapon('b', 'ak47', 2, { primary: 'ak47' });
  assert.equal(b.weaponId, 'pistol9mm');

  b.setWeaponModel('knife');
  for (const isSkill of [false, true]) {
    game._handleIncomingMelee('b', { type: MSG.MELEE_ATTACK, weaponId: 'knife', isSkill, hits: [{ victimId: 'a' }] });
  }
  for (const weaponId of ['knife', 'throwing_knives']) {
    b.setWeaponModel(weaponId);
    game._handleIncomingRocketSpawn('b', { type: MSG.ROCKET_SPAWN, id: weaponId, weaponId,
      origin: { x: 0, y: 1, z: 0 }, velocity: { x: 0, y: 0, z: 1 }, dir: { x: 0, y: 0, z: 1 } });
  }
  assert.equal(game.players.get('a').health, 100);
  assert.equal(sent.some((m) => [MSG.MELEE_ATTACK, MSG.ROCKET_SPAWN].includes(m.type)), false);
});

test('T-25 comp. 6: na última arma o host aceita o golpe de faca e ele vence', (t) => {
  const { game } = createGame(t);
  promote(game, 'b', 14, 'a');
  game.players.get('b').setWeaponModel('knife');
  game.players.get('a').health = 10;
  game._handleIncomingMelee('b', { type: MSG.MELEE_ATTACK, weaponId: 'knife', hits: [{ victimId: 'a' }] });
  assert.equal(scoreOf(game, 'b'), 15);
  assert.equal(game.objectiveState.winnerId, 'b');
});

test('comp. 10: utilitárias bloqueadas no lançamento local e no pedido do cliente', (t) => {
  const { game, sent, spawned } = createGame(t);
  game._throwGrenade('frag');
  game._handleIncomingGrenadeThrow('b', { type: MSG.GRENADE_THROW, id: 'g1', grenadeType: 'frag',
    origin: { x: 0, y: 1, z: 0 }, velocity: { x: 0, y: 0, z: 1 } });
  assert.equal(spawned.grenades, 0);
  assert.equal(sent.some((m) => m.type === MSG.GRENADE_THROW), false);
});

test('T-25 comp. 8: teclas 1, 2 e 3 e a roda mantêm a arma atual sem pedir troca; M não abre o arsenal', (t) => {
  for (const [score, weaponId] of [[0, 'minigun'], [13, 'pistol9mm'], [14, 'knife']]) {
    const { game, sent } = createGame(t, { isHost: false, localId: 'b' });
    receiveState(game, score);
    let callbacks;
    game.ui = stub({ bindCallbacks: (c) => { callbacks = c; } });
    game._setupBindings();
    sent.length = 0;
    for (const slot of [1, 2, 3]) {
      game.input.onWeaponSlotPressed(slot);
      assert.equal(game.weapon.config.id, weaponId, `tecla ${slot} com ${score}`);
    }
    for (const delta of [1, -1]) {
      game.input.onWeaponScroll(delta);
      assert.equal(game.weapon.config.id, weaponId, `roda ${delta} com ${score}`);
    }
    assert.deepEqual(sent.filter((m) => m.type === MSG.WEAPON_CHANGE), [], `com ${score}`);
    game.input.onArsenalTogglePressed();
    callbacks.onOpenArsenal();
    assert.ok(!game._arsenalOpen);
  }
});

test('T-25 comp. 10: o README não diz mais que a faca está sempre disponível nem que a vítima volta', () => {
  const lines = readFileSync(new URL('../README.md', import.meta.url), 'utf8').split('\n');
  const keys = lines.find((line) => line.includes('roda do mouse'));
  const gunGame = lines.find((line) => line.startsWith('- **Gun Game:**'));
  assert.doesNotMatch(keys, /3 pega a faca/);
  assert.doesNotMatch(gunGame, /o tempo todo|faz a vítima voltar/i);
  assert.match(gunGame, /faca/i);
});

// Deixa b e c quase mortos junto do ponto da explosão, longe do atirador a.
function victimsAt(game, point) {
  Object.assign(game.players.get('a'), { x: 30, y: 0, z: 30 });
  for (const id of ['b', 'c']) Object.assign(game.players.get(id), { x: point.x, y: 0, z: point.z, health: 10 });
}

const aliveOf = (game, ...ids) => ids.map((id) => game.players.get(id).alive);

test('T-25 comp. 9: uma granada do MGL que elimina duas pessoas avança uma arma só', (t) => {
  const { game } = createGame(t, { ids: ['a', 'b', 'c'] });
  promote(game, 'a', 10);
  const point = { x: 0, y: 0.9, z: 0 };
  victimsAt(game, point);
  game._hostDetonateGrenade({ id: 'mgl-1', grenadeType: 'mgl', shooterId: 'a' }, point);
  assert.deepEqual(aliveOf(game, 'b', 'c'), [false, false]);
  assert.equal(game.players.get('a').kills, 2);
  assert.equal(scoreOf(game, 'a'), 11);
});

test('T-25 comp. 9: um foguete da Bazuca que elimina duas pessoas avança uma arma só', (t) => {
  const { game } = createGame(t, { ids: ['a', 'b', 'c'] });
  promote(game, 'a', 1);
  const point = { x: 0, y: 0.9, z: 0 };
  victimsAt(game, point);
  game._hostDetonateRocket({ id: 'r1', weaponId: 'bazooka', shooterId: 'a', damage: WEAPONS.bazooka.damage,
    splashRadius: WEAPONS.bazooka.splashRadius, dx: 0, dy: 0, dz: 1 }, point);
  assert.deepEqual(aliveOf(game, 'b', 'c'), [false, false]);
  assert.equal(game.players.get('a').kills, 2);
  assert.equal(scoreOf(game, 'a'), 2);
});

// ---- Votação ----

test('comp. 11: a lista de exclusão do Gun Game tem as armas forçadas, a roleta e o banimento', () => {
  assert.deepEqual([...GUN_GAME_EXCLUDED_RULES].sort(), [...EXCLUDED].sort());
  assert.ok(EXCLUDED.filter((id) => id !== 'ban_weapon').every((id) => TEST_RULE_IDS.includes(id)));
});

test('comp. 11: regras excluídas ficam fora das opções, do catálogo, do ??? e do sorteio', () => {
  const plain = new RuleVoteRound();
  assert.equal(plain.excludedRules.size, 0);
  const total = plain.effectCandidates().length;

  const create = (random) => {
    const round = new RuleVoteRound(random);
    round.excludedRules = new Set(EXCLUDED);
    round.reset();
    return round;
  };
  assert.equal(create().excludedRules.size, EXCLUDED.length, 'reset não limpa');

  for (let i = 0; i < total; i++) {
    const automatic = create(() => i / total);
    automatic.stepAutomatic(0, 1);
    automatic.stepAutomatic(1000, 1);
    assert.equal(EXCLUDED.includes(automatic.activeRules[0]), false, `sorteio ${i}`);

    for (const special of [MYSTERY_RULE, CHOOSE_RULE]) {
      const round = create(() => i / total);
      round.start(0);
      round.options = [special];
      round.votes.set('a', special);
      round.finish(1);
      const offered = [...round.options, ...round.activeRules];
      assert.deepEqual(offered.filter((id) => EXCLUDED.includes(id)), [], `${special} ${i}`);
    }
  }

  const ballot = create(() => 0);
  ballot.start(0);
  assert.equal(ballot.options.includes('ban_weapon'), false);
  const normal = new RuleVoteRound(() => 0);
  normal.start(0);
  assert.ok(normal.options.includes('ban_weapon'), 'nos outros modos nada muda');
});

test('comp. 11: a partida aplica a exclusão no Gun Game e a retira nos outros modos', (t) => {
  const { game } = createGame(t);
  assert.deepEqual([...game._ruleRound.excludedRules].sort(), [...EXCLUDED].sort());
  game._matchObjective = 'deathmatch';
  game._applyMapChange('outro');
  assert.equal(game._ruleRound.excludedRules.size, 0);
});

test('comp. 19: a votação dura 15 s, a primeira etapa com continuação dura 7,5 s', () => {
  assert.equal(RULE_VOTE_DURATION_MS, 15_000);
  const single = new RuleVoteRound(() => 0.99);
  single.start(0);
  assert.equal(single.deadline, 15_000);
  const split = new RuleVoteRound(() => 0);
  split.start(0);
  assert.equal(split.deadline, 7_500);
});

// ---- Interface ----

test('comp. 15 e 19: index.html tem os seis objetivos e o relógio inicial em 15s', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const radios = createFakeDocument(html).querySelectorAll('#match-objective-options input[name="match-objective"]');
  const options = radios.map((radio) => [radio.value, radio.closest('label').querySelector('strong').textContent]);
  assert.deepEqual(options, [['deathmatch', 'Mata-mata'], ['ctf', 'CTF — Rei da Torre'],
    ['gungame', 'Gun Game'], ['leader_hunt', 'Caça ao Líder'], ['zone', 'Zona Móvel'], ['coup', 'Golpe de Estado']]);
  assert.match(html, /id="rule-vote-timer">15s</);
});

test('comp. 16: o HUD do Gun Game mostra a posição da arma atual, no máximo 15', (t) => {
  const { game, el } = createGame(t, { isHost: false, localId: 'b' });
  for (const [score, text] of [[0, '🔫 Arma 1/15 · '], [3, '🔫 Arma 4/15 · Sniper'], [15, '🔫 Arma 15/15 · ']]) {
    game._onEventMessage('a', { type: MSG.OBJECTIVE_STATE, mapId: 'arena',
      state: { objective: 'gungame', scores: [['b', score]], leaderId: null, winnerId: null } });
    assert.ok(el.flagHud.textContent.startsWith(text), `${score}: ${el.flagHud.textContent}`);
  }
});

test('comp. 14 e 16: o HUD da Caça ao Líder mostra o líder, "você" ou sem líder', (t) => {
  const { game, el } = createGame(t, { objective: 'leader_hunt', isHost: false, localId: 'b' });
  for (const [leaderId, scores, text] of [
    ['a', [['a', 7], ['b', 4]], '👑 Líder: Ana (7) · Você: 4 pts'],
    ['b', [['a', 4], ['b', 7]], '👑 Você é o líder · 7 pts'],
    [null, [['a', 4], ['b', 4]], '👑 Sem líder · Você: 4 pts'],
  ]) {
    game._onEventMessage('a', { type: MSG.OBJECTIVE_STATE, mapId: 'arena',
      state: { objective: 'leader_hunt', scores, leaderId, winnerId: null } });
    assert.equal(el.flagHud.textContent, text);
  }
});

test('comp. 17: o lobby e o código da sala mostram o nome do modo', () => {
  for (const [objective, name] of [['gungame', 'Gun Game'], ['leader_hunt', 'Caça ao Líder']]) {
    const ui = fakeUi();
    ui.ui.showLobby('D-ABC234', false, 'democracy', 5, objective);
    ui.ui.showGame('D-ABC234', WEAPONS.ak47, 'democracy', false, objective);
    assert.ok(ui.el.lobbyRoomCode.textContent.includes(name), objective);
    assert.ok(ui.el.hudRoomCode.textContent.includes(name), objective);
  }
});

// ---- Marcador do líder ----

// World real, em cena própria: o marcador é o que passa a aparecer depois da criação.
function drawWorld(game) {
  game.world = new World(new THREE.Scene(), MAPS[MATCH.DEFAULT_MAP]);
  game.world.playerShadows = stub();
  return new Set(visibleObjects(game.world.scene));
}

// Executa um quadro do laço de render do jogo.
function frameRunner(game) {
  let tick;
  let now = 1000;
  globalThis.requestAnimationFrame = (callback) => { tick = callback; };
  Object.assign(game, {
    settings: { autoFps: false, debug: false }, renderer: stub(), _lastTime: now, _accumulator: 0,
    _cameraKick: 0, _screenShake: 0, _flashBlind: 0,
    _stepRuleVote() {}, _updateLook() {}, _fixedUpdate() {}, _updateScopeFov() {},
    _updateRemotePlayers() {}, _updateFirstPersonWeaponSprite() {},
  });
  game._startLoop();
  return () => tick((now += 16));
}

function visibleObjects(scene) {
  const found = [];
  const visit = (object) => {
    if (!object.visible) return;
    if (object.isMesh || object.isSprite || object.isLine || object.isPoints) found.push(object);
    object.children.forEach(visit);
  };
  visit(scene);
  return found;
}

const sceneSize = (scene) => {
  let count = 0;
  scene.traverse(() => { count += 1; });
  return count;
};

function markerGame(t) {
  const context = createGame(t, { objective: 'leader_hunt', isHost: false, localId: 'b' });
  t.after(() => { delete globalThis.requestAnimationFrame; });
  const scenery = drawWorld(context.game);
  // A cena fica guardada: sair da partida libera o World, e o marcador tem de sumir dela.
  const { scene } = context.game.world;
  const markers = () => visibleObjects(scene).filter((object) => !scenery.has(object));
  const frame = frameRunner(context.game);
  const leader = context.game.players.get('a');
  Object.assign(leader, { x: 5, z: 7 });
  const lead = (leaderId) => {
    context.game._onEventMessage('a', { type: MSG.OBJECTIVE_STATE, mapId: 'arena',
      state: { objective: 'leader_hunt', scores: [['a', 3], ['b', 1]], leaderId, winnerId: null } });
    frame();
  };
  return { ...context, frame, lead, leader, markers };
}

function assertMarkerOnLeader({ game, markers }, label) {
  const found = markers();
  assert.ok(found.length > 0, `${label}: sem marcador`);
  game.world.scene.updateMatrixWorld(true);
  for (const marker of found) {
    const position = marker.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.hypot(position.x - 5, position.z - 7) < 0.5 && position.y > 1.5, `${label}: fora do líder`);
    assert.equal(marker.material.depthTest, false, `${label}: não atravessa paredes`);
  }
}

test('comp. 14: o marcador aparece sobre o líder vivo, também invisível ou camuflado', (t) => {
  const context = markerGame(t);
  const { lead, frame, leader, markers } = context;
  lead('a');
  assertMarkerOnLeader(context, 'vivo');
  leader.chaosInvisible = true;
  leader.meshGroup.visible = false;
  frame();
  assertMarkerOnLeader(context, 'invisível');
  leader.chaosInvisible = false;
  leader.cloakInvisible = true;
  frame();
  assertMarkerOnLeader(context, 'camuflado');
});

test('comp. 14: sem marcador sem líder, para o próprio líder e com o líder morto', (t) => {
  const context = markerGame(t);
  const { lead, frame, leader, markers } = context;
  lead(null);
  assert.equal(markers().length, 0, 'sem líder');
  lead('b');
  assert.equal(markers().length, 0, 'próprio líder');
  lead('a');
  leader.setAlive(false);
  frame();
  assert.equal(markers().length, 0, 'líder morto');
  leader.setAlive(true);
  frame();
  assertMarkerOnLeader(context, 'renascido');
});

test('comp. 14: o marcador some ao sair da partida', (t) => {
  const context = markerGame(t);
  const { game, lead, frame, markers } = context;
  lead('a');
  assertMarkerOnLeader(context, 'antes de sair');
  game._leaveMatch();
  frame();
  assert.equal(markers().length, 0);
});

test('comp. 14: o marcador some na votação de mapa da revanche', (t) => {
  const context = markerGame(t);
  const { game, lead, frame, markers } = context;
  lead('a');
  assertMarkerOnLeader(context, 'antes da revanche');
  game._onEventMessage('a', { type: MSG.LOBBY_TO_VOTE });
  frame();
  assert.equal(markers().length, 0);
});

test('Nunca: atualizar o marcador várias vezes não acrescenta objeto à cena', (t) => {
  const context = markerGame(t);
  const { game, lead, frame } = context;
  lead('a');
  assertMarkerOnLeader(context, 'primeiro quadro');
  const size = sceneSize(game.world.scene);
  for (let i = 0; i < 5; i++) frame();
  lead(null);
  lead('a');
  assert.equal(sceneSize(game.world.scene), size);
});

// ---- Menu ----

test('comp. 15: na sala FPS o CTF some, a escolha volta para mata-mata e os outros ficam', (t) => {
  const menu = mountMenu(t);
  const values = ['deathmatch', 'ctf', 'gungame', 'leader_hunt', 'zone'];
  const hidden = () => values.map((value) => !isVisible(menu.objective(value).closest('label')));
  menu.tab('objective').click();
  menu.objective('ctf').click();

  menu.room('normal');
  assert.equal(menu.$('#match-objective-field').classList.contains('hidden'), false, 'o objetivo aparece na sala FPS');
  assert.deepEqual(hidden(), [false, true, false, false, false]);
  assert.equal(menu.ui.getMatchObjective(), 'deathmatch');

  menu.objective('gungame').click();
  menu.room('normal');
  assert.equal(menu.ui.getMatchObjective(), 'gungame');
  menu.room('democracy');
  assert.deepEqual(hidden(), [false, false, false, false, false]);
});

// ---- Cliente ----

const gunState = (score) => ({ objective: 'gungame', scores: [['b', score]], leaderId: null, winnerId: null });

const receiveState = (game, score) => game._onEventMessage('a',
  { type: MSG.OBJECTIVE_STATE, mapId: game.mapData.id, state: gunState(score) });

const lobby = () => ['a', 'b'].map((id, spawnIndex) => ({ id, name: NAMES[id], spawnIndex }));

const matchStart = () => ({ type: MSG.MATCH_START, objective: 'gungame', mapId: 'novo', players: lobby() });

test('comp. 4 e 10: no cliente, MATCH_START cria o estado zerado com a primeira arma', (t) => {
  const { game } = createGame(t, { isHost: false, localId: 'b' });
  receiveState(game, 2);
  game._onEventMessage('a', matchStart());
  assert.equal(game.objectiveRound, null);
  assert.deepEqual(game.objectiveState.scores, []);
  assert.equal(game.weapon.config.id, 'minigun');
  assert.equal(game.weapon.ammo, WEAPONS.minigun.magSize);
});

test('comp. 4: WELCOME no meio da partida aplica o placar e a arma', (t) => {
  const { game } = createGame(t, { isHost: false, localId: 'b' });
  game._clearPlayers();
  Object.assign(game, { inMatch: false, _lobbyPhase: 'waiting', objectiveState: null,
    _localPendingInfo: { localId: 'b', playerName: 'Bia', skinId: 'casual', appearance: null, weaponId: 'ak47' } });
  game._onEventMessage('a', { type: MSG.WELCOME, objective: 'gungame', mapId: 'arena', yourSpawnIndex: 1,
    yourSpawn: { x: 0, y: 0, z: 0, yaw: 0 }, objectiveState: gunState(3),
    players: lobby().map((p) => ({ ...p, x: 0, y: 0, z: 0, yaw: 0, pitch: 0 })) });
  assert.deepEqual(game.objectiveState, gunState(3));
  assert.equal(game.weapon.config.id, 'sniper');
  assert.equal(game.weapon.ammo, WEAPONS.sniper.magSize);
});

test('comp. 5: a revanche (LOBBY_TO_VOTE e MATCH_START) zera placar e arma', (t) => {
  const { game } = createGame(t, { isHost: false, localId: 'b' });
  receiveState(game, 4);
  assert.equal(game.weapon.config.id, 'ak47');
  game._onEventMessage('a', { type: MSG.LOBBY_TO_VOTE });
  game._onEventMessage('a', matchStart());
  assert.deepEqual(game.objectiveState.scores, []);
  assert.equal(game.weapon.config.id, 'minigun');
});

test('T-25 comp. 6: no cliente, chegar a 14 põe a faca na mão sem pedir troca ao host', (t) => {
  const { game, sent } = createGame(t, { isHost: false, localId: 'b' });
  receiveState(game, 13);
  sent.length = 0;
  receiveState(game, 14);
  assert.equal(game.weapon.config.id, 'knife');
  assert.equal(game.players.get('b').weaponId, 'knife');
  assert.deepEqual(sent.filter((m) => m.type === MSG.WEAPON_CHANGE), []);
});

test('T-25 comp. 6: com um pedido pendente da arma antiga, o avanço põe a nova na mão com o pente cheio', (t) => {
  const { game } = createGame(t, { isHost: false, localId: 'b' });
  game._pendingWeaponChoice = { requestId: 1, weaponId: 'minigun', deadline: performance.now() + 2500 };
  game.weapon.ammo = 1;
  receiveState(game, 1);
  assert.equal(game.weapon.config.id, 'bazooka');
  assert.equal(game.players.get('b').weaponId, 'bazooka');
  assert.equal(game.weapon.ammo, WEAPONS.bazooka.magSize);
});
