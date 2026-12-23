// Task 16: aba de calças e shorts. Player real sem navegador; a UI usa o DOM falso.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import { COSMETICS, DEFAULT_APPEARANCE } from '../src/config.js';
import { Game } from '../src/game.js';
import { MSG } from '../src/network/protocol.js';
import { Player } from '../src/player.js';
import { createCosmeticIconDataURL } from '../src/textures.js';
import { PROFILE_KEY, createStorage, installGlobals, mountMenu } from './fake_menu_dom.js';
import { connect, match, player as playerOf, sentOf } from './fake_party_game.js';

const CATALOG = [
  ['none', 'Da Roupa'],
  ['jeans_azul', 'Calça Azul'],
  ['jeans_rasgado', 'Jeans Rasgado'],
  ['cargo_grafite', 'Cargo Grafite'],
  ['xadrez', 'Calça Xadrez'],
  ['short_esportivo', 'Short Esportivo'],
  ['bermuda_jeans', 'Bermuda Jeans'],
  ['bermuda_florida', 'Bermuda Florida'],
];
// [id, cor da peça, cor do calçado]
const LONG = [
  ['jeans_azul', 0x4a78b0, 0x18181b],
  ['jeans_rasgado', 0x26364f, 0x5b3a21],
  ['cargo_grafite', 0x3f4247, 0x18181b],
  ['xadrez', 0x7a2430, 0xe7e5e4],
];
const SHORT = [
  ['short_esportivo', 0x1f7a5c, 0xe7e5e4],
  ['bermuda_jeans', 0x54749c, 0x18181b],
  ['bermuda_florida', 0xd9772b, 0x292524],
];
const PIECES = [...LONG, ...SHORT];
const MEDIO = 0xd9a982;
const EBANO = 0x2d1a0e;
const MALFORMED = [['none'], ['jeans_azul'], 'toString', 42, null, { toString: 1, valueOf: 1 }];
const FLASH = 0xff2a2a;
const CHICKEN_YELLOW = 0xfacc15;
const FULL_LOOK = { outfit: 'terno', headgear: 'cap', vest: 'kevlar', face: 'sunglasses', skinTone: 'ebano', pants: 'jeans_azul' };

// ---- Leitura das malhas: só strings, números e booleanos saem daqui ----

const build = (appearance = {}) => new Player({ id: 'p1', name: 'p1', appearance: { ...DEFAULT_APPEARANCE, ...appearance } });

function sideOf(player, mesh) {
  for (let node = mesh; node; node = node.parent) {
    if (node === player.leftLegPivot) return -1;
    if (node === player.rightLegPivot) return 1;
  }
  return 0;
}

function describeMeshes(player) {
  player.meshGroup.updateMatrixWorld(true);
  const found = [];
  player.meshGroup.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.visible) return;
    const box = new THREE.Box3().setFromObject(mesh);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const color = mesh.material.color.getHex();
    const shape = `${mesh.geometry.type}${JSON.stringify(mesh.geometry.parameters ?? {})}`;
    const matrix = mesh.matrixWorld.elements.map((n) => n.toFixed(4)).join(',');
    found.push({
      key: `${shape}|${matrix}|${color}`, color, side: sideOf(player, mesh),
      lightness: mesh.material.color.getHSL({}, THREE.SRGBColorSpace).l,
      x: center.x, y: center.y, z: center.z, width: size.x, height: size.y,
      bottom: box.min.y, top: box.max.y, front: box.min.z, back: box.max.z, material: mesh.material,
    });
  });
  return found;
}

const legMeshes = (appearance, side) => describeMeshes(build(appearance)).filter((m) => m.side === side);
const countColor = (meshes, color) => meshes.filter((m) => m.color === color).length;

// Nomes das pernas (peça + lado) em que nenhuma malha atende ao critério.
function legsWithout(ids, matches) {
  return ids.flatMap((id) => [-1, 1]
    .filter((side) => !legMeshes({ pants: id }, side).some((m) => matches(m, side)))
    .map((side) => `${id} ${side < 0 ? 'esquerda' : 'direita'}`)).join(', ');
}

const digest = (text) => createHash('sha1').update(text).digest('hex').slice(0, 12);
const meshDigest = (appearance) => digest(describeMeshes(build(appearance)).map((m) => m.key).sort().join('\n'));

function hitSignature(appearance) {
  const player = build(appearance);
  player.meshGroup.updateMatrixWorld(true);
  return [player.hitMesh, player.headHitMesh, ...player.armHitMeshes].map((mesh) => [
    mesh.geometry.type, JSON.stringify(mesh.geometry.parameters), mesh.matrixWorld.elements.join(','),
    mesh.userData.hitZone, mesh.userData.isHead, mesh.parent === player.meshGroup,
  ].join('|')).join('\n');
}

// Canvas falso que anota o desenho: ícones iguais geram o mesmo texto.
function iconDrawing(t) {
  let log = [];
  const context = () => new Proxy({}, {
    get: (_, name) => (...args) => { log.push(`${String(name)}(${args.join(',')})`); },
    set: (_, name, value) => { log.push(`${String(name)}=${value}`); return true; },
  });
  installGlobals(t, {
    document: { createElement: () => ({ getContext: context, toDataURL: () => log.join(';') }) },
  });
  return (id) => { log = []; return createCosmeticIconDataURL('pants', id, '#64748b', '#010203'); };
}

const savedAppearance = (storage) => JSON.parse(storage.getItem(PROFILE_KEY)).appearance;

// ---- Comportamento 1: aba ----

test('T-16 comp. 1: a aba Calças vem depois de Roupas e vale no menu e no convite', (t) => {
  const menu = mountMenu(t);
  const tabs = menu.$('#cust-tabs').querySelectorAll('[data-cust-tab]');

  const labels = tabs.map((tab) => tab.textContent.trim());
  const pantsTab = menu.$('[data-cust-tab="pants"]');

  assert.equal(labels.slice(0, 2).join(' | '), 'Roupas | Calças');
  assert.equal(pantsTab.textContent.trim(), 'Calças');
  assert.equal(pantsTab.classList.contains('menu-only'), false);
  assert.equal(pantsTab.classList.contains('invite-only'), false);
});

// ---- Comportamento 2: catálogo ----

test('T-16 comp. 2: o catálogo tem as oito opções com id e nome', () => {
  const current = Object.entries(COSMETICS.pants ?? {}).map(([key, item]) => `${key}:${item.id}:${item.name}`);

  assert.equal(current.join(' | '), CATALOG.map(([id, name]) => `${id}:${id}:${name}`).join(' | '));
});

test('T-16 comp. 2: cada peça veste as duas pernas com a cor e o calçado do contrato, em qualquer roupa', () => {
  for (const outfit of Object.keys(COSMETICS.outfits)) {
    for (const [pants, color, shoe] of PIECES) {
      for (const side of [-1, 1]) {
        const meshes = legMeshes({ outfit, pants }, side);

        assert.ok(countColor(meshes, color) >= 1, `${outfit} ${pants}: perna na cor da peça`);
        assert.ok(countColor(meshes, shoe) >= 1, `${outfit} ${pants}: calçado`);
      }
    }
  }
});

test('T-16 comp. 2: a calça e o calçado da roupa somem com uma peça escolhida', () => {
  const legKeys = (pants) => describeMeshes(build({ outfit: 'terno', pants })).filter((m) => m.side !== 0).map((m) => m.key);
  const suit = legKeys('none');
  assert.equal(suit.length, 4, 'calça e sapato do terno nas duas pernas');

  for (const [pants] of PIECES) {
    const kept = legKeys(pants).filter((key) => suit.includes(key));

    assert.equal(kept.length, 0, pants);
  }
});

test('T-16 comp. 2: a calça azul tem costura lateral e bolsos', () => {
  const seam = legsWithout(['jeans_azul'], (m, side) => m.x * side > 0.18 && m.y > 0.2);
  const pocket = legsWithout(['jeans_azul'], (m) => m.y > 0.35 && m.width < 0.17 && m.height < 0.25 && (m.front < -0.1 || m.back > 0.1));

  assert.equal(seam, '', 'sem costura lateral');
  assert.equal(pocket, '', 'sem bolso');
});

test('T-16 comp. 2: o jeans rasgado tem rasgo na frente do joelho', () => {
  const missing = legsWithout(['jeans_rasgado'], (m) => (
    m.color !== 0x26364f && m.color !== 0x5b3a21 && m.front < -0.09 && m.y > 0.25 && m.y < 0.6 && m.height < 0.15));

  assert.equal(missing, '');
});

test('T-16 comp. 2: a cargo tem bolso do lado de fora de cada perna', () => {
  const missing = legsWithout(['cargo_grafite'], (m, side) => m.x * side > 0.18 && m.y > 0.2);

  assert.equal(missing, '');
});

test('T-16 comp. 2: a xadrez tem listras em pé e deitadas', () => {
  const isStripe = (m) => m.color !== 0x7a2430 && m.color !== 0xe7e5e4;
  const flat = legsWithout(['xadrez'], (m) => isStripe(m) && m.height < 0.06);
  const upright = legsWithout(['xadrez'], (m) => isStripe(m) && m.height > 0.2 && m.width < 0.06);

  assert.equal(flat, '', 'sem listra deitada');
  assert.equal(upright, '', 'sem listra em pé');
});

test('T-16 comp. 2: o short esportivo tem listra lateral', () => {
  const missing = legsWithout(['short_esportivo'], (m, side) => (
    m.color !== 0x1f7a5c && m.x * side > 0.18 && m.y > 0.35 && m.height > m.width));

  assert.equal(missing, '');
});

test('T-16 comp. 2: a bermuda jeans tem barra dobrada na altura do joelho', () => {
  const missing = legsWithout(['bermuda_jeans'], (m) => m.y > 0.25 && m.y < 0.55 && m.height < 0.1 && m.width > 0.17);

  assert.equal(missing, '');
});

test('T-16 comp. 2: a bermuda florida tem flores claras', () => {
  const missing = legsWithout(['bermuda_florida'], (m) => (
    m.lightness > 0.6 && m.color !== MEDIO && m.y > 0.3 && m.width < 0.12 && m.height < 0.12));

  assert.equal(missing, '');
});

// ---- Comportamento 3: pele ----

test('T-16 comp. 3: short e bermudas mostram a perna abaixo do joelho no tom de pele escolhido', () => {
  for (const [skinTone, skin] of [['medio', MEDIO], ['ebano', EBANO]]) {
    for (const [pants, color] of SHORT) {
      for (const side of [-1, 1]) {
        const meshes = legMeshes({ pants, skinTone }, side);
        const bare = meshes.filter((m) => m.color === skin && m.y > 0.1 && m.y < 0.45);
        const tooLong = meshes.filter((m) => m.color === color && m.bottom < 0.25);

        assert.ok(bare.length >= 1, `${pants} ${skinTone}: pele à mostra`);
        assert.equal(tooLong.length, 0, `${pants}: tecido desce até o pé`);
      }
    }
  }
});

test('T-16 comp. 3: com a roupa de frango a perna do short segue o amarelo da fantasia', () => {
  for (const [pants] of SHORT) {
    for (const side of [-1, 1]) {
      const meshes = legMeshes({ outfit: 'frango', pants, skinTone: 'ebano' }, side);
      const yellow = meshes.filter((m) => m.color === CHICKEN_YELLOW && m.y > 0.1 && m.y < 0.45);

      assert.ok(yellow.length >= 1, `${pants}: perna amarela`);
      assert.equal(countColor(meshes, EBANO), 0, `${pants}: tom de pele`);
    }
  }
});

test('T-16 comp. 3: as calças compridas não mostram pele na perna', () => {
  for (const [pants] of LONG) {
    const legs = describeMeshes(build({ pants, skinTone: 'ebano' })).filter((m) => m.side !== 0);

    assert.equal(countColor(legs, EBANO), 0, pants);
  }
});

// ---- Comportamento 4: padrão ----

test('T-16 comp. 4: o padrão é none', () => {
  assert.equal(DEFAULT_APPEARANCE.pants, 'none');
});

test('T-16 comp. 4: valor ausente ou desconhecido vale como none e mantém as outras escolhas', () => {
  const { pants: _, ...saved } = FULL_LOOK;
  const expected = JSON.stringify({ ...saved, pants: 'none' });

  for (const extra of [{}, { pants: 'saia' }, { pants: '' }, { pants: null }]) {
    const { appearance } = new Player({ id: 'p1', name: 'p1', appearance: { ...saved, ...extra } });
    // `colors` (task 18) e `hairstyle` (task 20) têm testes próprios.
    const { pants, colors: _colors, hairstyle: _hairstyle, ...others } = appearance;

    assert.equal(JSON.stringify({ ...others, pants }), expected, JSON.stringify(extra));
  }
});

test('T-16 comp. 4: um perfil salvo sem calça ou com valor desconhecido abre com none e mantém o resto', (t) => {
  const { pants: _, ...saved } = FULL_LOOK;
  for (const extra of [{}, { pants: 'saia' }]) {
    const menu = mountMenu(t, { profile: { appearance: { ...saved, ...extra } } });

    const { pants, ...others } = menu.ui.selectedAppearance;

    assert.equal(pants, 'none', JSON.stringify(extra));
    for (const [key, value] of Object.entries(saved)) assert.equal(others[key], value, key);
  }
});

// ---- Comportamento 5: salva e na rede ----

test('T-16 comp. 5: a escolha fica salva e o menu reabre com ela', (t) => {
  const storage = createStorage();
  const menu = mountMenu(t, { storage });
  menu.$('[data-cust-tab="pants"]').click();

  menu.$('[data-cust-value="jeans_azul"]').click();
  const reopened = mountMenu(t, { storage });

  assert.equal(savedAppearance(storage)?.pants, 'jeans_azul');
  assert.equal(reopened.ui.selectedAppearance.pants, 'jeans_azul');
});

test('T-16 comp. 5: a calça chega ao host e aos outros jogadores', async (t) => {
  const host = await match(t, { ids: ['a'] });
  host.game.net.connections.set('b', {});

  host.game._onEventMessage('b', { type: MSG.HELLO, name: 'b', appearance: { ...FULL_LOOK } });
  const guest = await connect(t, host, 'c');

  assert.equal(playerOf(host, 'b').appearance.pants, 'jeans_azul');
  assert.equal(sentOf(host, MSG.PLAYER_JOINED)[0].player.appearance.pants, 'jeans_azul');
  assert.equal(playerOf(guest, 'b').appearance.pants, 'jeans_azul');
});

test('T-16 comp. 5: valor desconhecido na mensagem de rede vale como none', async (t) => {
  const host = await match(t, { ids: ['a'] });
  host.game.net.connections.set('b', {});

  host.game._onEventMessage('b', { type: MSG.HELLO, name: 'b', appearance: { ...FULL_LOOK, pants: 'saia' } });
  const guest = await connect(t, host, 'c');

  assert.equal(playerOf(host, 'b').appearance.pants, 'none');
  assert.equal(playerOf(guest, 'b').appearance.pants, 'none');
  assert.equal(playerOf(guest, 'b').appearance.outfit, 'terno');
});

test('T-16 comp. 5: calça malformada na rede vale como none, sem erro', async (t) => {
  const host = await match(t, { ids: ['a'] });
  const ids = MALFORMED.map((_, i) => `m${i}`);

  ids.forEach((id, i) => {
    host.game.net.connections.set(id, {});
    host.game._onEventMessage(id, { type: MSG.HELLO, name: id, appearance: { ...FULL_LOOK, pants: MALFORMED[i] } });
  });
  const guest = await connect(t, host, 'c');

  ids.forEach((id, i) => {
    const label = JSON.stringify(MALFORMED[i]);
    assert.equal(playerOf(host, id).appearance.pants === 'none', true, `host ${label}`);
    assert.equal(playerOf(guest, id).appearance.pants === 'none', true, `convidado ${label}`);
  });
});

test('T-16 comp. 4: calça malformada no perfil salvo vale como none, sem erro', (t) => {
  for (const pants of MALFORMED) {
    const menu = mountMenu(t, { profile: { appearance: { ...FULL_LOOK, pants } } });

    const { selectedAppearance } = menu.ui;

    assert.equal(selectedAppearance.pants === 'none', true, JSON.stringify(pants));
    assert.equal(selectedAppearance.outfit, 'terno', JSON.stringify(pants));
  }
});

// ---- Comportamento 6: ícone, cartões e prévia ----

test('T-16 comp. 6: cada peça tem ícone próprio', (t) => {
  const draw = iconDrawing(t);
  for (const [id] of CATALOG) {
    const icon = draw(id);
    const others = [...CATALOG.map(([other]) => other).filter((other) => other !== id), 'unknown_piece'];

    const copies = others.filter((other) => draw(other) === icon);

    assert.equal(copies.join(', '), '', id);
  }
});

test('T-16 comp. 6: cada cartão da aba troca a prévia na hora', (t) => {
  const menu = mountMenu(t);
  const previews = [];
  menu.ui.bindCallbacks({ onAppearanceChange: (appearance) => previews.push(appearance.pants) });
  menu.$('[data-cust-tab="pants"]').click();

  for (const [id] of CATALOG) {
    menu.$(`[data-cust-value="${id}"]`).click();

    assert.equal(previews.at(-1), id, id);
  }
});

// ---- Comportamento 7: anda, agacha e pisca ----

test('T-16 comp. 7: a peça fica presa à perna que anda', () => {
  for (const [pants, color, shoe] of PIECES) {
    const loose = describeMeshes(build({ pants }))
      .filter((m) => m.side === 0 && (m.color === color || m.color === shoe) && m.y < 0.7);

    assert.equal(loose.length, 0, pants);
  }
});

test('T-16 comp. 7: a peça encolhe junto ao agachar, como com none', () => {
  const crouch = (pants) => {
    const player = build({ pants });
    const legTops = () => describeMeshes(player).filter((m) => m.side !== 0).map((m) => m.top);
    const standing = legTops();
    player.crouching = true;
    player.updateVisuals(0.5);
    return { standing, crouched: legTops(), scale: player.meshGroup.scale.y };
  };
  const withoutPiece = crouch('none').scale;

  for (const [pants] of PIECES) {
    const { standing, crouched, scale } = crouch(pants);
    const expected = standing.map((top) => (top * 0.78).toFixed(3)).join();

    assert.ok(standing.length >= 4, pants);
    assert.equal(scale.toFixed(3), withoutPiece.toFixed(3), pants);
    assert.equal(crouched.map((top) => top.toFixed(3)).join(), expected, pants);
  }
});

test('T-16 comp. 7: a peça pisca em vermelho ao receber dano e volta à cor', () => {
  for (const [pants, color] of PIECES) {
    const player = build({ pants });
    const materials = describeMeshes(player).filter((m) => m.side !== 0 && m.color === color).map((m) => m.material);
    const colors = () => [...new Set(materials.map((material) => material.color.getHex()))].join(',');

    player.triggerHitFlash();
    player.updateVisuals(0.05);
    const during = colors();
    player.updateVisuals(0.3);

    assert.equal(during, String(0xff2a2a), pants);
    assert.equal(colors(), String(color), pants);
  }
});

// Cor das malhas de perna antes, durante e depois do dano.
function flashColors(appearance) {
  const player = build(appearance);
  const meshes = describeMeshes(player).filter((m) => m.side !== 0);
  const current = () => meshes.map((m) => m.material.color.getHex());

  player.triggerHitFlash();
  player.updateVisuals(0.05);
  const during = current();
  player.updateVisuals(0.3);
  const after = current();
  return meshes.map((m, i) => ({ ...m, during: during[i], after: after[i] }));
}

test('T-16 comp. 7: a calça none pisca ao receber dano e volta à cor da roupa', () => {
  for (const [outfit, color] of [['comum_urbano', 0x3b4d63], ['terno', 0x18181b]]) {
    const legs = flashColors({ outfit, pants: 'none' }).filter((m) => m.top > 0.25);

    assert.equal(legs.map((m) => `${m.color}>${m.during}>${m.after}`).join(), [`${color}>${FLASH}>${color}`, `${color}>${FLASH}>${color}`].join(), outfit);
  }
});

test('T-16 comp. 7: os detalhes do tecido piscam junto e voltam à própria cor', () => {
  for (const [pants] of PIECES) {
    // Tecido é o que passa do cano da bota (y 0,25) e não é pele.
    const fabric = flashColors({ pants, skinTone: 'ebano' }).filter((m) => m.top > 0.25 && m.color !== EBANO);

    assert.ok(fabric.length >= 4, pants);
    assert.equal(fabric.filter((m) => m.during !== FLASH).length, 0, `${pants}: tecido sem piscar`);
    assert.equal(fabric.filter((m) => m.after !== m.color).length, 0, `${pants}: tecido sem voltar`);
  }
});

test('T-16 comp. 7: o calçado e a pele da perna não piscam', () => {
  for (const [pants, , shoe] of PIECES) {
    const meshes = flashColors({ pants, skinTone: 'ebano' });
    const still = meshes.filter((m) => m.top <= 0.25 || m.color === EBANO);

    assert.ok(still.some((m) => m.color === shoe), pants);
    assert.equal(still.filter((m) => m.during !== m.color).length, 0, pants);
  }
});

// ---- Comportamento 8: corpo ----

test('T-16 comp. 8: o corpo de quem morre usa a mesma calça', () => {
  const local = build({ pants: 'jeans_azul' });
  const game = { scene: new THREE.Scene(), _clearLocalDeathRagdoll() {} };

  Game.prototype._spawnLocalDeathRagdoll.call(game, local, { x: 0, z: 1 }, 1);
  const legs = describeMeshes(game._localDeathRagdoll).filter((m) => m.side !== 0);

  assert.ok(countColor(legs, 0x4a78b0) >= 2, 'calça nas duas pernas');
  assert.ok(countColor(legs, 0x18181b) >= 2, 'sapatos pretos');
});

// ---- Nunca ----

test('T-16 nunca: nenhuma peça muda as malhas de acerto', () => {
  const expected = hitSignature({ pants: 'none' });
  for (const [pants] of PIECES) assert.equal(hitSignature({ pants }) === expected, true, pants);
});

// Fotografia das malhas de cada roupa antes da task (a mesma de new_cosmetics.test.js).
const OUTFITS_BEFORE = {
  comum_urbano: '4e6d103661ec', comum_casual: 'a98f93a37813', policia: '9192b762b6fa', exercito: 'a841b14d2679',
  terno: '9d376b7d5e2a', frango: 'e790402eb0ae', casaco_inverno: '8f415783cd57', tatico_swat: '7dab15da7a76',
  jason: 'b36bdce9c5f5', breaking_bad: 'c81c571861b7', t800: '8211ec0baec1',
};

test('T-16 nunca: com Da Roupa o visual de cada roupa não muda', () => {
  for (const [outfit, before] of Object.entries(OUTFITS_BEFORE)) {
    assert.equal(meshDigest({ outfit, pants: 'none' }), before, outfit);
  }
});
