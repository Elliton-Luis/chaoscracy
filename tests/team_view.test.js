import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { isVisible, mountMenu } from './fake_menu_dom.js';
import { MATCH, PLAYER, WEAPONS } from '../src/config.js';
import { Game } from '../src/game.js';
import { MSG } from '../src/network/protocol.js';
import { buildCollidersFromMap } from '../src/physics.js';
import { StateInterpolator, SyncScheduler } from '../src/network/sync.js';
import { RuleVoteRound } from '../src/rule_vote.js';
import { TEAM_COLORS } from '../src/teams.js';
import { Weapon } from '../src/weapon.js';
import { World } from '../src/world.js';

// Import dinâmico: sem o módulo, só os testes dele falham.
const viewModule = await import('../src/team_view.js').catch((error) => ({ loadError: error }));
const view = (name) => {
  if (viewModule.loadError) throw viewModule.loadError;
  return viewModule[name];
};

const BACKGROUND = '#0f1724';
const COLOR_IDS = ['red', 'amber', 'lime', 'green', 'cyan', 'blue', 'purple', 'pink'];
const COLOR_LABELS = ['Vermelho', 'Âmbar', 'Lima', 'Verde', 'Ciano', 'Azul', 'Roxo', 'Rosa'];
const BLUE = TEAM_COLORS.find((color) => color.id === 'blue');
const AMBER = TEAM_COLORS.find((color) => color.id === 'amber');
const NAMES = { a: 'Ana', b: 'Bia', c: 'Caio', d: 'Duda' };

const stateOf = (members, { size = 2, colorId = 'blue', points = [0, 0] } = {}) =>
  ({ size, colorId, members, points, lockedCounts: null });
const FOUR = [['a', 0], ['b', 1], ['c', 0], ['d', 1]];
const oneLine = (element) => element.textContent.replace(/\s+/g, ' ').trim();

// ---- Cores ----

// Cores de texto declaradas em linha (color ou variável CSS) no elemento e nos filhos.
function textColors(element) {
  const declared = Object.entries(element.style)
    .filter(([key, value]) => typeof value === 'string' && (key === 'color' || key.startsWith('--')))
    .map(([, value]) => value);
  for (const [, value] of (element.getAttribute('style') ?? '').matchAll(/(?:^|;)\s*(?:color|--[\w-]+)\s*:\s*([^;]+)/g)) {
    declared.push(value);
  }
  return [...declared.filter((value) => /#|rgb|hsl/.test(value)).map(toRgb), ...element.children.flatMap(textColors)];
}

function toRgb(css) {
  const text = css.trim().toLowerCase();
  const numbers = (text.match(/[\d.]+/g) ?? []).map(Number);
  if (text.startsWith('#')) {
    const hex = text.length === 4 ? [...text.slice(1)].map((c) => c + c).join('') : text.slice(1, 7);
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  }
  if (text.startsWith('rgb')) return numbers.slice(0, 3);
  assert.ok(text.startsWith('hsl'), `cor não reconhecida: ${css}`);
  const color = new THREE.Color().setHSL(numbers[0] / 360, numbers[1] / 100, numbers[2] / 100, THREE.SRGBColorSpace);
  const hex = color.getHex(THREE.SRGBColorSpace);
  return [hex >> 16, (hex >> 8) & 255, hex & 255];
}

function hueOf([r, g, b]) {
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (!delta) return null;
  let sector = (r - g) / delta + 4;
  if (max === r) sector = (g - b) / delta;
  else if (max === g) sector = (b - r) / delta + 2;
  return (sector * 60 + 360) % 360;
}

function contrast(first, second) {
  const luminance = (rgb) => rgb.map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

const sameHue = (rgb, hue) => {
  const found = hueOf(rgb);
  return found !== null && Math.min(Math.abs(found - hue), 360 - Math.abs(found - hue)) <= 10;
};

// ---- Dublês do jogo ----

function stub(values = {}) {
  return new Proxy(values, { get: (target, key) => (key in target ? target[key] : () => {}) });
}

const CORNERS = [[-27, -27], [27, -27], [-27, 27], [27, 27], [0, -27], [0, 27], [-27, 0], [27, 0]];

function openMap(id, objective) {
  return {
    id, name: id, size: 60, wallHeight: 7, wallThickness: 1, obstacles: [], ramps: [], trees: [], groundHoles: [],
    spawns: CORNERS.slice(0, 4).map(([x, z]) => ({ x, y: 0, z, yaw: 0 })),
    ...(objective === 'ctf' ? { flagTower: { x: 0, y: 4.7, z: 0 } } : {}),
  };
}

// Jogo real com a UI real sobre o index.html; `world` é um dublê.
function createPeer(t, id) {
  const outbox = [];
  const menu = mountMenu(t);
  // O DOM falso não tem `prepend`, que o registro de eliminações usa.
  const feed = menu.$('#kill-feed');
  feed.prepend = (node) => { node.parentElement = feed; feed.childNodes.unshift(node); };
  const idle = () => ({ moveX: 0, moveZ: 0, jump: false, sprint: false, crouch: false, fire: false });
  const push = (to, msg, except = null) => outbox.push({ to, except, msg: structuredClone(msg) });
  const world = {
    hunter: null, company: null, hurricane: null, playerShadows: stub(), rockets: new Map(), grenades: new Map(),
    getRandomSpawnPoint: () => ({ x: -27, y: 0, z: -27, yaw: 0 }),
    getColliders: () => [], getRamps: () => [], getSolidMeshes: () => [], getRocketHitMeshes: () => [],
    getGroundBelow: (p) => ({ x: p.x, y: 0, z: p.z }),
  };
  const game = Object.assign(Object.create(Game.prototype), {
    isHost: false, inMatch: false, running: false, _roomMode: 'democracy', _matchObjective: 'deathmatch',
    _matchEnded: false, _isTestMode: false, _matchDurationMin: 5, _matchRemainingSec: 300, _gameTimeMs: 100_000,
    nextMatch: new Proxy({}, { get: () => () => {} }), _ruleRound: new RuleVoteRound(), _ruleVoteOpen: false, _ruleVoteState: null, _ruleRequestCooldowns: new Map(),
    _chaosEffects: {}, _chaosPhysics: PLAYER, _bannedWeapons: new Set(), _swapCooldowns: new Map(),
    _hostLastShotTime: new Map(), _hostAmmo: new Map(), _firePatches: new Map(), _smokeClouds: new Map(),
    _pendingExplosions: [], _mapVotes: new Map(), _lobbyPlayers: new Map(), _lobbyPhase: null, _weaponRequestSeq: 0,
    _grenadeSeq: 0, _rocketSeq: 0, _lastUtilityThrowAt: new Map(), _skillCooldowns: new Map(),
    _grenadeCooldowns: { frag: 0, smoke: 0, flash: 0, molotov: 0, recursion: 0 },
    _camBounceVel: 0, _camBounceY: 0, _camRunPhase: 0, _camStrafeRoll: 0, _secretPortalCooldown: 0, _pingTimer: 0,
    _accumulator: 0, _lastTime: 0, _cameraKick: 0, _screenShake: 0, _flashBlind: 0, _deathCamRise: 0,
    _lastPingMs: null, _localPendingInfo: null, settings: { autoFps: false },
    equippedUtilities: ['frag', 'flash'], activeLoadoutSlot: 'primary', loadout: { ...MATCH.DEFAULT_LOADOUT },
    players: new Map(), localPlayer: null, mapData: openMap('menu'), weapon: new Weapon(WEAPONS.ak47),
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), renderer: stub(), ui: menu.ui,
    audio: stub(), input: stub({ isLocked: false, getMoveInput: idle }),
    interpolator: new StateInterpolator(), syncScheduler: new SyncScheduler(),
    net: stub({
      connections: new Map(), localId: id, hasConnectedPeers: () => false,
      createRoom: async (mode) => ({ roomCode: 'X-ABC234', peerId: id, mode }),
      joinRoom: async () => ({ roomCode: 'X-ABC234', peerId: id, mode: 'chaos' }),
      broadcastEvent: (msg, except) => push(null, msg, except),
      sendEvent: (peerId, msg) => push(peerId, msg),
    }),
    world: stub(world),
    _loadMap(mapId) { this.mapData = openMap(mapId, this._matchObjective); },
    _positionMenuCamera() {}, _syncCamera() {}, _spawnLocalDeathRagdoll() {}, _setCustomizePreview() {},
    _updateLook() {}, _updateScopeFov() {}, _updateRemotePlayers() {}, _updateFirstPersonWeaponSprite() {},
  });
  t.after(() => game._resetRuleRound());
  return { id, game, world, outbox, menu, $: menu.$, read: 0 };
}

function join(host, id) {
  host.game.net.connections.set(id, {});
  host.game._onEventMessage(id, { type: MSG.HELLO, name: NAMES[id] ?? id });
}

function drop(host, id) {
  host.game.net.connections.delete(id);
  host.game._onPeerDisconnected(id);
}

// Sala com o host "a"; `teams: null` é a sala sem times.
async function room(t, { ids = ['a', 'b', 'c', 'd'], objective = 'deathmatch', teams = { size: 2, colorId: 'blue' } } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const host = createPeer(t, 'a');
  await host.game._createRoom({ name: NAMES.a, mode: 'chaos', objective, matchMinutes: 5, teams });
  for (const id of ids.slice(1)) join(host, id);
  return host;
}

function start(host) {
  host.game._hostStartLobbyVote();
  host.game._hostFinishMapVote();
}

async function match(t, options) {
  const host = await room(t, options);
  start(host);
  return host;
}

const player = (peer, id) => peer.game.players.get(id);
const score = (host, id, points) => host.game.teams.addPoints(id, points);

function deliver(host, guest) {
  for (; guest.read < host.outbox.length; guest.read++) {
    const { to, except, msg } = host.outbox[guest.read];
    if (to === guest.id || (to === null && except !== guest.id)) {
      guest.game._onEventMessage(host.id, structuredClone(msg));
    }
  }
}

async function connect(t, host, id) {
  const guest = createPeer(t, id);
  guest.read = host.outbox.length;
  await guest.game._joinRoom({ name: NAMES[id], code: 'X-ABC234' });
  host.game.net.connections.set(id, {});
  host.game._onEventMessage(id, guest.outbox.at(-1).msg);
  return guest;
}

function clock(t, peer) {
  let frame = null;
  const previous = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (callback) => { frame = callback; };
  t.after(() => { globalThis.requestAnimationFrame = previous; });
  peer.game._lastTime = 0;
  peer.game._startLoop();
  let now = 0;
  return (seconds = 1 / 60) => {
    now += seconds * 1000;
    frame(now);
  };
}

const rows = (peer, selector) => peer.$(selector).querySelectorAll('tr').map(oneLine);
const hudScore = (peer, team) => oneLine(peer.$(`[data-team-score="${team}"]`));

// ---- Cena Three.js real, sem WebGL ----

function visibleMeshes(root) {
  if (!root.visible) return [];
  return [...(root.isMesh || root.isSprite ? [root] : []), ...root.children.flatMap(visibleMeshes)];
}

// `markers()` são as malhas que ficaram visíveis depois da criação do mundo.
function realWorld() {
  const world = new World(new THREE.Scene(), openMap('arena'));
  const before = new Set(visibleMeshes(world.group));
  const markers = () => {
    world.scene.updateMatrixWorld(true);
    return visibleMeshes(world.group).filter((mesh) => !before.has(mesh));
  };
  return { world, markers };
}

const actor = (id, teamId, x, extra = {}) => ({
  id, name: NAMES[id] ?? id, teamId, x, y: 0, z: 0, alive: true, crouching: false, isLocal: false, isDummy: false,
  cloakInvisible: false, chaosInvisible: false, chaosBodyScale: 1, meshGroup: new THREE.Group(), ...extra,
});

// "a" é o local; "c" é aliado; "b" é rival.
function markerScene(t) {
  mountMenu(t);
  const { world, markers } = realWorld();
  const list = [actor('a', 0, 0, { isLocal: true }), actor('b', 1, 5), actor('c', 0, 10)];
  const players = new Map(list.map((p) => [p.id, p]));
  const teamState = stateOf([['a', 0], ['b', 1], ['c', 0]]);
  const update = (state = teamState) => world.updateTeamMarkers(players, players.get('a'), state);
  const at = (id) => markers().filter((mesh) => Math.abs(mesh.getWorldPosition(new THREE.Vector3()).x - players.get(id).x) < 0.01);
  const only = (id) => {
    const found = at(id);
    assert.equal(found.length, 1, `um marcador sobre ${id}`);
    return found[0];
  };
  return { world, players, teamState, update, markers, at, only };
}

// Quantos pontos diferentes o marcador tem no topo e na base.
function tips(mesh) {
  const positions = mesh.geometry.getAttribute('position');
  const points = Array.from({ length: positions.count },
    (_, i) => new THREE.Vector3().fromBufferAttribute(positions, i).applyQuaternion(mesh.quaternion).multiply(mesh.scale));
  const ys = points.map((p) => p.y);
  const distinctAt = (y) => new Set(points.filter((p) => Math.abs(p.y - y) < 1e-4)
    .map((p) => `${Math.round(p.x * 1000)},${Math.round(p.z * 1000)}`)).size;
  return { top: distinctAt(Math.max(...ys)), bottom: distinctAt(Math.min(...ys)) };
}

const centerY = (mesh) => new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()).y;

// ---- src/team_view.js ----

test('interface: teamColor dá a cor do host ao time 0 e a oposta ao time 1', () => {
  const state = stateOf([], { colorId: 'blue' });
  assert.deepEqual([view('teamColor')(state, 0), view('teamColor')(state, 1)], [BLUE, AMBER]);
  const red = stateOf([], { colorId: 'red' });
  assert.equal(view('teamColor')(red, 1).id, 'cyan');
});

test('interface: teamName devolve o nome da cor do time', () => {
  const state = stateOf([], { colorId: 'amber' });
  assert.deepEqual([view('teamName')(state, 0), view('teamName')(state, 1)], ['Âmbar', 'Azul']);
});

test('comp. 11: describeTeamResult escreve o texto de cada resultado', async (t) => {
  const state = stateOf([]);
  for (const [result, expected] of [
    [{ winnerTeam: 0, points: [12, 8], decidedBy: 'points' }, '🏆 Time Azul venceu por 12 a 8'],
    [{ winnerTeam: 1, points: [8, 12], decidedBy: 'points' }, '🏆 Time Âmbar venceu por 12 a 8'],
    [{ winnerTeam: 0, points: [8, 8], decidedBy: 'fewer_players' },
      '🏆 Time Azul venceu no desempate (8 a 8): tinha menos jogadores'],
    [{ winnerTeam: null, points: [8, 8], decidedBy: 'draw' }, '🤝 Empate! (8 a 8)'],
    [{ winnerTeam: null, points: [0, 0], decidedBy: 'draw' }, '🤝 Empate! (0 a 0)'],
  ]) {
    await t.test(expected, () => {
      assert.equal(view('describeTeamResult')(state, { lockedCounts: null, ...result }), expected);
    });
  }
});

const summaryOf = (groups) => groups.map((g) => [g.team, g.name, g.color.id, g.points, g.players.map((p) => p.id)]);
const listed = (...ids) => ids.map((id) => ({ id, teamId: FOUR.find(([member]) => member === id)[1] }));

test('comp. 7 e 10: groupByTeam põe o time local primeiro e mantém a ordem recebida', () => {
  const groups = view('groupByTeam')(listed('d', 'c', 'b', 'a'), stateOf(FOUR, { points: [3, 7] }), 'b');
  assert.deepEqual(summaryOf(groups), [[1, 'Âmbar', 'amber', 7, ['d', 'b']], [0, 'Azul', 'blue', 3, ['c', 'a']]]);
});

test('comp. 7: groupByTeam sem jogador local começa no time 0 e mantém o grupo vazio', () => {
  const groups = view('groupByTeam')([{ id: 'a', teamId: 0 }], stateOf([['a', 0]]), 'z');
  assert.deepEqual(summaryOf(groups), [[0, 'Azul', 'blue', 0, ['a']], [1, 'Âmbar', 'amber', 0, []]]);
});

// ---- Menu ----

const STEPS = ['room', 'objective', 'teams', 'character'];
const sizeRadio = (menu, size) => menu.$(`input[name="team-size"][value="${size}"]`);
const colorRadio = (menu, id) => menu.$(`input[name="team-color"][value="${id}"]`);
const checkedValue = (menu, name) => menu.document.querySelector(`input[name="${name}"]:checked`)?.value;

test('comp. 1: as abas são Sala, Modo, Times e Personagem, numeradas de 1 a 4', (t) => {
  const menu = mountMenu(t);
  const tabs = menu.$('#menu-steps').querySelectorAll('[data-menu-step]');
  assert.deepEqual(tabs.map((tab) => tab.dataset.menuStep), STEPS);
  assert.deepEqual(tabs.map((tab) => oneLine(tab.querySelector('strong'))), ['Sala', 'Modo', 'Times', 'Personagem']);
  assert.deepEqual(tabs.map((tab) => oneLine(tab.querySelector('.menu-step-number'))), ['1', '2', '3', '4']);
});

test('comp. 2: os quatro cartões têm os textos e o padrão é Todos contra todos', (t) => {
  const menu = mountMenu(t);
  const radios = menu.$('#team-size-options').querySelectorAll('input[name="team-size"]');
  assert.deepEqual(radios.map((radio) => radio.value), ['0', '2', '3', '4']);
  const cards = radios.map((radio) => oneLine(radio.closest('label.mode-card')));
  assert.match(cards[0], /Todos contra todos/);
  [['2 x 2', 'Até 4 jogadores'], ['3 x 3', 'Até 6 jogadores'], ['4 x 4', 'Até 8 jogadores']].forEach(([name, limit], i) => {
    assert.ok(cards[i + 1].includes(name) && cards[i + 1].includes(limit), cards[i + 1]);
  });
  assert.equal(checkedValue(menu, 'team-size'), '0');
  assert.equal(menu.ui.getTeamSettings(), null);
});

test('comp. 3: as 8 cores seguem o círculo cromático, com nome acessível', (t) => {
  const menu = mountMenu(t);
  const radios = menu.$('#team-color-options').querySelectorAll('input[name="team-color"]');
  assert.deepEqual(radios.map((radio) => radio.value), COLOR_IDS);
  radios.forEach((radio, i) => {
    const label = radio.closest('label');
    const names = [radio, label].flatMap((el) => [el?.getAttribute('aria-label'), el?.getAttribute('title'),
      el?.ariaLabel, el?.title]).concat(label?.textContent);
    assert.ok(names.some((name) => name?.includes(COLOR_LABELS[i])), `${radio.value}: ${names}`);
  });
  assert.equal(checkedValue(menu, 'team-color'), 'blue');
});

test('comp. 3: o campo de cor some com Todos contra todos e o par mostra Azul x Âmbar', (t) => {
  const menu = mountMenu(t);
  menu.tab('teams').click();
  assert.equal(isVisible(menu.$('#team-color-field')), false);
  sizeRadio(menu, 2).click();
  assert.equal(isVisible(menu.$('#team-color-field')), true);
  assert.equal(oneLine(menu.$('#team-color-preview')), 'Azul x Âmbar');
  colorRadio(menu, 'red').click();
  assert.equal(oneLine(menu.$('#team-color-preview')), 'Vermelho x Ciano');
  assert.deepEqual(menu.ui.getTeamSettings(), { size: 2, colorId: 'red' });
  sizeRadio(menu, 0).click();
  assert.equal(isVisible(menu.$('#team-color-field')), false);
});

test('comp. 4: Gun Game e Caça ao Líder desativam os times e a escolha volta depois', async (t) => {
  for (const objective of ['gungame', 'leader_hunt']) {
    await t.test(objective, (sub) => {
      const menu = mountMenu(sub);
      sizeRadio(menu, 3).click();
      colorRadio(menu, 'green').click();
      menu.objective(objective).click();
      menu.tab('teams').click();
      const teamCards = () => [2, 3, 4].map((size) => sizeRadio(menu, size).disabled);
      assert.deepEqual(teamCards(), [true, true, true]);
      const notice = () => menu.panel('teams').querySelectorAll('p, span, small, div')
        .filter((el) => oneLine(el) === 'Este modo é individual.' && isVisible(el));
      assert.ok(notice().length > 0, 'aviso visível');
      assert.equal(menu.ui.getTeamSettings(), null);
      assert.equal(menu.summary('teams'), 'Individual');

      menu.objective('zone').click();
      assert.deepEqual(teamCards(), [false, false, false]);
      assert.equal(notice().length, 0);
      assert.deepEqual(menu.ui.getTeamSettings(), { size: 3, colorId: 'green' });
    });
  }
});

test('comp. 5: o resumo da aba mostra Individual ou o tamanho e a cor', (t) => {
  const menu = mountMenu(t);
  assert.equal(menu.summary('teams'), 'Individual');
  sizeRadio(menu, 3).click();
  assert.equal(menu.summary('teams'), '3 x 3 · Azul');
  colorRadio(menu, 'pink').click();
  assert.equal(menu.summary('teams'), '3 x 3 · Rosa');
});

test('comp. 6: Criar Sala envia a escolha de times, ou null sem times', async (t) => {
  for (const [size, expected] of [[0, null], [2, { size: 2, colorId: 'blue' }], [4, { size: 4, colorId: 'blue' }]]) {
    await t.test(`tamanho ${size}`, (sub) => {
      const menu = mountMenu(sub);
      sizeRadio(menu, size).click();
      menu.$('#btn-create').click();
      assert.deepEqual(menu.calls.create[0].teams, expected);
    });
  }
});

test('comp. 6: a escolha de times é salva e volta ao reabrir', (t) => {
  const first = mountMenu(t);
  sizeRadio(first, 4).click();
  colorRadio(first, 'lime').click();
  const profile = JSON.parse(first.storage.getItem('arena97_profile_v1'));
  assert.deepEqual([profile.teamSize, profile.teamColor], [4, 'lime']);
  const menu = mountMenu(t, { storage: first.storage });
  assert.deepEqual(menu.ui.getTeamSettings(), { size: 4, colorId: 'lime' });
  assert.equal(menu.summary('teams'), '4 x 4 · Lima');
});

test('comp. 6: valor salvo desconhecido vira o padrão', async (t) => {
  for (const [label, profile] of [
    ['ausente', { name: 'Ana' }],
    ['tamanho 1 e cor vazia', { teamSize: 1, teamColor: '' }],
    ['tamanho 5 e cor inválida', { teamSize: 5, teamColor: 'x"]' }],
    ['tamanho inválido', { teamSize: 'x"]', teamColor: 'preto' }],
  ]) {
    await t.test(label, (sub) => {
      const menu = mountMenu(sub, { profile });
      assert.deepEqual([checkedValue(menu, 'team-size'), checkedValue(menu, 'team-color')], ['0', 'blue']);
    });
  }
});

// ---- Sala de espera ----

test('comp. 7: a sala mostra os dois grupos com nome e n/size, e o título ganha o tamanho', async (t) => {
  const host = await room(t, { ids: ['a', 'b', 'c'], teams: { size: 3, colorId: 'blue' } });
  const list = oneLine(host.$('#lobby-players-list'));
  assert.match(list, /Azul.*2\/3.*Ana.*Caio.*Âmbar.*1\/3.*Bia/);
  assert.match(oneLine(host.$('#lobby-room-code')), / · 3 x 3$/);
  assert.equal(oneLine(host.$('#lobby-player-count')), '3');
  assert.doesNotMatch(list, /Aguardando jogadores/);
});

test('comp. 7: o grupo vazio mostra Aguardando jogadores', async (t) => {
  const host = await room(t, { ids: ['a'] });
  assert.match(oneLine(host.$('#lobby-players-list')), /Azul.*1\/2.*Ana.*Âmbar.*0\/2.*Aguardando jogadores/);
});

test('comp. 7: o convidado vê os mesmos grupos, com o time dele primeiro', async (t) => {
  const host = await room(t, { ids: ['a'] });
  const guest = await connect(t, host, 'b');
  deliver(host, guest);
  assert.match(oneLine(guest.$('#lobby-players-list')), /Âmbar.*1\/2.*Bia.*Azul.*1\/2.*Ana/);
  assert.match(oneLine(guest.$('#lobby-room-code')), / · 2 x 2$/);
});

test('Nunca: sem times, a sala de espera não muda', async (t) => {
  const host = await room(t, { ids: ['a', 'b'], teams: null });
  assert.doesNotMatch(oneLine(host.$('#lobby-players-list')), /Azul|Âmbar|Aguardando jogadores|\d\/\d/);
  assert.doesNotMatch(oneLine(host.$('#lobby-room-code')), / x /);
});

// ---- Placar do topo ----

test('comp. 8: o placar do topo mostra nome e pontos e muda junto com o teamState', async (t) => {
  const host = await match(t);
  const frame = clock(t, host);
  frame();
  assert.equal(isVisible(host.$('#hud-team-score')), true);
  score(host, 'a', 12);
  score(host, 'b', 8);
  frame();
  assert.match(hudScore(host, 0), /^Azul\s*12$/);
  assert.match(hudScore(host, 1), /^8\s*Âmbar$/);
});

test('comp. 8: ui.updateTeams destaca o time local e esconde o placar sem times', (t) => {
  const menu = mountMenu(t);
  const state = stateOf(FOUR, { points: [12, 8] });
  const look = () => [0, 1].map((team) => {
    const element = menu.$(`[data-team-score="${team}"]`);
    return [...element.classList.contains('hidden') ? ['hidden'] : [], ...element.className.split(/\s+/).filter(Boolean)]
      .join(' ') + [...element._attributes].filter(([key]) => key.startsWith('data-') && key !== 'data-team-score'
      || key.startsWith('aria-')).join();
  });
  menu.ui.updateTeams(state, 'a');
  const [mine, other] = look();
  assert.notEqual(mine, other);
  menu.ui.updateTeams(state, 'b');
  assert.deepEqual(look(), [other, mine]);
  menu.ui.updateTeams(null, 'a');
  assert.equal(menu.$('#hud-team-score').hidden || menu.$('#hud-team-score').classList.contains('hidden'), true);
});

test('comp. 15: no convidado, o TEAM_STATE muda o placar do topo na hora', async (t) => {
  const host = await room(t, { ids: ['a'] });
  const guest = await connect(t, host, 'b');
  start(host);
  deliver(host, guest);
  const frame = clock(t, guest);
  frame();
  score(host, 'a', 5);
  deliver(host, guest);
  frame();
  assert.match(hudScore(guest, 0), /^Azul\s*5$/);
});

test('Nunca e corrida: sem times o placar do topo fica escondido; sair e Jogar Novamente o escondem', async (t) => {
  await t.test('sem times', async (sub) => {
    const host = await match(sub, { teams: null });
    assert.equal(isVisible(host.$('#hud-team-score')), false);
  });
  await t.test('sair da partida', async (sub) => {
    const host = await match(sub);
    host.game._leaveMatch();
    assert.equal(isVisible(host.$('#hud-team-score')), false);
  });
  await t.test('Jogar Novamente', async (sub) => {
    const host = await match(sub);
    const frame = clock(sub, host);
    frame();
    host.game._hostEndMatch();
    host.game._hostRematchToMapVote();
    frame();
    assert.equal(isVisible(host.$('#hud-team-score')), false);
  });
});

// ---- Placar (Tab) ----

test('comp. 10 e 15: o placar agrupa por time, com título, e mantém a ordem de hoje', async (t) => {
  const host = await match(t);
  host.game.ui.setScoreboardVisible(true);
  player(host, 'c').kills = 5;
  player(host, 'd').kills = 2;
  score(host, 'a', 12);
  score(host, 'b', 8);
  host.game._refreshScoreboard();
  clock(t, host)();
  const body = rows(host, '#scoreboard-body');
  assert.equal(body.length, 6);
  [/Azul.*12/, /^Caio/, /^Ana/, /Âmbar.*8/, /^Duda/, /^Bia/].forEach((pattern, i) => assert.match(body[i], pattern));
});

test('corrida: o time muda com o placar aberto e o placar se refaz na hora', async (t) => {
  const host = await room(t, { ids: ['a'] });
  const guest = await connect(t, host, 'b');
  start(host);
  deliver(host, guest);
  guest.game.ui.setScoreboardVisible(true);
  const frame = clock(t, guest);
  frame();
  const state = structuredClone(host.game.teamState);
  state.members = [['a', 0], ['b', 0]];
  guest.game._onEventMessage('a', { type: MSG.TEAM_STATE, state });
  frame();
  const body = rows(guest, '#scoreboard-body');
  assert.match(body[0], /Azul/);
  assert.deepEqual(body.slice(1, 3).map((row) => /Ana|Bia/.test(row)), [true, true]);
});

test('corrida: quem sai da partida some do placar agrupado', async (t) => {
  const host = await match(t);
  const frame = clock(t, host);
  frame();
  drop(host, 'b');
  frame();
  const body = rows(host, '#scoreboard-body');
  assert.equal(body.filter((row) => row.startsWith('Bia')).length, 0);
  assert.equal(body.length, 5);
});

test('Nunca: sem times, o placar não tem linha de título', async (t) => {
  const host = await match(t, { ids: ['a', 'b'], teams: null });
  host.game._refreshScoreboard();
  const body = rows(host, '#scoreboard-body');
  assert.equal(body.length, 2);
  assert.doesNotMatch(body.join(' '), /Azul|Âmbar/);
});

test('cuidado: nome de jogador entra como texto no placar, na sala e na tela final', async (t) => {
  const host = await room(t, { ids: ['a'] });
  host.game.net.connections.set('b', {});
  host.game._onEventMessage('b', { type: MSG.HELLO, name: '<b id=x>' });
  const injected = () => host.menu.document.querySelectorAll('#x').length;
  assert.equal(injected(), 0);
  assert.ok(oneLine(host.$('#lobby-players-list')).includes('<b id=x>'));
  start(host);
  host.game._refreshScoreboard();
  host.game._hostEndMatch();
  assert.equal(injected(), 0);
  assert.ok(oneLine(host.$('#match-end-body')).includes('<b id=x>'));
});

// ---- Tela final ----

test('comp. 11: a tela final mostra o resultado do time e o vencedor primeiro', async (t) => {
  for (const [label, scorer, line, order] of [
    ['time local vence', 'a', '🏆 Time Azul venceu por 12 a 0', ['Ana', 'Caio', 'Bia', 'Duda']],
    ['time rival vence', 'b', '🏆 Time Âmbar venceu por 12 a 0', ['Bia', 'Duda', 'Ana', 'Caio']],
  ]) {
    await t.test(label, async (sub) => {
      const host = await match(sub);
      score(host, scorer, 12);
      host.game._hostEndMatch();
      assert.equal(oneLine(host.$('#match-end-winner')), line);
      const names = oneLine(host.$('#match-end-body')).match(/Ana|Bia|Caio|Duda/g);
      assert.deepEqual([names.slice(0, 2).sort(), names.slice(2).sort()], [order.slice(0, 2), order.slice(2)]);
    });
  }
});

test('comp. 11: o convidado mostra o resultado que o host mandou', async (t) => {
  const host = await room(t, { ids: ['a'] });
  const guest = await connect(t, host, 'b');
  start(host);
  deliver(host, guest);
  guest.game._onEventMessage('a', {
    type: MSG.MATCH_END, winnerId: null,
    rankings: [{ id: 'a', name: 'Ana', teamId: 0, kills: 0, deaths: 0, damageDealt: 0 }],
    teamResult: { winnerTeam: 0, points: [8, 8], lockedCounts: [1, 2], decidedBy: 'fewer_players' },
  });
  assert.equal(oneLine(guest.$('#match-end-winner')), '🏆 Time Azul venceu no desempate (8 a 8): tinha menos jogadores');
});

test('Nunca: sem times, a tela final é a de hoje', async (t) => {
  const host = await match(t, { ids: ['a', 'b'], teams: null });
  player(host, 'b').kills = 3;
  host.game._hostEndMatch();
  assert.equal(oneLine(host.$('#match-end-winner')), '🏆 Vencedor: Bia (3 kills · 0 dano)');
  assert.equal(rows(host, '#match-end-body').length, 2);
});

// ---- Marcadores ----

test('comp. 9: o aliado tem losango na cor do time, visível através das paredes', (t) => {
  const scene = markerScene(t);
  scene.update();
  const ally = scene.only('c');
  assert.equal(ally.material.depthTest, false);
  assert.equal(ally.material.color.getHex(), BLUE.hex);
  assert.deepEqual(tips(ally), { top: 1, bottom: 1 });
});

test('comp. 9 e Nunca: o rival tem triângulo invertido na cor do time dele, escondido por paredes', (t) => {
  const scene = markerScene(t);
  scene.update();
  const rival = scene.only('b');
  assert.equal(rival.material.depthTest, true);
  assert.equal(rival.material.color.getHex(), AMBER.hex);
  assert.equal(tips(rival).bottom, 1);
  assert.ok(tips(rival).top >= 2, 'o topo é um lado, não uma ponta');
});

test('comp. 9: o marcador fica acima do jogador e desce quando ele agacha', (t) => {
  const scene = markerScene(t);
  scene.players.get('c').y = 3;
  scene.update();
  const standing = centerY(scene.only('c'));
  assert.ok(Math.abs(standing - 5.5) < 0.35, `altura ${standing}`);
  scene.players.get('c').crouching = true;
  scene.update();
  assert.ok(centerY(scene.only('c')) < standing - 0.4);
});

test('comp. 9 e Nunca: rival invisível não tem marcador e ele volta quando aparece', async (t) => {
  for (const flag of ['cloakInvisible', 'chaosInvisible']) {
    await t.test(flag, (sub) => {
      const scene = markerScene(sub);
      scene.update();
      scene.players.get('b')[flag] = true;
      scene.update();
      assert.deepEqual([scene.at('b').length, scene.markers().length], [0, 1]);
      scene.players.get('b')[flag] = false;
      scene.update();
      assert.equal(scene.at('b').length, 1);
    });
  }
});

test('comp. 9: jogador morto e jogador local não têm marcador', (t) => {
  const scene = markerScene(t);
  scene.players.get('b').alive = false;
  scene.players.get('c').alive = false;
  scene.update();
  assert.equal(scene.markers().length, 0);
  scene.players.get('c').alive = true;
  scene.update();
  assert.deepEqual([scene.at('a').length, scene.markers().length], [0, 1]);
});

test('comp. 9: sem times, como no Mapa de Teste, não há marcador', (t) => {
  const scene = markerScene(t);
  scene.update(null);
  assert.equal(scene.markers().length, 0);
  scene.update();
  scene.update(null);
  assert.equal(scene.markers().length, 0);
});

test('comp. 15: o marcador muda de forma e cor na mesma chamada em que o time muda', (t) => {
  const scene = markerScene(t);
  scene.update();
  scene.players.get('b').teamId = 0;
  scene.players.get('c').teamId = 1;
  scene.update(stateOf([['a', 0], ['b', 0], ['c', 1]]));
  const [ally, rival] = [scene.only('b'), scene.only('c')];
  assert.deepEqual([ally.material.depthTest, ally.material.color.getHex()], [false, BLUE.hex]);
  assert.deepEqual([rival.material.depthTest, rival.material.color.getHex()], [true, AMBER.hex]);
  assert.deepEqual([tips(ally).top, tips(rival).top >= 2], [1, true]);
});

test('corrida: o jogador sai e o marcador dele some na mesma chamada', (t) => {
  const scene = markerScene(t);
  scene.update();
  scene.players.delete('b');
  scene.update(stateOf([['a', 0], ['c', 0]]));
  assert.deepEqual([scene.markers().length, scene.at('c').length], [1, 1]);
});

test('Nunca: os quadros seguintes não criam objeto, geometria nem material', (t) => {
  const scene = markerScene(t);
  const resources = () => {
    const found = new Set();
    scene.world.group.traverse((object) => {
      for (const part of [object, object.geometry, object.material]) if (part) found.add(part.uuid);
    });
    return found;
  };
  scene.update();
  scene.players.get('b').alive = false;
  scene.update();
  scene.players.get('b').alive = true;
  scene.update();
  const first = resources();
  for (let frame = 0; frame < 30; frame++) {
    scene.players.get('b').alive = frame % 2 === 0;
    scene.players.get('c').x = 10 + frame;
    scene.update();
  }
  assert.deepEqual([...resources()].filter((uuid) => !first.has(uuid)), []);
});

test('Nunca: numa sala 4 x 4 cheia são 7 marcadores', (t) => {
  mountMenu(t);
  const { world, markers } = realWorld();
  const list = Array.from({ length: 8 }, (_, i) => actor(`p${i}`, i % 2, i * 3, { isLocal: i === 0 }));
  const players = new Map(list.map((p) => [p.id, p]));
  world.updateTeamMarkers(players, list[0], stateOf(list.map((p) => [p.id, p.teamId]), { size: 4 }));
  assert.equal(markers().length, 7);
});

test('comp. 9 e 15: o quadro do jogo atualiza os marcadores com os jogadores e o teamState', async (t) => {
  const host = await match(t);
  const calls = [];
  host.world.updateTeamMarkers = (...args) => calls.push(args);
  clock(t, host)();
  const [players, local, state] = calls.at(-1) ?? [];
  assert.equal(players, host.game.players);
  assert.equal(local, host.game.localPlayer);
  assert.equal(state, host.game.teamState);
});

test('corrida: sair da partida ou Jogar Novamente tira os marcadores da cena', async (t) => {
  for (const [label, act] of [
    ['sair', (host) => host.game._leaveMatch()],
    ['Jogar Novamente', (host) => { host.game._hostEndMatch(); host.game._hostRematchToMapVote(); }],
  ]) {
    await t.test(label, async (sub) => {
      const host = await match(sub);
      const { world, markers } = realWorld();
      host.world.updateTeamMarkers = (...args) => world.updateTeamMarkers(...args);
      const frame = clock(sub, host);
      frame();
      assert.equal(markers().length, 3);
      act(host);
      frame();
      assert.equal(markers().length, 0);
    });
  }
});

// ---- Zona Móvel e CTF ----

const zoneState = (extra = {}) => ({
  objective: 'zone', scores: [['a', 99]], leaderId: null, winnerId: null, zone: { x: 0, y: 0, z: 0 }, next: null,
  holderId: null, holderTeam: null, contested: false, movesInMs: 20_000, ...extra,
});

async function zoneMatch(t, options = {}) {
  const host = await match(t, { objective: 'zone', ...options });
  const { world, markers } = realWorld();
  host.world.updateZoneMarker = (...args) => world.updateZoneMarker(...args);
  const show = (state) => {
    host.game.objective.apply(state);
    host.game.objective.zone.updateView();
  };
  const badge = () => oneLine(host.$('#hud-flag-state'));
  return { host, show, badge, markers };
}

const zoneColors = (markers) => [...new Set(markers().map((mesh) => mesh.material.color.getHex()))];

test('comp. 12: a zona usa a cor do time que domina e branco se está livre', async (t) => {
  const zone = await zoneMatch(t);
  for (const [label, extra, hex] of [
    ['livre', {}, 0xffffff],
    ['meu time', { holderId: 'a', holderTeam: 0 }, BLUE.hex],
    ['aliado', { holderId: 'c', holderTeam: 0 }, BLUE.hex],
    ['rival', { holderId: 'b', holderTeam: 1 }, AMBER.hex],
  ]) {
    await t.test(label, () => {
      zone.show(zoneState(extra));
      assert.deepEqual(zoneColors(zone.markers), [hex]);
    });
  }
});

test('comp. 12: o amarelo da disputa pisca e a cor do time Âmbar não', async (t) => {
  const zone = await zoneMatch(t);
  let now = 100_000;
  t.mock.method(performance, 'now', () => now);
  const looks = (extra) => {
    zone.show(zoneState(extra));
    const seen = new Set();
    const colors = new Set();
    for (let frame = 0; frame < 40; frame++) {
      now += 50;
      zone.host.game._gameTimeMs = now;
      zone.host.game.objective.zone.updateView();
      const meshes = zone.markers();
      meshes.forEach((mesh) => colors.add(mesh.material.color.getHex()));
      seen.add(meshes.map((mesh) => `${mesh.material.color.getHex()}:${mesh.material.opacity}`).join());
    }
    return { states: seen.size, colors: [...colors] };
  };
  const contested = looks({ contested: true });
  assert.ok(contested.states > 1, 'a disputa pisca');
  assert.ok(contested.colors.some((hex) => sameHue([hex >> 16, (hex >> 8) & 255, hex & 255], 48)), 'é amarelo');
  assert.equal(looks({ holderId: 'b', holderTeam: 1 }).states, 1);
});

test('comp. 12: o selo diz quem domina e mostra os pontos do time local', async (t) => {
  const zone = await zoneMatch(t);
  score(zone.host, 'c', 12);
  for (const [extra, expected] of [
    [{ holderId: 'c', holderTeam: 0 }, 'Seu time domina'],
    [{ holderId: 'b', holderTeam: 1 }, 'Time Âmbar domina'],
    [{}, 'Zona livre'],
    [{ contested: true }, 'Zona disputada'],
  ]) {
    await t.test(expected, () => {
      zone.show(zoneState(extra));
      assert.ok(zone.badge().includes(expected), zone.badge());
      assert.match(zone.badge(), /\b12 pts/);
    });
  }
});

test('comp. 15: o selo da zona muda na hora em que os pontos do time mudam', async (t) => {
  const zone = await zoneMatch(t);
  const frame = clock(t, zone.host);
  zone.show(zoneState());
  score(zone.host, 'a', 7);
  frame();
  assert.match(zone.badge(), /\b7 pts/);
});

test('Nunca: sem times, o selo e a zona são os de hoje', async (t) => {
  const zone = await zoneMatch(t, { teams: null });
  zone.show(zoneState({ holderId: 'a' }));
  assert.match(zone.badge(), /Você domina · muda em 20 s · 99 pts/);
  assert.deepEqual(zoneColors(zone.markers), [0x22c55e]);
});

test('comp. 13: no CTF com times, o selo mostra os pontos do time local', async (t) => {
  const host = await match(t, { objective: 'ctf' });
  score(host, 'c', 12);
  host.game.flagState = { carrierId: null, position: { x: 0, y: 4.7, z: 0 }, dropped: false, scores: [['a', 3]] };
  host.game._updateFlagDisplay();
  assert.match(oneLine(host.$('#hud-flag-state')), /\b12 pts/);
});

// ---- Aviso de troca de time ----

test('comp. 14: só o jogador que muda de time lê o aviso', async (t) => {
  const host = await room(t, { ids: ['a'] });
  const guest = await connect(t, host, 'b');
  join(host, 'c');
  start(host);
  deliver(host, guest);
  const status = () => oneLine(guest.$('#hud-net-status'));
  const frame = clock(t, guest);
  frame();
  const send = (members, points = [0, 0]) => {
    guest.game._onEventMessage('a', { type: MSG.TEAM_STATE, state: stateOf(members, { points }) });
    frame();
  };
  assert.doesNotMatch(status(), /mudou para o time/, 'entrar não é mudar');
  send([['a', 0], ['b', 1], ['c', 1]], [4, 0]);
  assert.doesNotMatch(status(), /mudou para o time/, 'outro jogador mudou');
  send([['a', 0], ['c', 1], ['b', 0]], [4, 0]);
  assert.equal(status(), 'Você mudou para o time Azul');
});

// ---- Registro de eliminações e contraste ----

function killNames(host) {
  host.game.ui.addKillFeed('Ana', 'Bia', false, 'AK-47');
  const item = host.$('#kill-feed').children[0];
  return ['Ana', 'Bia'].map((name) => item.querySelectorAll('strong, span').find((el) => oneLine(el) === name));
}

test('comp. 16 e 17: cada eliminação real mostra os nomes na cor do time, com contraste', async (t) => {
  const host = await match(t);
  Object.assign(player(host, 'b'), { x: 0, z: 0, spawnProtectionTimer: 0 });
  host.game._hostProcessHit('a', 'b', 500, false, false, 'ak47');
  const item = host.$('#kill-feed').children[0];
  for (const [name, color] of [['Ana', BLUE], ['Bia', AMBER]]) {
    const element = item.querySelectorAll('strong, span').find((el) => oneLine(el) === name);
    const [rgb] = textColors(element);
    assert.ok(rgb && sameHue(rgb, color.hue), `${name}: ${rgb}`);
    assert.ok(contrast(rgb, toRgb(BACKGROUND)) >= 4.5, `${name}: ${contrast(rgb, toRgb(BACKGROUND))}`);
  }
});

test('comp. 17: as 8 cores de texto têm contraste de 4,5 para 1 ou mais', async (t) => {
  for (const colorId of COLOR_IDS) {
    await t.test(colorId, (sub) => {
      const menu = mountMenu(sub);
      menu.ui.updateTeams(stateOf(FOUR, { colorId }), 'a');
      const colors = textColors(menu.$('#hud-team-score'));
      assert.ok(colors.length >= 2, 'o placar do topo declara a cor dos dois times');
      for (const rgb of colors) assert.ok(contrast(rgb, toRgb(BACKGROUND)) >= 4.5, `${colorId}: ${rgb}`);
    });
  }
});

test('Nunca: sem times, o registro de eliminações não ganha cor', async (t) => {
  const host = await match(t, { ids: ['a', 'b'], teams: null });
  assert.deepEqual(killNames(host).flatMap(textColors), []);
});

// ---- Pedidos da revisão ----

test('corrida: depois de Jogar Novamente o placar do topo fica escondido até a partida seguinte', async (t) => {
  const host = await room(t, { ids: ['a'] });
  const guest = await connect(t, host, 'b');
  join(host, 'c');
  start(host);
  deliver(host, guest);
  const frames = [clock(t, host), clock(t, guest)];
  const shown = () => [host, guest].map((peer) => isVisible(peer.$('#hud-team-score')));
  const settle = () => {
    deliver(host, guest);
    frames.forEach((frame) => frame());
  };
  settle();
  assert.deepEqual(shown(), [true, true]);

  host.game._hostEndMatch();
  host.game._hostRematchToMapVote();
  settle();
  assert.deepEqual(shown(), [false, false], 'na votação');
  join(host, 'd');
  settle();
  assert.deepEqual(shown(), [false, false], 'alguém entra');
  drop(host, 'c');
  settle();
  assert.deepEqual(shown(), [false, false], 'alguém sai');

  host.game._hostFinishMapVote();
  settle();
  assert.deepEqual(shown(), [true, true], 'partida seguinte');
});

test('comp. 14: o aviso de troca fica com um PONG 2 s depois e o ping volta depois de 4 s', async (t) => {
  const host = await room(t, { ids: ['a'] });
  const guest = await connect(t, host, 'b');
  start(host);
  deliver(host, guest);
  const status = () => oneLine(guest.$('#hud-net-status'));
  const pongAfter = (ms) => {
    guest.game._gameTimeMs += ms;
    guest.game._onEventMessage('a', { type: MSG.PONG, t: performance.now() });
  };
  const frame = clock(t, guest);
  frame();
  guest.game._onEventMessage('a', { type: MSG.TEAM_STATE, state: stateOf([['a', 0], ['b', 0]]) });
  frame();
  assert.equal(status(), 'Você mudou para o time Azul');
  pongAfter(2000);
  assert.equal(status(), 'Você mudou para o time Azul');
  pongAfter(2100);
  assert.match(status(), /^Conectado ao host · \d+ ms$/);
});

test('cuidado: World.dispose libera a geometria e o material do aliado e do rival, mesmo sem uso', (t) => {
  const scene = markerScene(t);
  scene.update();
  const ally = scene.only('c');
  const rival = scene.only('b');
  const resources = {
    'geometria do aliado': ally.geometry, 'material do aliado': ally.material,
    'geometria do rival': rival.geometry, 'material do rival': rival.material,
  };
  const disposed = new Set();
  for (const [label, resource] of Object.entries(resources)) resource.addEventListener('dispose', () => disposed.add(label));
  // Ninguém é rival: nenhuma malha usa os recursos do triângulo.
  scene.players.get('b').teamId = 0;
  scene.update(stateOf([['a', 0], ['b', 0], ['c', 0]]));
  scene.world.dispose();
  assert.deepEqual([...disposed].sort(), Object.keys(resources).sort());
});

test('comp. 9: o marcador do rival some na névoa (material com fog)', (t) => {
  const scene = markerScene(t);
  scene.update();
  assert.equal(scene.only('b').material.fog, true);
});

// ---- Visão do rival ----

test('comp. 9: o rival com inSight false não tem marcador; o aliado aparece sempre', async (t) => {
  for (const [label, inSight, expected] of [['sem o campo', undefined, 1], ['true', true, 1], ['false', false, 0]]) {
    await t.test(label, (sub) => {
      const scene = markerScene(sub);
      Object.assign(scene.players.get('b'), { inSight });
      Object.assign(scene.players.get('c'), { inSight: false });
      scene.update();
      assert.deepEqual([scene.at('b').length, scene.at('c').length], [expected, 1]);
    });
  }
});

// Câmera na origem olhando para -z, com o rival "b" a 10 m.
async function sightMatch(t, options) {
  const host = await match(t, { ids: ['a', 'b'], ...options });
  host.game._updateRemotePlayers = Game.prototype._updateRemotePlayers;
  host.game.camera.position.set(0, 1.6, 0);
  const rival = player(host, 'b');
  Object.assign(rival, { x: 0, y: 0, z: -10 });
  const look = (obstacles = []) => {
    const colliders = buildCollidersFromMap({ ...openMap('arena'), obstacles });
    host.world.getColliders = () => colliders;
    host.game._updateRemotePlayers(1000, 1 / 60);
  };
  return { host, rival, look };
}

const WALL = { x: 0, y: 3, z: -5, w: 8, h: 6, d: 1 };

test('comp. 9: o jogo grava inSight false com um muro na frente do rival e true sem o muro', async (t) => {
  const { rival, look } = await sightMatch(t);
  look([WALL]);
  assert.equal(rival.inSight, false);
  look();
  assert.equal(rival.inSight, true);
});

test('comp. 9: o spotMarker fica escondido em quem tem time e continua como hoje sem time', async (t) => {
  for (const [label, teams, teamId, expected] of [
    ['time 0', { size: 2, colorId: 'blue' }, 0, false],
    ['time 1', { size: 2, colorId: 'blue' }, 1, false],
    ['sem time', null, null, true],
  ]) {
    await t.test(label, async (sub) => {
      const { rival, look } = await sightMatch(sub, { teams });
      rival.teamId = teamId;
      assert.ok(rival.spotMarker, 'o jogador tem spotMarker');
      rival.spotMarker.visible = true;
      look();
      assert.equal(rival.spotMarker.visible, expected);
    });
  }
});

test('comp. 9: o triângulo do rival fica acima da placa de nome', async (t) => {
  for (const crouching of [false, true]) {
    await t.test(crouching ? 'agachado' : 'em pé', async (sub) => {
      const { host, rival, look } = await sightMatch(sub);
      const { world, markers } = realWorld();
      rival.crouching = crouching;
      for (let frame = 0; frame < 60; frame++) look();
      world.updateTeamMarkers(host.game.players, host.game.localPlayer, host.game.teamState);
      rival.meshGroup.updateMatrixWorld(true);
      const plateTop = new THREE.Vector3(0, 0.5, 0).applyMatrix4(new THREE.Matrix4().compose(
        rival.nameTag.getWorldPosition(new THREE.Vector3()), new THREE.Quaternion(),
        rival.nameTag.getWorldScale(new THREE.Vector3()))).y;
      const [marker] = markers();
      const bottom = new THREE.Box3().setFromObject(marker).min.y;
      assert.ok(bottom >= plateTop, `marcador em ${bottom}, placa até ${plateTop}`);
    });
  }
});

// ---- README ----

test('comp. 19: o README explica tamanho, distribuição, pontos, desempate e cores', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  for (const pattern of [/\btimes?\b/i, /4 ?x ?4/i, /distribu|time com menos/i, /pontos/i, /desempate/i, /cor(es)?\b/i]) {
    assert.match(readme, pattern);
  }
});
