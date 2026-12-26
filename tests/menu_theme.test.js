// Task 13: modo escuro do menu. Game e UI reais sobre o index.html, CSS real lido do disco e sistema falso.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import { createFakeDocument, createStorage, installGlobals, readIndexHtml } from './fake_menu_dom.js';

// Só o desenho WebGL é falso: o resto do `new Game()` roda de verdade.
const FAKE_THREE = `data:text/javascript,${encodeURIComponent(`
export * from '${import.meta.resolve('three')}';
export class WebGLRenderer {
  constructor() {
    this.domElement = document.createElement('canvas');
    this.shadowMap = {};
    for (const name of ['setSize', 'setPixelRatio', 'render', 'dispose', 'clear', 'setClearColor']) this[name] = () => {};
  }
}`)}`;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(name, context, next) {
  return name === 'three' && context.parentURL?.endsWith('/src/game.js')
    ? { url: ${JSON.stringify(FAKE_THREE)}, shortCircuit: true } : next(name, context);
}`)}`);
const { Game } = await import('../src/game.js');
const { UI } = await import('../src/ui.js');
// Import dinâmico: sem o módulo, cada teste dele falha com o motivo.
const themeModule = await import('../src/menu_theme.js').catch((error) => ({ loadError: error }));

const SETTINGS_KEY = 'arena97_settings_v1';
const DARK_QUERY = /\(\s*prefers-color-scheme\s*:\s*dark\s*\)/;
const readProjectFile = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function requireThemeModule() {
  if (themeModule.loadError) throw themeModule.loadError;
  return themeModule;
}

// Sistema falso: `setDark` troca o tema do sistema e avisa os ouvintes.
function createSystem(dark) {
  const system = { dark, listeners: [], queries: [] };
  system.matchMedia = (query) => {
    system.queries.push(query);
    const add = (listener) => system.listeners.push(listener);
    const remove = (listener) => { system.listeners = system.listeners.filter((other) => other !== listener); };
    return {
      media: query,
      get matches() { return DARK_QUERY.test(query) && system.dark; },
      addEventListener: (type, listener) => add(listener),
      removeEventListener: (type, listener) => remove(listener),
      addListener: add,
      removeListener: remove,
    };
  };
  system.setDark = (value) => {
    system.dark = value;
    for (const listener of [...system.listeners]) listener({ matches: value, media: '(prefers-color-scheme: dark)' });
  };
  return system;
}

const createRoot = () => createFakeDocument('<html></html>').querySelector('html');
const themeOf = (root) => root.getAttribute('data-menu-theme');

// Abre o jogo como o `main.js`: `new Game()` sobre o index.html.
function openGame(t, { saved, systemDark = false, withMatchMedia = true } = {}) {
  const storage = createStorage();
  if (saved !== undefined) storage.setItem(SETTINGS_KEY, JSON.stringify(saved));
  const document = createFakeDocument(readIndexHtml());
  Object.assign(document, { documentElement: document.querySelector('html'), body: document.querySelector('body') });
  const system = createSystem(systemDark);
  const matchMedia = withMatchMedia ? system.matchMedia : undefined;
  const location = new URL('https://jogo.test/arena/');
  const history = { state: null, replaceState() {}, pushState() {} };
  const window = { location, history, localStorage: storage, matchMedia, addEventListener() {}, removeEventListener() {}, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 };
  installGlobals(t, {
    document, window, location, history, matchMedia, localStorage: storage,
    requestAnimationFrame: () => 0, navigator: { clipboard: { writeText: async () => {} } },
    Audio: class { play() { return Promise.resolve(); } pause() {} addEventListener() {} },
  });
  const game = new Game(document.querySelector('#canvas-container'));
  const $ = (selector) => {
    const found = document.querySelector(selector);
    if (!found) throw new Error(`sem elemento ${selector} na página`);
    return found;
  };
  const choose = (selector, value, type = 'change') => { $(selector).value = value; $(selector).dispatch(type); };
  return {
    game, document, system, storage, $, choose,
    theme: () => themeOf(document.documentElement),
    saved: () => JSON.parse(storage.getItem(SETTINGS_KEY)),
    chooseTheme: (value) => choose('#set-menu-theme', value),
  };
}

// --- Regra pura e classe ---

test('T-13 comp. 2: valor ausente ou desconhecido vira auto', async (t) => {
  for (const value of [undefined, null, '', 'sepia', 'DARK', 'Light', ' dark ', 'toString', '__proto__', 0, true, {}, ['dark']]) {
    await t.test(String(JSON.stringify(value)), () => {
      assert.equal(requireThemeModule().normalizeMenuTheme(value), 'auto');
    });
  }
  for (const value of ['auto', 'light', 'dark']) {
    await t.test(`${value} fica`, () => {
      assert.equal(requireThemeModule().normalizeMenuTheme(value), value);
    });
  }
});

test('T-13 comp. 3: light e dark valem sempre, e auto segue o sistema', async (t) => {
  for (const [choice, prefersDark, expected] of [
    ['light', false, 'light'], ['light', true, 'light'], ['dark', false, 'dark'], ['dark', true, 'dark'],
    ['auto', false, 'light'], ['auto', true, 'dark'],
    [undefined, true, 'dark'], ['sepia', true, 'dark'], ['sepia', false, 'light'],
  ]) {
    await t.test(`${choice} com sistema ${prefersDark ? 'escuro' : 'claro'}`, () => {
      assert.equal(requireThemeModule().resolveMenuTheme(choice, prefersDark), expected);
    });
  }
});

test('T-13 comp. 3 e 6: apply grava o tema resolvido em data-menu-theme', async (t) => {
  for (const [choice, systemDark, expected] of [
    ['light', true, 'light'], ['dark', false, 'dark'], ['auto', true, 'dark'], ['auto', false, 'light'],
  ]) {
    await t.test(`${choice} com sistema ${systemDark ? 'escuro' : 'claro'}`, (sub) => {
      const { MenuTheme } = requireThemeModule();
      installGlobals(sub, { window: {} });
      const root = createRoot();
      const system = createSystem(systemDark);
      new MenuTheme({ root, matchMedia: system.matchMedia }).apply(choice);
      assert.equal(themeOf(root), expected);
    });
  }
});

test('T-13 comp. 3: sem matchMedia, auto é claro e dark continua escuro', (t) => {
  const { MenuTheme } = requireThemeModule();
  installGlobals(t, { window: {} });
  const root = createRoot();
  const theme = new MenuTheme({ root, matchMedia: undefined });
  theme.apply('auto');
  assert.equal(themeOf(root), 'light');
  theme.apply('dark');
  assert.equal(themeOf(root), 'dark');
  theme.apply('auto');
  assert.equal(themeOf(root), 'light');
});

test('T-13 comp. 5: um só ouvinte do sistema, que só age em auto', () => {
  const { MenuTheme } = requireThemeModule();
  const root = createRoot();
  const system = createSystem(false);
  const theme = new MenuTheme({ root, matchMedia: system.matchMedia });
  for (const choice of ['auto', 'dark', 'light', 'auto', 'auto']) theme.apply(choice);
  assert.equal(system.listeners.length, 1);
  assert.equal(system.queries.every((query) => DARK_QUERY.test(query)), true);

  system.setDark(true);
  assert.equal(themeOf(root), 'dark');
  system.setDark(false);
  assert.equal(themeOf(root), 'light');

  theme.apply('light');
  system.setDark(true);
  assert.equal(themeOf(root), 'light');
  theme.apply('auto');
  assert.equal(themeOf(root), 'dark');

  theme.apply('dark');
  system.setDark(false);
  assert.equal(themeOf(root), 'dark');
  theme.apply('auto');
  assert.equal(themeOf(root), 'light');
});

// --- Configurações no jogo ---

test('T-13 comp. 1: Tema do menu fica na segunda coluna, acima das caixas, com três opções', () => {
  const document = createFakeDocument(readIndexHtml());
  const select = document.querySelector('#settings-overlay select#set-menu-theme');
  assert.equal(Boolean(select), true, 'sem select#set-menu-theme nas Configurações');
  const second = document.querySelectorAll('#settings-overlay .urna-settings-column')[1];
  assert.equal(second.contains(select), true, 'o tema não está na segunda coluna');
  const order = second.querySelectorAll('select, input[type="checkbox"]').map((field) => field.id);
  assert.equal(order.length > 1, true);
  assert.equal(order[0], 'set-menu-theme');
  assert.equal(document.querySelector('label[for="set-menu-theme"]')?.textContent.trim(), 'Tema do menu');
  assert.deepEqual(
    select.querySelectorAll('option').map((option) => [option.getAttribute('value'), option.textContent.trim()]),
    [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']],
  );
});

test('T-13 comp. 2: sem tema salvo, ou com valor desconhecido, o jogo abre em auto', async (t) => {
  for (const [label, saved] of [
    ['nada salvo', undefined], ['sem o campo', { volume: 0.5 }], ['desconhecido', { menuTheme: 'sepia' }],
    ['vazio', { menuTheme: '' }], ['null', { menuTheme: null }],
  ]) {
    for (const [systemDark, expected] of [[true, 'dark'], [false, 'light']]) {
      await t.test(`${label}, sistema ${expected}`, (sub) => {
        const page = openGame(sub, { saved, systemDark });
        assert.equal(page.theme(), expected);
        assert.equal(page.$('#set-menu-theme').value, 'auto');
      });
    }
  }
});

test('T-13 comp. 3 e 4: o tema salvo vale ao abrir, contra o sistema', async (t) => {
  for (const [choice, systemDark] of [['dark', false], ['light', true]]) {
    await t.test(choice, (sub) => {
      const page = openGame(sub, { saved: { menuTheme: choice }, systemDark });
      assert.equal(page.theme(), choice);
      assert.equal(page.$('#set-menu-theme').value, choice);
    });
  }
});

test('T-13 comp. 3: jogo sem matchMedia abre claro em auto', (t) => {
  const page = openGame(t, { withMatchMedia: false, systemDark: true });
  assert.equal(page.theme(), 'light');
});

test('T-13 comp. 4: a troca vale na hora e fica salva em settings.menuTheme', (t) => {
  const page = openGame(t);
  for (const [choice, expected] of [['dark', 'dark'], ['light', 'light'], ['dark', 'dark'], ['auto', 'light']]) {
    page.chooseTheme(choice);
    assert.equal(page.theme(), expected);
    assert.equal(page.saved().menuTheme, choice);
    assert.equal(page.game.settings.menuTheme, choice);
  }
});

test('T-13 comp. 5: no jogo aberto, o sistema muda o menu só em auto', (t) => {
  const page = openGame(t);
  page.system.setDark(true);
  assert.equal(page.theme(), 'dark');
  page.system.setDark(false);
  assert.equal(page.theme(), 'light');
  page.chooseTheme('light');
  page.system.setDark(true);
  assert.equal(page.theme(), 'light');
  page.chooseTheme('dark');
  page.system.setDark(false);
  assert.equal(page.theme(), 'dark');
  assert.equal(page.saved().menuTheme, 'dark');
  assert.equal(page.system.listeners.length, 1);
});

test('T-13 comp. 9: as outras configurações não mudam o tema', (t) => {
  const page = openGame(t, { saved: { menuTheme: 'dark' } });
  page.choose('#set-volume', '35', 'input');
  page.choose('#set-sensitivity', '2', 'input');
  page.choose('#set-ads-sensitivity', '0.5', 'input');
  page.choose('#set-sensitivity-num', '1.5');
  page.choose('#pause-sensitivity', '3', 'input');
  page.choose('#set-graphics', 'high');
  for (const selector of ['#set-sfx-enabled', '#set-music-enabled', '#set-auto-fps', '#set-debug']) {
    page.$(selector).checked = !page.$(selector).checked;
    page.$(selector).dispatch('change');
  }
  page.$('#btn-toggle-music').click();
  assert.equal(page.saved().menuTheme, 'dark');
  assert.equal(page.saved().volume, 0.35);
  assert.equal(page.saved().graphics, 'high');
  assert.equal(page.theme(), 'dark');
  assert.equal(page.$('#set-menu-theme').value, 'dark');
});

test('T-13 comp. 9: trocar o tema não muda as outras configurações', (t) => {
  const saved = {
    menuTheme: 'light', sensitivity: 2, adsSensitivity: 0.5, volume: 0.35, sfxEnabled: false,
    musicEnabled: false, graphics: 'high', autoFps: false, debug: true,
  };
  const page = openGame(t, { saved });
  page.chooseTheme('dark');
  assert.deepEqual(page.saved(), { ...saved, menuTheme: 'dark' });
});

test('T-13 Cuidados: sem o campo na tela, a configuração enviada leva menuTheme auto', (t) => {
  const document = createFakeDocument(readIndexHtml());
  installGlobals(t, {
    document, localStorage: createStorage(),
    window: { location: { search: '' }, addEventListener() {}, innerWidth: 1280, innerHeight: 720 },
  });
  document.querySelector('#set-menu-theme')?.remove();
  const sent = [];
  new UI().bindCallbacks({ onSettingsChange: (settings) => sent.push(settings) });
  document.querySelector('#set-volume').value = '50';
  document.querySelector('#set-volume').dispatch('input');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].menuTheme, 'auto');
});

// --- Script do <head> (primeira pintura) ---

const headScripts = () => {
  const head = readIndexHtml().replace(/<!--[\s\S]*?-->/g, '').match(/<head>([\s\S]*?)<\/head>/)[1];
  return [...head.matchAll(/<script(?![^>]*\b(?:src|type)=)[^>]*>([\s\S]*?)<\/script>/g)].map((found) => found[1]);
};

function runHead({ stored, systemDark = false, withMatchMedia = true, failingStorage, search = '' } = {}) {
  const root = createRoot();
  const system = createSystem(systemDark);
  const keys = [];
  const storage = {
    getItem(key) {
      keys.push(key);
      if (failingStorage === 'getItem') throw new Error('armazenamento bloqueado');
      return key === SETTINGS_KEY ? stored ?? null : null;
    },
    setItem() {},
  };
  const context = { document: { documentElement: root }, location: { search }, addEventListener() {} };
  if (withMatchMedia) context.matchMedia = system.matchMedia;
  Object.defineProperty(context, 'localStorage', {
    get() {
      if (failingStorage === 'access') throw new Error('acesso negado');
      return storage;
    },
  });
  context.window = context;
  vm.createContext(context);
  for (const script of headScripts()) vm.runInContext(script, context);
  return { root, keys, theme: themeOf(root) };
}

test('T-13 comp. 7: o script do head resolve o tema antes do módulo do jogo', async (t) => {
  for (const [label, options, expected] of [
    ['dark salvo com sistema claro', { stored: '{"menuTheme":"dark"}' }, 'dark'],
    ['light salvo com sistema escuro', { stored: '{"menuTheme":"light"}', systemDark: true }, 'light'],
    ['auto salvo com sistema escuro', { stored: '{"menuTheme":"auto"}', systemDark: true }, 'dark'],
    ['nada salvo, sistema escuro', { systemDark: true }, 'dark'],
    ['nada salvo, sistema claro', {}, 'light'],
    ['valor desconhecido', { stored: '{"menuTheme":"sepia"}', systemDark: true }, 'dark'],
    ['JSON inválido', { stored: '{menuTheme:', systemDark: true }, 'dark'],
    ['JSON null', { stored: 'null', systemDark: true }, 'dark'],
    ['getItem falha', { failingStorage: 'getItem', systemDark: true }, 'dark'],
    ['localStorage inacessível', { failingStorage: 'access', systemDark: true }, 'dark'],
    ['sem matchMedia', { withMatchMedia: false, systemDark: true }, 'light'],
    ['sem matchMedia com dark salvo', { withMatchMedia: false, stored: '{"menuTheme":"dark"}' }, 'dark'],
  ]) {
    await t.test(label, () => {
      assert.equal(runHead(options).theme, expected);
    });
  }
});

test('T-13 comp. 7: o head lê a chave atual e mantém o sinal do convite', () => {
  const page = runHead({ stored: '{"menuTheme":"dark"}', search: '?room=D-ABC234' });
  assert.equal(page.keys.includes(SETTINGS_KEY), true);
  assert.equal(page.theme, 'dark');
  assert.equal(page.root.classList.contains('has-invite-link'), true);
});

// --- CSS: cascata pequena sobre o index.html e os arquivos ligados nele ---

function splitTopLevel(text, separator) {
  const parts = [''];
  let depth = 0;
  let quote = '';
  for (const char of text) {
    if (quote) quote = char === quote ? '' : quote;
    else if (char === '"' || char === "'") quote = char;
    else if ('([{'.includes(char)) depth += 1;
    else if (')]}'.includes(char)) depth -= 1;
    else if (depth === 0 && (separator instanceof RegExp ? separator.test(char) : char === separator)) { parts.push(''); continue; }
    parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

function parseBlocks(css) {
  const blocks = [];
  let depth = 0;
  let quote = '';
  let selector = '';
  let body = '';
  for (const char of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (quote) quote = char === quote ? '' : quote;
    else if (char === '"' || char === "'") quote = char;
    else if (char === '{') { depth += 1; if (depth === 1) continue; }
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) { blocks.push({ selector: selector.trim().replace(/\s+/g, ' '), body }); selector = ''; body = ''; continue; }
    } else if (char === ';' && depth === 0) { selector = ''; continue; }
    if (depth === 0) selector += char; else body += char;
  }
  return blocks;
}

const declarationsOf = (body) => splitTopLevel(body, ';').map((line) => {
  const colon = line.indexOf(':');
  const raw = line.slice(colon + 1).trim().replace(/\s+/g, ' ');
  const name = line.slice(0, colon).trim();
  return [name === 'background-color' ? 'background' : name, raw.replace(/\s*!important$/, ''), raw.endsWith('!important')];
});

// Regras fora de @media: a tela do teste é a de 1280 x 720.
const rulesOf = (css) => parseBlocks(css).filter(({ selector }) => !selector.startsWith('@'))
  .flatMap(({ selector, body }) => splitTopLevel(selector, ',').map((part) => ({ selector: part, declarations: declarationsOf(body) })));

const linkedStylesheets = () => [...readIndexHtml().matchAll(/<link rel="stylesheet" href="\.\/([\w.-]+)"/g)].map((found) => found[1]);
const pageRules = () => linkedStylesheets().flatMap((file) => rulesOf(readProjectFile(file)));

function parseSelector(selector) {
  const tokens = splitTopLevel(selector.replace(/\s*([>+~])\s*/g, ' $1 '), /\s/);
  const chain = [];
  let combinator = ' ';
  for (const token of tokens) {
    if ('>+~'.includes(token)) { combinator = token; continue; }
    chain.push({ combinator, simples: token.match(/::?[\w-]+(?:\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))?|\[[^\]]*\]|[#.]?[\w-]+|\*/g) ?? [] });
    combinator = ' ';
  }
  return chain;
}

const siblingsBefore = (element) => {
  const all = element.parentElement?.children ?? [];
  return all.slice(0, all.indexOf(element));
};

function matchesSimple(element, simple, states) {
  if (simple === '*') return true;
  if (simple === ':root') return element.tagName === 'HTML';
  const pseudo = simple.match(/^:([\w-]+)(?:\((.*)\))?$/);
  if (simple.startsWith('::')) return states.includes(simple);
  if (!pseudo) return element.matches(simple);
  const [, name, argument] = pseudo;
  const siblings = element.parentElement?.children ?? [];
  const anyOf = () => splitTopLevel(argument, ',').some((part) => matchesChain(element, parseSelector(part), states));
  if (name === 'is' || name === 'where') return anyOf();
  if (name === 'not') return !anyOf();
  if (name === 'has') {
    const inner = parseSelector(argument.replace(/^>\s*/, ''));
    return element.querySelectorAll('*').some((child) => child.tagName && matchesChain(child, inner, states));
  }
  if (name === 'first-child') return siblings[0] === element;
  if (name === 'last-child') return siblings.at(-1) === element;
  if (name === 'only-child') return siblings.length === 1;
  if (name === 'nth-child') return siblings.indexOf(element) + 1 === Number(argument);
  if (name === 'checked') return element.checked;
  if (name === 'disabled') return element.disabled;
  if (name === 'enabled') return !element.disabled;
  return states.includes(name);
}

function matchesChain(element, chain, states = []) {
  const last = chain.at(-1);
  // O estado (`hover`) e o pseudo-elemento (`::...`) valem só no alvo.
  if (!last.simples.every((simple) => matchesSimple(element, simple, states))) return false;
  if (chain.length === 1) return true;
  const rest = chain.slice(0, -1);
  const candidates = [];
  if (last.combinator === '>') candidates.push(element.parentElement);
  else if (last.combinator === '+') candidates.push(siblingsBefore(element).at(-1));
  else if (last.combinator === '~') candidates.push(...siblingsBefore(element));
  else for (let node = element.parentElement; node; node = node.parentElement) candidates.push(node);
  return candidates.some((node) => node && matchesChain(node, rest));
}

function specificity(selector) {
  return parseSelector(selector).flatMap(({ simples }) => simples).reduce((total, simple) => {
    const inner = simple.match(/^:(is|not|has|where)\((.*)\)$/);
    if (inner?.[1] === 'where') return total;
    if (inner) return total + Math.max(...splitTopLevel(inner[2], ',').map(specificity));
    if (simple.startsWith('#')) return total + 10000;
    if (/^(\.|\[|:(?!:))/.test(simple)) return total + 100;
    return simple === '*' ? total : total + 1;
  }, 0);
}

// Página com o tema dado: devolve os valores calculados de cada elemento.
function styledPage(theme) {
  const document = createFakeDocument(readIndexHtml());
  document.querySelector('html').setAttribute('data-menu-theme', theme);
  const rules = pageRules().map((rule, order) => ({ ...rule, order, chain: parseSelector(rule.selector), weight: specificity(rule.selector) }));
  const cascaded = (element, property, states = []) => {
    let best = null;
    for (const rule of rules) {
      for (const [name, value, important] of rule.declarations) {
        if (name !== property || !matchesChain(element, rule.chain, states)) continue;
        const rank = [Number(important), rule.weight, rule.order];
        const wins = !best || rank.reduce((result, part, i) => result || Math.sign(part - best.rank[i]), 0) >= 0;
        if (wins) best = { value, rank };
      }
    }
    return best?.value;
  };
  const variable = (element, name, states) => {
    for (let node = element; node?.tagName; node = node.parentElement) {
      const value = cascaded(node, name, node === element ? states : []);
      if (value !== undefined) return value;
    }
    return undefined;
  };
  const resolve = (element, value, states) => value?.replace(/var\((--[\w-]+)(?:\s*,\s*([^()]*))?\)/g,
    (whole, name, fallback) => resolve(element, variable(element, name, states) ?? fallback ?? whole, states));
  const value = (element, property, states) => resolve(element, cascaded(element, property, states), states);
  const color = (element, states = []) => {
    for (let node = element; node?.tagName; node = node.parentElement) {
      const found = value(node, 'color', node === element ? states : []);
      if (found !== undefined && !['inherit', 'currentColor'].includes(found)) return hex(found);
    }
    return undefined;
  };
  // A cor do fundo é a última camada; as texturas e as URLs não têm `#`.
  const background = (element, states) => hex(value(element, 'background', states)?.match(/#[0-9a-f]{3,8}\b/gi)?.at(-1));
  const $ = (selector) => {
    const found = document.querySelector(selector);
    if (!found) throw new Error(`sem elemento ${selector} na página`);
    return found;
  };
  const append = (parent, html) => {
    const holder = document.createElement('div');
    holder.innerHTML = html;
    const [element] = holder.children;
    $(parent).append(element);
    return element;
  };
  return { document, $, append, value, color, background, variable: (name) => resolve($('html'), variable($('html'), name)) };
}

function hex(color) {
  const named = { white: '#ffffff', black: '#000000' }[color] ?? color;
  const short = named?.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  return (short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : named)?.toLowerCase();
}

function contrast(first, second) {
  const luminance = (color) => {
    assert.match(String(color), /^#[0-9a-f]{6}$/, `cor não opaca ou ausente: ${color}`);
    const [r, g, b] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16) / 255)
      .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [low, high] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

const assertReadable = (text, background, label) => {
  const ratio = contrast(text, background);
  assert.equal(ratio >= 4.5, true, `${label}: ${text} sobre ${background} dá ${ratio.toFixed(2)}:1`);
};

const DARK_PALETTE = {
  '--urna-ink': '#b9dcae', '--urna-ink-muted': '#86a37f', '--urna-screen': '#121a14', '--urna-screen-dim': '#1e2a20',
  '--urna-plastic': '#3a3c38', '--urna-plastic-light': '#5a5d56', '--urna-plastic-shade': '#262824',
  '--urna-plastic-side': '#1b1c19', '--urna-outline': '#0b0c0a', '--urna-bezel': '#161714', '--urna-error': '#b32d23',
};
// Valores de c4ecc70.
const LIGHT_PALETTE = {
  '--urna-ink': '#18211b', '--urna-ink-muted': '#46534a', '--urna-screen': '#cdd8c4', '--urna-screen-dim': '#b6c3ad',
  '--urna-plastic': '#c4c1b5', '--urna-plastic-light': '#e6e3d8', '--urna-plastic-shade': '#9c998c',
  '--urna-plastic-side': '#7b786c', '--urna-outline': '#1d1d19', '--urna-bezel': '#2b2c28', '--urna-error': '#8f1d14',
};
const LIGHT_VOTE_MARK = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8' shape-rendering='crispEdges'%3E%3Cpath fill='%23cdd8c4' d='M0 0h2v1h1v1h2V1h1V0h2v2H7v1H6v2h1v1h1v2H6V7H5V6H3v1H2v1H0V6h1V5h1V3H1V2H0z'/%3E%3C/svg%3E")`;

test('T-13 comp. 6 e paleta: cada variável escura tem o valor do contrato', () => {
  const page = styledPage('dark');
  assert.deepEqual(Object.fromEntries(Object.keys(DARK_PALETTE).map((name) => [name, hex(page.variable(name))])), DARK_PALETTE);
  assert.equal(page.variable('--urna-vote-mark'), LIGHT_VOTE_MARK.replace('%23cdd8c4', '%23121a14'));
});

test('T-13 Nunca: as variáveis do modo claro não mudam', () => {
  const page = styledPage('light');
  assert.deepEqual(Object.fromEntries(Object.keys(LIGHT_PALETTE).map((name) => [name, hex(page.variable(name))])), LIGHT_PALETTE);
  assert.equal(page.variable('--urna-vote-mark'), LIGHT_VOTE_MARK);
});

// Cada declaração de c4ecc70 com cor fixa, com as variáveis já trocadas pelo valor claro.
const LIGHT_DECLARATIONS = [
  ['.overlay-menu', 'background', 'rgba(12, 14, 11, 0.38)'],
  ['.urna-body', 'box-shadow', 'inset 0 4px 0 #e6e3d8, inset 4px 0 0 #d6d3c8, inset -4px 0 0 #9c998c, inset 0 -4px 0 #9c998c, 0 -4px 0 #1d1d19, -4px 0 0 #1d1d19, 4px 0 0 #1d1d19, 0 12px 0 #7b786c, -4px 12px 0 #1d1d19, 4px 12px 0 #1d1d19, 0 16px 0 #1d1d19, 12px 28px 0 rgba(0, 0, 0, 0.38)'],
  ['.brand-tagline', 'color', '#34332c'],
  ['.urna-screen', 'box-shadow', 'inset 0 6px 0 rgba(24, 33, 27, 0.22), inset 6px 0 0 rgba(24, 33, 27, 0.12), 0 -4px 0 #9c998c, -4px 0 0 #9c998c, 4px 0 0 #e6e3d8, 0 4px 0 #e6e3d8'],
  ['.urna-body .status-text.error', 'color', '#ffffff'],
  ['.urna-keys::before', 'background', 'rgba(24, 33, 27, 0.07)'],
  ['.urna-key-green', '--key-face', '#4cb861'], ['.urna-key-green', '--key-light', '#8edc97'], ['.urna-key-green', '--key-side', '#246b34'],
  ['.urna-key-orange', '--key-face', '#ee8b2d'], ['.urna-key-orange', '--key-light', '#ffc07a'], ['.urna-key-orange', '--key-side', '#93480d'],
  ['.urna-key-white', '--key-face', '#ebe8dd'], ['.urna-key-white', '--key-light', '#ffffff'], ['.urna-key-white', '--key-side', '#8f8c80'],
  ['.urna-key-red', '--key-face', '#c5352b'], ['.urna-key-red', '--key-light', '#e8796c'], ['.urna-key-red', '--key-side', '#701710'],
  ['.urna-key-red', 'color', '#ffffff'],
  ['.urna-key-black', '--key-face', '#33342f'], ['.urna-key-black', '--key-light', '#5b5c54'], ['.urna-key-black', '--key-side', '#121310'],
  ['.urna-key-black', 'color', '#f2efe4'],
  ['.urna-key-black:hover:not(:disabled)', 'background', '#4a4b44'],
  ['.urna-key-red:hover:not(:disabled)', 'background', '#ad2a21'],
  ['.urna-window-note', 'color', '#34332c'],
  ['.urna-display', 'background', '#0f1611'],
  ['.urna-display', 'box-shadow', 'inset 0 4px 0 #000000, 0 3px 0 #e6e3d8, 0 -3px 0 #9c998c'],
  ['.urna-display', 'color', '#b9f0a8'],
  ['.rule-key-badge', 'background', '#ebe8dd'],
  ['.rule-key-badge', 'box-shadow', 'inset 0 3px 0 #ffffff, inset 3px 0 0 #ffffff, 0 -3px 0 #1d1d19, -3px 0 0 #1d1d19, 3px 0 0 #1d1d19, 0 8px 0 #8f8c80, -3px 8px 0 #1d1d19, 3px 8px 0 #1d1d19, 0 11px 0 #1d1d19'],
  ['.map-vote-bar-fill', 'background', '#4cb861'],
  ['.team-heading', 'background', '#0b100d'],
  [".urna-body input[type='range']::-webkit-slider-thumb", 'background', '#ebe8dd'],
  [".urna-body input[type='range']::-webkit-slider-thumb", 'box-shadow', 'inset 0 -6px 0 #8f8c80'],
  [".urna-body input[type='range']::-moz-range-thumb", 'background', '#ebe8dd'],
  ['.urna-printer::before', 'background', '#000000'],
  ['.urna-printer::before', 'box-shadow', 'inset 0 4px 0 #000000, inset 0 -6px 0 #2b2c28, 0 4px 0 #e6e3d8, 0 -4px 0 #9c998c'],
  ['.urna-paper', 'background', '#f5f2e6'],
  ['.urna-paper', 'color', '#22221d'],
  ['.urna-paper h2', 'border-bottom', '3px dashed #22221d'],
  ['.match-end-table th', 'border-block', '3px solid #22221d'],
  ['.match-end-table td', 'border-bottom', '2px dotted #8b887b'],
  ['.match-end-table .local-row', 'background', '#dcd8c6'],
  ['.match-end-table .team-row td', 'background', '#0b100d'],
];

test('T-13 Nunca: cada cor fixa do modo claro tem o mesmo valor de antes', () => {
  const rules = [...rulesOf(readProjectFile('menu.css')), ...rulesOf(readProjectFile('urna_windows.css'))];
  const variables = Object.fromEntries(rules.filter((rule) => rule.selector === ':root')
    .flatMap((rule) => rule.declarations).map(([name, value]) => [name, value]));
  const resolve = (value) => value?.replace(/var\((--[\w-]+)\)/g, (whole, name) => resolve(variables[name]) ?? whole);
  const current = LIGHT_DECLARATIONS.map(([selector, property]) => [selector, property, resolve(rules
    .filter((rule) => rule.selector === selector).flatMap((rule) => rule.declarations)
    .filter(([name]) => name === property).at(-1)?.[1])]);
  assert.deepEqual(current, LIGHT_DECLARATIONS);
});

test('T-13 Nunca: no claro, os textos sobre plástico e as teclas mantêm a cor calculada', () => {
  const page = styledPage('light');
  const colors = [
    '.brand-tagline', '.menu-identity label', '#settings-overlay h2', '#settings-overlay .urna-window-note', '#match-end-overlay h2',
    '.urna-key-white', '.urna-key-green', '.urna-key-orange', '.urna-key-red',
  ].map((selector) => [selector, page.color(page.$(selector))]);
  assert.deepEqual(colors, [
    ['.brand-tagline', '#34332c'], ['.menu-identity label', '#18211b'], ['#settings-overlay h2', '#1d1d19'],
    ['#settings-overlay .urna-window-note', '#34332c'], ['#match-end-overlay h2', '#1d1d19'],
    ['.urna-key-white', '#1d1d19'], ['.urna-key-green', '#1d1d19'], ['.urna-key-orange', '#1d1d19'], ['.urna-key-red', '#ffffff'],
  ]);
});

test('T-13 paleta: texto sobre plástico é #e6e3d8 e legível no escuro', () => {
  const page = styledPage('dark');
  const plastic = page.background(page.$('.panel-menu'));
  const texts = [
    page.$('.brand-tagline'),
    ...page.document.querySelectorAll('.menu-identity label'),
    ...page.document.querySelectorAll('.urna-window h2').filter((title) => !title.closest('.urna-paper')),
    ...page.document.querySelectorAll('.urna-window-note'),
  ];
  assert.equal(plastic, '#3a3c38');
  assert.equal(texts.length >= 20, true);
  for (const element of texts) {
    const label = element.textContent.trim().slice(0, 40);
    assert.equal(page.color(element), '#e6e3d8', label);
    assertReadable(page.color(element), plastic, label);
  }
});

test('T-13 paleta: tecla branca e número da regra usam as cores escuras do contrato', () => {
  const page = styledPage('dark');
  const key = page.$('.urna-key-white');
  const badge = page.append('#rule-vote-grid', '<span class="rule-key-badge">1</span>');
  assert.deepEqual(['--key-face', '--key-light', '--key-side'].map((name) => hex(page.value(key, name))), ['#565850', '#777a70', '#2b2c28']);
  assert.equal(page.background(key), '#565850');
  assert.equal(page.color(key), '#f2efe4');
  assert.equal(page.background(badge), '#565850');
  assert.equal(page.color(badge), '#f2efe4');
  const shadow = page.value(badge, 'box-shadow');
  assert.deepEqual([shadow.includes('#777a70'), shadow.includes('#2b2c28'), shadow.includes('#ffffff')], [true, true, false]);
});

test('T-13 paleta: as alças dos controles usam a tecla escura', () => {
  const page = styledPage('dark');
  const slider = page.$('#set-volume');
  assert.equal(page.background(slider, ['::-webkit-slider-thumb']), '#565850');
  assert.equal(page.background(slider, ['::-moz-range-thumb']), '#565850');
  assert.match(page.value(slider, 'box-shadow', ['::-webkit-slider-thumb']), /#2b2c28/);
});

test('T-13 paleta: teclas verde, laranja e vermelha não mudam no escuro', () => {
  const page = styledPage('dark');
  for (const [selector, colors] of [
    ['.urna-key-green', ['#4cb861', '#8edc97', '#246b34']],
    ['.urna-key-orange', ['#ee8b2d', '#ffc07a', '#93480d']],
    ['.urna-key-red', ['#c5352b', '#e8796c', '#701710']],
  ]) {
    const key = page.$(selector);
    assert.deepEqual(['--key-face', '--key-light', '--key-side'].map((name) => hex(page.value(key, name))), colors, selector);
  }
});

test('T-13 paleta: o papel do fim de partida fica claro, com texto escuro legível', () => {
  const page = styledPage('dark');
  const paper = page.$('.urna-paper');
  const cell = page.append('#match-end-body', '<tr><td>Ana</td></tr>').querySelector('td');
  assert.equal(page.background(paper), '#cfcabb');
  assert.equal(page.color(paper), '#22221d');
  for (const element of [page.$('.urna-paper h2'), page.$('#match-end-winner'), page.$('.match-end-table th'), cell, page.$('#match-end-status')]) {
    assertReadable(page.color(element), page.background(paper), element.textContent.trim());
  }
});

test('T-13 Nunca: texto escuro das teclas tem 4,5:1, parado e com o ponteiro em cima', async (t) => {
  for (const selector of ['.urna-key-white', '.urna-key-green', '.urna-key-orange', '.urna-key-red']) {
    for (const states of [[], ['hover']]) {
      await t.test(`${selector} ${states.join('')}`.trim(), () => {
        const page = styledPage('dark');
        const key = page.$(selector);
        assertReadable(page.color(key, states), page.background(key, states), selector);
      });
    }
  }
});

test('T-13 Nunca: textos das telas, dos campos e do erro têm 4,5:1 no escuro', () => {
  const page = styledPage('dark');
  const variable = (name) => hex(page.variable(name));
  for (const [text, background] of [
    ['--urna-ink', '--urna-screen'], ['--urna-ink', '--urna-screen-dim'],
    ['--urna-ink-muted', '--urna-screen'], ['--urna-ink-muted', '--urna-screen-dim'],
  ]) {
    assertReadable(variable(text), variable(background), `${text} em ${background}`);
  }
  const settingsScreen = page.background(page.$('#settings-overlay .urna-screen'));
  assertReadable(page.color(page.$('label[for="set-graphics"]')), settingsScreen, 'rótulo das Configurações');
  assertReadable(page.color(page.$('#set-menu-theme')), page.background(page.$('#set-menu-theme')), 'lista do tema');
  assertReadable(page.color(page.$('#player-name')), page.background(page.$('#player-name')), 'campo do nome');
  const error = page.$('#menu-status');
  error.classList.add('error');
  assertReadable(page.color(error), page.background(error), 'mensagem de erro');
  const display = page.$('.urna-display');
  assertReadable(page.color(display), page.background(display), 'visor');
});

test('T-13 Nunca: opção desativada e escolhida tem 4,5:1 no escuro', async (t) => {
  for (const [label, grid, classes] of [
    ['arma', '#hub-weapons-grid', 'hub-card selected'],
    ['regra', '#rule-vote-grid', 'rule-vote-card selected'],
  ]) {
    await t.test(label, () => {
      const page = styledPage('dark');
      const card = page.append(grid, `<button class="${classes}" disabled>Opção</button>`);
      assertReadable(page.color(card), page.background(card), label);
    });
  }
});

test('T-13 paleta: os textos do convite sobre o plástico são #e6e3d8 no escuro', () => {
  const page = styledPage('dark');
  const plastic = page.background(page.$('#customize-overlay .urna-window'));
  assert.equal(plastic, '#3a3c38');
  for (const selector of ['.invite-name-field label', '#invite-status']) {
    assert.equal(page.color(page.$(selector)), '#e6e3d8', selector);
    assertReadable(page.color(page.$(selector)), plastic, selector);
  }
});

const FIXED_COLOR = /(?:#|%23)[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|(?<![\w-])(?:black|white|red|green|blue|yellow|orange|purple|pink|brown|gr[ae]y|silver|gold|beige|ivory|navy|teal|olive|maroon|lime|aqua|cyan|magenta|fuchsia|whitesmoke|gainsboro|(?:dark|light|dim)(?:gr[ae]y|green|blue))(?![\w-])/i;

// Em c4ecc70 nenhuma regra dentro de @media tem cor fixa.
const LIGHT_MEDIA_COLORS = [];

test('T-13 Nunca: nenhuma regra em @media ganha cor fixa no modo claro', () => {
  const inMedia = (css, media) => parseBlocks(css).flatMap(({ selector, body }) => {
    if (selector.startsWith('@media')) return inMedia(body, selector);
    if (!media) return [];
    return declarationsOf(body).filter(([, value]) => FIXED_COLOR.test(value))
      .map(([property, value]) => [media, selector, property, value]);
  });
  const found = ['menu.css', 'urna_windows.css'].flatMap((file) => inMedia(readProjectFile(file)));
  assert.deepEqual(found, LIGHT_MEDIA_COLORS);
});

test('T-13 Cuidados: color-scheme escuro entra nas listas do menu e não na página', () => {
  const dark = styledPage('dark');
  // `color-scheme` é herdado: vale o da lista ou o de uma peça do menu em volta dela.
  const schemes = [];
  for (let node = dark.$('#set-menu-theme'); node.tagName !== 'BODY'; node = node.parentElement) {
    schemes.push(dark.value(node, 'color-scheme'));
  }
  assert.match(String(schemes.find(Boolean)), /dark/);
  for (const selector of ['html', 'body', '#hud']) assert.equal(dark.value(dark.$(selector), 'color-scheme'), undefined, selector);
  const light = styledPage('light');
  assert.equal(light.value(light.$('#set-menu-theme'), 'color-scheme'), undefined);
});

test('T-13 comp. 6: o CSS escuro depende só do atributo e vem depois de urna_windows.css', () => {
  const files = linkedStylesheets();
  assert.equal(files.indexOf('menu_dark.css') > files.indexOf('urna_windows.css'), true);
  const selectorsOf = (css) => parseBlocks(css).flatMap(({ selector, body }) => (
    selector.startsWith('@') ? selectorsOf(body) : splitTopLevel(selector, ',')));
  const selectors = selectorsOf(readProjectFile('menu_dark.css'));
  assert.equal(selectors.length > 0, true);
  assert.deepEqual(selectors.filter((selector) => !selector.startsWith(':root[data-menu-theme="dark"]')), []);
  assert.deepEqual(files.filter((file) => /prefers-color-scheme/.test(readProjectFile(file).replace(/\/\*[\s\S]*?\*\//g, ''))), []);
});

test('T-13 Nunca: o CSS escuro não alcança o mapa, o HUD, o placar nem as cores dos times', () => {
  const document = createFakeDocument(readIndexHtml());
  document.querySelector('html').setAttribute('data-menu-theme', 'dark');
  const elements = ['#canvas-container', '#debug-panel', '#hud', '#death-overlay', '#scoreboard']
    .flatMap((selector) => [document.querySelector(selector), ...document.querySelector(selector).querySelectorAll('*')]);
  const rules = rulesOf(readProjectFile('menu_dark.css'));
  const reaching = rules.filter(({ selector }) => elements.some((element) => matchesChain(element, parseSelector(selector), ['hover'])));
  assert.equal(elements.length > 50, true);
  assert.deepEqual(reaching.map((rule) => rule.selector), []);
  const teamVariables = rules.flatMap((rule) => rule.declarations).map(([name]) => name).filter((name) => /^--(team|swatch)/.test(name));
  assert.deepEqual(teamVariables, []);
});

// --- Logo ---

const logoColors = (path) => [...readProjectFile(path).matchAll(/fill="(#\w+)"/g)].map((found) => found[1]);

test('T-30 comp. 1 e 2: o logo escuro é o claro com o preto e o vermelho trocados, e a sombra igual', () => {
  const light = readProjectFile('public/logo.svg');
  const dark = readProjectFile('public/logo-dark.svg');
  assert.deepEqual(logoColors('public/logo.svg'), ['#e3e0d4', '#b3201a', '#1d1d19']);
  assert.deepEqual(logoColors('public/logo-dark.svg'), ['#e3e0d4', '#d8342a', '#0b0c0a']);
  assert.equal(dark.replaceAll('\r', ''),
    light.replaceAll('#1d1d19', '#0b0c0a').replaceAll('#b3201a', '#d8342a').replaceAll('\r', ''));
});

test('T-30 comp. 3: no logo escuro, a letra e a sombra têm contraste de 3 para 1 nas duas palavras', async (t) => {
  const [shadow, red, black] = logoColors('public/logo-dark.svg');
  for (const [word, letter] of [['CAOS', red], ['CRACIA', black]]) {
    await t.test(word, () => {
      const ratio = contrast(letter, shadow);
      assert.equal(ratio >= 3, true, `${letter} sobre ${shadow} dá ${ratio.toFixed(2)}:1`);
    });
  }
});

test('T-13 comp. 10 e T-29 comp. 3: aparece um logo por tema, e o leitor de tela lê Caoscracia uma vez', async (t) => {
  for (const [theme, source] of [['light', './logo.svg'], ['dark', './logo-dark.svg']]) {
    await t.test(theme, () => {
      const page = styledPage(theme);
      const logos = page.document.querySelectorAll('.brand img');
      const shown = logos.filter((logo) => {
        for (let node = logo; node?.tagName !== 'HTML'; node = node.parentElement) {
          const display = page.value(node, 'display');
          if (display === 'none' || (display === undefined && node.hidden)) return false;
        }
        return true;
      });
      assert.equal(logos.length, 2);
      assert.deepEqual(shown.map((logo) => logo.getAttribute('src')), [source]);
      assert.equal(shown[0].getAttribute('alt'), 'Caoscracia');
      assert.equal(shown[0].getAttribute('aria-hidden'), null);
    });
  }
});

// --- Nome do jogo ---

const listProjectFiles = (folder) => readdirSync(new URL(`../${folder}`, import.meta.url), { recursive: true })
  .map((path) => `${folder}/${path.replaceAll('\\', '/')}`)
  .filter((path) => /\.\w+$/.test(path));

test('T-29 comp. 1: o título da página e o do README dizem Caoscracia', () => {
  assert.match(readIndexHtml(), /<title>Caoscracia — FPS Multiplayer P2P<\/title>/);
  assert.equal(readProjectFile('README.md').split(/\r?\n/)[0], '# Caoscracia — FPS Multiplayer P2P Retrô');
});

test('T-29 comp. 3: os dois logos se apresentam como Caoscracia', () => {
  for (const path of ['public/logo.svg', 'public/logo-dark.svg']) {
    assert.equal(readProjectFile(path).match(/aria-label="([^"]*)"/)?.[1], 'Caoscracia', path);
  }
});

test('T-29 Nunca: não sobra o nome antigo na página, no README, no guia de estilo, em src/ nem em public/', () => {
  const files = ['index.html', 'README.md', 'docs/estilo_grafico.md', ...listProjectFiles('src'), ...listProjectFiles('public')];
  assert.equal(files.includes('src/main.js') && files.includes('public/logo.svg'), true);
  assert.deepEqual(files.filter((path) => /chaoscracy/i.test(readProjectFile(path))), []);
});

