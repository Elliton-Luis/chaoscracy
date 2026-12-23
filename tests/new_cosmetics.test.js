// Task 14: polo branca e peças novas de personagem. Player real sem navegador; a UI usa o DOM falso.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import { COSMETICS, DEFAULT_APPEARANCE } from '../src/config.js';
import { MSG } from '../src/network/protocol.js';
import { Player } from '../src/player.js';
import { createCosmeticIconDataURL } from '../src/textures.js';
import { PROFILE_KEY, createStorage, installGlobals, mountMenu } from './fake_menu_dom.js';
import { connect, match, player as playerOf, sentOf } from './fake_party_game.js';

const NEW_PIECES = [
  ['outfit', 'outfits', 'polo_branca', 'Polo Branca'],
  ['headgear', 'headgears', 'headphones', 'Fone de Ouvido'],
  ['headgear', 'headgears', 'bandana', 'Bandana'],
  ['vest', 'vests', 'backpack', 'Mochila'],
  ['face', 'faces', 'round_glasses', 'Óculos Redondos'],
];
const FULL_LOOK = { outfit: 'polo_branca', headgear: 'headphones', vest: 'backpack', face: 'round_glasses', skinTone: 'medio' };
// Task 16: a aparência ganhou `pants`. A comparação ignora só a ordem dos campos.
// Task 18: a aparência ganhou `colors`, com tudo em `original`.
// Task 22: duas vagas de detalhe.
const COLOR_SLOTS = ['outfit', 'pants', 'shoes', 'headgear', 'face', 'vest', 'hair', 'skin', 'outfitTrim', 'pantsTrim'];
// Task 20: a aparência ganhou `hairstyle`.
const SAVED_LOOK = { ...FULL_LOOK, pants: 'none', hairstyle: 'default', colors: Object.fromEntries(COLOR_SLOTS.map((slot) => [slot, 'original'])) };
const serializeLook = (look) => JSON.stringify(Object.entries(look).sort());
const WHITE = 0xf1f5f9;
const BURGUNDY = 0x7f1d3a;

// ---- Leitura das malhas: só strings, números e booleanos saem daqui ----

const build = (appearance = {}) => new Player({ id: 'p1', name: 'p1', appearance: { ...DEFAULT_APPEARANCE, ...appearance } });

function describeMeshes(root) {
  root.updateMatrixWorld(true);
  const found = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material.visible) return;
    const box = new THREE.Box3().setFromObject(mesh);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const color = mesh.material.color.getHex();
    const hsl = mesh.material.color.getHSL({}, THREE.SRGBColorSpace);
    const shape = `${mesh.geometry.type}${JSON.stringify(mesh.geometry.parameters ?? {})}`;
    const matrix = mesh.matrixWorld.elements.map((n) => n.toFixed(4)).join(',');
    found.push({
      key: `${shape}|${matrix}|${color}`, color, hue: hsl.h * 360, saturation: hsl.s, lightness: hsl.l,
      x: center.x, y: center.y, z: center.z, width: size.x, height: size.y, depth: size.z,
      top: box.max.y, front: box.min.z, back: box.max.z, material: mesh.material,
    });
  });
  return found;
}

// Malhas que `appearance` tem a mais (ou a menos) que `base`.
function difference(appearance, base = {}) {
  const left = describeMeshes(build(base).meshGroup);
  const added = describeMeshes(build(appearance).meshGroup).filter((mesh) => {
    const index = left.findIndex((other) => other.key === mesh.key);
    if (index < 0) return true;
    left.splice(index, 1);
    return false;
  });
  return { added, removed: left };
}

const digest = (text) => createHash('sha1').update(text).digest('hex').slice(0, 12);
const meshDigest = (appearance) => digest(describeMeshes(build(appearance).meshGroup).map((m) => m.key).sort().join('\n'));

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
  return (category, id) => { log = []; return createCosmeticIconDataURL(category, id, '#64748b', '#010203'); };
}

// ---- Comportamentos 1 a 5: catálogo ----

test('T-14 comp. 1 a 5: cada peça nova está no catálogo com id e nome', () => {
  for (const [, group, id, name] of NEW_PIECES) {
    assert.equal(COSMETICS[group][id]?.id, id, id);
    assert.equal(COSMETICS[group][id]?.name, name, id);
  }
});

test('T-14 comp. 1: a polo tem a descrição e as cores do contrato', () => {
  const polo = COSMETICS.outfits.polo_branca ?? {};

  assert.equal(polo.desc, 'Polo com gola e listra bordô');
  assert.equal(polo.torsoColor, WHITE);
  assert.equal(polo.sleeveColor, WHITE);
  assert.equal(polo.pantsColor, 0x4b5563); // Task 22: cinza neutro.
  assert.equal(polo.shoeColor, 0x292524);
});

test('T-14 comp. 4: a descrição da mochila termina em "Puramente estético"', () => {
  assert.match(COSMETICS.vests.backpack?.desc ?? '', /Puramente estético$/);
});

// ---- Comportamentos 1 a 5: malhas ----

test('T-14 comp. 1: a polo tem corpo e mangas brancos, calça e tênis, sem cinto', () => {
  const meshes = describeMeshes(build({ outfit: 'polo_branca' }).meshGroup);
  const count = (color) => meshes.filter((m) => m.color === color).length;

  assert.ok(count(WHITE) >= 3, 'tronco e duas mangas');
  assert.ok(count(0x4b5563) >= 2, 'duas pernas');
  assert.ok(count(0x292524) >= 2, 'dois tênis');
  assert.equal(count(0x4a3222), 0, 'sem cinto');
});

test('T-14 comp. 1: a polo tem gola, dois punhos e listra no peito em bordô', () => {
  const burgundy = describeMeshes(build({ outfit: 'polo_branca' }).meshGroup).filter((m) => m.color === BURGUNDY);

  const collar = burgundy.filter((m) => m.y > 1.32 && Math.abs(m.x) < 0.2);
  const leftCuff = burgundy.filter((m) => m.x < -0.22);
  const rightCuff = burgundy.filter((m) => m.x > 0.22);
  const stripe = burgundy.filter((m) => m.y > 0.95 && m.y < 1.32 && m.front < -0.13 && m.width >= 0.3 && m.height < 0.12);

  assert.ok(collar.length >= 1, 'gola');
  assert.ok(leftCuff.length >= 1, 'punho esquerdo');
  assert.ok(rightCuff.length >= 1, 'punho direito');
  assert.equal(stripe.length, 1, 'uma listra horizontal');
});

test('T-14 comp. 1: a polo tem dois botões na frente do peito', () => {
  const buttons = describeMeshes(build({ outfit: 'polo_branca' }).meshGroup).filter((m) => (
    Math.abs(m.x) < 0.08 && m.y > 1.05 && m.y < 1.42 && m.front < -0.13 && m.width < 0.06 && m.height < 0.06));

  assert.equal(buttons.length, 2);
});

test('T-14 comp. 2: o fone tem arco sobre a cabeça e uma concha laranja de cada lado', () => {
  const { added } = difference({ headgear: 'headphones' });
  const orange = added.filter((m) => m.hue >= 15 && m.hue <= 40 && m.saturation > 0.6);

  assert.ok(added.some((m) => m.top > 1.77), 'arco acima do cabelo');
  assert.ok(orange.some((m) => m.x < -0.14), 'concha esquerda');
  assert.ok(orange.some((m) => m.x > 0.14), 'concha direita');
});

test('T-14 comp. 3: a bandana tem faixa turquesa na testa e nó atrás', () => {
  const { added } = difference({ headgear: 'bandana' });
  const turquoise = added.filter((m) => m.hue >= 160 && m.hue <= 195 && m.saturation > 0.4);

  assert.ok(turquoise.some((m) => m.front < -0.15 && m.y > 1.6 && m.y < 1.75), 'faixa na testa');
  assert.ok(turquoise.some((m) => m.back > 0.175), 'nó atrás');
});

test('T-14 comp. 4: a mochila fica nas costas, com duas alças na frente', () => {
  const { added } = difference({ vest: 'backpack' });
  const straps = added.filter((m) => m.front < -0.13);

  assert.ok(added.some((m) => m.z > 0.15 && m.y > 0.85 && m.y < 1.4), 'bolsa nas costas');
  assert.ok(straps.some((m) => m.x < -0.05), 'alça esquerda');
  assert.ok(straps.some((m) => m.x > 0.05), 'alça direita');
});

test('T-14 comp. 5: os óculos redondos têm armação e duas lentes claras na frente dos olhos', () => {
  const { added } = difference({ face: 'round_glasses' });
  const atEyes = added.filter((m) => m.front < -0.15 && m.y > 1.54 && m.y < 1.65);
  const lenses = atEyes.filter((m) => m.lightness > 0.6);

  assert.ok(lenses.some((m) => m.x < -0.03), 'lente esquerda');
  assert.ok(lenses.some((m) => m.x > 0.03), 'lente direita');
  assert.ok(added.some((m) => m.lightness <= 0.6), 'armação');
});

// ---- Comportamento 6: ícone e janela de personagem ----

test('T-14 comp. 6: cada peça nova tem ícone próprio na sua categoria', (t) => {
  const draw = iconDrawing(t);
  for (const [category, group, id] of NEW_PIECES) {
    const icon = draw(category, id);
    const others = [...Object.keys(COSMETICS[group]).filter((other) => other !== id), 'unknown_piece'];

    const copies = others.filter((other) => draw(category, other) === icon);

    assert.deepEqual(copies, [], id);
  }
});

test('T-14 comp. 6 e 7: cada peça nova aparece na aba certa e a escolha fica salva', (t) => {
  const storage = createStorage();
  const menu = mountMenu(t, { storage });
  for (const [category, , id] of NEW_PIECES) {
    menu.$(`[data-cust-tab="${category}"]`).click();

    menu.$(`[data-cust-value="${id}"]`).click();

    assert.equal(JSON.parse(storage.getItem(PROFILE_KEY)).appearance?.[category], id, id);
  }
});

// ---- Comportamento 7: aparência salva e na rede ----

test('T-14 comp. 7: o jogo mantém os ids novos ao normalizar a aparência', () => {
  for (const [category, , id] of NEW_PIECES) assert.equal(build({ [category]: id }).appearance[category], id, id);
});

test('T-14 comp. 7: id desconhecido volta para o padrão', () => {
  const player = build({ outfit: 'polo_preta', headgear: '', vest: null, face: 'round' });

  assert.equal(player.appearance.outfit, 'comum_urbano');
  assert.equal(player.appearance.headgear, 'none');
  assert.equal(player.appearance.vest, 'none');
  assert.equal(player.appearance.face, 'none');
});

test('T-14 comp. 7: o menu reabre com as peças salvas', (t) => {
  const menu = mountMenu(t, { profile: { appearance: FULL_LOOK } });

  assert.equal(serializeLook(menu.ui.selectedAppearance), serializeLook(SAVED_LOOK));
});

test('T-14 comp. 7: a aparência nova chega ao host e aos outros jogadores', async (t) => {
  const host = await match(t, { ids: ['a'] });
  host.game.net.connections.set('b', {});

  host.game._onEventMessage('b', { type: MSG.HELLO, name: 'b', appearance: { ...FULL_LOOK } });
  const guest = await connect(t, host, 'c');

  const expected = serializeLook(SAVED_LOOK);
  assert.equal(serializeLook(playerOf(host, 'b').appearance), expected);
  assert.equal(serializeLook(sentOf(host, MSG.PLAYER_JOINED)[0].player.appearance), expected);
  assert.equal(serializeLook(playerOf(guest, 'b').appearance), expected);
});

// ---- Comportamento 8: cabelo ----

test('T-14 comp. 8: fone, bandana e óculos não tiram nenhuma malha do cabelo', () => {
  for (const [category, id] of [['headgear', 'headphones'], ['headgear', 'bandana'], ['face', 'round_glasses']]) {
    const { added, removed } = difference({ [category]: id });

    assert.ok(added.length > 0, `${id} desenha algo`);
    assert.equal(removed.length, 0, id);
  }
});

// ---- Comportamento 9: dano ----

test('T-14 comp. 9: a polo pisca em vermelho ao receber dano e volta ao branco', () => {
  const player = build({ outfit: 'polo_branca' });
  const white = describeMeshes(player.meshGroup).filter((m) => m.color === WHITE).map((m) => m.material);
  const colors = () => [...new Set(white.map((material) => material.color.getHex()))].join(',');

  player.triggerHitFlash();
  player.updateVisuals(0.05);
  const during = colors();
  player.updateVisuals(0.3);
  const after = colors();

  assert.ok(white.length >= 3, 'tronco e mangas brancos');
  assert.equal(during, String(0xff2a2a));
  assert.equal(after, String(WHITE));
});

// ---- Nunca ----

test('T-14 nunca: nenhuma peça nova muda as malhas de acerto', () => {
  const expected = hitSignature({});
  const looks = [...NEW_PIECES.map(([category, , id]) => ({ [category]: id })), FULL_LOOK, { ...FULL_LOOK, headgear: 'bandana' }];
  for (const look of looks) assert.equal(hitSignature(look) === expected, true, JSON.stringify(look));
});

// Fotografia do commit 47ced4a: [nome, hash das malhas, hash do ícone] de cada peça que já existia.
const EXISTING = {
  'outfit.comum_urbano': ['Roupa Comum (Jaqueta)', '4e6d103661ec', '22bc3360c7ad'],
  'outfit.comum_casual': ['Roupa Comum (Moletom)', 'a98f93a37813', '22bc3360c7ad'],
  'outfit.policia': ['Polícia', '9192b762b6fa', 'da76493304e0'],
  'outfit.exercito': ['Exército', 'a841b14d2679', '5a213ae7893f'],
  'outfit.terno': ['Terno Executivo', '9d376b7d5e2a', '2de670aa43e9'],
  'outfit.frango': ['Roupa de Frango', 'e790402eb0ae', '05730e702920'],
  'outfit.casaco_inverno': ['Casaco Pesado', '8f415783cd57', '18e83a61583f'],
  'outfit.tatico_swat': ['Tático Urbano', '7dab15da7a76', '22bc3360c7ad'],
  'outfit.jason': ['Jason', 'b36bdce9c5f5', '1f42d360e1be'],
  'outfit.breaking_bad': ['Breaking Bad (Hazmat)', 'c81c571861b7', '6c1dfcd4e949'],
  'outfit.t800': ['Exterminador T-800', '8211ec0baec1', '7d4ff4ee6d95'],
  'headgear.none': ['Sem Acessório', '4e6d103661ec', 'c9103b4747fd'],
  'headgear.cap': ['Boné Urbano', 'ec0a22400229', '981d8f65eb8e'],
  'headgear.police_hat': ['Quepe de Polícia', '25c7b1f9583b', 'ce7466b2497a'],
  'headgear.army_helmet': ['Capacete Militar', '021aee8a8a3f', '35cad5627e50'],
  'headgear.ski_mask': ['Máscara Balaclava', 'eb53705f79b0', 'e96e658ad08d'],
  'headgear.skull_mask': ['Máscara Caveira', 'c77bca96eefd', 'e22ed0692136'],
  'headgear.gas_mask': ['Máscara de Gás', '4cdc914d4f0a', '41180f804a3c'],
  'headgear.chicken_head': ['Cabeça de Frango', '38e3c8bfdc67', '1258bbe77ad6'],
  'headgear.top_hat': ['Cartola Clássica', '5d3543056d71', 'f55cb756b8a9'],
  'headgear.jason_mask': ['Máscara do Jason', '2a69f6dbb2cf', 'e0b38660c152'],
  'headgear.heisenberg_hat': ['Chapéu Heisenberg', '6c7282718e12', '305719dcf571'],
  'headgear.t800_head': ['Crânio T-800', '9664f5358e68', 'ae388f9f2a07'],
  'vest.none': ['Sem Colete/Casaco', '4e6d103661ec', '25b85dc59429'],
  'vest.kevlar': ['Colete Balístico', '614ff314ab27', '0dfff3364b4a'],
  'vest.police_vest': ['Colete Polícia', '4a30202e4afa', '788f04efa70d'],
  'vest.army_vest': ['Colete Militar', 'fd19d723d7a2', '5509c8fff9a0'],
  'vest.trench_coat': ['Sobretudo / Casaco', 'c5e5a2e1a1fd', '911d593db13c'],
  'vest.gold_vest': ['Colete Dourado', 'ac1049535692', '960f39002f8e'],
  'face.none': ['Rosto Limpo', '4e6d103661ec', '173fe7f452f8'],
  'face.sunglasses': ['Óculos Escuros', 'eeaad5929f96', '0ea64d47c197'],
  'face.aviator': ['Óculos Aviador', '1858342fffce', 'c4a5406f6ab9'],
  'face.eyepatch': ['Tapa-Olho', '67d7a98d9385', '4bde90ce70cb'],
  'face.beard_short': ['Barba Curta', 'a3ecab08f29e', 'bdf6fa638b49'],
  'face.beard_full': ['Barba Cheia', 'bd76b4331641', '0adf64d8e03a'],
  'face.mustache': ['Bigode Clássico', '4eefb6b97f21', 'ef54f6d219ac'],
  'face.beard_sunglasses': ['Barba + Óculos', '08d14616ea3c', 'c00e63e14a12'],
  'face.beard_eyepatch': ['Barba + Tapa-Olho', '5cda5a5221dd', '83b0659b566d'],
  'face.goatee_glasses': ['Cavanhaque + Óculos', 'd18bc594a949', '4dae60e7678a'],
};

test('T-14 nunca: peça que já existia mantém id, nome, malhas e ícone', (t) => {
  const meshes = Object.entries(EXISTING).map(([path]) => {
    const [category, id] = path.split('.');
    return meshDigest({ [category]: id });
  });
  const draw = iconDrawing(t);

  const current = Object.fromEntries(Object.keys(EXISTING).map((path, i) => {
    const [category, id] = path.split('.');
    return [path, [COSMETICS[`${category}s`][id]?.name, meshes[i], digest(draw(category, id))]];
  }));

  for (const [path, snapshot] of Object.entries(EXISTING)) assert.equal(current[path].join(' | '), snapshot.join(' | '), path);
});

// ---- Task 14, correção: peças que escondem outras ----

// Botões da polo com o colete `vest`: só o que a polo tem a mais que a roupa padrão com o mesmo colete.
const poloButtons = (vest) => difference({ outfit: 'polo_branca', vest }, { vest }).added.filter((m) => (
  Math.abs(m.x) < 0.08 && m.y > 1.05 && m.y < 1.42 && m.front < -0.13 && m.width < 0.06 && m.height < 0.06));

test('T-14 correção: os botões da polo aparecem sem colete e com a mochila', () => {
  assert.equal(poloButtons('none').length, 2, 'sem colete');
  assert.equal(poloButtons('backpack').length, 2, 'mochila');
});

test('T-14 correção: os botões da polo não aparecem com os coletes', () => {
  for (const vest of ['kevlar', 'police_vest', 'army_vest', 'gold_vest']) assert.equal(poloButtons(vest).length, 0, vest);
});

test('T-14 correção: os óculos redondos não aparecem com a máscara do Jason', () => {
  const { added, removed } = difference({ headgear: 'jason_mask', face: 'round_glasses' }, { headgear: 'jason_mask' });

  assert.equal(added.length, 0);
  assert.equal(removed.length, 0);
});

// ---- Task 17: gorro de ursinho ----
// Medidas do personagem: cabeça de y 1,41 a 1,73, olhos em 1,59, rosto em z -0,15 e nuca em z 0,15.

const CREAM = 0xeadfc8;
const beanie = () => difference({ headgear: 'bear_beanie' }).added;
const bottom = (mesh) => mesh.y - mesh.height / 2;
const isRound = (mesh) => /^(Sphere|Cylinder|Circle)/.test(mesh.key);
const SIDES = [['esquerdo', -1], ['direito', 1]];

test('T-17 comp. 1: o gorro está no catálogo com id, nome e descrição', () => {
  const item = COSMETICS.headgears.bear_beanie ?? {};

  assert.equal(item.id, 'bear_beanie');
  assert.equal(item.name, 'Gorro de Ursinho');
  assert.equal(item.desc, 'Tricô creme com orelhas e cordões');
});

test('T-17 comp. 2: o gorro deixa o rosto, a nuca e o pescoço à mostra', () => {
  const meshes = beanie();
  const overMiddle = meshes.filter((m) => Math.abs(m.x) - m.width / 2 < 0.1 && bottom(m) < 1.6);

  assert.ok(meshes.length > 0, 'desenha algo');
  assert.equal(overMiddle.length, 0);
});

test('T-17 comp. 3: o gorro tem corpo, barra dobrada e duas linhas de tricô', () => {
  const around = beanie().filter((m) => m.width >= 0.25 && m.depth >= 0.25);
  const brim = around.filter((m) => m.color === CREAM && m.height >= 0.035 && m.y > 1.6 && m.y < 1.75);
  const lines = around.filter((m) => m.height < 0.035);

  assert.ok(around.some((m) => m.color === CREAM && m.top > 1.75), 'corpo sobre a cabeça');
  assert.equal(brim.length, 1, 'barra dobrada');
  assert.equal(lines.length, 2, 'linhas de tricô');
});

test('T-17 comp. 4: as orelhas são redondas, com centro, nos lados do alto', () => {
  const meshes = beanie();
  const domeTop = Math.max(...meshes.filter((m) => m.width >= 0.25).map((m) => m.top));

  for (const [label, side] of SIDES) {
    const ear = meshes.filter((m) => m.x * side > 0.1 && m.y > 1.66 && isRound(m));
    const outer = ear.filter((m) => m.height >= 0.08 && m.y < domeTop);

    assert.ok(outer.length >= 1, `ouvido ${label}: parte de fora`);
    assert.ok(ear.some((m) => m.height < 0.08), `ouvido ${label}: centro`);
  }
});

test('T-17 comp. 5: cada lado tem aba, cordão e pompom na ponta', () => {
  const meshes = beanie();

  for (const [label, side] of SIDES) {
    const here = meshes.filter((m) => m.x * side > 0.1);
    const flap = here.find((m) => m.color === CREAM && bottom(m) < 1.6 && bottom(m) > 1.41);
    const cord = here.find((m) => m.color === CREAM && m.y < 1.55 && m.height > m.width * 2);
    const tip = [...here].sort((a, b) => bottom(a) - bottom(b))[0];

    assert.ok(flap, `${label}: aba`);
    assert.ok(cord, `${label}: cordão`);
    assert.ok(tip.y < cord.y && Math.abs(tip.width - tip.height) < 0.02, `${label}: pompom`);
  }
});

test('T-17 comp. 6: o cabelo continua na nuca, abaixo da barra', () => {
  const meshes = describeMeshes(build({ headgear: 'bear_beanie' }).meshGroup);
  const napeHair = meshes.filter((m) => m.color === COSMETICS.outfits.comum_urbano.hairColor && m.back > 0.15 && bottom(m) < 1.52);

  assert.equal(napeHair.length, 1);
});

test('T-17 comp. 7: o gorro tem ícone próprio na categoria', (t) => {
  const draw = iconDrawing(t);
  const icon = draw('headgear', 'bear_beanie');
  const others = [...Object.keys(COSMETICS.headgears).filter((id) => id !== 'bear_beanie'), 'unknown_piece'];

  const copies = others.filter((other) => draw('headgear', other) === icon);

  assert.deepEqual(copies, []);
});

test('T-17 comp. 7: o gorro aparece na aba "Cabeça", fica salvo e reabre no menu', (t) => {
  const storage = createStorage();
  const menu = mountMenu(t, { storage });
  menu.$('[data-cust-tab="headgear"]').click();

  menu.$('[data-cust-value="bear_beanie"]').click();
  const saved = JSON.parse(storage.getItem(PROFILE_KEY)).appearance?.headgear;
  const reopened = mountMenu(t, { storage }).ui.selectedAppearance.headgear;

  assert.equal(saved, 'bear_beanie');
  assert.equal(reopened, 'bear_beanie');
});

test('T-17 comp. 7: o gorro chega ao host e aos outros jogadores', async (t) => {
  const host = await match(t, { ids: ['a'] });
  host.game.net.connections.set('b', {});

  host.game._onEventMessage('b', { type: MSG.HELLO, name: 'b', appearance: { ...DEFAULT_APPEARANCE, headgear: 'bear_beanie' } });
  const guest = await connect(t, host, 'c');

  assert.equal(playerOf(host, 'b').appearance.headgear, 'bear_beanie');
  assert.equal(playerOf(guest, 'b').appearance.headgear, 'bear_beanie');
});

test('T-17 comp. 8: o gorro não tira nem cobre óculos, barba ou tapa-olho', () => {
  const hat = beanie();
  const overlaps = (a, b) => (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2
    && a.front < b.back && b.front < a.back);

  for (const face of Object.keys(COSMETICS.faces)) {
    const pieces = difference({ face }).added;
    const worn = difference({ headgear: 'bear_beanie', face }, { headgear: 'bear_beanie' }).added;
    const front = pieces.filter((m) => m.front < -0.14 && Math.abs(m.x) < 0.14 && m.width < 0.3);

    assert.equal(worn.length, pieces.length, `${face}: mesmas malhas`);
    assert.equal(front.filter((m) => hat.some((h) => overlaps(h, m))).length, 0, `${face}: coberto`);
  }
});

test('T-17 nunca: o gorro não muda as malhas de acerto', () => {
  assert.equal(hitSignature({ headgear: 'bear_beanie' }) === hitSignature({}), true);
});
