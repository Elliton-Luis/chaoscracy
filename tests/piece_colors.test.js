// Task 18: polo lisa, polo bordô e 20 cores por peça. Player real sem navegador; a UI usa o DOM falso.
// Os asserts comparam só textos, números e booleanos: nunca objetos Three.js.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import { COSMETICS, DEFAULT_APPEARANCE } from '../src/config.js';
import { Game } from '../src/game.js';
import { MSG } from '../src/network/protocol.js';
import { Player } from '../src/player.js';
import { TeamMarkers } from '../src/team_markers.js';
import { TEAM_COLORS } from '../src/teams.js';
import { createCosmeticIconDataURL } from '../src/textures.js';
import { PROFILE_KEY, createFakeDocument, createStorage, installGlobals, mountMenu } from './fake_menu_dom.js';
import { connect, match, player as playerOf, sentOf } from './fake_party_game.js';

// Canvas que anota o desenho no DOM falso: ícones iguais geram o mesmo texto.
function recordingContext(log) {
  return new Proxy({}, {
    get: (_, name) => (...args) => {
      log.push(`${String(name)}(${args.join(',')})`);
      if (name === 'getImageData') return { data: new Uint8ClampedArray(args[2] * args[3] * 4) };
      if (name === 'measureText') return { width: 0 };
      return { addColorStop() {} };
    },
    set: (_, name, value) => { log.push(`${String(name)}=${value}`); return true; },
  });
}
const canvasPrototype = Object.getPrototypeOf(createFakeDocument('<canvas></canvas>').querySelector('canvas'));
canvasPrototype.getContext = function getContext() { this.drawing = []; return recordingContext(this.drawing); };
canvasPrototype.toDataURL = function toDataURL() { return (this.drawing ?? []).join(';'); };

// O módulo novo é carregado dentro do teste: sem ele, cada teste falha sozinho.
const loadColors = () => import('../src/piece_colors.js');

const PALETTE = [
  ['white_light', 0xf8fafc, 'Branco claro'], ['white_dark', 0xd6d3c8, 'Branco escuro'],
  ['red_light', 0xef5350, 'Vermelho claro'], ['red_dark', 0x8e1b1b, 'Vermelho escuro'],
  ['green_light', 0x66bb6a, 'Verde claro'], ['green_dark', 0x1f5a2c, 'Verde escuro'],
  ['blue_light', 0x64a8f0, 'Azul claro'], ['blue_dark', 0x1e3a78, 'Azul escuro'],
  ['yellow_light', 0xffe066, 'Amarelo claro'], ['yellow_dark', 0xb8860b, 'Amarelo escuro'],
  ['orange_light', 0xffa552, 'Laranja claro'], ['orange_dark', 0xb4500f, 'Laranja escuro'],
  ['purple_light', 0xb07ce8, 'Roxo claro'], ['purple_dark', 0x4f2683, 'Roxo escuro'],
  ['pink_light', 0xf8a5c8, 'Rosa claro'], ['pink_dark', 0xb02a68, 'Rosa escuro'],
  ['black_light', 0x3a3a40, 'Preto claro'], ['black_dark', 0x1c1c21, 'Preto escuro'],
  ['gray_light', 0xb4b8be, 'Cinza claro'], ['gray_dark', 0x5f646c, 'Cinza escuro'],
];
const SLOTS = ['outfit', 'pants', 'shoes', 'headgear', 'face', 'vest', 'hair', 'skin', 'outfitTrim', 'pantsTrim'];
const ORIGINAL = Object.fromEntries(SLOTS.map((slot) => [slot, 'original']));
const ORIGINAL_NAME = 'Cor original';
const SWATCH_NAMES = [ORIGINAL_NAME, ...PALETTE.map(([, , name]) => name)];
const PURPLE = 0xb07ce8;
const EVERY_SLOT = {
  outfit: 'purple_light', pants: 'green_light', shoes: 'orange_light', headgear: 'blue_light',
  face: 'pink_light', vest: 'yellow_light', hair: 'red_light', skin: 'gray_dark',
  outfitTrim: 'white_dark', pantsTrim: 'black_light',
};
const FULL_LOOK = { outfit: 'terno', headgear: 'cap', vest: 'kevlar', face: 'beard_short', skinTone: 'ebano', pants: 'jeans_azul' };
const FLASH = 0xff2a2a;
const CHICKEN_YELLOW = 0xfacc15;
const MEDIO = 0xd9a982;
const CREAM = 0xeadfc8;
const BURGUNDY = 0x7f1d3a;

// ---- Leitura das malhas: só strings, números e booleanos saem daqui ----

const build = (appearance = {}) => new Player({ id: 'p1', name: 'p1', appearance: { ...DEFAULT_APPEARANCE, ...appearance } });
const colored = (look, colors) => ({ ...look, colors: { ...ORIGINAL, ...colors } });

function sideOf(player, mesh) {
  for (let node = mesh; node; node = node.parent) {
    if (player && (node === player.leftLegPivot || node === player.rightLegPivot)) return true;
  }
  return false;
}

function describeMeshes(root, player = null) {
  root.updateMatrixWorld(true);
  const found = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.visible) return;
    const color = mesh.material.color.getHex();
    const { width, height, depth } = mesh.geometry.parameters ?? {};
    const shape = `${mesh.geometry.type}${JSON.stringify(mesh.geometry.parameters ?? {})}`;
    const matrix = mesh.matrixWorld.elements.map((n) => n.toFixed(4)).join(',');
    const hsl = mesh.material.color.getHSL({}, THREE.SRGBColorSpace);
    found.push({
      place: `${shape}|${matrix}`, color, size: [width, height, depth].join('x'), width, height,
      leg: sideOf(player, mesh), lightness: hsl.l, hue: hsl.h * 360, material: mesh.material,
    });
  });
  return found;
}

function meshesOf(appearance) {
  const player = build(appearance);
  return describeMeshes(player.meshGroup, player);
}

const countColor = (meshes, color) => meshes.filter((m) => m.color === color).length;
const countSize = (meshes, size, color) => meshes.filter((m) => m.size === size && m.color === color).length;
const digest = (text) => createHash('sha1').update(text).digest('hex').slice(0, 12);
const meshDigest = (appearance) => digest(meshesOf(appearance).map((m) => `${m.place}|${m.color}`).sort().join('\n'));

const TORSO = '0.46x0.62x0.26';
const CHEST_PANEL = '0.16x0.52x0.03';
const HEAD = '0.3x0.32x0.3';
const HAND = '0.11x0.11x0.11';
const sleeves = (meshes, color) => meshes.filter((m) => m.color === color && m.width === 0.14 && (m.height === 0.46 || m.height === 0.44)).length;
// Gola de trás (largura perto de 0,3), duas abas e dois punhos.
function isPoloTrim(mesh) {
  const [width, height, depth] = mesh.size.split('x').map(Number);
  const collarBack = Math.abs(width - 0.3) < 0.02 && height === 0.05 && depth === 0.04;
  return collarBack || mesh.size === '0.11x0.055x0.03' || (width === 0.152 && height === 0.05);
}
const polo = {
  stripe: (meshes) => meshes.filter((m) => m.size === '0.475x0.07x0.3'),
  trim: (meshes) => meshes.filter(isPoloTrim),
};

// ---- DOM: fileiras de cores ----

const readName = (element) => element.getAttribute('aria-label') ?? element.ariaLabel ?? '';
const readTitle = (element) => element.getAttribute('title') ?? element.title ?? '';
const readPressed = (element) => String(element.getAttribute('aria-pressed') ?? element.ariaPressed);

function isShown(element) {
  // A janela fica `hidden` até abrir; só conta o que está escondido dentro dela.
  for (let node = element; node && node.id !== 'customize-overlay'; node = node.parentElement) {
    if (node.hidden || node.classList.contains('hidden') || node.style.display === 'none') return false;
  }
  return true;
}

function isDisabled(element) {
  for (let node = element; node; node = node.parentElement) {
    if (node.hasAttribute('disabled') || node.disabled === true || node.getAttribute('aria-disabled') === 'true') return true;
  }
  return false;
}

// Cada fileira são 21 botões seguidos, na ordem em que aparecem na janela.
function colorRows(menu) {
  const swatches = menu.$('#customize-overlay').querySelectorAll('button')
    .filter((button) => SWATCH_NAMES.includes(readName(button)) && isShown(button));
  return Array.from({ length: Math.ceil(swatches.length / SWATCH_NAMES.length) },
    (_, i) => swatches.slice(i * SWATCH_NAMES.length, (i + 1) * SWATCH_NAMES.length));
}

const openTab = (menu, tab) => menu.$(`[data-cust-tab="${tab}"]`).click();
const pickCard = (menu, id) => menu.$(`[data-cust-value="${id}"]`).click();

function pickColor(menu, row, name) {
  const swatch = colorRows(menu)[row]?.find((button) => readName(button) === name);
  assert.equal(Boolean(swatch), true, `fileira ${row} sem a cor ${name}`);
  swatch.click();
}

const chosenNames = (row) => row.filter((button) => readPressed(button) === 'true').map(readName).join(',');
const cardIcon = (menu, id) => menu.$(`[data-cust-value="${id}"] img`).src;
const savedAppearance = (storage) => JSON.parse(storage.getItem(PROFILE_KEY)).appearance;

// ---- Comportamentos 1 a 3: polos ----

test('T-18 comp. 1 e 2: as polos novas têm id, nome e descrição', () => {
  const read = (id) => ['id', 'name', 'desc'].map((key) => COSMETICS.outfits[id]?.[key]).join(' | ');

  assert.equal(read('polo_lisa'), 'polo_lisa | Polo Lisa | Polo de uma cor só, com gola e botões');
  assert.equal(read('polo_bordo'), 'polo_bordo | Polo Bordô | Polo bordô com gola e listra creme');
});

test('T-18 comp. 1: a polo lisa é branca, sem listra, com gola e punhos um pouco mais escuros', () => {
  const meshes = meshesOf({ outfit: 'polo_lisa' });
  const torso = meshes.find((m) => m.size === TORSO);
  const trim = polo.trim(meshes);

  assert.equal(torso.lightness > 0.9, true, 'corpo branco');
  assert.equal(sleeves(meshes, torso.color), 2, 'mangas na cor do corpo');
  assert.equal(polo.stripe(meshes).length, 0, 'sem listra');
  assert.equal(trim.length, 5, 'gola e punhos');
  assert.equal(trim.every((m) => m.lightness < torso.lightness && m.lightness > 0.6), true, 'um pouco mais escuros');
});

test('T-18 comp. 2: a polo bordô tem corpo bordô e gola, punhos e listra creme', () => {
  const meshes = meshesOf({ outfit: 'polo_bordo' });

  assert.equal(countSize(meshes, TORSO, BURGUNDY), 1, 'tronco');
  assert.equal(sleeves(meshes, BURGUNDY), 2, 'mangas');
  assert.equal(countColor(polo.trim(meshes), CREAM), 5, 'gola e punhos');
  assert.equal(countColor(polo.stripe(meshes), CREAM), 1, 'listra');
});

test('T-18 comp. 3: as três polos têm o mesmo desenho; só a lisa não tem listra', () => {
  const shapes = (outfit) => meshesOf({ outfit }).map((m) => m.place).sort().join('\n');
  const stripe = polo.stripe(meshesOf({ outfit: 'polo_branca' }))[0].place;
  const withoutStripe = shapes('polo_branca').split('\n').filter((place) => place !== stripe).join('\n');

  assert.equal(shapes('polo_bordo') === shapes('polo_branca'), true, 'bordô');
  assert.equal(shapes('polo_lisa') === withoutStripe, true, 'lisa');
});

// ---- Comportamento 4: paleta ----

test('T-18 comp. 4: a paleta tem as 20 cores na ordem, com id, tom e nome', async () => {
  const { PIECE_COLORS } = await loadColors();

  const current = Object.entries(PIECE_COLORS).map(([key, item]) => {
    const hex = item.hex ?? item.color;
    const value = typeof hex === 'string' ? Number.parseInt(hex.replace('#', ''), 16) : hex;
    return `${item.id ?? key}:${value}:${item.name ?? item.label}`;
  });

  assert.equal(current.join(' | '), PALETTE.map((color) => color.join(':')).join(' | '));
});

// ---- Comportamentos 5 e 6: escolha e padrão ----

test('T-18 comp. 5: as vagas de cor são as do contrato (dez com a task 22)', async () => {
  const { COLOR_SLOTS } = await loadColors();

  const slots = Array.isArray(COLOR_SLOTS) ? COLOR_SLOTS : Object.keys(COLOR_SLOTS);

  assert.equal([...slots].sort().join(), [...SLOTS].sort().join());
});

test('T-18 comp. 5: cada vaga aceita as 20 cores e original', async () => {
  const { normalizePieceColors } = await loadColors();

  for (const id of ['original', ...PALETTE.map(([color]) => color)]) {
    const result = normalizePieceColors(Object.fromEntries(SLOTS.map((slot) => [slot, id])));

    assert.equal(SLOTS.map((slot) => result[slot]).join(), SLOTS.map(() => id).join(), id);
  }
});

test('T-18 comp. 5: pieceColor devolve o tom escolhido ou a cor original da peça', async () => {
  const { pieceColor, normalizePieceColors } = await loadColors();
  const colors = normalizePieceColors({ outfit: 'red_light' });

  assert.equal(pieceColor(colors, 'outfit', 0x123456), 0xef5350);
  assert.equal(pieceColor(colors, 'pants', 0x123456), 0x123456);
});

test('T-18 comp. 6: sem cores salvas, tudo é original', async (t) => {
  const { normalizePieceColors } = await loadColors();
  const expected = JSON.stringify(Object.entries(ORIGINAL).sort());
  const read = (colors) => JSON.stringify(Object.entries(colors ?? {}).sort());
  const menu = mountMenu(t, { profile: { appearance: FULL_LOOK } });

  assert.equal(read(normalizePieceColors(undefined)), expected, 'normalização');
  assert.equal(read(build(FULL_LOOK).appearance.colors), expected, 'jogador');
  assert.equal(read(menu.ui.selectedAppearance.colors), expected, 'perfil antigo');
});

// ---- Comportamentos 7 a 11: fileiras ----

const ROWS_PER_TAB = [['outfit', 'outfit,outfitTrim'], ['pants', 'pants,shoes,pantsTrim'], ['hairstyle', 'hair'], ['headgear', 'headgear'], ['face', 'face'], ['vest', 'vest'], ['skinTone', 'skin']];
const LOOK_WITH_PIECES = { ...FULL_LOOK, colors: ORIGINAL };

test('T-18 comp. 7: a fileira fica acima da lista, com nome em title e aria-label, e Cor original marcada', (t) => {
  const menu = mountMenu(t, { profile: { appearance: LOOK_WITH_PIECES } });
  openTab(menu, 'outfit');

  const [row = []] = colorRows(menu);
  const order = menu.$('#customize-overlay').querySelectorAll('button');
  const firstCard = order.findIndex((button) => button.hasAttribute('data-cust-value'));

  assert.equal(row.map(readName).join('|'), SWATCH_NAMES.join('|'));
  assert.equal(row.map(readTitle).join('|'), SWATCH_NAMES.join('|'));
  assert.equal(order.indexOf(row[0]) < firstCard, true, 'acima da lista');
  assert.equal(chosenNames(row), ORIGINAL_NAME);
});

test('T-18 comp. 7 a 10: cada fileira de cada aba muda só a cor da sua vaga', (t) => {
  for (const [tab, slots] of ROWS_PER_TAB) {
    // Task 22: com o terno a fileira "Detalhes" fica desativada; a polo deixa as duas ativas.
    const menu = mountMenu(t, { profile: { appearance: { ...LOOK_WITH_PIECES, outfit: 'polo_branca' } } });
    openTab(menu, tab);
    assert.equal(colorRows(menu).length, slots.split(',').length, `${tab}: número de fileiras`);

    const reached = slots.split(',').map((_, row) => {
      const before = { ...menu.ui.selectedAppearance.colors };
      pickColor(menu, row, 'Vermelho escuro');

      const after = menu.ui.selectedAppearance.colors;
      const changed = SLOTS.filter((key) => after[key] !== before[key]);

      assert.equal(changed.length, 1, `${tab} fileira ${row}`);
      assert.equal(after[changed[0]], 'red_dark', changed[0]);
      assert.equal(chosenNames(colorRows(menu)[row]), 'Vermelho escuro', `${changed[0]}: aria-pressed`);
      return changed[0];
    });
    assert.equal(reached.sort().join(), slots.split(',').sort().join(), tab);
  }
});

test('T-18 comp. 8: com "Da Roupa" as fileiras de calça e calçado continuam ativas', (t) => {
  const menu = mountMenu(t, { profile: { appearance: { ...LOOK_WITH_PIECES, pants: 'none' } } });
  openTab(menu, 'pants');

  const rows = colorRows(menu);

  assert.equal(rows.length, 3);
  assert.equal(rows.map((row) => row.filter(isDisabled).length).sort((a, b) => a - b).join(), '0,0,21', 'só "Detalhes"');
});

test('T-18 comp. 10: a aba Pele mantém os 10 tons', (t) => {
  const menu = mountMenu(t);

  openTab(menu, 'skinTone');

  assert.equal(menu.$('#cust-grid').querySelectorAll('[data-cust-value]').length, 10);
  assert.equal(colorRows(menu).length, 1);
});

test('T-18 comp. 11: a fileira de uma peça "Sem..." fica desativada', (t) => {
  const menu = mountMenu(t);
  const disabledPerRow = () => colorRows(menu).map((row) => row.filter(isDisabled).length).join();

  openTab(menu, 'headgear');
  assert.equal(disabledPerRow(), '21', 'sem acessório'); // Task 20: a fileira do cabelo tem aba própria.
  openTab(menu, 'face');
  assert.equal(disabledPerRow(), '21', 'rosto limpo');
  openTab(menu, 'vest');
  assert.equal(disabledPerRow(), '21', 'sem colete');
});

test('T-18 comp. 11: a fileira volta a ficar ativa ao escolher uma peça', (t) => {
  const menu = mountMenu(t);
  openTab(menu, 'vest');

  pickCard(menu, 'kevlar');

  assert.equal(colorRows(menu).flat().filter(isDisabled).length, 0);
});

// ---- Comportamento 12: troca de peça, prévia e ícone ----

test('T-18 comp. 12: trocar de peça mantém a cor escolhida', (t) => {
  const menu = mountMenu(t);
  openTab(menu, 'outfit');
  pickColor(menu, 0, 'Verde claro');

  pickCard(menu, 'terno');

  assert.equal(menu.ui.selectedAppearance.colors.outfit, 'green_light');
  assert.equal(chosenNames(colorRows(menu)[0]), 'Verde claro');
});

test('T-18 comp. 12: a prévia recebe a cor na hora', (t) => {
  const menu = mountMenu(t);
  const previews = [];
  menu.ui.bindCallbacks({ onAppearanceChange: (appearance) => previews.push(appearance.colors?.outfit) });
  openTab(menu, 'outfit');

  pickColor(menu, 0, 'Verde claro');
  pickColor(menu, 0, ORIGINAL_NAME);

  assert.equal(previews.join(), 'green_light,original');
});

test('T-18 comp. 12: o ícone da peça escolhida muda com a cor e volta com Cor original', (t) => {
  const cases = [
    ['outfit', 0, 'comum_urbano'], ['pants', 0, 'jeans_azul'], ['pants', 1, 'jeans_azul'],
    ['headgear', 0, 'cap'], ['face', 0, 'beard_short'], ['vest', 0, 'kevlar'],
  ];
  for (const [tab, row, id] of cases) {
    const menu = mountMenu(t, { profile: { appearance: { ...LOOK_WITH_PIECES, outfit: 'comum_urbano' } } });
    openTab(menu, tab);
    const before = cardIcon(menu, id);

    pickColor(menu, row, 'Roxo claro');
    const during = cardIcon(menu, id);
    pickColor(menu, row, ORIGINAL_NAME);

    assert.equal(during !== before, true, `${tab} fileira ${row}: ícone não mudou`);
    assert.equal(cardIcon(menu, id) === before, true, `${tab} fileira ${row}: ícone não voltou`);
  }
});

// ---- Comportamento 13: cor da roupa ----

test('T-18 comp. 13: a cor da roupa muda o tronco e as mangas de toda roupa', () => {
  // Task 22: a camisa lisa tem manga curta; o teste dela está em neutral_wear.test.js.
  for (const outfit of Object.keys(COSMETICS.outfits).filter((id) => id !== 'camisa_lisa')) {
    const meshes = meshesOf(colored({ outfit }, { outfit: 'purple_light' }));
    const sleeveCount = meshes.filter((m) => m.color === PURPLE && (m.height === 0.46 || m.height === 0.44)).length;

    assert.equal(countSize(meshes, TORSO, PURPLE), 1, `${outfit}: tronco`);
    assert.equal(sleeveCount, 2, `${outfit}: mangas`);
  }
});

test('T-18 comp. 13: na polo lisa a gola e os punhos seguem a cor, um pouco mais escuros', () => {
  const meshes = meshesOf(colored({ outfit: 'polo_lisa' }, { outfit: 'red_light' }));
  const body = meshes.find((m) => m.size === TORSO);
  const trim = polo.trim(meshes);

  assert.equal(body.color, 0xef5350);
  assert.equal(countSize(meshes, CHEST_PANEL, 0xef5350), 1, 'peito');
  assert.equal(trim.length, 5);
  assert.equal(trim.every((m) => m.lightness < body.lightness && m.lightness > body.lightness - 0.3), true, 'mais escuros');
  assert.equal(trim.every((m) => Math.min(Math.abs(m.hue - body.hue), 360 - Math.abs(m.hue - body.hue)) < 10), true, 'mesmo matiz');
});

test('T-18 decisão: a cor muda o corpo e os detalhes ficam com a cor original', () => {
  const cases = [
    [{ outfit: 'polo_branca' }, 'outfit', BURGUNDY],
    [{ outfit: 'polo_bordo' }, 'outfit', CREAM],
    [{ outfit: 'terno' }, 'outfit', 0xdc2626],
    [{ outfit: 'policia' }, 'outfit', 0xfacc15],
    [{ pants: 'jeans_azul' }, 'pants', 0x09090b],
    [{ pants: 'jeans_azul' }, 'shoes', 0x09090b],
    [{ face: 'round_glasses' }, 'face', 0xbae6fd],
    [{ vest: 'police_vest' }, 'vest', 0x38bdf8],
  ];
  for (const [look, slot, detail] of cases) {
    const expected = countColor(meshesOf(look), detail);

    const meshes = meshesOf(colored(look, { [slot]: 'purple_light' }));

    assert.equal(expected > 0, true, `${JSON.stringify(look)}: sem o detalhe no original`);
    assert.equal(countColor(meshes, detail), expected, `${JSON.stringify(look)} ${slot}`);
    assert.equal(countColor(meshes, PURPLE) > 0, true, `${JSON.stringify(look)} ${slot}: cor não aplicada`);
  }
});

// ---- Comportamentos 8 a 10: calça, calçado, cabeça, cabelo, rosto e coletes ----

const clothIn = (meshes, color) => meshes.filter((m) => m.leg && m.color === color && m.width === 0.18).length;

test('T-18 comp. 8: a cor da calça muda as duas pernas de toda peça, inclusive "Da Roupa"', () => {
  for (const pants of Object.keys(COSMETICS.pants)) {
    const meshes = meshesOf(colored({ pants }, { pants: 'purple_light' }));

    assert.equal(clothIn(meshes, PURPLE), 2, pants);
  }
});

test('T-18 comp. 8: a cor do calçado muda o calçado das duas pernas, inclusive "Da Roupa"', () => {
  const shoes = { none: 0xd6d3d1, jeans_azul: 0x18181b, jeans_rasgado: 0x5b3a21, cargo_grafite: 0x18181b,
    xadrez: 0xe7e5e4, short_esportivo: 0xe7e5e4, bermuda_jeans: 0x18181b, bermuda_florida: 0x292524 };
  for (const [pants, original] of Object.entries(shoes)) {
    const meshes = meshesOf(colored({ pants }, { shoes: 'purple_light' })).filter((m) => m.leg);

    assert.equal(countColor(meshes, PURPLE) >= 2, true, `${pants}: cor no calçado`);
    assert.equal(countColor(meshes, original), 0, `${pants}: calçado na cor antiga`);
  }
});

test('T-18 comp. 9: a cor da peça muda todo acessório de cabeça, colete e peça de rosto', () => {
  const pieces = [
    ...Object.keys(COSMETICS.headgears).map((id) => ['headgear', id]),
    ...Object.keys(COSMETICS.vests).map((id) => ['vest', id]),
    ...['sunglasses', 'aviator', 'beard_short', 'beard_full', 'mustache', 'beard_sunglasses',
      'beard_eyepatch', 'goatee_glasses', 'round_glasses'].map((id) => ['face', id]),
  ].filter(([, id]) => id !== 'none');

  const unchanged = pieces.filter(([slot, id]) => countColor(meshesOf(colored({ [slot]: id }, { [slot]: 'purple_light' })), PURPLE) === 0);

  assert.equal(unchanged.map((piece) => piece.join('.')).join(', '), '');
});

test('T-18 comp. 9: a cor do cabelo muda o topo e a nuca', () => {
  const meshes = meshesOf(colored({}, { hair: 'purple_light' }));

  assert.equal(countSize(meshes, '0.32x0.1x0.32', PURPLE), 1, 'topo');
  assert.equal(countSize(meshes, '0.316x0.18x0.06', PURPLE), 1, 'nuca');
});

// ---- Comportamentos 10 e 14: pele ----

test('T-18 comp. 10 e 14: a cor escolhida vale mais que o tom no rosto, nas mãos e nas pernas dos shorts', () => {
  for (const pants of ['short_esportivo', 'bermuda_jeans', 'bermuda_florida']) {
    const skinOnLegs = countColor(meshesOf({ pants, skinTone: 'medio' }).filter((m) => m.leg), MEDIO);

    const meshes = meshesOf(colored({ pants, skinTone: 'ebano' }, { skin: 'purple_light' }));

    assert.equal(countSize(meshes, HEAD, PURPLE), 1, 'rosto');
    assert.equal(countSize(meshes, HAND, PURPLE), 2, 'mãos');
    assert.equal(skinOnLegs >= 2, true, `${pants}: sem pele nas pernas`);
    assert.equal(countColor(meshes.filter((m) => m.leg), PURPLE), skinOnLegs, `${pants}: pernas`);
  }
});

test('T-18 comp. 14: a pele escolhida vale também nas mãos em primeira pessoa', () => {
  for (const weaponId of ['ak47', 'throwing_knives']) {
    const count = (colors) => {
      const local = new Player({ id: 'p1', name: 'p1', isLocal: true, weaponId, appearance: colored(DEFAULT_APPEARANCE, colors) });
      const meshes = describeMeshes(local.createViewmodel());
      return `${countColor(meshes, MEDIO)},${countColor(meshes, PURPLE)}`;
    };
    const hands = Number(count({}).split(',')[0]);

    assert.equal(hands > 0, true, `${weaponId}: sem mão no original`);
    assert.equal(count({ skin: 'purple_light' }), `0,${hands}`, weaponId);
  }
});

test('T-18 comp. 14: com a roupa de frango a pele continua amarela', () => {
  const meshes = meshesOf(colored({ outfit: 'frango', pants: 'short_esportivo' }, { skin: 'purple_light' }));

  assert.equal(countSize(meshes, HEAD, CHICKEN_YELLOW), 1);
  assert.equal(countSize(meshes, HAND, CHICKEN_YELLOW), 2);
  assert.equal(countColor(meshes, PURPLE), 0);
});

// ---- Comportamento 15: dano e corpo ----

function flashRun(look) {
  const player = build(look);
  const meshes = describeMeshes(player.meshGroup, player);
  const read = () => meshes.map((m) => m.material.color.getHex());
  const before = read();
  player.triggerHitFlash();
  player.updateVisuals(0.05);
  const during = read();
  player.updateVisuals(0.3);
  const flashed = during.flatMap((color, i) => (color === FLASH ? [meshes[i].place] : [])).sort();
  return { before: before.join(), after: read().join(), flashed: flashed.join('\n') };
}

test('T-18 comp. 15: ao receber dano as mesmas peças piscam e voltam à cor escolhida', () => {
  for (const outfit of ['comum_urbano', 'polo_lisa', 'polo_bordo', 'terno']) {
    const look = { ...FULL_LOOK, outfit };
    const original = flashRun(look);

    const chosen = flashRun(colored(look, EVERY_SLOT));

    assert.equal(chosen.flashed === original.flashed, true, `${outfit}: peças que piscam`);
    assert.equal(chosen.after, chosen.before, `${outfit}: volta à cor`);
  }
});

test('T-18 comp. 15: o corpo de quem morre usa as mesmas cores', () => {
  const look = colored(FULL_LOOK, EVERY_SLOT);
  const local = build(look);
  const expected = meshesOf(look).map((m) => m.color).sort().join();
  const game = { scene: new THREE.Scene(), _clearLocalDeathRagdoll() {} };

  Game.prototype._spawnLocalDeathRagdoll.call(game, local, { x: 0, z: 1 }, 1);
  const body = describeMeshes(game._localDeathRagdoll.meshGroup).map((m) => m.color).sort().join();

  assert.equal(body, expected);
  assert.equal(countColor(describeMeshes(game._localDeathRagdoll.meshGroup), PURPLE) >= 3, true, 'cor da roupa no corpo');
});

// ---- Comportamento 16: perfil e rede ----

const readColors = (colors) => SLOTS.map((slot) => `${slot}=${colors?.[slot]}`).join();

test('T-18 comp. 16: a cor fica salva e o menu reabre com ela', (t) => {
  const storage = createStorage();
  const menu = mountMenu(t, { storage });
  openTab(menu, 'outfit');

  pickColor(menu, 0, 'Azul escuro');
  const reopened = mountMenu(t, { storage });

  assert.equal(savedAppearance(storage)?.colors?.outfit, 'blue_dark');
  assert.equal(reopened.ui.selectedAppearance.colors?.outfit, 'blue_dark');
});

test('T-18 comp. 16: as cores chegam ao host e aos outros jogadores', async (t) => {
  const host = await match(t, { ids: ['a'] });
  host.game.net.connections.set('b', {});

  host.game._onEventMessage('b', { type: MSG.HELLO, name: 'b', appearance: colored(FULL_LOOK, EVERY_SLOT) });
  const guest = await connect(t, host, 'c');

  assert.equal(readColors(playerOf(host, 'b').appearance.colors), readColors(EVERY_SLOT));
  assert.equal(readColors(sentOf(host, MSG.PLAYER_JOINED)[0].player.appearance.colors), readColors(EVERY_SLOT));
  assert.equal(readColors(playerOf(guest, 'b').appearance.colors), readColors(EVERY_SLOT));
});

// ---- Comportamento 17: valores malformados ----

// Para cada campo: um id válido e não padrão, usado dentro da lista.
const FIELDS = { outfit: 'terno', headgear: 'cap', vest: 'kevlar', face: 'sunglasses', pants: 'jeans_azul', skinTone: 'ebano' };
const badValues = (validId) => [
  ['lista', [validId]], ['número', 42], ['null', null], ['toString', 'toString'], ['objeto', { toString: 1, valueOf: 1 }],
];
const MALFORMED_CASES = [
  ...Object.entries(FIELDS).map(([field, validId]) => ({
    label: field, values: badValues(validId), expected: DEFAULT_APPEARANCE[field] ?? 'none',
    put: (value) => ({ ...DEFAULT_APPEARANCE, [field]: value }), read: (appearance) => appearance[field],
  })),
  {
    label: 'colors', values: badValues('red_light'), expected: readColors(ORIGINAL),
    put: (value) => ({ ...DEFAULT_APPEARANCE, colors: value }), read: (appearance) => readColors(appearance.colors),
  },
  ...SLOTS.map((slot) => ({
    label: `colors.${slot}`, values: badValues('red_light'), expected: 'original',
    put: (value) => colored(DEFAULT_APPEARANCE, { [slot]: value }), read: (appearance) => appearance.colors?.[slot],
  })),
];

test('T-18 comp. 17: campo malformado na rede vale o padrão, sem erro', async (t) => {
  for (const { label, values, expected, put, read } of MALFORMED_CASES) {
    await t.test(label, async (sub) => {
      const host = await match(sub, { ids: ['a'] });
      values.forEach(([, value], i) => {
        host.game.net.connections.set(`m${i}`, {});
        host.game._onEventMessage(`m${i}`, { type: MSG.HELLO, name: `m${i}`, appearance: put(value) });
      });
      const guest = await connect(sub, host, 'c');

      values.forEach(([kind], i) => {
        assert.equal(String(read(playerOf(host, `m${i}`).appearance)), String(expected), `host: ${kind}`);
        assert.equal(String(read(playerOf(guest, `m${i}`).appearance)), String(expected), `convidado: ${kind}`);
      });
    });
  }
});

test('T-18 comp. 17: campo malformado no perfil salvo vale o padrão, sem erro', async (t) => {
  for (const { label, values, expected, put, read } of MALFORMED_CASES) {
    await t.test(label, (sub) => {
      for (const [kind, value] of values) {
        const menu = mountMenu(sub, { profile: { appearance: put(value) } });

        const current = read(menu.ui.selectedAppearance);

        assert.equal(String(current), String(expected), kind);
      }
    });
  }
});

// ---- Revisão: peito, lista online, sala de espera e teclado ----

test('T-18 comp. 13: fora das polos o painel do peito fica na cor original', () => {
  // Task 22: na camisa lisa o peito é o próprio tecido.
  const outfits = Object.values(COSMETICS.outfits).filter((outfit) => !outfit.id.startsWith('polo_') && outfit.id !== 'camisa_lisa');
  assert.equal(outfits.some((outfit) => outfit.id === 'terno'), true);

  for (const { id, shirtColor } of outfits) {
    const meshes = meshesOf(colored({ outfit: id }, { outfit: 'purple_light' }));

    assert.equal(countSize(meshes, CHEST_PANEL, shirtColor), 1, `${id}: camisa`);
    assert.equal(countSize(meshes, CHEST_PANEL, PURPLE), 0, `${id}: camisa pintada`);
  }
});

const roomPlayer = (id, colors) => ({ id, name: id, alive: true, appearance: colored({ ...DEFAULT_APPEARANCE, outfit: 'terno' }, colors) });

test('T-18 comp. 16: o avatar da lista online usa a cor da roupa de cada jogador', (t) => {
  const menu = mountMenu(t);

  menu.ui.updateOnlinePlayers([roomPlayer('a', { outfit: 'purple_light' }), roomPlayer('b', {})], 'local');
  const borders = menu.$('#hud-online-heads').querySelectorAll('.online-head').map((head) => head.style.borderColor);

  assert.equal(borders.join(), `#b07ce8,${COSMETICS.outfits.terno.previewColor}`);
});

test('T-18 comp. 16: o ícone da sala de espera usa as cores de cada jogador', (t) => {
  const menu = mountMenu(t);

  menu.ui.updateLobbyPlayers([roomPlayer('a', { outfit: 'purple_light' }), roomPlayer('b', {})], 'local', 'a');
  const icons = menu.$('#lobby-players-list').querySelectorAll('.lobby-player-icon').map((icon) => icon.src);

  assert.equal(icons.length, 2);
  assert.equal(icons[0].toLowerCase().includes('#b07ce8'), true, 'com a cor');
  assert.equal(icons[1].toLowerCase().includes('#b07ce8'), false, 'original');
});

test('T-18 comp. 7: escolher uma cor pelo teclado mantém o foco no botão da mesma vaga e cor', (t) => {
  for (const [tab, row, name] of [['outfit', 0, 'Verde claro'], ['pants', 1, 'Azul escuro'], ['hairstyle', 0, ORIGINAL_NAME]]) {
    const menu = mountMenu(t, { profile: { appearance: LOOK_WITH_PIECES } });
    openTab(menu, tab);
    const find = () => colorRows(menu)[row].find((button) => readName(button) === name);
    const pressed = find();
    pressed.focus();

    // Enter ou espaço num botão chega como um clique sem contagem.
    pressed.dispatch('click', { detail: 0 });

    assert.equal(menu.document.activeElement === find(), true, `${tab} fileira ${row} ${name}`);
  }
});

// ---- Nunca ----

function hitSignature(appearance) {
  const player = build(appearance);
  player.meshGroup.updateMatrixWorld(true);
  return [player.hitMesh, player.headHitMesh, ...player.armHitMeshes].map((mesh) => [
    mesh.geometry.type, JSON.stringify(mesh.geometry.parameters), mesh.matrixWorld.elements.join(','),
    mesh.userData.hitZone, mesh.userData.isHead, mesh.parent === player.meshGroup, mesh.material.visible,
  ].join('|')).join('\n');
}

test('T-18 nunca: nenhuma cor muda as malhas de acerto', () => {
  for (const outfit of Object.keys(COSMETICS.outfits)) {
    const look = { ...FULL_LOOK, outfit };

    assert.equal(hitSignature(colored(look, EVERY_SLOT)) === hitSignature(look), true, outfit);
  }
});

test('T-18 nunca: a cor da roupa não muda a placa de nome, a marca, o colete nem a cor do time', (t) => {
  installGlobals(t, { document: createFakeDocument('') });
  const read = (colors) => {
    const player = build(colored({ vest: 'kevlar' }, colors));
    const markers = new TeamMarkers(new THREE.Group());
    markers.update(new Map([['p1', Object.assign(player, { teamId: 0 })]]), { id: 'me', teamId: 0 }, { colorId: TEAM_COLORS[0].id });
    return [
      player.nameTag.material.map.image.toDataURL(), player.nameTag.material.color.getHex(),
      player.spotMarker.material.color.getHex(), markers.meshes[0].material.color.getHex(),
      describeMeshes(player.meshGroup).filter((m) => m.size === '0.5x0.43x0.31').map((m) => m.color).join(),
    ].join('|');
  };

  const original = read({});
  const chosen = read({ outfit: 'purple_light' });

  assert.equal(chosen === original, true);
  assert.equal(original.endsWith(`|${TEAM_COLORS[0].hex}|${0x18181b}`), true, 'marcador do time e placa do colete');
});

// Fotografia das malhas e dos ícones antes desta task: [hash das malhas, hash do ícone].
const BEFORE = {
  'outfit.comum_urbano': '4e6d103661ec 22bc3360c7ad', 'outfit.comum_casual': 'a98f93a37813 22bc3360c7ad',
  'outfit.policia': '9192b762b6fa da76493304e0', 'outfit.exercito': 'a841b14d2679 5a213ae7893f',
  'outfit.terno': '9d376b7d5e2a 2de670aa43e9', 'outfit.frango': 'e790402eb0ae 05730e702920',
  'outfit.casaco_inverno': '8f415783cd57 18e83a61583f', 'outfit.tatico_swat': '7dab15da7a76 22bc3360c7ad',
  'outfit.jason': 'b36bdce9c5f5 1f42d360e1be', 'outfit.breaking_bad': 'c81c571861b7 6c1dfcd4e949',
  'outfit.t800': '8211ec0baec1 7d4ff4ee6d95', 'outfit.polo_branca': 'ff0c50c302ee 0e11ca7fbf05',
  'pants.none': '4e6d103661ec a54475fb411b', 'pants.jeans_azul': 'f043d50de2f7 49d9e2e965fc',
  'pants.jeans_rasgado': '015ebdd05d5b 9cd94572d005', 'pants.cargo_grafite': '5cf30abc16a9 335e141f47dd',
  'pants.xadrez': '7e670f147c1f 6d3e2fec4d9e', 'pants.short_esportivo': 'a44bda4b2d89 20274cfd270f',
  'pants.bermuda_jeans': '1e3cec161c01 ba3c5aba4d4b', 'pants.bermuda_florida': 'd657fcd83b7b c87097a3309a',
  'headgear.none': '4e6d103661ec c9103b4747fd', 'headgear.cap': 'ec0a22400229 981d8f65eb8e',
  'headgear.police_hat': '25c7b1f9583b ce7466b2497a', 'headgear.army_helmet': '021aee8a8a3f 35cad5627e50',
  'headgear.ski_mask': 'eb53705f79b0 e96e658ad08d', 'headgear.skull_mask': 'c77bca96eefd e22ed0692136',
  'headgear.gas_mask': '4cdc914d4f0a 41180f804a3c', 'headgear.chicken_head': '38e3c8bfdc67 1258bbe77ad6',
  'headgear.top_hat': '5d3543056d71 f55cb756b8a9', 'headgear.jason_mask': '2a69f6dbb2cf e0b38660c152',
  'headgear.heisenberg_hat': '6c7282718e12 305719dcf571', 'headgear.t800_head': '9664f5358e68 ae388f9f2a07',
  'headgear.headphones': '34a73f034683 0a63b8d9c23b', 'headgear.bandana': 'a42d5e594d65 b4d824387649',
  'headgear.bear_beanie': 'f657488d0670 a2bf95710c98',
  'vest.none': '4e6d103661ec 25b85dc59429', 'vest.kevlar': '614ff314ab27 0dfff3364b4a',
  'vest.police_vest': '4a30202e4afa 788f04efa70d', 'vest.army_vest': 'fd19d723d7a2 5509c8fff9a0',
  'vest.trench_coat': 'c5e5a2e1a1fd 911d593db13c', 'vest.gold_vest': 'ac1049535692 960f39002f8e',
  'vest.backpack': 'cf4524ca9a72 6b641a63a554',
  'face.none': '4e6d103661ec 173fe7f452f8', 'face.sunglasses': 'eeaad5929f96 0ea64d47c197',
  'face.aviator': '1858342fffce c4a5406f6ab9', 'face.eyepatch': '67d7a98d9385 4bde90ce70cb',
  'face.beard_short': 'a3ecab08f29e bdf6fa638b49', 'face.beard_full': 'bd76b4331641 0adf64d8e03a',
  'face.mustache': '4eefb6b97f21 ef54f6d219ac', 'face.beard_sunglasses': '08d14616ea3c c00e63e14a12',
  'face.beard_eyepatch': '5cda5a5221dd 83b0659b566d', 'face.goatee_glasses': 'd18bc594a949 4dae60e7678a',
  'face.round_glasses': '653dd02eafd9 978fe5221a4a',
};

// Task 14, 16 e 17, ainda sem commit: [total de malhas, malhas próprias "cor x y z largura altura fundo"].
const UNCOMMITTED_BEFORE = {
  'outfit.polo_branca': [27, [
    '4b5563 -0.12 0.46 0 0.18 0.64 0.2;292524 -0.12 0.07 -0.03 0.19 0.14 0.27;4b5563 0.12 0.46 0 0.18 0.64 0.2',
    '292524 0.12 0.07 -0.03 0.19 0.14 0.27;f1f5f9 0 1.09 0 0.46 0.62 0.26;f1f5f9 0 1.1 -0.13 0.16 0.52 0.03',
    'f1f5f9 -0.31 1.11 0 0.14 0.46 0.16;7f1d3a -0.31 0.905 0 0.152 0.05 0.172',
    'f1f5f9 0.3 1.29 -0.2 0.14 0.214 0.457;7f1d3a 0.3 1.262 -0.388 0.152 0.168 0.074;7f1d3a 0 1.18 0 0.475 0.07 0.3',
    '7f1d3a 0 1.415 0.12 0.3 0.05 0.04;7f1d3a -0.068 1.385 -0.15 0.122 0.089 0.03;7f1d3a 0.068 1.385 -0.15 0.122 0.089 0.03',
    '3f3f46 0 1.325 -0.152 0.025 0.025 0.015;3f3f46 0 1.26 -0.152 0.025 0.025 0.015',
  ].join(';')],
  'pants.jeans_azul': [29, [
    '4a78b0 -0.12 0.46 0 0.18 0.64 0.2;2c4a74 -0.212 0.46 0 0.008 0.62 0.022;2c4a74 -0.12 0.65 0.102 0.1 0.1 0.008',
    '2c4a74 -0.155 0.7 -0.102 0.08 0.056 0.008;18181b -0.12 0.07 -0.03 0.19 0.14 0.27;09090b -0.12 0.017 -0.03 0.198 0.034 0.282',
    '52525b -0.12 0.143 -0.11 0.11 0.012 0.06;4a78b0 0.12 0.46 0 0.18 0.64 0.2;2c4a74 0.212 0.46 0 0.008 0.62 0.022',
    '2c4a74 0.12 0.65 0.102 0.1 0.1 0.008;2c4a74 0.155 0.7 -0.102 0.08 0.056 0.008;18181b 0.12 0.07 -0.03 0.19 0.14 0.27',
    '09090b 0.12 0.017 -0.03 0.198 0.034 0.282;52525b 0.12 0.143 -0.11 0.11 0.012 0.06',
  ].join(';')],
  'pants.jeans_rasgado': [29, [
    '26364f -0.12 0.46 0 0.18 0.64 0.2;a9bbd6 -0.13 0.44 -0.101 0.11 0.055 0.008;26364f -0.13 0.45 -0.106 0.13 0.008 0.008',
    '26364f -0.13 0.428 -0.106 0.12 0.008 0.008;5b3a21 -0.12 0.07 -0.03 0.19 0.14 0.27;2a1a0e -0.12 0.017 -0.03 0.198 0.034 0.282',
    '5b3a21 -0.12 0.18 0 0.2 0.12 0.218;26364f 0.12 0.46 0 0.18 0.64 0.2;a9bbd6 0.13 0.44 -0.101 0.11 0.055 0.008',
    '26364f 0.13 0.45 -0.106 0.13 0.008 0.008;26364f 0.13 0.428 -0.106 0.12 0.008 0.008;5b3a21 0.12 0.07 -0.03 0.19 0.14 0.27',
    '2a1a0e 0.12 0.017 -0.03 0.198 0.034 0.282;5b3a21 0.12 0.18 0 0.2 0.12 0.218',
  ].join(';')],
  'pants.cargo_grafite': [27, [
    '3f4247 -0.12 0.46 0 0.18 0.64 0.2;3f4247 -0.22 0.43 0 0.035 0.15 0.13;2b2d31 -0.22 0.508 0 0.042 0.038 0.14',
    '18181b -0.12 0.07 -0.03 0.19 0.14 0.27;09090b -0.12 0.017 -0.03 0.198 0.034 0.282;18181b -0.12 0.18 0 0.2 0.12 0.218',
    '3f4247 0.12 0.46 0 0.18 0.64 0.2;3f4247 0.22 0.43 0 0.035 0.15 0.13;2b2d31 0.22 0.508 0 0.042 0.038 0.14',
    '18181b 0.12 0.07 -0.03 0.19 0.14 0.27;09090b 0.12 0.017 -0.03 0.198 0.034 0.282;18181b 0.12 0.18 0 0.2 0.12 0.218',
  ].join(';')],
  'pants.xadrez': [31, [
    '7a2430 -0.12 0.46 0 0.18 0.64 0.2;2f0d13 -0.12 0.66 0 0.184 0.028 0.204;2f0d13 -0.12 0.46 0 0.184 0.028 0.204',
    '2f0d13 -0.12 0.26 0 0.184 0.028 0.204;2f0d13 -0.145 0.46 0 0.028 0.636 0.208;2f0d13 -0.12 0.46 0 0.188 0.636 0.028',
    'e7e5e4 -0.12 0.07 -0.03 0.19 0.14 0.27;a8a29e -0.12 0.017 -0.03 0.198 0.034 0.282;7a2430 0.12 0.46 0 0.18 0.64 0.2',
    '2f0d13 0.12 0.66 0 0.184 0.028 0.204;2f0d13 0.12 0.46 0 0.184 0.028 0.204;2f0d13 0.12 0.26 0 0.184 0.028 0.204',
    '2f0d13 0.145 0.46 0 0.028 0.636 0.208;2f0d13 0.12 0.46 0 0.188 0.636 0.028;e7e5e4 0.12 0.07 -0.03 0.19 0.14 0.27',
    'a8a29e 0.12 0.017 -0.03 0.198 0.034 0.282',
  ].join(';')],
  'pants.short_esportivo': [25, [
    '1f7a5c -0.12 0.63 0 0.18 0.3 0.2;d9a982 -0.12 0.31 0 0.15 0.34 0.17;f1f5f9 -0.212 0.63 0 0.008 0.3 0.055',
    'e7e5e4 -0.12 0.07 -0.03 0.19 0.14 0.27;a8a29e -0.12 0.017 -0.03 0.198 0.034 0.282;1f7a5c 0.12 0.63 0 0.18 0.3 0.2',
    'd9a982 0.12 0.31 0 0.15 0.34 0.17;f1f5f9 0.212 0.63 0 0.008 0.3 0.055;e7e5e4 0.12 0.07 -0.03 0.19 0.14 0.27',
    'a8a29e 0.12 0.017 -0.03 0.198 0.034 0.282',
  ].join(';')],
  'pants.bermuda_jeans': [27, [
    '54749c -0.12 0.59 0 0.18 0.38 0.2;d9a982 -0.12 0.27 0 0.15 0.26 0.17;93aed0 -0.12 0.428 0 0.196 0.055 0.216',
    '93aed0 -0.155 0.7 -0.102 0.085 0.014 0.008;18181b -0.12 0.07 -0.03 0.19 0.14 0.27;f5f5f4 -0.12 0.017 -0.03 0.198 0.034 0.282',
    '54749c 0.12 0.59 0 0.18 0.38 0.2;d9a982 0.12 0.27 0 0.15 0.26 0.17;93aed0 0.12 0.428 0 0.196 0.055 0.216',
    '93aed0 0.155 0.7 -0.102 0.085 0.014 0.008;18181b 0.12 0.07 -0.03 0.19 0.14 0.27;f5f5f4 0.12 0.017 -0.03 0.198 0.034 0.282',
  ].join(';')],
  'pants.bermuda_florida': [41, [
    'd9772b -0.12 0.59 0 0.18 0.38 0.2;d9a982 -0.12 0.27 0 0.15 0.26 0.17;fff1d6 -0.155 0.68 -0.102 0.05 0.02 0.008',
    'fff1d6 -0.155 0.68 -0.102 0.02 0.05 0.008;fff1d6 -0.085 0.5 -0.102 0.05 0.02 0.008;fff1d6 -0.085 0.5 -0.102 0.02 0.05 0.008',
    'fff1d6 -0.12 0.59 0.102 0.05 0.02 0.008;fff1d6 -0.12 0.59 0.102 0.02 0.05 0.008;fff1d6 -0.212 0.54 0 0.008 0.02 0.05',
    'fff1d6 -0.212 0.54 0 0.008 0.05 0.02;292524 -0.12 0.023 -0.03 0.19 0.046 0.27;d9a982 -0.12 0.094 -0.02 0.15 0.098 0.22',
    '292524 -0.12 0.146 -0.07 0.158 0.018 0.035;d9772b 0.12 0.59 0 0.18 0.38 0.2;d9a982 0.12 0.27 0 0.15 0.26 0.17',
    'fff1d6 0.155 0.68 -0.102 0.05 0.02 0.008;fff1d6 0.155 0.68 -0.102 0.02 0.05 0.008;fff1d6 0.085 0.5 -0.102 0.05 0.02 0.008',
    'fff1d6 0.085 0.5 -0.102 0.02 0.05 0.008;fff1d6 0.12 0.59 0.102 0.05 0.02 0.008;fff1d6 0.12 0.59 0.102 0.02 0.05 0.008',
    'fff1d6 0.212 0.54 0 0.008 0.02 0.05;fff1d6 0.212 0.54 0 0.008 0.05 0.02;292524 0.12 0.023 -0.03 0.19 0.046 0.27',
    'd9a982 0.12 0.094 -0.02 0.15 0.098 0.22;292524 0.12 0.146 -0.07 0.158 0.018 0.035',
  ].join(';')],
  'headgear.headphones': [24, [
    '1f2937 0 1.79 0 0.37 0.035 0.05;1f2937 -0.175 1.69 0 0.025 0.21 0.05;f97316 -0.185 1.57 0 0.06 0.13 0.11',
    '1f2937 0.175 1.69 0 0.025 0.21 0.05;f97316 0.185 1.57 0 0.06 0.13 0.11',
  ].join(';')],
  'headgear.bandana': [23, [
    '14b8a6 0 1.66 0 0.35 0.055 0.35;14b8a6 0 1.66 0.19 0.09 0.065 0.05;14b8a6 -0.035 1.58 0.195 0.077 0.136 0.02',
    '14b8a6 0.035 1.58 0.195 0.077 0.136 0.02',
  ].join(';')],
  'headgear.bear_beanie': [33, [
    'eadfc8 0 1.688 0 0.35 0.055 0.35;eadfc8 0 1.76 0 0.33 0.09 0.33;eadfc8 0 1.823 0 0.27 0.035 0.27',
    'eadfc8 0 1.74 0 0.336 0.012 0.336;eadfc8 0 1.777 0 0.336 0.012 0.336;eadfc8 -0.18 1.795 0 0.144 0.144 0.05',
    'eadfc8 -0.188 1.798 0 0.076 0.076 0.058;eadfc8 0.18 1.795 0 0.144 0.144 0.05;eadfc8 0.188 1.798 0 0.076 0.076 0.058',
    'eadfc8 -0.164 1.615 0.05 0.022 0.1 0.11;eadfc8 -0.164 1.515 0.05 0.014 0.105 0.014;eadfc8 -0.164 1.45 0.05 0.052 0.052 0.052',
    'eadfc8 0.164 1.615 0.05 0.022 0.1 0.11;eadfc8 0.164 1.515 0.05 0.014 0.105 0.014;eadfc8 0.164 1.45 0.05 0.052 0.052 0.052',
  ].join(';')],
  'vest.backpack': [25, [
    '475569 0 1.12 0.225 0.36 0.44 0.16;1e293b 0 1.02 0.325 0.27 0.17 0.05;1e293b -0.15 1.17 -0.166 0.06 0.48 0.025',
    '1e293b -0.15 1.42 -0.005 0.06 0.03 0.34;1e293b 0.15 1.17 -0.166 0.06 0.48 0.025;1e293b 0.15 1.42 -0.005 0.06 0.03 0.34',
  ].join(';')],
  'face.round_glasses': [28, [
    '78350f 0 1.6 -0.172 0.04 0.008 0.008;78350f -0.065 1.59 -0.172 0.1 0.1 0.01;bae6fd -0.065 1.59 -0.17 0.084 0.084 0',
    '78350f -0.132 1.6 -0.17 0.055 0.008 0.008;78350f -0.157 1.6 -0.092 0.008 0.008 0.16;78350f 0.065 1.59 -0.172 0.1 0.1 0.01',
    'bae6fd 0.065 1.59 -0.17 0.084 0.084 0;78350f 0.132 1.6 -0.17 0.055 0.008 0.008;78350f 0.157 1.6 -0.092 0.008 0.008 0.16',
  ].join(';')],
};
// Tons com a roupa padrão: só malhas que já existem no HEAD, então a igualdade é exata.
const TONES_BEFORE = {
  claro: 'c7ec2a9805df', medio: '4e6d103661ec', bronze: '0db7f019fe2c', escuro: '08bfe1ee08e5',
  muito_escuro: 'd3454b44a708', ebano: 'ed38a5eba369', amarelo_claro: '26d6cc7fd667', amarelo: 'b1b2e0a31b9f',
  vermelho: '8ccdcd6c51fb', carmesim: '43cb65c91081',
};
// A correção de faces coplanares usa SURFACE_GAP de 0,006 dos dois lados: muda até 0,012.
const PLACE_TOLERANCE = 0.013;

function boxesOf(look) {
  const player = build(look);
  player.meshGroup.updateMatrixWorld(true);
  const found = [];
  player.meshGroup.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.visible) return;
    const box = new THREE.Box3().setFromObject(mesh);
    const values = [...box.getCenter(new THREE.Vector3()).toArray(), ...box.getSize(new THREE.Vector3()).toArray()];
    found.push({ color: mesh.material.color.getHexString(), values, key: `${mesh.material.color.getHexString()} ${values.map((n) => Number(n.toFixed(3))).join(' ')}` });
  });
  return found;
}

const parseBoxes = (text) => text.split(';').map((line) => {
  const [color, ...values] = line.split(' ');
  return { color, values: values.map(Number) };
});

// Compara `look` com a referência. As malhas iguais às de `base` (código do HEAD) saem antes.
function differencesFrom(look, base, total, expected) {
  const baseKeys = boxesOf(base).map((mesh) => mesh.key);
  const all = boxesOf(look);
  const own = all.filter((mesh) => {
    const index = baseKeys.indexOf(mesh.key);
    if (index >= 0) baseKeys.splice(index, 1);
    return index < 0;
  });
  const gap = (a, b) => Math.max(...a.values.map((value, i) => Math.abs(value - b.values[i])));
  const missing = expected.filter((wanted) => {
    const index = own.findIndex((mesh) => mesh.color === wanted.color && gap(mesh, wanted) <= PLACE_TOLERANCE);
    if (index >= 0) own.splice(index, 1);
    return index < 0;
  });
  return [
    ...(all.length === total ? [] : [`${all.length} malhas em vez de ${total}`]),
    ...missing.map((mesh) => `falta ${mesh.color} ${mesh.values.join(' ')}`),
    ...own.map((mesh) => `sobra ${mesh.key}`),
  ];
}

test('T-18 nunca: com Cor original as malhas de cada peça e de cada tom não mudam', () => {
  const committed = Object.entries(BEFORE).filter(([path]) => !(path in UNCOMMITTED_BEFORE));
  const changed = committed.filter(([path, before]) => {
    const [slot, id] = path.split('.');
    return meshDigest(colored({ [slot]: id }, {})) !== before.split(' ')[0];
  }).map(([path]) => path);
  assert.equal(changed.join(', '), '', 'peças do HEAD');

  for (const [skinTone, before] of Object.entries(TONES_BEFORE)) {
    assert.equal(meshDigest(colored({ skinTone }, {})), before, `${skinTone}: peças do HEAD`);
  }

  const moved = [];
  for (const [path, [total, text]] of Object.entries(UNCOMMITTED_BEFORE)) {
    const [slot, id] = path.split('.');

    const differences = differencesFrom(colored({ [slot]: id }, {}), {}, total, parseBoxes(text));

    if (differences.length) moved.push(`${path}: ${differences.join('; ')}`);
  }
  // Os tons são medidos com o short: a referência é a dele, com a pele no tom escolhido.
  const [total, text] = UNCOMMITTED_BEFORE['pants.short_esportivo'];
  for (const skinTone of Object.keys(TONES_BEFORE)) {
    const tone = COSMETICS.skinTones[skinTone].color.toString(16).padStart(6, '0');
    const expected = parseBoxes(text.replaceAll(MEDIO.toString(16), tone));

    const differences = differencesFrom(colored({ skinTone, pants: 'short_esportivo' }, {}), { skinTone }, total, expected);

    if (differences.length) moved.push(`${skinTone}: ${differences.join('; ')}`);
  }
  assert.equal(moved.join(' | '), '');
});

test('T-18 nunca: com Cor original o ícone de cada peça não muda', (t) => {
  let log = [];
  installGlobals(t, { document: { createElement: () => ({
    getContext: () => new Proxy({}, {
      get: (_, name) => (...args) => { log.push(`${String(name)}(${args.join(',')})`); },
      set: (_, name, value) => { log.push(`${String(name)}=${value}`); return true; },
    }),
    toDataURL: () => log.join(';'),
  }) } });

  for (const [path, before] of Object.entries(BEFORE)) {
    const [slot, id] = path.split('.');
    log = [];

    const icon = createCosmeticIconDataURL(slot, id, '#64748b', '#010203');

    assert.equal(digest(icon), before.split(' ')[1], path);
  }
});
