// Task 35: o menu abre rápido, sem mapa 3D e sem fundo preto. Game e UI reais, placa de vídeo falsa.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { createFakeDocument, createStorage, installGlobals, isVisible, readIndexHtml } from './fake_menu_dom.js';

const moduleFrom = (code) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const realThree = import.meta.resolve('three');
const realZoneSpots = new URL('../src/zone_spots.js', import.meta.url).href;
globalThis.zoneSpotCalls = 0;
// O Game recebe um WebGLRenderer que só anota o que desenhou; a busca de lugares é contada.
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith('data:')) return next(specifier, context);
    if (specifier === 'three' && context.parentURL?.endsWith('/src/game.js')) {
      return moduleFrom(`export * from '${realThree}';
        export class WebGLRenderer {
          constructor({ canvas } = {}) {
            this.domElement = canvas ?? document.createElement('canvas');
            this.domElement.requestPointerLock = () => {};
            this.shadowMap = {};
            this.scenes = [];
          }
          render(scene) { this.scenes.push(scene); }
          setSize() {}
          setPixelRatio() {}
          dispose() {}
        }`);
    }
    if (specifier.endsWith('/zone_spots.js')) {
      return moduleFrom(`export * from '${realZoneSpots}';
        import { findZoneSpots as real } from '${realZoneSpots}';
        export const findZoneSpots = (map) => { globalThis.zoneSpotCalls++; return real(map); };`);
    }
    return next(specifier, context);
  },
});

const { MAPS, MATCH } = await import('../src/config.js');
const callsWhileLoadingConfig = globalThis.zoneSpotCalls;
const { Game } = await import('../src/game.js');
const { CHAOS_RULES } = await import('../src/rule_vote.js');
const { MSG } = await import('../src/network/protocol.js');

const readRoot = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesheets = () => [...readIndexHtml().matchAll(/<link rel="stylesheet" href="\.?\/?([^"]+)"/g)].map((m) => m[1]);
const css = () => stylesheets().map(readRoot).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
// Regras de CSS fora de @keyframes: seletor e corpo.
const cssRules = (text) => [...text.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
  .matchAll(/([^{}@;]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));

const matchesSelector = (element, selector) => {
  if (/::|:(?!not\()/.test(selector)) return false;
  const excluded = [...selector.matchAll(/:not\(([^)]*)\)/g)].map((m) => m[1]);
  const base = selector.replace(/:not\([^)]*\)/g, '').trim();
  return Boolean(base) && element.matches(base) && !excluded.some((part) => element.matches(part));
};

// O elemento aparece: nem o DOM nem o CSS do projeto o escondem.
function isShown(element, rules) {
  if (!element.parentElement || !isVisible(element)) return false;
  const hiding = rules.filter((rule) => /display:\s*none|visibility:\s*hidden|opacity:\s*0\s*(;|$)/.test(rule.body))
    .flatMap((rule) => rule.selector.split(',').map((part) => part.trim()));
  for (let node = element; node?.parentElement; node = node.parentElement) {
    if (node.style.opacity === '0' || hiding.some((selector) => matchesSelector(node, selector))) return false;
  }
  return true;
}

function openPage(t, { search = '' } = {}) {
  const document = createFakeDocument(readIndexHtml());
  document.body = document.querySelector('body');
  document.documentElement = document.querySelector('html');
  for (const input of document.querySelectorAll('input')) Object.assign(input, { select() {}, blur() {} });
  const feed = document.getElementById('kill-feed');
  feed.prepend = (node) => { node.parentElement = feed; feed.childNodes.unshift(node); };
  const location = { search, origin: 'https://example.com', pathname: '/', href: `https://example.com/${search}` };
  const frames = [];
  const games = [];
  // Antes de installGlobals: os ganchos rodam na ordem em que entram e precisam do document.
  t.after(() => games.forEach((game) => { game.running = false; game._resetRuleRound(); }));
  // Música sem som: todo método responde sem fazer nada.
  class SilentAudio {
    constructor() { return new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => Promise.resolve()) }); }
  }
  installGlobals(t, {
    Audio: SilentAudio, document, localStorage: createStorage(), requestAnimationFrame: (callback) => frames.push(callback),
    window: { location, history: { replaceState() {}, pushState() {} }, addEventListener() {},
      innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 },
  });
  const rules = cssRules(css());
  let now = performance.now();
  return {
    document,
    $: (selector) => document.querySelector(selector),
    open(id = 'a') {
      const game = new Game(document.getElementById('canvas-container'));
      games.push(game);
      const outbox = [];
      game.net = new Proxy({
        connections: new Map(), localId: id, outbox, hasConnectedPeers: () => false,
        createRoom: async (mode) => ({ roomCode: 'X-ABC234', peerId: id, mode }),
        joinRoom: async () => ({ roomCode: 'X-ABC234', peerId: id, mode: 'democracy' }),
        sendEvent: (to, msg) => outbox.push(structuredClone(msg)),
        broadcastEvent: (msg) => outbox.push(structuredClone(msg)),
      }, { get: (target, key) => (key in target ? target[key] : () => {}) });
      return game;
    },
    frames(count = 3) {
      for (let i = 0; i < count; i++) {
        const pending = frames.splice(0);
        now += 16;
        pending.forEach((frame) => frame(now));
      }
    },
    canvasShown: (game) => isShown(game.renderer.domElement, rules),
  };
}

const drawsOf = (page, game) => {
  game.renderer.scenes.length = 0;
  page.frames();
  return game.renderer.scenes.filter((scene) => scene === game.scene).length;
};
const sceneLeftovers = (game) => game.scene.children.filter((child) => child !== game.camera);

async function hostRoom(page) {
  const game = page.open('a');
  await game._createRoom({ name: 'a', mode: 'democracy', objective: 'deathmatch', matchMinutes: 5 });
  return game;
}

function startOn(game, mapId) {
  game._hostStartLobbyVote();
  game._mapVotes.set('a', mapId);
  game._hostFinishMapVote();
}

function assertOutOfMatch(page, game, where) {
  assert.ok(!game.world, `${where}: World montado`);
  assert.deepEqual(sceneLeftovers(game).length, 0, `${where}: sobras na cena`);
  assert.equal(drawsOf(page, game), 0, `${where}: desenhou a partida`);
  assert.ok(!page.canvasShown(game), `${where}: canvas visível`);
}

function assertPlaying(page, game, mapId) {
  assert.equal(game.mapData.id, mapId);
  assert.ok(game.world, 'sem World');
  assert.ok(drawsOf(page, game) > 0, 'não desenhou a partida');
  assert.ok(page.canvasShown(game), 'canvas escondido');
}

test('comp. 3: no menu e na sala de espera não há World nem desenho da partida', async (t) => {
  const page = openPage(t);
  const game = page.open('a');
  assertOutOfMatch(page, game, 'menu');
  await game._createRoom({ name: 'a', mode: 'democracy', objective: 'deathmatch', matchMinutes: 5 });
  assertOutOfMatch(page, game, 'sala');
});

test('comp. 4 e 5: o host entra no Complexo Industrial com o mapa montado e o canvas à vista', async (t) => {
  const page = openPage(t);
  const game = await hostRoom(page);
  startOn(game, MATCH.DEFAULT_MAP);
  assertPlaying(page, game, 'arena_01');
});

test('comp. 4: o mapa de teste monta o estande e mostra o canvas', (t) => {
  const page = openPage(t);
  const game = page.open();
  game._startTestRange({ name: 'a' });
  assertPlaying(page, game, 'shooting_range');
});

test('comp. 4: o convidado monta o mapa que o host informa', async (t) => {
  const page = openPage(t);
  const host = await hostRoom(page);
  startOn(host, MATCH.DEFAULT_MAP);
  const guest = page.open('b');
  await guest._joinRoom({ name: 'b', code: 'X-ABC234' });
  assertOutOfMatch(page, guest, 'sala do convidado');
  host.net.connections.set('b', {});
  host._onEventMessage('b', { type: MSG.HELLO, name: 'b' });
  guest._onEventMessage('a', host.net.outbox.find((msg) => msg.type === MSG.WELCOME));
  assertPlaying(page, guest, 'arena_01');
});

test('comp. 4: voltar ao menu libera o World e esconde o canvas, e entrar de novo monta o mapa', async (t) => {
  const page = openPage(t);
  const game = await hostRoom(page);
  startOn(game, MATCH.DEFAULT_MAP);
  const dispose = t.mock.method(game.world, 'dispose');
  game._leaveMatch();
  assert.equal(dispose.mock.callCount(), 1);
  assertOutOfMatch(page, game, 'menu depois da partida');
  await game._createRoom({ name: 'a', mode: 'democracy', objective: 'deathmatch', matchMinutes: 5 });
  startOn(game, MATCH.DEFAULT_MAP);
  assertPlaying(page, game, 'arena_01');
});

test('comp. 4: a revanche monta o mapa escolhido', async (t) => {
  const page = openPage(t);
  const game = await hostRoom(page);
  startOn(game, MATCH.DEFAULT_MAP);
  game._hostEndMatch();
  game._hostRematchToMapVote();
  game._mapVotes.set('a', 'forest_camp');
  game._hostFinishMapVote();
  assertPlaying(page, game, 'forest_camp');
});

test('Nunca: configurações e mensagens sem World não dão erro no menu, na sala e na desconexão', async (t) => {
  const page = openPage(t);
  const game = page.open('b');
  const poke = () => {
    game._applySettings({ graphics: 'low' });
    game._applySettings({ graphics: 'high' });
    page.frames();
  };
  poke();
  await game._joinRoom({ name: 'b', code: 'X-ABC234' });
  poke();
  game._onPeerDisconnected('a');
  poke();
  // Mensagem atrasada do host, depois de voltar ao menu.
  game._onEventMessage('a', { type: MSG.SHOT, weaponId: 'ak47', origin: { x: 0, y: 1, z: 0 }, pellets: [] });
  poke();
  assertOutOfMatch(page, game, 'menu');
});

test('Nunca: a saída no meio da partida não deixa erro nas configurações', async (t) => {
  const page = openPage(t);
  const game = await hostRoom(page);
  startOn(game, MATCH.DEFAULT_MAP);
  game._leaveMatch();
  game._applySettings({ graphics: 'ultra_low' });
  page.frames();
  assert.ok(!game.world);
});

test('comp. 3 e 4: o convidado vota na sala sem World e depois entra na partida', async (t) => {
  const page = openPage(t);
  const host = await hostRoom(page);
  const guest = page.open('b');
  await guest._joinRoom({ name: 'b', code: 'X-ABC234' });
  host.net.connections.set('b', {});
  host._onEventMessage('b', { type: MSG.HELLO, name: 'b' });
  const deliver = () => host.net.outbox.splice(0).forEach((msg) => guest._onEventMessage('a', msg));
  deliver();
  host._hostStartLobbyVote();
  deliver();
  assertOutOfMatch(page, guest, 'votação do convidado');
  guest.net.outbox.length = 0;
  guest._castMapVote(MATCH.DEFAULT_MAP);
  const vote = guest.net.outbox.find((msg) => msg.type === MSG.MAP_VOTE_CAST);
  assert.equal(vote?.mapId, MATCH.DEFAULT_MAP);
  host._onEventMessage('b', vote);
  host._mapVotes.set('a', MATCH.DEFAULT_MAP);
  host._hostFinishMapVote();
  deliver();
  assertPlaying(page, guest, MATCH.DEFAULT_MAP);
});

test('Nunca: um MATCH_END antes do WELCOME não quebra o convidado', async (t) => {
  const page = openPage(t);
  const guest = page.open('b');
  await guest._joinRoom({ name: 'b', code: 'X-ABC234' });
  guest._onEventMessage('a', { type: MSG.MATCH_END, rankings: [], winnerId: null, teamResult: null });
  page.frames();
  assert.ok(!guest.world);
});

test('comp. 6: a lista de regras só é montada ao abrir', (t) => {
  const page = openPage(t);
  page.open();
  const grid = page.$('#rules-catalog-grid');
  assert.equal(grid.children.length, 0);
  page.$('#btn-open-rules-catalog').click();
  assert.equal(grid.children.length, Object.keys(CHAOS_RULES).length);
  assert.ok(isVisible(page.$('#rules-catalog-overlay')));
});

test('comp. 6: no mapa de teste a lista abre com as regras para ligar', (t) => {
  const page = openPage(t);
  const game = page.open();
  game._startTestRange({ name: 'a' });
  game.ui.openRulesCatalog();
  const cards = page.$('#rules-catalog-grid').children;
  assert.equal(cards.length, Object.values(CHAOS_RULES).filter((rule) => rule.effects).length);
  assert.ok(cards.every((card) => card.tagName === 'BUTTON' && card.dataset.testRule));
});

test('comp. 9: o convite por link abre sem World', (t) => {
  const page = openPage(t, { search: '?room=D-ABC234' });
  const game = page.open();
  const overlay = page.$('#customize-overlay');
  assert.ok(isVisible(overlay) && overlay.classList.contains('is-invite'));
  assertOutOfMatch(page, game, 'convite');
});

test('comp. 9: a personalização desenha o boneco 3D sem World', (t) => {
  const page = openPage(t);
  const game = page.open();
  game._setCustomizePreview(true, game.ui.selectedAppearance);
  page.frames();
  assert.ok(game._previewRenderer.scenes.length > 0);
  assert.ok(game._previewScene.getObjectByProperty('type', 'Mesh'));
  assert.ok(!game.world);
});

test('comp. 7: carregar config.js não chama findZoneSpots', () => {
  assert.equal(callsWhileLoadingConfig, 0);
  assert.ok(MAPS.arena_01.coupSites);
});

const backgroundRules = () => cssRules(css()).filter((rule) => /url\([^)]*menu-bg\.[a-z]+/.test(rule.body));

test('comp. 1: a imagem do fundo tem até 30 KB, vem do CSS, cobre a tela e tem cor atrás que não é preta', () => {
  const images = readdirSync(new URL('../public/', import.meta.url)).filter((name) => name.startsWith('menu-bg.'));
  assert.ok(images.length > 0, 'sem public/menu-bg.*');
  for (const name of images) {
    assert.ok(statSync(new URL(`../public/${name}`, import.meta.url)).size <= 30 * 1024, name);
  }
  const rules = backgroundRules();
  assert.ok(rules.length > 0, 'nenhum CSS usa a imagem');
  const body = rules.map((rule) => rule.body).join(';');
  assert.match(body, /\bcover\b/);
  const color = body.match(/background(?:-color)?:[^;]*?(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}\b|rgb\([^)]*\))/)?.[1];
  assert.ok(color, 'sem cor de fundo');
  const channels = color.startsWith('#')
    ? color.slice(1).match(color.length === 4 ? /./g : /../g).map((hex) => parseInt(hex.padEnd(2, hex), 16))
    : color.match(/\d+/g).slice(0, 3).map(Number);
  assert.ok(Math.max(...channels) >= 40, `cor quase preta: ${color}`);
});

test('comp. 2: o desfoque continua e o movimento é só por transform, desligado com prefers-reduced-motion', () => {
  const text = css();
  assert.match(text, /backdrop-filter:\s*blur\(8px\)|filter:\s*blur\(/);
  const animated = backgroundRules().flatMap((rule) => [...rule.body.matchAll(/animation(?:-name)?:\s*([^;]+)/g)]);
  for (const [, value] of animated) {
    const frames = [...text.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)]
      .filter(([, name]) => value.split(/[\s,]+/).includes(name));
    for (const [, name, body] of frames) {
      const properties = [...body.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1]);
      assert.deepEqual(properties.filter((property) => property !== 'transform'), [], name);
    }
    assert.match(text, /@media[^{]*prefers-reduced-motion:\s*reduce[^{]*\{(?:[^{}]*\{[^{}]*\})*?[^{}]*\{[^{}]*animation(?:-name)?:\s*none/);
  }
});
