// Task 22: roupas neutras, cor dos detalhes e gorro de uma cor só. Player real sem navegador; a UI usa o DOM falso.
// Os asserts comparam só textos, números e booleanos: nunca objetos Three.js.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import { COSMETICS, DEFAULT_APPEARANCE } from '../src/config.js';
import { MSG } from '../src/network/protocol.js';
import { COLOR_SLOTS, PIECE_COLORS } from '../src/piece_colors.js';
import { Player } from '../src/player.js';
import { createCosmeticIconDataURL } from '../src/textures.js';
import { PROFILE_KEY, createFakeDocument, createStorage, installGlobals, mountMenu } from './fake_menu_dom.js';
import { connect, match, player as playerOf } from './fake_party_game.js';

// Canvas que anota o desenho no DOM falso: ícones iguais geram o mesmo texto.
const canvasPrototype = Object.getPrototypeOf(createFakeDocument('<canvas></canvas>').querySelector('canvas'));
canvasPrototype.getContext = function getContext() {
  const log = [];
  this.drawing = log;
  return new Proxy({}, {
    get: (_, name) => (...args) => {
      log.push(`${String(name)}(${args.join(',')})`);
      if (name === 'getImageData') return { data: new Uint8ClampedArray(args[2] * args[3] * 4) };
      if (name === 'measureText') return { width: 0 };
      return { addColorStop() {} };
    },
    set: (_, name, value) => { log.push(`${String(name)}=${value}`); return true; },
  });
};
canvasPrototype.toDataURL = function toDataURL() { return (this.drawing ?? []).join(';'); };

const POLOS = ['polo_branca', 'polo_lisa', 'polo_bordo'];
const NEUTRAL_OUTFITS = ['comum_urbano', 'comum_casual', ...POLOS];
const FIXED_OUTFITS = ['policia', 'exercito', 'terno', 'frango', 'casaco_inverno', 'tatico_swat', 'jason', 'breaking_bad', 't800'];
// Peça da aba "Calças" e a cor original do detalhe dela.
const PANTS_DETAIL = {
  jeans_azul: 0x2c4a74, jeans_rasgado: 0xa9bbd6, cargo_grafite: 0x2b2d31, xadrez: 0x2f0d13,
  short_esportivo: 0xf1f5f9, bermuda_jeans: 0x93aed0, bermuda_florida: 0xfff1d6,
};
const PALETTE_IDS = Object.keys(PIECE_COLORS);
const NEW_SLOTS = ['outfitTrim', 'pantsTrim'];
const NEUTRAL_GRAY = 0x4b5563;
const BELT = 0x4a3222;
const BURGUNDY = 0x7f1d3a;
const CREAM = 0xeadfc8;
const PURPLE = 0xb07ce8; // purple_light
const GREEN = 0x66bb6a; // green_light
const TORSO = '0.46x0.62x0.26';
const CHEST_PANEL = '0.16x0.52x0.03';
const ORIGINAL_NAME = 'Cor original';
const SWATCH_NAMES = [ORIGINAL_NAME, ...Object.values(PIECE_COLORS).map((item) => item.name)];

// ---- Leitura das malhas: só strings, números e booleanos saem daqui ----

const build = (look = {}, colors = {}) => new Player({
  id: 'p1', name: 'p1', appearance: { ...DEFAULT_APPEARANCE, ...look, colors },
});

function meshesOf(look, colors) {
  const player = build(look, colors);
  player.meshGroup.updateMatrixWorld(true);
  const found = [];
  player.meshGroup.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.visible) return;
    const box = new THREE.Box3().setFromObject(mesh);
    const { width, height, depth } = mesh.geometry.parameters ?? {};
    const shape = `${mesh.geometry.type}${JSON.stringify(mesh.geometry.parameters ?? {})}`;
    const matrix = mesh.matrixWorld.elements.map((n) => n.toFixed(4)).join(',');
    let leg = false;
    for (let node = mesh; node; node = node.parent) leg ||= node === player.leftLegPivot || node === player.rightLegPivot;
    found.push({
      place: `${shape}|${matrix}`, color: mesh.material.color.getHex(), size: [width, height, depth].join('x'),
      width, height, depth, leg, bottom: box.min.y, top: box.max.y,
    });
  });
  return found;
}

const digest = (text) => createHash('sha1').update(text).digest('hex').slice(0, 12);
const meshDigest = (look, colors) => digest(meshesOf(look, colors).map((m) => `${m.place}|${m.color}`).sort().join('\n'));
const countColor = (meshes, color) => meshes.filter((m) => m.color === color).length;
const colorsOf = (meshes) => meshes.map((m) => m.color).join();

// Gola de trás, duas abas, dois punhos e, fora da lisa, a listra.
function isPoloTrim({ width, height, depth, size }) {
  const collarBack = Math.abs(width - 0.3) < 0.02 && height === 0.05 && depth === 0.04;
  return collarBack || size === '0.11x0.055x0.03' || (width === 0.152 && height === 0.05) || size === '0.475x0.07x0.3';
}

// Índices das malhas cuja cor muda entre as duas pinturas.
function repainted(look, before, after) {
  const first = meshesOf(look, before);
  const second = meshesOf(look, after);
  assert.equal(second.length, first.length, 'mesma quantidade de malhas');
  return second.filter((mesh, i) => mesh.color !== first[i].color);
}

// Cada canal com o fator, com folga de 1 para o arredondamento.
function isShade(color, base, factor) {
  return [16, 8, 0].every((shift) => Math.abs(((color >> shift) & 0xff) - ((base >> shift) & 0xff) * factor) <= 1);
}

// ---- DOM: fileiras de cores ----

const readName = (element) => element.getAttribute('aria-label') ?? '';

function colorRows(menu) {
  const swatches = menu.$('#customize-overlay').querySelectorAll('button')
    .filter((button) => SWATCH_NAMES.includes(readName(button)));
  return Array.from({ length: Math.ceil(swatches.length / SWATCH_NAMES.length) },
    (_, i) => swatches.slice(i * SWATCH_NAMES.length, (i + 1) * SWATCH_NAMES.length));
}

const rowTitle = (row) => `${row[0].parentElement.getAttribute('aria-label') ?? ''} ${row[0].parentElement.textContent}`;
const detailRows = (menu) => colorRows(menu).filter((row) => rowTitle(row).includes('Detalhes'));
const openTab = (menu, tab) => menu.$(`[data-cust-tab="${tab}"]`).click();
const pickCard = (menu, id) => menu.$(`[data-cust-value="${id}"]`).click();
const cardIcon = (menu, id) => menu.$(`[data-cust-value="${id}"] img`).src;

function pickDetail(menu, name) {
  const swatch = detailRows(menu)[0]?.find((button) => readName(button) === name);
  assert.equal(Boolean(swatch), true, `sem a fileira "Detalhes" com ${name}`);
  swatch.click();
}

const isDetailDisabled = (menu) => {
  const rows = detailRows(menu);
  assert.equal(rows.length, 1, 'uma fileira "Detalhes"');
  return rows[0].every((button) => button.disabled);
};

// ---- Comportamentos 1 e 2: polos sem cinto, com calça cinza ----

test('T-22 comp. 1: as polos não têm cinto e o corpo cobre o lugar dele, sem vão', () => {
  for (const outfit of POLOS) {
    for (const pants of Object.keys(COSMETICS.pants)) {
      const meshes = meshesOf({ outfit, pants });
      const torso = meshes.find((m) => m.size === TORSO);
      const legTop = Math.max(...meshes.filter((m) => m.leg).map((m) => m.top));

      assert.equal(countColor(meshes, BELT), 0, `${outfit} ${pants}: cor do cinto`);
      assert.equal(meshes.filter((m) => m.size === '0.49x0.075x0.305').length, 0, `${outfit} ${pants}: cinto`);
      assert.equal(torso.bottom <= legTop + 1e-6, true, `${outfit} ${pants}: vão entre tronco e calça`);
    }
  }
});

test('T-22 comp. 2: a calça original das três polos é cinza neutro, no boneco e no ícone', (t) => {
  const menu = mountMenu(t);
  openTab(menu, 'outfit');

  for (const outfit of POLOS) {
    const legs = meshesOf({ outfit }).filter((m) => m.leg && m.width === 0.18);
    const icon = cardIcon(menu, outfit).toLowerCase();

    assert.equal(colorsOf(legs), [NEUTRAL_GRAY, NEUTRAL_GRAY].join(), outfit);
    assert.equal(icon.includes('#4b5563'), true, `${outfit}: ícone cinza`);
    assert.equal(icon.includes('#31473a'), false, `${outfit}: ícone verde`);
  }
});

// ---- Comportamento 3: vagas novas ----

test('T-22 comp. 3: as vagas outfitTrim e pantsTrim aceitam as 20 cores e original', () => {
  assert.equal(COLOR_SLOTS.length, 10);
  for (const id of ['original', ...PALETTE_IDS]) {
    const { colors } = build({}, { outfitTrim: id, pantsTrim: id }).appearance;

    assert.equal(`${colors.outfitTrim},${colors.pantsTrim}`, `${id},${id}`);
  }
});

test('T-22 comp. 3: a fileira "Detalhes" das abas Roupas e Calças muda a vaga certa', (t) => {
  for (const [tab, slot] of [['outfit', 'outfitTrim'], ['pants', 'pantsTrim']]) {
    const menu = mountMenu(t, { profile: { appearance: { pants: 'jeans_azul' } } });
    openTab(menu, tab);
    const before = { ...menu.ui.selectedAppearance.colors };

    pickDetail(menu, 'Vermelho escuro');

    const after = menu.ui.selectedAppearance.colors;
    assert.equal(COLOR_SLOTS.filter((key) => after[key] !== before[key]).join(), slot, tab);
    assert.equal(after[slot], 'red_dark', tab);
    assert.equal(detailRows(menu)[0].length, 21, `${tab}: Cor original e 20 cores`);
  }
});

// ---- Comportamento 4: outfitTrim ----

test('T-22 comp. 4: outfitTrim pinta a listra, a gola e os punhos das polos, e só eles', () => {
  for (const [outfit, parts] of [['polo_branca', 6], ['polo_lisa', 5], ['polo_bordo', 6]]) {
    const changed = repainted({ outfit }, {}, { outfitTrim: 'purple_light' });

    assert.equal(changed.length, parts, `${outfit}: quantidade`);
    assert.equal(changed.every((m) => isPoloTrim(m) && m.color === PURPLE), true, `${outfit}: peças`);
  }
});

test('T-22 comp. 4: outfitTrim pinta o painel do peito da jaqueta e do moletom, e só ele', () => {
  for (const outfit of ['comum_urbano', 'comum_casual']) {
    const changed = repainted({ outfit }, {}, { outfitTrim: 'purple_light' });

    assert.equal(changed.map((m) => `${m.size}:${m.color}`).join(), `${CHEST_PANEL}:${PURPLE}`, outfit);
  }
});

// ---- Comportamento 5: pantsTrim ----

test('T-22 comp. 5: pantsTrim pinta todo o detalhe de cada peça, e só ele', () => {
  for (const [pants, detail] of Object.entries(PANTS_DETAIL)) {
    for (const cloth of ['original', 'green_light']) {
      const original = meshesOf({ pants });
      const expected = original.filter((m) => m.leg && m.color === detail).length;

      const meshes = meshesOf({ pants }, { pants: cloth, pantsTrim: 'purple_light' }).filter((m) => m.leg);

      assert.equal(expected > 0, true, `${pants}: sem detalhe no original`);
      assert.equal(countColor(meshes, PURPLE), expected, `${pants} com calça ${cloth}`);
      assert.equal(countColor(meshes, detail), 0, `${pants} com calça ${cloth}: detalhe antigo`);
    }
  }
});

// ---- Comportamento 6: detalhe original com a peça colorida ----

test('T-22 comp. 6: com a calça colorida o detalhe usa a cor dela com fator 0,7', () => {
  for (const [pants, detail] of Object.entries(PANTS_DETAIL)) {
    const original = meshesOf({ pants });
    const detailAt = original.flatMap((m, i) => (m.leg && m.color === detail ? [i] : []));

    const meshes = meshesOf({ pants }, { pants: 'green_light' });

    assert.equal(detailAt.length > 0, true, `${pants}: sem detalhe`);
    assert.equal(detailAt.every((i) => isShade(meshes[i].color, GREEN, 0.7)), true, pants);
  }
});

test('T-22 comp. 6: a gola e os punhos da polo lisa usam a cor da roupa com fator 0,85', () => {
  const trim = meshesOf({ outfit: 'polo_lisa' }, { outfit: 'green_light' }).filter(isPoloTrim);

  assert.equal(trim.length, 5);
  assert.equal(trim.every((m) => isShade(m.color, GREEN, 0.85)), true);
});

test('T-22 comp. 6: a listra das outras polos e o painel do peito mantêm a cor original', () => {
  const trimOf = (outfit) => meshesOf({ outfit }, { outfit: 'green_light' }).filter(isPoloTrim);

  assert.equal(countColor(trimOf('polo_branca'), BURGUNDY), 6, 'polo branca');
  assert.equal(countColor(trimOf('polo_bordo'), CREAM), 6, 'polo bordô');
  for (const outfit of ['comum_urbano', 'comum_casual']) {
    const panel = meshesOf({ outfit }, { outfit: 'green_light' }).find((m) => m.size === CHEST_PANEL);

    assert.equal(panel.color, COSMETICS.outfits[outfit].shirtColor, outfit);
  }
});

// ---- Comportamento 7: fileira desativada ----

test('T-22 comp. 7: "Detalhes" fica ativa nas roupas comuns e desativada nas outras', (t) => {
  const menu = mountMenu(t);
  openTab(menu, 'outfit');

  for (const id of [...NEUTRAL_OUTFITS, ...FIXED_OUTFITS]) {
    pickCard(menu, id);

    assert.equal(isDetailDisabled(menu), FIXED_OUTFITS.includes(id), id);
  }
});

test('T-22 comp. 7: "Detalhes" das calças fica desativada só com "Da Roupa"', (t) => {
  const menu = mountMenu(t);
  openTab(menu, 'pants');

  for (const id of [...Object.keys(PANTS_DETAIL), 'none']) {
    pickCard(menu, id);

    assert.equal(isDetailDisabled(menu), id === 'none', id);
  }
});

// ---- Comportamento 8: prévia, ícone, perfil e rede ----

test('T-22 comp. 8: a prévia recebe a cor do detalhe na hora', (t) => {
  const menu = mountMenu(t, { profile: { appearance: { pants: 'jeans_azul' } } });
  const previews = [];
  menu.ui.bindCallbacks({ onAppearanceChange: ({ colors }) => previews.push(`${colors.outfitTrim}/${colors.pantsTrim}`) });

  openTab(menu, 'outfit');
  pickDetail(menu, 'Roxo claro');
  openTab(menu, 'pants');
  pickDetail(menu, 'Verde claro');

  assert.equal(previews.join(), 'purple_light/original,purple_light/green_light');
});

test('T-22 comp. 8: o ícone de cada peça mostra a cor do detalhe e volta com Cor original', (t) => {
  const cases = [
    ...NEUTRAL_OUTFITS.map((id) => ['outfit', id]),
    ...Object.keys(PANTS_DETAIL).map((id) => ['pants', id]),
  ];
  const missing = [];
  for (const [tab, id] of cases) {
    const menu = mountMenu(t);
    openTab(menu, tab);
    pickCard(menu, id);
    const before = cardIcon(menu, id);

    pickDetail(menu, 'Roxo claro');
    const during = cardIcon(menu, id);
    pickDetail(menu, ORIGINAL_NAME);

    if (during === before || !during.toLowerCase().includes('#b07ce8')) missing.push(`${id}: sem a cor`);
    if (cardIcon(menu, id) !== before) missing.push(`${id}: não volta`);
  }
  assert.equal(missing.join(', '), '');
});

test('T-22 comp. 8: a cor do detalhe fica salva e o menu reabre com ela', (t) => {
  const storage = createStorage();
  const menu = mountMenu(t, { storage });
  openTab(menu, 'outfit');

  pickDetail(menu, 'Azul escuro');
  const saved = JSON.parse(storage.getItem(PROFILE_KEY)).appearance.colors.outfitTrim;
  const reopened = mountMenu(t, { storage }).ui.selectedAppearance.colors.outfitTrim;

  assert.equal(`${saved},${reopened}`, 'blue_dark,blue_dark');
});

async function joinAs(t, colors) {
  const host = await match(t, { ids: ['a'] });
  host.game.net.connections.set('b', {});
  host.game._onEventMessage('b', { type: MSG.HELLO, name: 'b', appearance: { ...DEFAULT_APPEARANCE, colors } });
  const guest = await connect(t, host, 'c');
  return [host, guest].map((peer) => {
    const read = playerOf(peer, 'b').appearance.colors;
    return `${read.outfitTrim},${read.pantsTrim}`;
  }).join(' | ');
}

test('T-22 comp. 8: a cor do detalhe chega ao host e aos outros jogadores', async (t) => {
  const received = await joinAs(t, { outfitTrim: 'pink_dark', pantsTrim: 'gray_light' });

  assert.equal(received, 'pink_dark,gray_light | pink_dark,gray_light');
});

test('T-22 comp. 8: um perfil antigo, sem as vagas novas, vale original', (t) => {
  const menu = mountMenu(t, { profile: { appearance: { outfit: 'polo_branca', colors: { outfit: 'red_dark' } } } });

  const { colors } = menu.ui.selectedAppearance;

  assert.equal(`${colors.outfit},${colors.outfitTrim},${colors.pantsTrim}`, 'red_dark,original,original');
});

// ---- Comportamento 9: gorro de uma cor só ----

const hatMeshes = (headgearColor) => {
  const bare = meshesOf({}, {}).map((m) => m.place);
  return meshesOf({ headgear: 'bear_beanie' }, { headgear: headgearColor }).filter((m) => !bare.includes(m.place));
};

test('T-22 comp. 9: todas as malhas do gorro usam a mesma cor, creme ou a da paleta', () => {
  for (const [headgearColor, expected] of [['original', CREAM], ['purple_light', PURPLE], ['black_dark', 0x1c1c21]]) {
    const hat = hatMeshes(headgearColor);

    assert.equal(hat.length >= 10, true, 'malhas do gorro');
    assert.equal([...new Set(hat.map((m) => m.color))].join(), String(expected), headgearColor);
  }
});

test('T-22 comp. 9: o gorro mantém a quantidade, a posição e o tamanho das malhas', () => {
  for (const headgearColor of ['original', 'purple_light']) {
    const meshes = meshesOf({ headgear: 'bear_beanie' }, { headgear: headgearColor });

    assert.equal(meshes.length, 33, headgearColor);
    assert.equal(digest(meshes.map((m) => m.place).sort().join('\n')), 'fe2cba2c5067', headgearColor);
  }
});

test('T-22 comp. 9: o ícone do gorro não tem o caramelo nem o rosa antigos, com o creme ou outra cor', (t) => {
  const menu = mountMenu(t);
  openTab(menu, 'headgear');
  pickCard(menu, 'bear_beanie');
  const cream = cardIcon(menu, 'bear_beanie').toLowerCase();
  colorRows(menu)[0].find((button) => readName(button) === 'Roxo claro').click();
  const purple = cardIcon(menu, 'bear_beanie').toLowerCase();

  assert.equal(cream.includes('#eadfc8'), true, 'creme');
  assert.equal(purple.includes('#b07ce8') && !purple.includes('#eadfc8'), true, 'cor escolhida');
  for (const icon of [cream, purple]) assert.equal(/#b9783f|#e3a3a0/.test(icon), false);
});

// ---- Comportamento 10: camisa lisa ----

const TEE_GRAY = 0xd4d4d8;
const SKIN_MEDIO = 0xd9a982;
const SKIN_EBANO = 0x2d1a0e;

// Separa a camiseta e os braços do resto do boneco. A arma, a cabeça e as pernas ficam fora.
function teeParts(colors = {}, skinTone = 'medio') {
  const player = build({ outfit: 'camisa_lisa', skinTone }, colors);
  player.meshGroup.updateMatrixWorld(true);
  const within = (mesh, group) => {
    for (let node = mesh; node; node = node.parent) if (node === group) return true;
    return false;
  };
  const skip = [player.leftLegPivot, player.rightLegPivot, player.remoteWeaponMesh];
  const head = player.meshGroup.children.find((child) => !child.isMesh && child.position.y > 1.5);
  const arms = [player.leftArmPivot, player.remoteWeaponPivot];
  const parts = { body: [], arms: [[], []] };
  player.meshGroup.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.visible || [...skip, head].some((group) => within(mesh, group))) return;
    // Efeitos desligados (escudo, cola) não fazem parte da roupa.
    for (let node = mesh; node; node = node.parent) if (!node.visible) return;
    const { width, height, depth } = mesh.geometry.parameters ?? {};
    const center = mesh.getWorldPosition(new THREE.Vector3());
    const entry = {
      color: mesh.material.color.getHex(), size: [width, height, depth].join('x'), height,
      top: new THREE.Box3().setFromObject(mesh).max.y,
    };
    const arm = arms.findIndex((group) => within(mesh, group));
    if (arm < 0) { parts.body.push(entry); return; }
    parts.arms[arm].push({ ...entry, reach: center.distanceTo(arms[arm].getWorldPosition(new THREE.Vector3())) });
  });
  return parts;
}

const HAND = '0.11x0.11x0.11';

test('T-22 comp. 10: a camisa lisa tem nome, descrição e calça cinza neutro', () => {
  const tee = COSMETICS.outfits.camisa_lisa ?? {};
  const legs = meshesOf({ outfit: 'camisa_lisa' }).filter((m) => m.leg && m.width === 0.18);

  assert.equal(`${tee.id} | ${tee.name} | ${tee.desc}`, 'camisa_lisa | Camisa Lisa | Camiseta de uma cor só, de manga curta');
  assert.equal(colorsOf(legs), [NEUTRAL_GRAY, NEUTRAL_GRAY].join());
});

test('T-22 comp. 10: tronco, gola e mangas têm uma cor só, cinza claro ou a da paleta', () => {
  for (const [outfit, expected] of [['original', TEE_GRAY], ['purple_light', PURPLE]]) {
    const { body, arms } = teeParts({ outfit, outfitTrim: 'green_light' });
    const sleeves = arms.map((arm) => arm.filter((m) => m.color !== SKIN_MEDIO));
    const cloth = [...body, ...sleeves.flat()];

    assert.equal(body.some((m) => m.size === TORSO), true, 'tronco');
    assert.equal(body.some((m) => m.size !== TORSO && m.top > 1.38), true, 'gola');
    assert.equal(sleeves.every((sleeve) => sleeve.length >= 1), true, 'mangas');
    assert.equal([...new Set(cloth.map((m) => m.color))].join(), String(expected), outfit);
  }
});

test('T-22 comp. 10: a manga cobre a metade de cima e o resto do braço mostra a pele em uso', () => {
  const cases = [['medio', {}, SKIN_MEDIO], ['ebano', {}, SKIN_EBANO], ['ebano', { skin: 'purple_light', outfit: 'green_light' }, PURPLE]];
  for (const [skinTone, colors, skin] of cases) {
    for (const arm of teeParts(colors, skinTone).arms) {
      const sleeve = arm.filter((m) => m.color !== skin);
      const bare = arm.filter((m) => m.color === skin && m.size !== HAND);
      const sleeveLength = Math.max(...sleeve.map((m) => m.height));

      assert.equal(sleeveLength >= 0.18 && sleeveLength <= 0.28, true, `manga de ${sleeveLength}`);
      assert.equal(bare.length >= 1 && bare.some((m) => m.height >= 0.15), true, 'braço à mostra');
      assert.equal(Math.min(...bare.map((m) => m.reach)) > Math.max(...sleeve.map((m) => m.reach)), true, 'pele abaixo da manga');
      assert.equal(countColor(arm, skin) >= 2, true, 'braço e mão');
    }
  }
});

test('T-22 comp. 10: a camisa lisa não tem botão, listra nem cinto', () => {
  const meshes = meshesOf({ outfit: 'camisa_lisa' });
  const sizes = ['0.025x0.025x0.015', '0.475x0.07x0.3', '0.49x0.075x0.305'];

  assert.equal(meshes.filter((m) => sizes.includes(m.size)).length, 0);
  assert.equal(countColor(meshes, BELT) + countColor(meshes, 0x3f3f46) + countColor(meshes, BURGUNDY), 0);
});

test('T-22 comp. 10: a fileira "Detalhes" fica desativada na camisa lisa', (t) => {
  const menu = mountMenu(t);
  openTab(menu, 'outfit');

  pickCard(menu, 'camisa_lisa');

  assert.equal(isDetailDisabled(menu), true);
});

test('T-22 comp. 10: a camisa lisa tem ícone próprio, que segue a cor da roupa', (t) => {
  const menu = mountMenu(t);
  openTab(menu, 'outfit');
  const others = Object.keys(COSMETICS.outfits).filter((id) => id !== 'camisa_lisa');
  const icon = cardIcon(menu, 'camisa_lisa');
  const copies = others.filter((id) => cardIcon(menu, id) === icon);

  pickCard(menu, 'camisa_lisa');
  colorRows(menu)[0].find((button) => readName(button) === 'Roxo claro').click();

  assert.equal(copies.join(', '), '');
  assert.equal(cardIcon(menu, 'camisa_lisa').toLowerCase().includes('#b07ce8'), true);
});

test('T-22 comp. 10: a camisa lisa fica salva no perfil e o menu reabre com ela', (t) => {
  const storage = createStorage();
  const menu = mountMenu(t, { storage });
  openTab(menu, 'outfit');

  pickCard(menu, 'camisa_lisa');
  const saved = JSON.parse(storage.getItem(PROFILE_KEY)).appearance.outfit;
  const reopened = mountMenu(t, { storage }).ui.selectedAppearance.outfit;

  assert.equal(`${saved},${reopened}`, 'camisa_lisa,camisa_lisa');
});

test('T-22 comp. 10: a camisa lisa chega ao host e aos outros jogadores', async (t) => {
  const host = await match(t, { ids: ['a'] });
  host.game.net.connections.set('b', {});

  host.game._onEventMessage('b', { type: MSG.HELLO, name: 'b', appearance: { ...DEFAULT_APPEARANCE, outfit: 'camisa_lisa' } });
  const guest = await connect(t, host, 'c');

  assert.equal(`${playerOf(host, 'b').appearance.outfit},${playerOf(guest, 'b').appearance.outfit}`, 'camisa_lisa,camisa_lisa');
});

// ---- Revisão: dano no detalhe e pele no ícone da camisa lisa ----

const FLASH = 0xff2a2a;

test('T-22 comp. 5 e 6: depois do dano o detalhe da calça volta à cor escolhida', () => {
  for (const colors of [{ pantsTrim: 'purple_light' }, { pants: 'green_light' }, { pants: 'green_light', pantsTrim: 'purple_light' }]) {
    for (const [pants, detail] of Object.entries(PANTS_DETAIL)) {
      const detailAt = meshesOf({ pants }).flatMap((m, i) => (m.leg && m.color === detail ? [i] : []));
      const player = build({ pants }, colors);
      const meshes = [];
      player.meshGroup.traverse((mesh) => { if (mesh.isMesh && mesh.material.visible) meshes.push(mesh); });
      const detailColors = () => detailAt.map((i) => meshes[i].material.color.getHex()).join();
      const before = detailColors();

      player.triggerHitFlash();
      player.updateVisuals(0.05);
      const during = detailColors();
      player.updateVisuals(0.3);

      assert.equal(detailAt.length > 0, true, `${pants}: sem detalhe`);
      assert.equal(during, detailAt.map(() => FLASH).join(), `${pants}: detalhe sem piscar`);
      assert.equal(detailColors(), before, `${pants} ${JSON.stringify(colors)}`);
    }
  }
});

// [tom, cores, pele em uso]. Os tons vêm em sequência: o ícone guardado de um não pode servir ao outro.
const SKIN_CASES = [
  ['medio', {}, '#d9a982'],
  ['ebano', {}, '#2d1a0e'],
  ['ebano', { skin: 'purple_light' }, '#b07ce8'],
  ['claro', {}, '#e6bc98'],
];
const teeLook = (skinTone, colors) => ({ ...DEFAULT_APPEARANCE, outfit: 'camisa_lisa', skinTone, colors });

// Ícones da camisa lisa nas quatro telas que a mostram.
function teeIcons(menu, appearance) {
  openTab(menu, 'outfit');
  menu.ui.updateLobbyPlayers([{ id: 'a', name: 'a', appearance }], 'a', 'a');
  // O DOM falso não tem `prepend`; aqui só importa o ícone do aviso.
  const feed = menu.$('#kill-feed');
  feed.prepend = (card) => feed.appendChild(card);
  menu.ui.addPlayerPresenceCard('a', true, appearance);
  return {
    'cartão': cardIcon(menu, 'camisa_lisa'),
    'menu': menu.$('#menu-selected-outfit-img').src,
    'sala': menu.$('#lobby-players-list').querySelector('.lobby-player-icon').src,
    'entrada': menu.$('#kill-feed').querySelectorAll('.kill-join-icon').at(-1).src,
  };
}

test('T-22 comp. 10: o ícone da camisa lisa mostra a pele em uso no cartão, no menu, na sala e na entrada', (t) => {
  const missing = [];
  for (const [skinTone, colors, skin] of SKIN_CASES) {
    const appearance = teeLook(skinTone, colors);
    const menu = mountMenu(t, { profile: { appearance } });

    for (const [place, icon] of Object.entries(teeIcons(menu, appearance))) {
      if (!String(icon).toLowerCase().includes(skin)) missing.push(`${place}: sem ${skin}`);
    }
  }
  assert.equal(missing.join(', '), '');
});

test('T-22 comp. 10: trocar o tom ou a cor da pele troca o ícone da camisa lisa na mesma janela', (t) => {
  const menu = mountMenu(t, { profile: { appearance: teeLook('medio', {}) } });
  const icons = [];
  const read = () => { openTab(menu, 'outfit'); icons.push(cardIcon(menu, 'camisa_lisa').toLowerCase()); };
  read();

  openTab(menu, 'skinTone');
  pickCard(menu, 'ebano');
  read();
  openTab(menu, 'skinTone');
  colorRows(menu)[0].find((button) => readName(button) === 'Roxo claro').click();
  read();

  assert.equal(icons.map((icon, i) => icon.includes(['#d9a982', '#2d1a0e', '#b07ce8'][i])).join(), 'true,true,true');
  assert.equal(new Set(icons).size, 3);
});

// ---- Nunca ----

// Fotografia de fardas, terno e fantasias no commit anterior à task: [malhas, ícone].
const FIXED_BEFORE = {
  policia: ['9192b762b6fa', 'da76493304e0'], exercito: ['a841b14d2679', '5a213ae7893f'],
  terno: ['9d376b7d5e2a', '2de670aa43e9'], frango: ['e790402eb0ae', '05730e702920'],
  casaco_inverno: ['8f415783cd57', '18e83a61583f'], tatico_swat: ['7dab15da7a76', '22bc3360c7ad'],
  jason: ['b36bdce9c5f5', '1f42d360e1be'], breaking_bad: ['c81c571861b7', '6c1dfcd4e949'],
  t800: ['8211ec0baec1', '7d4ff4ee6d95'],
};
const TRIMS = { outfitTrim: 'purple_light', pantsTrim: 'green_light' };

test('T-22 nunca: fardas, terno e fantasias não mudam de visual, com ou sem cor de detalhe', (t) => {
  let log = [];
  installGlobals(t, { document: undefined });
  const before = Object.entries(FIXED_BEFORE);
  for (const [outfit, [meshes]] of before) {
    assert.equal(meshDigest({ outfit }, {}), meshes, `${outfit}: original`);
    assert.equal(meshDigest({ outfit }, TRIMS), meshes, `${outfit}: com detalhe`);
  }
  installGlobals(t, { document: { createElement: () => ({
    getContext: () => new Proxy({}, {
      get: (_, name) => (...args) => { log.push(`${String(name)}(${args.join(',')})`); },
      set: (_, name, value) => { log.push(`${String(name)}=${value}`); return true; },
    }),
    toDataURL: () => log.join(';'),
  }) } });
  for (const [outfit, [, icon]] of before) {
    for (const colors of [null, TRIMS]) {
      log = [];
      const drawn = createCosmeticIconDataURL('outfit', outfit, '#64748b', '#010203', colors);

      assert.equal(digest(drawn), icon, `${outfit}: ícone`);
    }
  }
});

const MALFORMED = [['purple_light'], 42, null, 'toString', { toString: 1, valueOf: 1 }];

test('T-22 nunca: valor inválido da rede nas vagas novas vale original e não chega ao desenho', async (t) => {
  const look = { outfit: 'polo_branca', pants: 'jeans_azul' };
  for (const value of MALFORMED) {
    await t.test(JSON.stringify(value), async (sub) => {
      const colors = { outfitTrim: value, pantsTrim: value };

      const received = await joinAs(sub, colors);

      assert.equal(received, 'original,original | original,original');
      assert.equal(meshDigest(look, colors), meshDigest(look, {}));
    });
  }
});

test('T-22 nunca: valor inválido no perfil salvo vale original', (t) => {
  for (const value of MALFORMED) {
    const menu = mountMenu(t, { profile: { appearance: { colors: { outfitTrim: value, pantsTrim: value } } } });

    const { colors } = menu.ui.selectedAppearance;

    assert.equal(`${colors.outfitTrim},${colors.pantsTrim}`, 'original,original', JSON.stringify(value));
  }
});

function hitSignature(look, colors) {
  const player = build(look, colors);
  player.meshGroup.updateMatrixWorld(true);
  return [player.hitMesh, player.headHitMesh, ...player.armHitMeshes].map((mesh) => [
    mesh.geometry.type, JSON.stringify(mesh.geometry.parameters), mesh.matrixWorld.elements.join(','),
    mesh.userData.hitZone, mesh.userData.isHead, mesh.material.visible,
  ].join('|')).join('\n');
}

test('T-22 nunca: a roupa neutra, o detalhe e o gorro não mudam as malhas de acerto', () => {
  const expected = hitSignature({}, {});
  for (const outfit of [...NEUTRAL_OUTFITS, 'camisa_lisa']) {
    for (const pants of Object.keys(COSMETICS.pants)) {
      const look = { outfit, pants, headgear: 'bear_beanie' };

      assert.equal(hitSignature(look, { ...TRIMS, headgear: 'red_dark' }) === expected, true, `${outfit} ${pants}`);
    }
  }
});
