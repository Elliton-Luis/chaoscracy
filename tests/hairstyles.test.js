// Task 20: aba de cabelos, com calvícies. Player real sem navegador; a UI usa o DOM falso.
// Os asserts comparam só textos, números e booleanos: nunca objetos Three.js.
// Os estilos são medidos no espaço da cabeça: topo em y 1,73, lados em x 0,15, frente em z -0,15.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { COSMETICS, DEFAULT_APPEARANCE } from '../src/config.js';
import { MSG } from '../src/network/protocol.js';
import { Player } from '../src/player.js';
import { PROFILE_KEY, createFakeDocument, createStorage, installGlobals, mountMenu } from './fake_menu_dom.js';
import { connect, match, player as playerOf, run } from './fake_party_game.js';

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

const FULL_HAIR = [
  ['afro', 'Afro'], ['long_straight', 'Longo Liso'], ['long_wavy', 'Longo Ondulado'], ['curly', 'Cacheado'],
  ['dreads', 'Dreads'], ['box_braids', 'Tranças'], ['cornrows', 'Trança Nagô'], ['ponytail', 'Rabo de Cavalo'],
  ['bun', 'Coque'], ['mohawk', 'Moicano'], ['quiff', 'Topete'], ['bob', 'Chanel'], ['buzz', 'Raspado'],
  ['mullet', 'Mullet'],
];
const BALD = [
  ['friar', 'Frade'], ['sides_only', 'Só dos Lados'], ['top_only', 'Só o Tampo'], ['comb_over', 'Tiozinho'],
  ['sparse_top', 'Poucos Fios'], ['shiny_bald', 'Careca Brilhante'],
];
const ONE_STRAND = [['strand_wavy', 'Fio Ondulado'], ['strand_braid', 'Fio Trançado']];
const CATALOG = [['default', 'Cabelo Comum'], ...FULL_HAIR, ...BALD, ...ONE_STRAND];
const IDS = CATALOG.map(([id]) => id);
const FULL_IDS = FULL_HAIR.map(([id]) => id);
const STRANDS = ONE_STRAND.map(([id]) => id);
const REMOVED = ['strand_straight', 'strand_curly', 'strand_coily', 'strand_spiky'];
// Cabelos com comprimento que desce atrás da cabeça.
const LONG_BACK = ['long_straight', 'long_wavy', 'dreads', 'box_braids', 'ponytail', 'mullet'];
// Peças que fecham a cabeça. O capacete fica fora: o comprimento de trás continua (comp. 12).
const HIDING_HATS = ['ski_mask', 'skull_mask', 'gas_mask', 'chicken_head', 'heisenberg_hat'];
const TOP_HATS = ['cap', 'police_hat', 'top_hat', 'bear_beanie', 'army_helmet'];
const HEAD_TOP = 1.73;
const HEAD_CENTER = new THREE.Vector3(0, 1.57, 0);
const PURPLE = 0xb07ce8; // purple_light
const URBAN_HAIR = 0x2b2118;
const CHICKEN_YELLOW = 0xfacc15;
const SKIN = { medio: 0xd9a982, ebano: 0x2d1a0e };

// ---- Leitura das malhas ----

// Sem o estilo no catálogo, o jogo desenha o cabelo comum: o teste falha aqui, com o motivo.
function assertStyle(id) {
  assert.equal(Boolean(COSMETICS.hairstyles?.[id]), true, `o estilo ${id} não existe em COSMETICS.hairstyles`);
}

const build = (look = {}) => new Player({ id: 'p1', name: 'p1', appearance: { ...DEFAULT_APPEARANCE, ...look } });
const styled = (hairstyle, look = {}) => ({ ...look, hairstyle });
const tinted = (hairstyle, look = {}) => ({ ...look, hairstyle, colors: { hair: 'purple_light', ...look.colors } });

function isShown(node, root) {
  for (let current = node; current && current !== root; current = current.parent) if (!current.visible) return false;
  return true;
}

// Malhas visíveis do boneco, já posicionadas.
function solids(player) {
  player.meshGroup.updateMatrixWorld(true);
  const found = [];
  player.meshGroup.traverse((mesh) => {
    if (mesh.isMesh && mesh.material.visible && isShown(mesh, player.meshGroup)) found.push(mesh);
  });
  return found;
}

const keyOf = (mesh) => [
  mesh.geometry.type, JSON.stringify(mesh.geometry.parameters ?? {}),
  mesh.matrixWorld.elements.map((n) => n.toFixed(4)).join(','), mesh.material.color.getHex(),
].join('|');

// Malhas de `meshes` que `base` não tem.
function extra(meshes, base) {
  const left = base.map(keyOf);
  return meshes.filter((mesh) => {
    const index = left.indexOf(keyOf(mesh));
    if (index >= 0) left.splice(index, 1);
    return index < 0;
  });
}

// O cabelo é o que o estilo tem a mais que a careca, fora a pele.
function hairOf(id, look = {}) {
  assertStyle(id);
  const skin = SKIN[look.skinTone ?? 'medio'];
  return extra(solids(build(styled(id, look))), solids(build(styled('shiny_bald', look))))
    .filter((mesh) => mesh.material.color.getHex() !== skin);
}

function verticesOf(mesh, toSpace = null) {
  const { position } = mesh.geometry.attributes;
  return Array.from({ length: position.count }, (_, i) => {
    const vertex = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    return toSpace ? vertex.applyMatrix4(toSpace) : vertex;
  });
}

const boundsOf = (meshes) => meshes.flatMap((mesh) => verticesOf(mesh))
  .reduce((box, vertex) => box.expandByPoint(vertex), new THREE.Box3());

// Junta as malhas que se tocam: cada grupo é um fio.
function pieces(meshes, touch = 0.006) {
  const groups = [];
  for (const mesh of meshes) {
    const box = boundsOf([mesh]).expandByScalar(touch / 2);
    const near = groups.filter((group) => group.boxes.some((other) => other.intersectsBox(box)));
    const merged = { meshes: [mesh], boxes: [box] };
    for (const group of near) {
      merged.meshes.push(...group.meshes);
      merged.boxes.push(...group.boxes);
      groups.splice(groups.indexOf(group), 1);
    }
    groups.push(merged);
  }
  return groups.map((group) => group.meshes);
}

const raycaster = new THREE.Raycaster();
const firstHit = (meshes, origin, target) => {
  raycaster.set(origin, target.clone().sub(origin).normalize());
  return raycaster.intersectObjects(meshes, false)[0]?.object ?? null;
};
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
// Raios retos de cima, dos lados, da frente e de trás.
const fromTop = (meshes, x, z) => firstHit(meshes, v(x, 3, z), v(x, 0, z));
const fromSide = (meshes, side, y, z) => firstHit(meshes, v(side * 2, y, z), v(0, y, z));
const fromZ = (meshes, side, x, y) => firstHit(meshes, v(x, y, side * 2), v(x, y, 0));
const anyHit = (values, hit) => values.some((value) => Boolean(hit(value)));
const CROWN = [[0, 0], [0.04, 0], [-0.04, 0], [0, 0.04], [0, -0.04]];
const crownHits = (meshes) => CROWN.filter(([x, z]) => fromTop(meshes, x, z)).length;
const bothSides = (meshes, heights) => [-1, 1].map((side) => anyHit(heights, (y) => fromSide(meshes, side, y, 0.03))).join();
const napeHit = (meshes, heights) => anyHit(heights, (y) => fromZ(meshes, 1, 0, y));
const HEAD_HEIGHTS = range(1.45, 1.72, 0.015);
const NAPE_HEIGHTS = range(1.48, 1.7, 0.02);

// ---- Nunca: o visual de quem usa default ----
// Fica antes dos testes de tela: a arma fica guardada em cache e, depois do DOM falso, sai diferente.

// Fotografia do visual antes desta task, por roupa e por peça de cabeça.
const BEFORE = {
  outfit: {
    comum_urbano: '4e6d103661ec', comum_casual: 'a98f93a37813', policia: '9192b762b6fa', exercito: 'a841b14d2679',
    terno: '9d376b7d5e2a', frango: 'e790402eb0ae', casaco_inverno: '8f415783cd57', tatico_swat: '7dab15da7a76',
    jason: 'b36bdce9c5f5', breaking_bad: 'c81c571861b7', t800: '8211ec0baec1', polo_branca: 'c1c22605c03c',
    polo_lisa: '52c57d16de94', polo_bordo: '7746dba3bd41', camisa_lisa: '674c5325412d',
  },
  headgear: {
    none: '4e6d103661ec', cap: 'ec0a22400229', police_hat: '25c7b1f9583b', army_helmet: '021aee8a8a3f',
    ski_mask: 'eb53705f79b0', skull_mask: 'c77bca96eefd', gas_mask: '4cdc914d4f0a', chicken_head: '38e3c8bfdc67',
    top_hat: '5d3543056d71', jason_mask: '2a69f6dbb2cf', heisenberg_hat: '6c7282718e12', t800_head: '9664f5358e68',
    headphones: 'bd47d58c5c68', bandana: 'acd608359d5b', bear_beanie: '016e3dc3461c',
  },
};
// Como na fotografia: conta também as malhas desligadas (efeitos).
function meshDigest(look) {
  const player = build(look);
  player.meshGroup.updateMatrixWorld(true);
  const lines = [];
  player.meshGroup.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.visible) return;
    lines.push(`${mesh.geometry.type}${JSON.stringify(mesh.geometry.parameters ?? {})}|${
      mesh.matrixWorld.elements.map((n) => n.toFixed(4)).join(',')}|${mesh.material.color.getHex()}`);
  });
  return createHash('sha1').update(lines.sort().join('\n')).digest('hex').slice(0, 12);
}

test('T-20 nunca: o visual não muda para quem usa default', () => {
  for (const [slot, expected] of Object.entries(BEFORE)) {
    for (const [id, before] of Object.entries(expected)) {
      assert.equal(meshDigest({ [slot]: id }), before, `${slot}.${id}`);
      assert.equal(meshDigest({ [slot]: id, hairstyle: 'default' }), before, `${slot}.${id} default`);
    }
  }
});

// ---- Comportamento 1: aba ----

function hairTab(menu) {
  const tab = menu.$('#cust-tabs').querySelectorAll('[data-cust-tab]').find((button) => button.textContent.trim() === 'Cabelo');
  assert.equal(Boolean(tab), true, 'não existe a aba "Cabelo"');
  return tab;
}
const openTab = (menu, tab) => menu.$(`[data-cust-tab="${tab}"]`).click();
const card = (menu, id) => menu.$(`[data-cust-value="${id}"]`);
const originalButtons = (menu) => menu.$('#customize-overlay').querySelectorAll('button')
  .filter((button) => button.getAttribute('aria-label') === 'Cor original');

// Clica "Roxo claro" em cada fileira e devolve a vaga que mudou em cada uma.
function rowSlots(menu) {
  return originalButtons(menu).map((_, row) => {
    const before = { ...menu.ui.selectedAppearance.colors };
    const purple = menu.$('#customize-overlay').querySelectorAll('button')
      .filter((button) => button.getAttribute('aria-label') === 'Roxo claro');
    purple[row].click();
    return Object.keys(before).filter((key) => menu.ui.selectedAppearance.colors[key] !== before[key]).join('+');
  });
}

test('T-20 comp. 1: a aba "Cabelo" vem depois de "Calças" e mostra os 23 estilos', (t) => {
  const menu = mountMenu(t);
  const labels = menu.$('#cust-tabs').querySelectorAll('[data-cust-tab]').map((tab) => tab.textContent.trim());

  hairTab(menu).click();
  const shown = menu.$('#cust-grid').querySelectorAll('[data-cust-value]').map((item) => item.dataset.custValue);

  assert.equal(labels.indexOf('Cabelo'), labels.indexOf('Calças') + 1);
  const groupOf = (id) => (id === 'default' ? 0 : FULL_IDS.includes(id) ? 1 : STRANDS.includes(id) ? 3 : 2);
  assert.equal([...shown].sort().join(), [...IDS].sort().join(), 'os 23 estilos');
  assert.equal(shown.map(groupOf).join(''), shown.map(groupOf).sort().join(''), 'comum, cheios, calvícies, um fio');
});

test('T-20 comp. 1: a fileira da cor do cabelo sai da aba "Cabeça" e vai para a aba "Cabelo"', (t) => {
  const menu = mountMenu(t, { profile: { appearance: { headgear: 'cap' } } });

  openTab(menu, 'headgear');
  const inHeadgear = rowSlots(menu).join();
  hairTab(menu).click();
  const inHair = rowSlots(menu).join();

  assert.equal(inHeadgear, 'headgear');
  assert.equal(inHair, 'hair');
});

// ---- Comportamentos 2 e 3: catálogo e padrão ----

test('T-20 comp. 2: o catálogo tem os 23 estilos, com id e nome', () => {
  const current = Object.entries(COSMETICS.hairstyles ?? {}).map(([key, item]) => `${key}:${item.id}:${item.name}`);

  assert.equal(current.sort().join(' | '), CATALOG.map(([id, name]) => `${id}:${id}:${name}`).sort().join(' | '));
});

test('T-20 comp. 2: o frade tem cabelo em volta da cabeça toda e o alto careca', () => {
  const hair = hairOf('friar');

  assert.equal(bothSides(hair, HEAD_HEIGHTS), 'true,true', 'lados');
  assert.equal(napeHit(hair, HEAD_HEIGHTS), true, 'nuca');
  assert.equal(anyHit(range(1.61, 1.725, 0.01), (y) => fromZ(hair, -1, 0, y)), true, 'testa');
  assert.equal(crownHits(hair), 0, 'alto careca');
});

test('T-20 comp. 2: "Só dos Lados" tem dois tufos que saem para fora, com nuca e alto carecas', () => {
  const hair = hairOf('sides_only');
  const bounds = boundsOf(hair);

  assert.equal(bothSides(hair, range(1.55, 1.72, 0.01)), 'true,true', 'tufos acima das orelhas');
  assert.equal(bounds.min.x < -0.17 && bounds.max.x > 0.17, true, 'saem para fora');
  assert.equal(napeHit(hair, NAPE_HEIGHTS), false, 'nuca careca');
  assert.equal(crownHits(hair), 0, 'alto careca');
});

test('T-20 comp. 2: "Só o Tampo" tem cabelo no alto, com lados e nuca raspados', () => {
  const hair = hairOf('top_only');

  assert.equal(crownHits(hair), CROWN.length, 'alto coberto');
  assert.equal(bothSides(hair, range(1.45, 1.64, 0.015)), 'false,false', 'lados');
  assert.equal(napeHit(hair, range(1.45, 1.64, 0.015)), false, 'nuca');
});

test('T-20 comp. 2: o fio ondulado fica em pé', () => {
  assert.equal(boundsOf(hairOf('strand_wavy')).max.y >= HEAD_TOP + 0.06, true);
});

test('T-20 comp. 2: a trança vai até a nuca e termina num elástico de outra cor', () => {
  const hair = hairOf('strand_braid', { colors: { hair: 'purple_light' } });
  const tip = [...hair].sort((a, b) => boundsOf([a]).min.y - boundsOf([b]).min.y)[0];
  const bounds = boundsOf(hair);

  assert.equal(bounds.max.z > 0.15 && bounds.min.y < 1.56, true, 'até a nuca');
  assert.equal(tip.material.color.getHex() !== PURPLE, true, 'elástico colorido');
  assert.equal(hair.some((mesh) => mesh.material.color.getHex() === PURPLE), true, 'trança na cor do cabelo');
});

test('T-20 comp. 2: os dois fios têm desenhos diferentes', () => {
  const shapes = STRANDS.map((id) => hairOf(id).map((mesh) => keyOf(mesh)).sort().join());

  assert.equal(new Set(shapes).size, STRANDS.length);
});

test('T-20 comp. 2: o tiozinho tem cabelo dos lados e na nuca, com costeletas', () => {
  const hair = hairOf('comb_over');

  assert.equal(bothSides(hair, range(1.55, 1.68, 0.01)), 'true,true', 'lados');
  assert.equal(napeHit(hair, NAPE_HEIGHTS), true, 'nuca');
  for (const side of [-1, 1]) {
    const sideburn = hair.flatMap((mesh) => verticesOf(mesh)).some((p) => p.x * side > 0.145 && p.y < 1.56 && p.z < 0.03);
    assert.equal(sideburn, true, `costeleta ${side}`);
  }
});

test('T-20 comp. 2: o tiozinho tem mechas chatas atravessando a careca e uma sobre a testa', () => {
  const hair = hairOf('comb_over');
  const onTop = hair.filter((mesh) => boundsOf([mesh]).max.y > HEAD_TOP);
  const across = boundsOf(onTop);
  const forelock = hair.flatMap((mesh) => verticesOf(mesh)).some((p) => p.z < -0.148 && p.y > 1.66 && Math.abs(p.x) < 0.12);

  assert.equal(onTop.length >= 4, true, 'quatro mechas');
  assert.equal(across.min.x < -0.08 && across.max.x > 0.08, true, 'penteadas para o outro lado');
  assert.equal(forelock, true, 'mecha sobre a testa');
});

// Direção do fio: do centro da metade de baixo ao centro da metade de cima.
function strandAxis(strand) {
  const points = strand.flatMap((mesh) => verticesOf(mesh)).sort((a, b) => a.y - b.y);
  const half = Math.floor(points.length / 2);
  const mean = (list) => list.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(list.length);
  const base = mean(points.slice(0, half));
  const direction = mean(points.slice(-half)).sub(base).normalize();
  const along = points.map((p) => p.clone().sub(base).dot(direction));
  return {
    base, direction,
    length: Math.max(...along) - Math.min(...along),
    // Maior distância até o eixo: metade da espessura num fio reto; maior num arco.
    radius: Math.max(...points.map((p, i) => p.clone().sub(base).addScaledVector(direction, -along[i]).length())),
  };
}

test('T-20 comp. 2: "Poucos Fios" tem sete fios de 4 a 7 cm e 1,2 cm de espessura, soltos e sem arco', () => {
  const strands = pieces(hairOf('sparse_top'), 0.001);

  assert.equal(strands.length, 7);
  for (const strand of strands) {
    const bounds = boundsOf(strand);
    const size = bounds.getSize(new THREE.Vector3());
    const { length, radius } = strandAxis(strand);

    assert.equal(length >= 0.038 && length <= 0.072, true, `comprimento ${length.toFixed(3)}`);
    assert.equal(radius >= 0.0045 && radius <= 0.0075, true, `espessura ${(radius * 2).toFixed(4)}`);
    assert.equal(bounds.min.y >= 1.715, true, 'só no alto');
    assert.equal(Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x), Math.abs(bounds.min.z), Math.abs(bounds.max.z)) <= 0.165, true, 'dentro do tampo');
    assert.equal(bounds.max.y > HEAD_TOP + 0.02, true, 'ponta livre');
    assert.equal(Math.max(size.x, size.z) <= 0.06, true, 'não cruza a cabeça');
  }
});

test('T-20 comp. 2: os sete fios têm alturas e inclinações diferentes e não ficam em fila', () => {
  const strands = pieces(hairOf('sparse_top'), 0.001);
  const tops = strands.map((strand) => boundsOf(strand).max.y.toFixed(3));
  const axes = strands.map(strandAxis);
  const leans = axes.map(({ direction }) => `${direction.x.toFixed(2)},${direction.z.toFixed(2)}`);
  const bases = axes.map(({ base }) => base);
  // Maior área entre três bases: zero quando todas estão na mesma linha.
  const spread = Math.max(0, ...bases.flatMap((a) => bases.flatMap((b) => bases.map((c) => (
    Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2)))));

  assert.equal(new Set(tops).size, 7, 'alturas');
  assert.equal(new Set(leans).size, 7, 'inclinações');
  assert.equal(spread > 0.003, true, 'sem fila');
});

test('T-20 comp. 2: a careca brilhante não tem cabelo', () => {
  assertStyle('shiny_bald');
  const meshes = solids(build(styled('shiny_bald', { colors: { hair: 'purple_light' } })));

  assert.equal(meshes.filter((mesh) => mesh.material.color.getHex() === PURPLE).length, 0);
  assert.equal(crownHits(meshes.filter((mesh) => boundsOf([mesh]).max.y > HEAD_TOP + 0.001)), 0);
});

test('T-20 comp. 3: o padrão é default, também num perfil antigo', (t) => {
  const menu = mountMenu(t, { profile: { appearance: { outfit: 'terno' } } });

  assert.equal(DEFAULT_APPEARANCE.hairstyle, 'default');
  assert.equal(build().appearance.hairstyle, 'default');
  assert.equal(menu.ui.selectedAppearance.hairstyle, 'default');
});

const BAD_VALUES = [
  ['lista', ['friar']], ['número', 42], ['null', null], ['toString', 'toString'],
  ['objeto', { toString: 1, valueOf: 1 }], ['desconhecido', 'cabelo_de_outro_jogo'],
  ...REMOVED.map((id) => [`removido ${id}`, id]),
];

test('T-20 comp. 3: valor inválido da rede vale default, sem erro', async (t) => {
  const host = await match(t, { ids: ['a'] });
  BAD_VALUES.forEach(([, hairstyle], i) => {
    host.game.net.connections.set(`m${i}`, {});
    host.game._onEventMessage(`m${i}`, { type: MSG.HELLO, name: `m${i}`, appearance: { ...DEFAULT_APPEARANCE, hairstyle } });
  });
  const guest = await connect(t, host, 'c');

  BAD_VALUES.forEach(([kind], i) => {
    assert.equal(playerOf(host, `m${i}`).appearance.hairstyle === 'default', true, `host: ${kind}`);
    assert.equal(playerOf(guest, `m${i}`).appearance.hairstyle === 'default', true, `convidado: ${kind}`);
  });
});

test('T-20 comp. 3: valor inválido no perfil salvo vale default', (t) => {
  for (const [kind, hairstyle] of BAD_VALUES) {
    const menu = mountMenu(t, { profile: { appearance: { hairstyle } } });

    assert.equal(menu.ui.selectedAppearance.hairstyle === 'default', true, kind);
  }
});

// ---- Comportamento 4: pele e cor do cabelo ----

test('T-20 comp. 4: a parte careca mostra a pele em uso', () => {
  const skins = [
    [{ skinTone: 'ebano' }, SKIN.ebano], [{ skinTone: 'ebano', colors: { skin: 'green_light' } }, 0x66bb6a],
    [{ outfit: 'frango', skinTone: 'ebano' }, CHICKEN_YELLOW],
  ];
  for (const id of ['friar', 'sides_only', 'shiny_bald']) {
    assertStyle(id);
    for (const [look, skin] of skins) {
      const meshes = solids(build(styled(id, look)));

      assert.equal(fromTop(meshes, 0, 0)?.material.color.getHex(), skin, `${id} ${JSON.stringify(look)}`);
    }
  }
});

test('T-20 comp. 4: o cabelo usa a cor escolhida ou a original da roupa', () => {
  // Fora do teste de cor única: o tiozinho tem têmporas grisalhas e a trança tem elástico.
  for (const id of IDS.filter((style) => !['shiny_bald', 'comb_over', 'strand_braid'].includes(style))) {
    const colorsOf = (look) => [...new Set(hairOf(id, look).map((mesh) => mesh.material.color.getHex()))].join();

    assert.equal(colorsOf({}), String(URBAN_HAIR), `${id}: cor da roupa`);
    assert.equal(colorsOf({ outfit: 'policia' }), String(0x1f2937), `${id}: cor da farda`);
    assert.equal(colorsOf({ colors: { hair: 'purple_light' } }), String(PURPLE), `${id}: cor escolhida`);
  }
});

test('T-20 comp. 4: o tiozinho e a trança usam a cor escolhida no cabelo', () => {
  for (const id of ['comb_over', 'strand_braid']) {
    const colors = hairOf(id, { colors: { hair: 'purple_light' } }).map((mesh) => mesh.material.color.getHex());

    // A trança pode ser uma malha só; o elástico dela tem cor fixa.
    assert.equal(colors.filter((color) => color === PURPLE).length >= (id === 'comb_over' ? 4 : 1), true, id);
    assert.equal(colors.includes(URBAN_HAIR), false, `${id}: sobrou a cor original`);
  }
});

// ---- Cabelos cheios ----

// Vértices do cabelo no espaço do mundo.
const pointsOf = (id, look) => hairOf(id, look).flatMap((mesh) => verticesOf(mesh));
const lowest = (points) => Math.min(...points.map((p) => p.y));
const atBack = (points) => points.filter((p) => p.z > 0.1);

// Pontos em que o cabelo aparece, visto de frente, de trás, de um lado e de cima.
function silhouette(id) {
  const hair = hairOf(id);
  const across = range(-0.3, 0.3, 0.02);
  const heights = range(1.0, 1.95, 0.02);
  const seen = [];
  for (const x of across) {
    for (const y of heights) seen.push(Boolean(fromZ(hair, -1, x, y)), Boolean(fromZ(hair, 1, x, y)), Boolean(fromSide(hair, 1, y, x)));
    for (const z of across) seen.push(Boolean(fromTop(hair, x, z)));
  }
  return seen;
}

test('T-20 comp. 2: cada cabelo cheio tem uma forma diferente dos outros estilos', () => {
  const ids = IDS.filter((id) => id !== 'shiny_bald');
  const shapes = ids.map(silhouette);
  const same = [];
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b, j) => {
    if (!FULL_IDS.includes(a) && !FULL_IDS.includes(b)) return;
    const other = shapes[i + 1 + j];
    const differ = shapes[i].filter((value, k) => value !== other[k]).length;
    if (differ < 20) same.push(`${a}=${b} (${differ})`);
  }));

  assert.equal(same.join(', '), '');
});

test('T-20 comp. 2: os compridos chegam até onde o contrato diz', () => {
  // Cabeça de 1,41 a 1,73; ombros em 1,40; meio das costas em 1,09.
  const limits = {
    long_straight: [0.95, 1.2], box_braids: [0.95, 1.25], long_wavy: [1.28, 1.43], dreads: [1.28, 1.43],
    curly: [1.36, 1.48], bob: [1.36, 1.48], mullet: [1.2, 1.43], ponytail: [1.1, 1.48],
  };
  const wrong = Object.entries(limits).flatMap(([id, [min, max]]) => {
    const low = lowest(pointsOf(id));
    return low >= min && low <= max ? [] : [`${id} ${low.toFixed(3)}`];
  });

  assert.equal(wrong.join(', '), '');
});

test('T-20 comp. 2: os curtos e presos no alto não descem pela nuca', () => {
  for (const id of ['cornrows', 'bun', 'mohawk', 'quiff', 'buzz']) {
    assert.equal(lowest(pointsOf(id)) >= 1.43, true, `${id}: ${lowest(pointsOf(id)).toFixed(3)}`);
  }
});

test('T-20 comp. 2: afro redondo, coque no alto, moicano só no meio e mullet curto na frente', () => {
  const afro = boundsOf(hairOf('afro'));
  const mohawk = pointsOf('mohawk').filter((p) => p.y > 1.69);

  assert.equal(afro.min.x < -0.19 && afro.max.x > 0.19 && afro.max.y > 1.8, true, 'afro com volume');
  assert.equal(boundsOf(hairOf('bun')).max.y > 1.77, true, 'coque no alto');
  assert.equal(mohawk.length > 0 && mohawk.every((p) => Math.abs(p.x) <= 0.07), true, 'moicano no meio');
  assert.equal(lowest(pointsOf('mullet').filter((p) => p.z < -0.05)) >= 1.55, true, 'mullet: frente curta');
});

test('T-20 comp. 2 e 11: nenhum estilo cobre os olhos', () => {
  const eyes = [-1, 1].flatMap((side) => range(-0.022, 0.022, 0.011).flatMap((dx) => (
    range(-0.017, 0.017, 0.0085).map((dy) => [side * 0.065 + dx, 1.59 + dy]))));
  const covered = IDS.flatMap((id) => {
    const hair = hairOf(id);
    const count = eyes.filter(([x, y]) => {
      raycaster.set(v(x, y, -2), v(0, 0, 1));
      const hit = raycaster.intersectObjects(hair, false)[0];
      return hit && hit.point.z < 0; // na frente do rosto
    }).length;
    return count ? [`${id} ${count}`] : [];
  });

  assert.equal(covered.join(', '), '');
});

test('T-20 jogo leve: cada estilo usa no máximo 12 malhas', () => {
  const heavy = IDS.filter((id) => id !== 'default').map((id) => [id, hairOf(id).length])
    .filter(([, count]) => count > 12).map(([id, count]) => `${id} ${count}`);

  assert.equal(heavy.join(', '), '');
});

test('T-20 comp. 12: com boné, quepe, cartola, gorro, capacete e fone, o comprimento de trás continua', () => {
  const wrong = [];
  for (const id of LONG_BACK) {
    const free = lowest(atBack(pointsOf(id)));
    for (const headgear of [...TOP_HATS, 'headphones']) {
      const back = atBack(pointsOf(id, { headgear }));
      if (!back.length || lowest(back) > free + 0.03) wrong.push(`${headgear} ${id}`);
    }
  }

  assert.equal(wrong.join(', '), '');
});

test('T-20 comp. 13: em primeira pessoa, o cabelo não aparece na tela', (t) => {
  withDocument(t);
  const viewmodel = (hairstyle) => {
    assertStyle(hairstyle);
    const player = new Player({ id: 'p1', name: 'p1', isLocal: true, appearance: { ...DEFAULT_APPEARANCE, hairstyle, colors: { hair: 'purple_light' } } });
    const found = [];
    player.createViewmodel().traverse((node) => { if (node.isMesh) found.push(node.material.color?.getHex()); });
    return found;
  };
  const expected = viewmodel('shiny_bald').length;

  for (const id of IDS) {
    const colors = viewmodel(id);
    assert.equal(colors.length === expected && !colors.includes(PURPLE), true, id);
  }
});

// ---- Comportamento 5: peças de cabeça ----

test('T-20 comp. 5: as peças que escondem o cabelo escondem todos os estilos', () => {
  for (const headgear of HIDING_HATS) {
    for (const id of IDS) {
      assert.equal(hairOf(id, { headgear }).length, 0, `${headgear} ${id}`);
    }
  }
});

test('T-20 comp. 5: boné, quepe, cartola e gorro não deixam fio passar por cima', () => {
  for (const headgear of TOP_HATS) {
    for (const id of IDS) {
      const hair = hairOf(id, { headgear });
      const top = hair.length ? boundsOf(hair).max.y : 0;

      assert.equal(top <= HEAD_TOP + 0.001, true, `${headgear} ${id}: ${top.toFixed(3)}`);
    }
  }
});

// Arestas do cabelo que cruzam a superfície de uma peça num ponto fora da cabeça, onde se vê.
const SKULL = new THREE.Box3().setFromCenterAndSize(HEAD_CENTER, v(0.3, 0.32, 0.3)).expandByScalar(0.002);

function crossings(hair, pieceMeshes) {
  const boxes = pieceMeshes.map((mesh) => {
    mesh.geometry.computeBoundingBox();
    // 3 mm de folga: encostar não é atravessar.
    return { box: mesh.geometry.boundingBox.clone().expandByScalar(-0.003), matrix: mesh.matrixWorld, inverse: mesh.matrixWorld.clone().invert() };
  }).filter(({ box }) => !box.isEmpty());
  const ray = new THREE.Ray();
  let count = 0;
  for (const mesh of hair) {
    const points = verticesOf(mesh);
    const { index } = mesh.geometry;
    const order = index ? Array.from(index.array) : points.map((_, i) => i);
    for (let i = 0; i < order.length; i += 3) {
      for (let e = 0; e < 3; e++) {
        const a = points[order[i + e]];
        const b = points[order[i + ((e + 1) % 3)]];
        for (const { box, matrix, inverse } of boxes) {
          const from = a.clone().applyMatrix4(inverse);
          const to = b.clone().applyMatrix4(inverse);
          if (box.containsPoint(from)) continue;
          const length = from.distanceTo(to);
          ray.set(from, to.sub(from).normalize());
          const entry = ray.intersectBox(box, new THREE.Vector3());
          if (entry && entry.distanceTo(from) <= length && !SKULL.containsPoint(entry.applyMatrix4(matrix))) count++;
        }
      }
    }
  }
  return count;
}

// As malhas que `look` tem a mais que o boneco careca sem a peça.
function pieceOf(look) {
  return extra(solids(build(styled('shiny_bald', look))), solids(build(styled('shiny_bald'))));
}

function piercedStyles(piecesByName) {
  const found = [];
  for (const [name, look, pieceMeshes] of piecesByName) {
    assert.equal(pieceMeshes.length > 0, true, name);
    for (const id of IDS.filter((style) => style !== 'default')) {
      const count = crossings(hairOf(id, look), pieceMeshes);
      if (count) found.push(`${name} ${id} (${count})`);
    }
  }
  return found.join(', ');
}

test('T-20 comp. 5: com fone, bandana e gorro, nada atravessa a peça', () => {
  const heads = ['headphones', 'bandana', 'bear_beanie'].map((headgear) => [headgear, { headgear }, pieceOf({ headgear })]);

  assert.equal(piercedStyles(heads), '');
});

test('T-20 comp. 11: o cabelo não entra no tronco, nos coletes nem na mochila', () => {
  const torso = solids(build()).filter((mesh) => mesh.geometry.parameters?.width === 0.46 && mesh.geometry.parameters?.height === 0.62);
  const vests = Object.keys(COSMETICS.vests).filter((id) => id !== 'none').map((vest) => [vest, { vest }, pieceOf({ vest })]);

  assert.equal(piercedStyles([['tronco', {}, torso], ...vests]), '');
});

// Golas altas: a do casaco de inverno e a do traje com capuz.
const HIGH_COLLAR = Object.values(COSMETICS.outfits).filter((o) => o.furCollar || o.hazmatHood).map((o) => o.id);
const isTorso = (mesh) => mesh.geometry.parameters?.width === 0.46 && mesh.geometry.parameters?.height === 0.62;
const isCollar = (mesh) => mesh.geometry.parameters?.width === 0.48 && mesh.geometry.parameters?.height === 0.1;

test('T-20 comp. 11: nenhum cabelo cheio atravessa a gola alta do casaco de inverno e do traje com capuz', () => {
  const found = [];
  assert.equal(HIGH_COLLAR.length, 2, 'roupas de gola alta');
  for (const outfit of HIGH_COLLAR) {
    const collar = solids(build(styled('shiny_bald', { outfit }))).filter(isCollar);
    assert.equal(collar.length, 1, `${outfit}: gola`);
    for (const id of FULL_IDS) {
      const count = crossings(hairOf(id, { outfit }), collar);
      if (count) found.push(`${outfit} ${id} (${count})`);
    }
  }

  assert.equal(found.join(', '), '');
});

test('T-20 comp. 11: andando, em todo o balanço o comprimento não entra no tronco, nos coletes, na mochila nem na gola', () => {
  const looks = [
    ...Object.keys(COSMETICS.vests).map((vest) => [vest, { vest }]),
    ...HIGH_COLLAR.map((outfit) => [outfit, { outfit }]),
  ];
  const found = [];
  for (const [name, look] of looks) {
    const plain = solids(build(styled('shiny_bald', { ...look, vest: 'none' })));
    for (const id of FULL_IDS) {
      const player = build(styled(id, look));
      const bald = solids(build(styled('shiny_bald', look)));
      const meshes = solids(player);
      const hair = extra(meshes, bald).filter((mesh) => mesh.material.color.getHex() !== SKIN.medio);
      // Tronco, gola e o colete em uso, do próprio boneco.
      const ofBody = [...extra(bald, plain).map(keyOf), ...plain.filter((m) => isTorso(m) || isCollar(m)).map(keyOf)];
      const body = meshes.filter((mesh) => ofBody.includes(keyOf(mesh)));
      assert.equal(body.length > 0, true, name);
      let count = 0;
      for (let frame = 0; frame < 20; frame++) {
        player.x += 0.25;
        player.updateVisuals(STEP);
        // Sem o sobe e desce do corpo e sem a inclinação da cabeça: só o balanço do cabelo.
        player.meshGroup.position.set(0, 0, 0);
        player.meshGroup.rotation.set(0, 0, 0);
        player.headGroup.rotation.set(0, 0, 0);
        player.meshGroup.updateMatrixWorld(true);
        count += crossings(hair, body);
      }
      if (count) found.push(`${name} ${id} (${count})`);
    }
  }

  assert.equal(found.join(', '), '');
});

test('T-20 comp. 2: a crista do moicano tem de 12 a 16 cm e é contínua da testa à nuca', () => {
  const hair = hairOf('mohawk');
  const height = boundsOf(hair).max.y - HEAD_TOP;
  const gapsOnTop = range(-0.14, 0.14, 0.004).filter((z) => !(fromTop(hair, 0.001, z) && boundsOf([fromTop(hair, 0.001, z)]).max.y > HEAD_TOP));
  const gapsBehind = range(1.55, 1.73, 0.004).filter((y) => !fromZ(hair, 1, 0.001, y));

  assert.equal(height >= 0.119 && height <= 0.161, true, `altura ${height.toFixed(3)}`);
  assert.equal(gapsOnTop.map((z) => z.toFixed(3)).join(), '', 'da testa ao alto de trás');
  assert.equal(gapsBehind.map((y) => y.toFixed(3)).join(), '', 'do alto à nuca');
});

test('T-20 comp. 12: com boné, quepe, cartola, gorro ou capacete, os fios somem inteiros', () => {
  for (const headgear of TOP_HATS) {
    for (const id of STRANDS) {
      assert.equal(hairOf(id, { headgear }).length, 0, `${headgear} ${id}`);
    }
  }
});

// ---- Comportamento 6: brilho da careca ----

const STEP = 0.05;

// Desenhos visíveis (malhas e sprites) do boneco em um quadro.
function drawables(player) {
  const found = [];
  player.meshGroup.traverse((node) => {
    const shown = (node.isMesh || node.isSprite) && node.material.visible && node.material.opacity > 0;
    if (shown && node.visible && isShown(node, null)) found.push(node);
  });
  return found;
}

// Quadros de 12 s em que há um desenho a mais que o normal.
function glintFrames(player, seconds = 12) {
  const frames = Array.from({ length: Math.round(seconds / STEP) }, () => {
    player.updateVisuals(STEP);
    return drawables(player).length;
  });
  const usual = Math.min(...frames);
  return frames.map((count) => count > usual);
}

const burstsOf = (frames) => frames.flatMap((on, i) => (on && !frames[i - 1] ? [i * STEP] : []));
const withDocument = (t) => installGlobals(t, { document: createFakeDocument('') });

test('T-20 comp. 6: o brilho pisca 0,4 s a cada 6 s', (t) => {
  withDocument(t);
  assertStyle('shiny_bald');
  const player = build(styled('shiny_bald'));

  const frames = glintFrames(player, 24);
  const bursts = burstsOf(frames);
  const lit = frames.filter(Boolean).length * STEP;

  assert.equal(bursts.length >= 3 && bursts.length <= 5, true, `${bursts.length} piscadas em 24 s`);
  assert.equal(bursts.slice(1).every((start, i) => Math.abs(start - bursts[i] - 6) <= 0.15), true, 'intervalo de 6 s');
  assert.equal(Math.abs(lit / bursts.length - 0.4) <= 0.1, true, `${(lit / bursts.length).toFixed(2)} s aceso`);
});

test('T-20 comp. 6: o brilho é branco, sem luz no cenário', (t) => {
  withDocument(t);
  assertStyle('shiny_bald');
  const player = build(styled('shiny_bald'));
  const before = new Set(drawables(player));
  let glint = null;
  for (let i = 0; i < 240 && !glint; i++) {
    player.updateVisuals(STEP);
    glint = drawables(player).find((node) => !before.has(node)) ?? null;
  }
  let lights = 0;
  player.meshGroup.traverse((node) => { if (node.isLight) lights++; });

  assert.equal(Boolean(glint), true, 'sem brilho em 12 s');
  assert.equal(glint.material.color.getHSL({}, THREE.SRGBColorSpace).l > 0.85, true, 'branco');
  assert.equal(lights, 0);
});

test('T-20 comp. 6: o brilho não aparece invisível, morto ou com peça na cabeça', (t) => {
  withDocument(t);
  assertStyle('shiny_bald');
  const bursts = (look, change = () => {}) => {
    const player = build(styled('shiny_bald', look));
    change(player);
    return burstsOf(glintFrames(player)).length;
  };

  assert.equal(bursts({}) > 0, true, 'controle: pisca');
  assert.equal(bursts({}, (p) => { p.chaosInvisible = true; }), 0, 'invisível pelo caos');
  assert.equal(bursts({}, (p) => { p.cloakInvisible = true; }), 0, 'invisível pela capa');
  assert.equal(bursts({}, (p) => p.setAlive(false)), 0, 'morto');
  assert.equal(bursts({}, (p) => { p.setAlive(false); p.startRagdoll(); }), 0, 'corpo caído');
  for (const headgear of Object.keys(COSMETICS.headgears).filter((id) => id !== 'none')) {
    assert.equal(bursts({ headgear }), 0, headgear);
  }
});

test('T-20 comp. 6: o brilho aceso some quando o corpo cai', (t) => {
  withDocument(t);
  assertStyle('shiny_bald');
  const player = build(styled('shiny_bald'));
  const before = new Set(drawables(player));
  let glint = null;
  for (let i = 0; i < 240 && !glint; i++) {
    player.updateVisuals(STEP);
    glint = drawables(player).find((node) => !before.has(node)) ?? null;
  }
  assert.equal(Boolean(glint), true, 'sem brilho em 12 s');

  player.setAlive(false);
  player.startRagdoll();

  assert.equal(drawables(player).includes(glint), false);
});

// ---- Comportamento 7: ícone, perfil e rede ----

test('T-20 comp. 7: cada estilo tem ícone próprio', (t) => {
  const menu = mountMenu(t);
  hairTab(menu).click();

  const icons = IDS.map((id) => menu.$(`[data-cust-value="${id}"] img`).src);

  assert.equal(new Set(icons).size, IDS.length);
});

test('T-20 comp. 7: o estilo fica salvo, muda a prévia e o menu reabre com ele', (t) => {
  const storage = createStorage();
  const menu = mountMenu(t, { storage });
  const previews = [];
  menu.ui.bindCallbacks({ onAppearanceChange: (appearance) => previews.push(appearance.hairstyle) });
  hairTab(menu).click();

  card(menu, 'friar').click();
  const saved = JSON.parse(storage.getItem(PROFILE_KEY)).appearance.hairstyle;
  const reopened = mountMenu(t, { storage }).ui.selectedAppearance.hairstyle;

  assert.equal(`${previews.join()},${saved},${reopened}`, 'friar,friar,friar');
});

test('T-20 comp. 7: cada estilo chega ao host e aos outros jogadores', async (t) => {
  const host = await match(t, { ids: ['a'] });
  IDS.forEach((hairstyle, i) => {
    host.game.net.connections.set(`m${i}`, {});
    host.game._onEventMessage(`m${i}`, { type: MSG.HELLO, name: `m${i}`, appearance: { ...DEFAULT_APPEARANCE, hairstyle } });
  });
  const guest = await connect(t, host, 'c');

  const read = (peer) => IDS.map((_, i) => playerOf(peer, `m${i}`).appearance.hairstyle).join();

  assert.equal(read(host), IDS.join());
  assert.equal(read(guest), IDS.join());
});

test('T-20 comp. 4 e 7: o ícone do cabelo muda com o tom de pele, com a mesma cor de cabelo', (t) => {
  const menu = mountMenu(t);
  const iconsWith = (skinTone) => {
    openTab(menu, 'skinTone');
    card(menu, skinTone).click();
    hairTab(menu).click();
    return ['friar', 'shiny_bald'].map((id) => card(menu, id).querySelector('img').src);
  };

  const medium = iconsWith('medio');
  const dark = iconsWith('ebano');

  medium.forEach((icon, i) => assert.equal(icon !== dark[i], true, ['friar', 'shiny_bald'][i]));
});

// ---- Comportamento 8: avatar ----

test('T-20 comp. 8: o avatar da lista mostra careca ou cabelo conforme o estilo', (t) => {
  const menu = mountMenu(t);
  const hairShown = (hairstyle) => {
    assertStyle(hairstyle);
    const appearance = { ...DEFAULT_APPEARANCE, hairstyle, colors: { hair: 'purple_light' } };
    menu.ui.updateOnlinePlayers([{ id: 'a', name: 'a', alive: true, appearance }], 'x');
    const head = menu.$('#hud-online-heads').querySelector('.online-head');
    return head.querySelectorAll('span').some((part) => (
      !part.hidden && part.style.display !== 'none' && part.style.backgroundColor === '#b07ce8'));
  };

  assert.equal(hairShown('default'), true, 'cabelo comum');
  assert.equal(hairShown('top_only'), true, 'só o tampo');
  assert.equal(hairShown('shiny_bald'), false, 'careca');
});

// ---- Comportamento 9: balanço do fio ----

// Vértices do fio no espaço da cabeça, para o balanço da própria cabeça não contar.
function strandShape(player, meshes) {
  player.meshGroup.updateMatrixWorld(true);
  const toHead = player.headGroup.matrixWorld.clone().invert();
  return meshes.flatMap((mesh) => verticesOf(mesh, toHead));
}

const farthest = (a, b) => Math.max(...a.map((point, i) => point.distanceTo(b[i])));

// Maior deslocamento do fio, em relação ao desenho parado, durante 1 s de `move`.
function sway(id, move) {
  const player = build(styled(id));
  const bald = solids(build(styled('shiny_bald')));
  const strand = extra(solids(player), bald);
  assert.equal(strand.length > 0, true, `${id}: sem fio`);
  for (let i = 0; i < 20; i++) player.updateVisuals(STEP);
  const still = strandShape(player, strand);
  let most = 0;
  for (let i = 0; i < 20; i++) {
    move(player, i);
    player.updateVisuals(STEP);
    most = Math.max(most, farthest(strandShape(player, strand), still));
  }
  return most;
}

test('T-20 comp. 9: o fio balança de leve ao andar e ao pular e fica parado com a pessoa parada', () => {
  const walk = (player) => { player.x += 0.25; };
  const jump = (player, i) => { player.grounded = false; player.vy = i < 10 ? 5 : -5; player.y += i < 10 ? 0.12 : -0.12; };

  for (const id of STRANDS) {
    assertStyle(id);
    const walking = sway(id, walk);
    const jumping = sway(id, jump);

    assert.equal(sway(id, () => {}) < 0.0005, true, `${id}: parado`);
    assert.equal(walking > 0.002 && walking < 0.05, true, `${id}: andando ${walking.toFixed(4)}`);
    assert.equal(jumping > 0.002 && jumping < 0.05, true, `${id}: pulando ${jumping.toFixed(4)}`);
  }
});

test('T-20 comp. 11: o cabelo comprido balança de leve ao andar e fica parado com a pessoa parada', () => {
  const walk = (player) => { player.x += 0.25; };

  for (const id of ['long_straight', 'long_wavy', 'dreads', 'box_braids', 'ponytail']) {
    assertStyle(id);
    const walking = sway(id, walk);

    assert.equal(sway(id, () => {}) < 0.0005, true, `${id}: parado`);
    assert.equal(walking > 0.002 && walking < 0.09, true, `${id}: andando ${walking.toFixed(4)}`);
  }
});

test('T-20 comp. 9 e 11: o jogador remoto parado depois do teletransporte não balança o cabelo', async (t) => {
  for (const hairstyle of ['strand_wavy', 'long_straight']) {
    assertStyle(hairstyle);
    const host = await match(t, { ids: ['a'] });
    host.game.net.connections.set('m', {});
    host.game._onEventMessage('m', { type: MSG.HELLO, name: 'm', appearance: { ...DEFAULT_APPEARANCE, hairstyle } });
    const remote = playerOf(host, 'm');
    const shape = () => {
      remote.meshGroup.updateMatrixWorld(true);
      const toHead = remote.headGroup.matrixWorld.clone().invert();
      const points = [];
      remote.headGroup.traverse((node) => { if (node.isMesh) points.push(...verticesOf(node, toHead)); });
      return points;
    };
    remote.setAlive(true);
    for (let i = 0; i < 20; i++) remote.updateVisuals(STEP);
    const still = shape();
    const startX = remote.x;

    host.game._applyBlinkWarp('w1', {
      playerId: 'm', from: { x: remote.x, y: remote.y, z: remote.z }, landing: { x: remote.x + 8, y: remote.y + 2, z: remote.z },
    }, 0xffffff);
    let most = 0;
    for (let i = 0; i < 20; i++) {
      remote.updateVisuals(STEP);
      most = Math.max(most, farthest(shape(), still));
    }

    assert.equal(Math.round(remote.x - startX), 8, `${hairstyle}: teletransportou`);
    assert.equal(most < 0.0005, true, `${hairstyle}: ${most.toFixed(4)}`);
  }
});

test('T-20 comp. 9: os dois fios usam a mesma careca', () => {
  const scalp = (id) => {
    assertStyle(id);
    const hair = hairOf(id).map(keyOf);
    return solids(build(styled(id))).map(keyOf).filter((key) => !hair.includes(key)).sort().join('\n');
  };
  const expected = scalp(STRANDS[0]);

  for (const id of STRANDS) assert.equal(scalp(id) === expected, true, id);
});

// ---- Ícone: contraste com o fundo nos dois temas ----

const readCss = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

// Cor do quadro atrás do ícone, como o CSS do tema a define.
function iconBackground(theme) {
  const windows = readCss('urna_windows.css');
  const vars = theme === 'dark' ? readCss('menu_dark.css') : readCss('menu.css');
  const rules = [...`${windows}\n${readCss('menu_dark.css')}`.matchAll(/([^{}]*\.cust-icon[^{}]*)\{([^}]*)\}/g)]
    .filter(([, selector, body]) => /background/.test(body) && (theme === 'dark' || !selector.includes('dark')));
  const value = rules.at(-1)[2].match(/background(?:-color)?:\s*([^;]+);/)[1].trim();
  const name = value.match(/var\((--[\w-]+)\)/)?.[1];
  return name ? vars.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))[1] : value;
}

// Pinta o desenho anotado num quadro de 56 pontos: cada ponto fica com a última cor.
function paintIcon(drawing) {
  const grid = Array.from({ length: 56 }, () => Array(56).fill(null));
  const style = { fillStyle: null, strokeStyle: null, lineWidth: 1 };
  let paths = [];
  const paint = (color, inside) => {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    for (let y = 0; y < 56; y++) for (let x = 0; x < 56; x++) if (inside(x + 0.5, y + 0.5)) grid[y][x] = color.toLowerCase();
  };
  const inPolygon = (points, px, py) => points.reduce((odd, [x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length];
    return (y1 > py) !== (y2 > py) && px < ((x2 - x1) * (py - y1)) / (y2 - y1) + x1 ? !odd : odd;
  }, false);
  const nearSegment = (px, py, [x1, y1], [x2, y2], reach) => {
    const length = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const t = length ? Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / length)) : 0;
    return Math.hypot(px - x1 - t * (x2 - x1), py - y1 - t * (y2 - y1)) <= reach;
  };
  const inRect = (x, y, w, h) => (px, py) => px >= x && px < x + w && py >= y && py < y + h;
  for (const step of drawing.split(';')) {
    const [, key, value] = step.match(/^(\w+)=(.*)$/) ?? [];
    if (key) { style[key] = key === 'lineWidth' ? Number(value) : value; continue; }
    const [, name, list = ''] = step.match(/^(\w+)\((.*)\)$/) ?? [];
    const args = list.split(',').map(Number);
    if (name === 'fillRect') paint(style.fillStyle, inRect(...args));
    if (name === 'strokeRect') {
      const [x, y, w, h] = args;
      const corners = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      paint(style.strokeStyle, (px, py) => corners.some((c, i) => nearSegment(px, py, c, corners[(i + 1) % 4], style.lineWidth / 2)));
    }
    if (name === 'beginPath') paths = [];
    if (name === 'moveTo') paths.push([[args[0], args[1]]]);
    if (name === 'lineTo') paths.at(-1)?.push([args[0], args[1]]);
    if (name === 'closePath') paths.at(-1)?.push(paths.at(-1)[0]);
    if (name === 'arc') {
      const [x, y, r, from, to] = args;
      paths.push(Array.from({ length: 33 }, (_, i) => {
        const angle = from + ((to - from) * i) / 32;
        return [x + r * Math.cos(angle), y + r * Math.sin(angle)];
      }));
    }
    if (name === 'fill') paint(style.fillStyle, (px, py) => paths.some((points) => inPolygon(points, px, py)));
    if (name === 'stroke') {
      paint(style.strokeStyle, (px, py) => paths.some((points) => points.slice(1)
        .some((point, i) => nearSegment(px, py, points[i], point, style.lineWidth / 2))));
    }
  }
  return grid;
}

const luminance = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

test('T-20 comp. 7: no ícone, o cabelo contrasta com o que está em volta, no modo claro e no escuro', (t) => {
  const menu = mountMenu(t);
  hairTab(menu).click();
  const hairColor = '#2b2118';
  // Pele, olhos, grisalho e elástico não são fundo.
  const notBackground = [hairColor, '#d9a982', '#111827', '#9ca3af', '#14b8a6'];
  const weak = [];
  for (const theme of ['light', 'dark']) {
    const behind = iconBackground(theme);
    for (const id of IDS.filter((style) => style !== 'shiny_bald')) {
      const grid = paintIcon(menu.$(`[data-cust-value="${id}"] img`).src);
      const around = grid.flatMap((row, y) => row.flatMap((color, x) => (color !== hairColor ? [] : [
        [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1],
      ].filter(([nx, ny]) => grid[ny]?.[nx] !== undefined && !notBackground.includes(grid[ny][nx]))
        .map(([nx, ny]) => grid[ny][nx] ?? behind))));
      const good = around.filter((color) => contrast(hairColor, color) >= 1.5).length;
      if (!around.length || good / around.length < 0.8) weak.push(`${theme} ${id}`);
    }
  }
  assert.equal(weak.join(', '), '');
});

// ---- Prévia da janela de personagem ----

// Jogo sem partida com a janela aberta. Cada quadro desenhado na prévia é anotado.
async function openPreview(t, hairstyle) {
  const host = await match(t, { ids: ['a'] });
  const { game } = host;
  delete game._setCustomizePreview; // o jogo falso troca este método por um vazio
  const frames = [];
  Object.assign(game, {
    inMatch: false, _previewStageGroup: new THREE.Group(), _previewScene: new THREE.Scene(),
    _previewCamera: new THREE.PerspectiveCamera(), _ensurePreviewRenderer: () => true, _resizePreviewRenderer: () => {},
  });
  game._previewRenderer = { render: () => {
    const mannequin = game._previewPlayer;
    mannequin.meshGroup.updateMatrixWorld(true);
    const toHead = mannequin.headGroup.matrixWorld.clone().invert();
    const head = [];
    mannequin.headGroup.traverse((node) => { if (node.isMesh) head.push(...verticesOf(node, toHead)); });
    frames.push({ drawn: drawables(mannequin).length, head });
  } };
  game._setCustomizePreview(true, styled(hairstyle, DEFAULT_APPEARANCE));
  return { host, game, frames };
}

test('T-20 comp. 6: na prévia o brilho da careca pisca', async (t) => {
  assertStyle('shiny_bald');
  const { host, frames } = await openPreview(t, 'shiny_bald');

  run(host, 13000);
  const usual = Math.min(...frames.map((frame) => frame.drawn));
  const lit = frames.map((frame) => frame.drawn > usual);
  const bursts = lit.filter((on, i) => on && !lit[i - 1]).length;

  assert.equal(bursts >= 2 && bursts <= 4, true, `${bursts} piscadas em 13 s`);
});

test('T-20 comp. 9: na prévia o fio balança quando o boneco gira e fica parado quando ele para', async (t) => {
  for (const id of STRANDS) {
    assertStyle(id);
    const { host, game, frames } = await openPreview(t, id);
    const swayOver = (ms) => {
      frames.length = 0;
      run(host, ms);
      return Math.max(...frames.map((frame) => farthest(frame.head, frames[0].head)));
    };
    run(host, 500);
    const still = swayOver(1000);

    game._previewAutoSpin = true;
    const spinning = swayOver(1000);

    assert.equal(still < 0.0005, true, `${id}: parado ${still.toFixed(4)}`);
    assert.equal(spinning > 0.002 && spinning < 0.08, true, `${id}: girando ${spinning.toFixed(4)}`);
  }
});

// ---- Nunca ----

test('T-20 nunca: um estilo strand mostra um fio só', () => {
  for (const id of STRANDS) {
    for (const outfit of ['comum_urbano', 'policia']) {
      assert.equal(pieces(hairOf(id, { outfit })).length, 1, `${id} ${outfit}`);
    }
  }
});

// A cabeça, para medir o quanto um ponto se afasta dela.
const headBox = new THREE.Box3().setFromCenterAndSize(HEAD_CENTER, v(0.3, 0.32, 0.3));

test('T-20 nunca: o cabelo do tiozinho fica colado na cabeça, sem mecha em pé ou arco solto', () => {
  const points = hairOf('comb_over').flatMap((mesh) => verticesOf(mesh));

  assert.equal(points.length > 0, true);
  assert.equal(Math.max(...points.map((p) => p.y)) <= HEAD_TOP + 0.03, true, 'nada em pé');
  assert.equal(Math.max(...points.map((p) => headBox.distanceToPoint(p))) <= 0.05, true, 'nada solto');
});

test('T-20 nunca: as têmporas do tiozinho ficam grisalhas com qualquer cor de cabelo', () => {
  const grayTemples = (colors) => hairOf('comb_over', { colors }).filter((mesh) => {
    const { s, l } = mesh.material.color.getHSL({}, THREE.SRGBColorSpace);
    return s < 0.2 && l > 0.45 && l < 0.85;
  });
  const sidesOf = (meshes) => [-1, 1].map((side) => meshes.some((mesh) => boundsOf([mesh]).getCenter(new THREE.Vector3()).x * side > 0.13)).join();

  for (const colors of [{}, { hair: 'purple_light' }, { hair: 'black_dark' }, { hair: 'red_light' }]) {
    assert.equal(sidesOf(grayTemples(colors)), 'true,true', JSON.stringify(colors));
  }
});

function hitSignature(look) {
  const player = build(look);
  player.meshGroup.updateMatrixWorld(true);
  return [player.hitMesh, player.headHitMesh, ...player.armHitMeshes].map((mesh) => [
    mesh.geometry.type, JSON.stringify(mesh.geometry.parameters), mesh.matrixWorld.elements.join(','),
    mesh.userData.hitZone, mesh.userData.isHead, mesh.material.visible,
  ].join('|')).join('\n');
}

test('T-20 nunca: nenhum estilo muda as malhas de acerto', () => {
  const expected = hitSignature({});
  for (const id of IDS) {
    assertStyle(id);
    assert.equal(hitSignature(styled(id)) === expected, true, id);
  }
});
