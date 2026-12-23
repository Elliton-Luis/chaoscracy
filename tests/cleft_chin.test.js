// Task 23: queixo fendido. Player real sem navegador; a UI usa o DOM falso.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { COSMETICS, DEFAULT_APPEARANCE } from '../src/config.js';
import { MSG } from '../src/network/protocol.js';
import { Player } from '../src/player.js';
import { createCosmeticIconDataURL } from '../src/textures.js';
import { PROFILE_KEY, createFakeDocument, createStorage, installGlobals, mountMenu } from './fake_menu_dom.js';
import { connect, match, player as playerOf, sentOf } from './fake_party_game.js';

// Canvas do DOM falso que anota o desenho: ícones iguais geram o mesmo texto.
const canvasPrototype = Object.getPrototypeOf(createFakeDocument('<canvas></canvas>').querySelector('canvas'));
canvasPrototype.getContext = function getContext() {
  this.drawing = [];
  return new Proxy({}, {
    get: (_, name) => (...args) => {
      this.drawing.push(`${String(name)}(${args.join(',')})`);
      if (name === 'getImageData') return { data: new Uint8ClampedArray(args[2] * args[3] * 4) };
      return name === 'measureText' ? { width: 0 } : { addColorStop() {} };
    },
    set: (_, name, value) => { this.drawing.push(`${String(name)}=${value}`); return true; },
  });
};
canvasPrototype.toDataURL = function toDataURL() { return (this.drawing ?? []).join(';'); };

const CHIN = 'cleft_chin';
const HOOD_HALF = [0.168, 0.172, 0.168];
const HEAD_CENTER = [0, 1.57, 0];
const JASON_PLATE_FRONT = -0.188;

const build = (appearance = {}) => new Player({ id: 'p1', name: 'p1', appearance: { ...DEFAULT_APPEARANCE, ...appearance } });
const withColors = (look, colors) => ({ ...look, colors: { ...DEFAULT_APPEARANCE.colors, ...colors } });
const rgbOf = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const isClose = (actual, expected) => actual.every((value, i) => Math.abs(value - expected[i]) <= 1.5);

// ---- Leitura das malhas ----

function meshesOf(appearance) {
  const player = build(appearance);
  player.meshGroup.updateMatrixWorld(true);
  const found = [];
  player.meshGroup.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.visible) return;
    let onHead = false;
    for (let node = mesh; node; node = node.parent) onHead ||= node === player.headGroup;
    const box = new THREE.Box3().setFromObject(mesh);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const color = mesh.material.color.getHex();
    const matrix = mesh.matrixWorld.elements.map((n) => n.toFixed(4)).join(',');
    found.push({
      key: `${mesh.geometry.type}${JSON.stringify(mesh.geometry.parameters ?? {})}|${matrix}|${color}`,
      box, onHead, color: rgbOf(color), x: center.x, y: center.y, width: size.x, height: size.y, front: box.min.z,
    });
  });
  return found;
}

// Malhas que o queixo acrescenta ao mesmo visual sem peça de rosto.
function chinOf(look = {}) {
  const left = meshesOf({ ...look, face: 'none' }).map((m) => m.key);
  return meshesOf({ ...look, face: CHIN }).filter(({ key }) => {
    const index = left.indexOf(key);
    if (index >= 0) left.splice(index, 1);
    return index < 0;
  });
}

function assertSkin(look, skin, groove, label) {
  const meshes = chinOf(look);
  const chin = meshes.filter((m) => isClose(m.color, skin));
  const furrow = meshes.filter((m) => isClose(m.color, groove));

  assert.equal(chin.length > 0, true, `${label}: queixo fora da cor da pele`);
  assert.equal(furrow.length > 0, true, `${label}: sulco fora dos 70%`);
  assert.equal(chin.length + furrow.length, meshes.length, `${label}: malha com outra cor`);
}

const MEDIUM = [[217, 169, 130], [152, 118, 91]];

// ---- Comportamento 1: catálogo ----

test('T-23 comp. 1: o queixo fendido está no catálogo com id, nome e descrição', () => {
  const read = ['id', 'name', 'desc'].map((key) => COSMETICS.faces[CHIN]?.[key]).join(' | ');

  assert.equal(read, 'cleft_chin | Queixo Fendido | Covinha no meio do queixo');
});

// ---- Comportamento 2: desenho ----

test('T-23 comp. 2: o queixo é um pouco saliente, no meio da base do rosto', () => {
  const chin = chinOf().filter((m) => isClose(m.color, MEDIUM[0]));

  assert.equal(chin.length > 0, true, 'sem queixo');
  assert.equal(Math.min(...chin.map((m) => m.front)) < -0.151, true, 'saliente');
  assert.equal(Math.min(...chin.map((m) => m.front)) > -0.2, true, 'só um pouco');
  assert.equal(chin.every((m) => m.y > 1.39 && m.y < 1.49 && Math.abs(m.x) < 0.1), true, 'na base, sem chegar às laterais');
});

test('T-23 comp. 2: o sulco é vertical, curto, no meio e à frente do queixo', () => {
  const meshes = chinOf();
  const furrow = meshes.filter((m) => isClose(m.color, MEDIUM[1]));
  const chinFront = Math.min(...meshes.filter((m) => isClose(m.color, MEDIUM[0])).map((m) => m.front));

  assert.equal(furrow.length, 1, 'um sulco');
  const [groove] = furrow;
  assert.equal(Math.abs(groove.x) < 0.005, true, 'no meio');
  assert.equal(groove.height > groove.width, true, 'vertical');
  assert.equal(groove.height <= 0.08 && groove.y > 1.39 && groove.y < 1.49, true, 'curto, no queixo');
  assert.equal(groove.front < chinFront, true, 'aparece na frente do queixo');
});

// ---- Comportamento 3: pele em uso ----

test('T-23 comp. 3: o queixo usa o tom de pele e o sulco 70% do brilho', () => {
  assertSkin({ skinTone: 'medio' }, ...MEDIUM, 'médio');
  assertSkin({ skinTone: 'ebano' }, [45, 26, 14], [32, 18, 10], 'ébano');
});

test('T-23 comp. 3: o queixo usa a cor de pele da paleta', () => {
  assertSkin(withColors({ skinTone: 'ebano' }, { skin: 'gray_light' }), [180, 184, 190], [126, 129, 133], 'cinza claro');
});

test('T-23 comp. 3: com a roupa de frango, o queixo é amarelo', () => {
  assertSkin(withColors({ outfit: 'frango', skinTone: 'ebano' }, { skin: 'blue_light' }), [250, 204, 21], [175, 143, 15], 'frango');
});

// ---- Comportamento 4: sem cor própria ----

test('T-23 comp. 4: a cor de rosto salva não pinta o queixo', () => {
  assertSkin(withColors({ skinTone: 'medio' }, { face: 'purple_light' }), ...MEDIUM, 'cor de rosto');
});

const openTab = (menu, tab) => menu.$(`[data-cust-tab="${tab}"]`).click();
const pick = (menu, id) => menu.$(`[data-cust-value="${id}"]`).click();
const colorButtons = (menu) => menu.$('#customize-overlay').querySelectorAll('button')
  .filter((button) => ['Cor original', 'Roxo claro'].includes(button.getAttribute('aria-label')));

test('T-23 comp. 4: a fileira de cores da aba "Rosto" fica desativada com o queixo', (t) => {
  const menu = mountMenu(t);
  openTab(menu, 'face');
  const disabled = () => colorButtons(menu).map((button) => button.disabled).join();

  pick(menu, 'sunglasses');
  const withGlasses = disabled();
  pick(menu, CHIN);
  const withChin = disabled();

  assert.equal(withGlasses, 'false,false');
  assert.equal(withChin, 'true,true');
});

// ---- Comportamento 5: máscaras, gola e coletes ----

test('T-23 comp. 5: máscara de gás e cabeça de frango não desenham o queixo', () => {
  assert.equal(chinOf().length > 0, true, 'sem queixo');
  for (const headgear of ['gas_mask', 'chicken_head']) assert.equal(chinOf({ headgear }).length, 0, headgear);
});

test('T-23 comp. 5: nada atravessa a balaclava, a máscara caveira nem a máscara do Jason', () => {
  assert.equal(chinOf().length > 0, true, 'sem queixo');
  const insideHood = ({ box }) => ['x', 'y', 'z'].every((axis, i) => (
    box.min[axis] >= HEAD_CENTER[i] - HOOD_HALF[i] - 1e-4 && box.max[axis] <= HEAD_CENTER[i] + HOOD_HALF[i] + 1e-4));

  for (const headgear of ['ski_mask', 'skull_mask']) {
    assert.equal(chinOf({ headgear }).filter((m) => !insideHood(m)).length, 0, headgear);
  }
  assert.equal(chinOf({ headgear: 'jason_mask' }).filter((m) => m.front < JASON_PLATE_FRONT).length, 0, 'jason_mask');
});

// Atravessar: a malha do queixo entra numa peça do corpo e sobra para fora dela.
function crossesBody(look) {
  const body = meshesOf({ ...look, face: 'none' }).filter((m) => !m.onHead);
  return chinOf(look).filter((part) => body.some(({ box }) => {
    const overlap = box.clone().intersect(part.box);
    if (overlap.isEmpty() || Math.min(...overlap.getSize(new THREE.Vector3()).toArray()) < 0.001) return false;
    return !box.clone().expandByScalar(0.001).containsBox(part.box);
  })).length;
}

test('T-23 comp. 5: o queixo não atravessa a gola nem os coletes, em toda roupa', () => {
  assert.equal(chinOf().length > 0, true, 'sem queixo');

  const crossing = Object.keys(COSMETICS.outfits).flatMap((outfit) => Object.keys(COSMETICS.vests)
    .filter((vest) => crossesBody({ outfit, vest }) > 0).map((vest) => `${outfit} + ${vest}`));

  assert.deepEqual(crossing, []);
});

// ---- Comportamento 6: ícone, perfil e rede ----

test('T-23 comp. 6: o queixo tem ícone próprio entre as peças de rosto', (t) => {
  installGlobals(t, { document: createFakeDocument('') });
  const draw = (id) => createCosmeticIconDataURL('face', id, '#64748b', '#030405');
  const icon = draw(CHIN);

  const copies = [...Object.keys(COSMETICS.faces).filter((id) => id !== CHIN), 'unknown_piece'].filter((id) => draw(id) === icon);

  assert.deepEqual(copies, []);
});

test('T-23 comp. 6: o ícone usa a pele em uso e acompanha a troca', (t) => {
  const menu = mountMenu(t);
  const iconWith = (tone) => {
    openTab(menu, 'skinTone');
    pick(menu, tone);
    openTab(menu, 'face');
    return menu.$(`[data-cust-value="${CHIN}"] img`).src.toLowerCase();
  };

  const dark = iconWith('ebano');
  const light = iconWith('claro');

  assert.equal(dark.includes('#2d1a0e'), true, 'pele ébano');
  assert.equal(light.includes('#e6bc98'), true, 'pele clara');
  assert.equal(light.includes('#2d1a0e'), false, 'pele anterior');
});

test('T-23 comp. 6: com a roupa de frango, o ícone usa o amarelo', (t) => {
  const menu = mountMenu(t, { profile: { appearance: { ...DEFAULT_APPEARANCE, outfit: 'frango', skinTone: 'ebano' } } });

  openTab(menu, 'face');
  const icon = menu.$(`[data-cust-value="${CHIN}"] img`).src.toLowerCase();

  assert.equal(icon.includes('#facc15'), true);
  assert.equal(icon.includes('#2d1a0e'), false);
});

test('T-23 comp. 6: a escolha fica salva e o menu reabre com ela', (t) => {
  const storage = createStorage();
  const menu = mountMenu(t, { storage });
  openTab(menu, 'face');

  pick(menu, CHIN);
  const saved = JSON.parse(storage.getItem(PROFILE_KEY)).appearance.face;
  const reopened = mountMenu(t, { storage }).ui.selectedAppearance.face;

  assert.equal(saved, CHIN);
  assert.equal(reopened, CHIN);
});

test('T-23 comp. 6: a escolha chega ao host e aos outros jogadores', async (t) => {
  const host = await match(t, { ids: ['a'] });
  host.game.net.connections.set('b', {});

  host.game._onEventMessage('b', { type: MSG.HELLO, name: 'b', appearance: { ...DEFAULT_APPEARANCE, face: CHIN } });
  const guest = await connect(t, host, 'c');

  assert.equal(playerOf(host, 'b').appearance.face, CHIN);
  assert.equal(sentOf(host, MSG.PLAYER_JOINED)[0].player.appearance.face, CHIN);
  assert.equal(playerOf(guest, 'b').appearance.face, CHIN);
});

// ---- Nunca (as outras peças de rosto estão nos retratos de `new_cosmetics.test.js`) ----

function hitSignature(appearance) {
  const player = build(appearance);
  player.meshGroup.updateMatrixWorld(true);
  return [player.hitMesh, player.headHitMesh, ...player.armHitMeshes].map((mesh) => [
    mesh.geometry.type, JSON.stringify(mesh.geometry.parameters), mesh.matrixWorld.elements.join(','),
    mesh.userData.hitZone, mesh.userData.isHead, mesh.parent === player.meshGroup, mesh.material.visible,
  ].join('|')).join('\n');
}

test('T-23 nunca: o queixo não muda as malhas de acerto', () => {
  assert.equal(COSMETICS.faces[CHIN]?.id, CHIN, 'fora do catálogo');
  assert.equal(hitSignature({ face: CHIN }) === hitSignature({}), true);
});
