// Task 12: entrada direta pelo link de convite. UI real sobre o index.html, Game real e rede falsa.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';
import {
  PROFILE_KEY, createFakeDocument, createStorage, installGlobals, isVisible, readIndexHtml,
} from './fake_menu_dom.js';
import { MATCH, PLAYER, WEAPONS } from '../src/config.js';
import { StateInterpolator, SyncScheduler } from '../src/network/sync.js';
import { RuleVoteRound } from '../src/rule_vote.js';
import { Weapon } from '../src/weapon.js';

const PEER_MODULE = 'data:text/javascript,export default function Peer(...args) { return new globalThis.FakePeer(...args); }';
register(`data:text/javascript,export async function resolve(name, context, next) { return name === 'peerjs'
  ? { url: ${JSON.stringify(PEER_MODULE)}, shortCircuit: true } : next(name, context); }`);
const { Game } = await import('../src/game.js');
const { PeerNetwork } = await import('../src/network/peer.js');
const { UI } = await import('../src/ui.js');

class Emitter {
  handlers = {};
  on(type, listener) { (this.handlers[type] ??= []).push(listener); }
  emit(type, value) { for (const listener of this.handlers[type] ?? []) listener(value); }
}

class FakeConnection extends Emitter {
  constructor(peer, label) { super(); Object.assign(this, { peer, label, open: false, messages: [] }); }
  send(message) { this.messages.push(message); }
  close() { if (this.closed) return; this.closed = true; this.open = false; this.emit('close'); }
}

class FakePeer extends Emitter {
  static created = [];
  constructor() { super(); this.links = []; this.destroyed = false; FakePeer.created.push(this); }
  connect(id, { label }) { const link = new FakeConnection(id, label); this.links.push(link); return link; }
  destroy() { this.destroyed = true; for (const link of this.links) link.close(); }
  openLinks() { for (const link of this.links) { link.open = true; link.emit('open'); } }
}

// Import dinâmico: sem o módulo, cada teste falha com o motivo.
const inviteModule = await import('../src/invite_entry.js').catch((error) => ({ loadError: error }));

const CODE = 'D-ABC234';
const ORIGIN = 'https://jogo.test';
const INVITE_PIECES = ['#invite-name', '#invite-status', '#invite-room-code', '#btn-invite-join', '#btn-invite-menu'];

// Só as regras `display: none` fora de @media: é assim que o CSS pode esconder peças por `is-invite`.
const HIDING_SELECTORS = ['style.css', 'menu.css', 'urna_windows.css'].flatMap((file) => {
  const css = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@[\w-]+[^{;]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /display\s*:\s*none/.test(body))
    .flatMap(([, selectors]) => selectors.split(',').map((selector) => selector.trim()))
    .filter((selector) => !/::|[+~]|:(?!not\(|checked)/.test(selector));
});

function matchesCompound(element, compound) {
  const negated = [...compound.matchAll(/:not\(([^)]*)\)/g)].map((found) => found[1]);
  const rest = compound.replace(/:not\([^)]*\)/g, '');
  return (!rest || rest === '*' || element.matches(rest)) && !negated.some((part) => element.matches(part));
}

function matchesSelector(element, chain) {
  if (!matchesCompound(element, chain.at(-1))) return false;
  if (chain.length === 1) return true;
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (matchesSelector(node, chain.slice(0, -1))) return true;
  }
  return false;
}

function shown(element) {
  if (!isVisible(element)) return false;
  for (let node = element; node; node = node.parentElement) {
    if (HIDING_SELECTORS.some((selector) => matchesSelector(node, selector.split(/\s*>\s*|\s+/)))) return false;
  }
  return true;
}

const stub = (values = {}) => new Proxy(values, { get: (target, key) => (key in target ? target[key] : () => {}) });
const settle = () => new Promise((resolve) => setImmediate(resolve));

function fakeAddress(path) {
  const location = {};
  const goTo = (url) => {
    const next = new URL(url, location.href ?? ORIGIN);
    for (const key of ['href', 'origin', 'protocol', 'host', 'hostname', 'pathname', 'search', 'hash']) {
      location[key] = next[key];
    }
  };
  goTo(path);
  const history = {
    state: null, replaced: 0, pushed: 0,
    replaceState(state, title, url) { this.replaced += 1; if (url != null) goTo(String(url)); },
    pushState() { this.pushed += 1; },
  };
  return { location, history };
}

// Abre a página no endereço dado, na ordem do contrato: UI, convite, ações da tela e `open()`.
function openPage(t, { path = `/arena/?room=${CODE}`, profile, storage = createStorage(profile), realNetwork = false, brokenPreview = false } = {}) {
  if (inviteModule.loadError) throw inviteModule.loadError;
  const { location, history } = fakeAddress(path);
  const document = createFakeDocument(readIndexHtml());
  const copied = [];
  installGlobals(t, {
    document, localStorage: storage, location, history,
    navigator: { clipboard: { writeText: async (text) => { copied.push(text); } } },
    window: {
      location, history, localStorage: storage, addEventListener() {}, innerWidth: 1280, innerHeight: 720,
      matchMedia: () => ({ matches: true, addEventListener() {} }),
    },
  });
  const $ = (selector) => {
    const found = document.querySelector(selector);
    if (!found) throw new Error(`sem elemento ${selector} na página`);
    return found;
  };
  // O DOM falso não tem `select` nem `blur`.
  for (const input of document.querySelectorAll('input')) Object.assign(input, { select() {}, blur() {} });
  const feed = $('#kill-feed');
  feed.prepend = (node) => { node.parentElement = feed; feed.childNodes.unshift(node); };

  const ui = new UI();
  const invite = new inviteModule.InviteEntry({ ui, location, history });
  const connections = [];
  const sent = [];
  const joins = [];
  const preview = { on: false };
  const game = Object.assign(Object.create(Game.prototype), {
    isHost: false, inMatch: false, running: false, _roomMode: 'democracy', _matchObjective: 'deathmatch',
    _matchEnded: false, _isTestMode: false, _matchDurationMin: 5, _matchRemainingSec: 300, _gameTimeMs: 100_000,
    nextMatch: new Proxy({}, { get: () => () => {} }), _ruleRound: new RuleVoteRound(), _ruleVoteOpen: false, _ruleVoteState: null, _ruleRequestCooldowns: new Map(),
    _chaosEffects: {}, _chaosPhysics: PLAYER, _bannedWeapons: new Set(), _swapCooldowns: new Map(),
    _hostLastShotTime: new Map(), _hostAmmo: new Map(), _firePatches: new Map(), _smokeClouds: new Map(),
    _pendingExplosions: [], _mapVotes: new Map(), _lobbyPlayers: new Map(), _lobbyPhase: null,
    equippedUtilities: ['frag', 'flash'], activeLoadoutSlot: 'primary',
    _grenadeCooldowns: { frag: 0, smoke: 0, flash: 0, molotov: 0, recursion: 0 },
    players: new Map(), localPlayer: null, mapData: { id: 'menu', name: 'menu' }, weapon: new Weapon(WEAPONS.ak47),
    loadout: { ...MATCH.DEFAULT_LOADOUT }, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
    renderer: stub(), ui, invite, audio: stub(), input: stub({ isLocked: false }),
    world: stub({ playerShadows: stub(), hunter: null, company: null, hurricane: null, rockets: new Map(), grenades: new Map() }),
    interpolator: new StateInterpolator(), syncScheduler: new SyncScheduler(),
    net: stub({
      connections: new Map(), localId: 'guest', hasConnectedPeers: () => false,
      joinRoom: (code) => new Promise((resolve, reject) => {
        connections.push({
          code,
          accept: () => resolve({ roomCode: code, peerId: 'guest', mode: 'democracy' }),
          fail: (message, type) => reject(Object.assign(new Error(message), { type })),
        });
      }),
      broadcastEvent: (message) => { sent.push(message); },
    }),
    _loadMap() {}, _positionMenuCamera() {}, _spawnLocalDeathRagdoll() {},
    _setCustomizePreview(open) { preview.on = Boolean(open); },
  });
  // A tela 3D de verdade, sem contexto WebGL.
  if (brokenPreview) {
    delete game._setCustomizePreview;
    $('#cust-preview-canvas').getContext = () => null;
  }
  if (realNetwork) {
    // Rede real e as ligações reais do Game, com `onError`.
    FakePeer.created = [];
    installGlobals(t, { FakePeer });
    game.net = new PeerNetwork();
    let opened = false;
    const open = invite.open.bind(invite);
    invite.open = () => { opened = true; open(); };
    game._setupBindings();
    if (!opened) invite.open();
  } else {
    ui.bindCallbacks({
      onCreateRoom() {},
      onStartTestRange() {},
      onJoinRoom: (options) => { joins.push(options); return game._joinRoom(options); },
      onCustomizeToggle: (open) => game._setCustomizePreview(open),
      onLobbyLeave: () => game._leaveMatch(),
      onLeave: () => game._leaveMatch(),
    });
    invite.open();
  }
  return { $, document, ui, game, invite, location, history, storage, connections, joins, sent, preview, copied };
}

const overlay = (page) => page.$('#customize-overlay');
const inviteOpen = (page) => shown(overlay(page)) && overlay(page).classList.contains('is-invite');
const profileOf = (page) => JSON.parse(page.storage.getItem(PROFILE_KEY) ?? '{}');
const statusText = (page) => page.$('#invite-status').textContent;
const paramsOf = (page) => new URLSearchParams(page.location.search);
const hasCodeInAddress = (page) => paramsOf(page).has('room') || paramsOf(page).has('sala');
const pressEnter = (page) => page.$('#invite-name').dispatch('keydown', { key: 'Enter' });
const join = (page) => page.$('#btn-invite-join').click();

function chooseCosmetic(page, tab) {
  page.$(`[data-cust-tab="${tab}"]`).click();
  const card = page.$('#cust-grid').querySelectorAll('[data-cust-value]').find((c) => !c.classList.contains('selected'));
  const value = card.getAttribute('data-cust-value');
  card.click();
  return value;
}

async function enterRoom(page) {
  join(page);
  page.connections.at(-1).accept();
  await settle();
}

test('T-12 comp. 1: com ?room ou ?sala abre o convite, sem menu nem etapas', async (t) => {
  for (const [query, code] of [
    ['room=D-ABC234', 'D-ABC234'], ['sala=C-XYZ789', 'C-XYZ789'],
    ['room=d-abc234', 'D-ABC234'], ['sala=%20%20n-abc234%20%20', 'N-ABC234'], ['room=+d-abc234+', 'D-ABC234'],
  ]) {
    await t.test(query, (sub) => {
      const page = openPage(sub, { path: `/arena/?${query}` });
      assert.equal(page.invite.active, true);
      assert.equal(page.invite.code, code);
      assert.equal(inviteOpen(page), true);
      assert.equal(shown(page.$('#menu-screen')), false);
      assert.equal(shown(page.$('#menu-steps')), false);
      assert.equal(page.$('#invite-room-code').textContent, code);
    });
  }
});

test('T-12 comp. 2: título, código, nome salvo no topo, abas de aparência e prévia 3D', (t) => {
  const page = openPage(t, { profile: { name: 'Ana' } });
  const titles = overlay(page).querySelectorAll('h2').filter(shown).map((h) => h.textContent.trim());
  assert.deepEqual(titles, ['Você foi convidado!']);
  assert.equal(shown(page.$('#invite-room-code')), true);
  assert.equal(page.$('#invite-room-code').textContent, CODE);
  assert.equal(shown(page.$('#invite-name')), true);
  assert.equal(page.$('#invite-name').value, 'Ana');
  assert.equal(page.$('#invite-name').getAttribute('maxlength'), '16');
  const order = overlay(page).querySelectorAll('input, [data-cust-tab]').map((element) => element.id);
  assert.equal(order[0], 'invite-name');
  assert.equal(page.preview.on, true);
  page.$('[data-cust-tab="headgear"]').click();
  assert.equal(page.$('[data-cust-tab="headgear"]').classList.contains('active'), true);
  assert.equal(page.$('#cust-grid').querySelectorAll('[data-cust-value]').length > 0, true);
});

test('T-12 comp. 3: há Entrar na sala e Ir para o menu; Cancelar e Salvar não aparecem', (t) => {
  const page = openPage(t);
  assert.equal(shown(page.$('#btn-invite-join')), true);
  assert.equal(shown(page.$('#btn-invite-menu')), true);
  assert.match(page.$('#btn-invite-join').textContent, /Entrar na sala/);
  assert.match(page.$('#btn-invite-menu').textContent, /Ir para o menu/);
  assert.equal(page.$('#btn-invite-join').classList.contains('urna-key-green'), true);
  assert.equal(page.$('#btn-invite-menu').classList.contains('urna-key-white'), true);
  assert.equal(shown(page.$('#btn-cancel-customize')), false);
  assert.equal(shown(page.$('#btn-close-customize')), false);
});

test('T-12 comp. 4: a tecla e o Enter salvam nome e aparência e entram na sala do link', async (t) => {
  for (const [label, confirm] of [['tecla', join], ['Enter no nome', pressEnter]]) {
    await t.test(label, async (sub) => {
      const page = openPage(sub);
      page.$('#invite-name').value = 'Bia';
      const headgear = chooseCosmetic(page, 'headgear');
      confirm(page);
      assert.equal(page.connections.length, 1);
      assert.equal(page.connections[0].code, CODE);
      assert.equal(page.joins[0].name, 'Bia');
      assert.equal(page.joins[0].appearance.headgear, headgear);
      assert.equal(profileOf(page).name, 'Bia');
      assert.equal(profileOf(page).appearance.headgear, headgear);
      assert.equal(page.$('#player-name').value, 'Bia');
      page.connections[0].accept();
      await settle();
      assert.equal(shown(page.$('#lobby-overlay')), true);
      assert.equal(shown(overlay(page)), false);
      assert.equal(shown(page.$('#menu-screen')), false);
      assert.equal(page.invite.active, false);
      assert.equal(page.preview.on, false);
      assert.equal(page.sent[0].name, 'Bia');
    });
  }
});

test('T-12 comp. 4: nome vazio ou só com espaços vira Jogador', async (t) => {
  for (const name of ['', '    ']) {
    await t.test(JSON.stringify(name), (sub) => {
      const page = openPage(sub, { profile: { name: 'Ana' } });
      page.$('#invite-name').value = name;
      join(page);
      assert.equal(page.joins[0].name, 'Jogador');
    });
  }
});

test('T-12 comp. 4: uma partida já começada tira o convite da tela', async (t) => {
  const page = openPage(t);
  await enterRoom(page);
  page.ui.showGame(CODE, WEAPONS.ak47, 'democracy');
  assert.equal(shown(overlay(page)), false);
  assert.equal(shown(page.$('#hud')), true);
});

test('T-12 comp. 5: na conexão a tecla desativa, a mensagem aparece e nada conecta de novo', (t) => {
  const page = openPage(t);
  join(page);
  assert.equal(page.$('#btn-invite-join').disabled, true);
  assert.equal(shown(page.$('#invite-status')), true);
  assert.equal(statusText(page), `Conectando à sala ${CODE}...`);
  join(page);
  pressEnter(page);
  pressEnter(page);
  page.$('#btn-invite-join').dispatch('click');
  assert.equal(page.connections.length, 1);
  assert.equal(inviteOpen(page), true);
});

test('T-12 comp. 5: Enter seguido de clique cria uma conexão só', (t) => {
  const page = openPage(t);
  pressEnter(page);
  join(page);
  pressEnter(page);
  assert.equal(page.connections.length, 1);
});

test('T-12 comp. 6: a falha mantém janela, escolhas e prévia, e a nova tentativa entra', async (t) => {
  const page = openPage(t);
  page.$('#invite-name').value = 'Caio';
  const outfit = chooseCosmetic(page, 'outfit');
  join(page);
  page.connections[0].fail('sala não encontrada');
  await settle();
  assert.equal(inviteOpen(page), true);
  assert.equal(page.invite.active, true);
  assert.equal(shown(page.$('#menu-screen')), false);
  assert.equal(shown(page.$('#invite-status')), true);
  assert.match(statusText(page), /sala não encontrada/);
  assert.equal(page.preview.on, true);
  assert.equal(page.$('#btn-invite-join').disabled, false);
  assert.equal(page.$('#invite-name').value, 'Caio');
  assert.equal(profileOf(page).appearance.outfit, outfit);

  pressEnter(page);
  assert.equal(page.connections.length, 2);
  assert.equal(statusText(page), `Conectando à sala ${CODE}...`);
  assert.equal(page.$('#btn-invite-join').disabled, true);
  assert.equal(page.joins[1].appearance.outfit, outfit);
  page.connections[1].accept();
  await settle();
  assert.equal(shown(page.$('#lobby-overlay')), true);
  assert.equal(shown(overlay(page)), false);
  assert.equal(page.invite.active, false);
});

test('T-12 comp. 7: Ir para o menu limpa o endereço, abre o menu e guarda as escolhas', (t) => {
  const page = openPage(t);
  page.$('#invite-name').value = 'Duda';
  const face = chooseCosmetic(page, 'face');
  page.$('#btn-invite-menu').click();
  assert.equal(page.invite.active, false);
  assert.equal(shown(overlay(page)), false);
  assert.equal(shown(page.$('#menu-screen')), true);
  assert.equal(page.$('#room-code-input').value, '');
  assert.equal(hasCodeInAddress(page), false);
  assert.equal(page.location.pathname, '/arena/');
  assert.equal(page.history.replaced >= 1, true);
  assert.equal(page.history.pushed, 0);
  assert.equal(page.preview.on, false);
  assert.equal(profileOf(page).name, 'Duda');
  assert.equal(profileOf(page).appearance.face, face);
  assert.equal(page.$('#player-name').value, 'Duda');
  assert.equal(page.connections.length, 0);
});

test('T-12 comp. 7: clearAddress tira room e sala e mantém os outros parâmetros', (t) => {
  const page = openPage(t, { path: '/arena/?utm=1&room=d-abc234&sala=C-XYZ789&debug=a%20b' });
  page.invite.clearAddress();
  assert.deepEqual([...paramsOf(page)].map(([key, value]) => `${key}=${value}`), ['utm=1', 'debug=a b']);
  assert.equal(page.location.pathname, '/arena/');
  assert.equal(page.history.pushed, 0);
});

test('T-12 comp. 8: sair da sala ou da partida mostra o menu e tira o código do endereço', async (t) => {
  for (const [label, inMatch, button] of [['sala de espera', false, '#btn-lobby-leave'], ['partida', true, '#btn-leave']]) {
    await t.test(label, async (sub) => {
      const page = openPage(sub, { path: `/arena/?debug=1&sala=${CODE}` });
      await enterRoom(page);
      assert.equal(hasCodeInAddress(page), true);
      if (inMatch) page.ui.showGame(CODE, WEAPONS.ak47, 'democracy');
      page.$(button).click();
      assert.equal(shown(page.$('#menu-screen')), true);
      assert.equal(shown(overlay(page)), false);
      assert.equal(page.invite.active, false);
      assert.equal(hasCodeInAddress(page), false);
      assert.equal(paramsOf(page).get('debug'), '1');
    });
  }
});

test('T-12 comp. 8: recarregar durante a sala abre o convite outra vez', async (t) => {
  const first = openPage(t);
  await enterRoom(first);
  const path = `${first.location.pathname}${first.location.search}`;
  const reloaded = openPage(t, { path, storage: first.storage });
  assert.equal(reloaded.invite.active, true);
  assert.equal(inviteOpen(reloaded), true);
  assert.equal(reloaded.connections.length, 0);
});

test('T-12 comp. 9: sem código no endereço o menu fica como hoje', async (t) => {
  for (const path of ['/arena/', '/arena/?room=', '/arena/?sala=%20%20', '/arena/?debug=1']) {
    await t.test(path, (sub) => {
      const page = openPage(sub, { path });
      assert.equal(page.invite.active, false);
      assert.equal(shown(page.$('#menu-screen')), true);
      assert.equal(shown(overlay(page)), false);
      assert.equal(page.history.replaced, 0);
      page.ui.setMenuBusy(false, 'Sala não encontrada', true);
      assert.equal(page.$('#menu-status').textContent, 'Sala não encontrada');
      assert.equal(statusText(page), '');
    });
  }
});

test('T-12 comp. 10: o botão de copiar da pausa copia o mesmo link da sala de espera', async (t) => {
  const page = openPage(t, { path: '/arena/?debug=1&sala=d-abc234#topo' });
  await enterRoom(page);
  page.ui.showGame(CODE, WEAPONS.ak47, 'democracy');
  page.$('#btn-copy-link').click();
  page.$('#btn-lobby-copy-link').click();
  await settle();
  assert.deepEqual(page.copied, [`${ORIGIN}/arena/?room=${CODE}`, `${ORIGIN}/arena/?room=${CODE}`]);
});

test('T-12 Nunca: não conecta antes de o convidado confirmar', async (t) => {
  const page = openPage(t);
  const name = page.$('#invite-name');
  name.value = 'Ana';
  name.dispatch('input');
  name.dispatch('change');
  name.dispatch('keydown', { key: 'a' });
  chooseCosmetic(page, 'vest');
  page.$('[data-preview-angle="back"]').click();
  await settle();
  assert.equal(page.connections.length, 0);
  assert.equal(page.joins.length, 0);
});

test('T-12 Nunca: o código do link não entra como HTML', async (t) => {
  const code = '<IMG SRC=X>"&';
  const page = openPage(t, { path: `/arena/?room=${encodeURIComponent(code)}` });
  assert.equal(page.$('#invite-room-code').textContent, code);
  assert.equal(page.$('#invite-room-code').children.length, 0);
  join(page);
  assert.equal(statusText(page), `Conectando à sala ${code}...`);
  page.connections[0].fail('código inválido');
  await settle();
  assert.equal(page.$('#invite-status').children.length, 0);
  assert.equal(page.document.querySelectorAll('img[src="X"]').length, 0);
});

test('T-12 Nunca: o nome não entra como HTML', async (t) => {
  const name = '<b id=x>oi</b>';
  const page = openPage(t, { profile: { name } });
  assert.equal(page.$('#invite-name').value, name);
  await enterRoom(page);
  assert.equal(page.document.querySelectorAll('#x').length, 0);
});

test('T-12 Nunca: a janela de personagem aberta pelo menu não mostra peças do convite', async (t) => {
  const assertNormalWindow = (page) => {
    page.$('#btn-open-customize').click();
    assert.equal(shown(overlay(page)), true);
    assert.equal(overlay(page).classList.contains('is-invite'), false);
    assert.deepEqual(INVITE_PIECES.filter((selector) => shown(page.$(selector))), []);
    assert.equal(shown(page.$('#btn-cancel-customize')), true);
    assert.equal(shown(page.$('#btn-close-customize')), true);
    const titles = overlay(page).querySelectorAll('h2').filter(shown).map((h) => h.textContent.trim());
    assert.deepEqual(titles, ['Personagem']);
  };
  await t.test('sem convite', (sub) => assertNormalWindow(openPage(sub, { path: '/arena/' })));
  await t.test('depois de Ir para o menu', (sub) => {
    const page = openPage(sub);
    page.$('#btn-invite-menu').click();
    assertNormalWindow(page);
  });
  await t.test('depois de entrar e sair', async (sub) => {
    const page = openPage(sub);
    await enterRoom(page);
    page.$('#btn-lobby-leave').click();
    assertNormalWindow(page);
  });
});

test('T-12 falha de rede: peer-unavailable explica que a sala fechou; outra falha fica como antes', async (t) => {
  const closed = `Não encontramos a sala ${CODE}. Ela pode ter fechado: peça um link novo.`;
  for (const [label, type, expected] of [
    ['sala fechada', 'peer-unavailable', closed],
    ['outra falha', 'network', 'Falha ao entrar: sem rede'],
  ]) {
    await t.test(`convite, ${label}`, async (sub) => {
      const page = openPage(sub);
      join(page);
      page.connections[0].fail('sem rede', type);
      await settle();
      assert.equal(inviteOpen(page), true);
      assert.equal(shown(page.$('#invite-status')), true);
      assert.equal(statusText(page), expected);
      assert.equal(page.$('#btn-invite-join').disabled, false);
    });
    await t.test(`menu, ${label}`, async (sub) => {
      const page = openPage(sub, { path: '/arena/' });
      page.$('#room-code-input').value = CODE;
      page.$('#btn-join').click();
      page.connections[0].fail('sem rede', type);
      await settle();
      assert.equal(shown(page.$('#menu-status')), true);
      assert.equal(page.$('#menu-status').textContent, expected);
    });
  }
});

// Rede real com Peer falso; o relógio dos 12 s é falso.
function openRealPage(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'error', () => {});
  const page = openPage(t, { realNetwork: true });
  const returns = [];
  const setMenuBusy = page.ui.setMenuBusy.bind(page.ui);
  page.ui.setMenuBusy = (busy, message, isError) => {
    if (!busy && message) returns.push(message);
    setMenuBusy(busy, message, isError);
  };
  return { ...page, returns, peers: FakePeer.created };
}

const keysBack = (page) => !page.$('#btn-invite-join').disabled;

async function joinRealRoom(page, peer) {
  peer.emit('open', 'guest');
  peer.openLinks();
  await settle();
}

test('T-12 rede: erro do canal antes de abrir falha na hora e não derruba a nova tentativa', async (t) => {
  const page = openRealPage(t);
  join(page);
  const [first] = page.peers;
  first.emit('open', 'guest');
  first.links[1].emit('error', new Error('canal recusado'));
  await settle();
  assert.equal(keysBack(page), true);
  assert.match(statusText(page), /canal recusado/);
  assert.equal(page.returns.length, 1);

  t.mock.timers.tick(5000);
  join(page);
  assert.equal(page.peers.length, 2);
  first.links[0].emit('error', new Error('fim antigo'));
  first.emit('error', Object.assign(new Error('fim antigo'), { type: 'network' }));
  first.destroy();
  t.mock.timers.tick(8000);
  await settle();
  assert.equal(keysBack(page), false);
  assert.equal(statusText(page), `Conectando à sala ${CODE}...`);
  assert.equal(page.peers[1].destroyed, false);
  await joinRealRoom(page, page.peers[1]);
  assert.equal(shown(page.$('#lobby-overlay')), true);
  assert.equal(shown(overlay(page)), false);
});

test('T-12 rede: sem open e sem error, a entrada falha em 12 s e as teclas voltam', async (t) => {
  for (const [label, peerOpens] of [['o Peer não abre', false], ['o Peer abre e os canais não', true]]) {
    await t.test(label, async (sub) => {
      const page = openRealPage(sub);
      join(page);
      if (peerOpens) page.peers[0].emit('open', 'guest');
      sub.mock.timers.tick(11999);
      await settle();
      assert.equal(keysBack(page), false);
      sub.mock.timers.tick(1);
      await settle();
      assert.equal(keysBack(page), true);
      assert.match(statusText(page), /^Falha ao entrar: ./);
      assert.equal(page.returns.length, 1);
      assert.equal(inviteOpen(page), true);
    });
  }
});

test('T-12 sala cheia: depois de entrar pelo convite, mostra o menu com o aviso', async (t) => {
  const page = openPage(t);
  await enterRoom(page);
  page.game._onEventMessage('host', { type: 'room_full' });
  assert.equal(shown(page.$('#menu-screen')), true);
  assert.equal(shown(overlay(page)), false);
  assert.equal(shown(page.$('#lobby-overlay')), false);
  assert.equal(page.invite.active, false);
  assert.equal(shown(page.$('#menu-status')), true);
  assert.equal(page.$('#menu-status').textContent, 'Sala cheia.');
});

test('T-12 prévia 3D com falha não impede Entrar na sala', async (t) => {
  t.mock.method(console, 'error', () => {});
  const page = openPage(t, { brokenPreview: true });
  assert.equal(inviteOpen(page), true);
  await enterRoom(page);
  assert.equal(page.connections.length, 1);
  assert.equal(shown(page.$('#lobby-overlay')), true);
});
