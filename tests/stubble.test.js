// Task 19: barba por fazer e cavanhaque por fazer. Player real sem navegador; a UI usa o DOM falso.
// A sombra é lida pela opacidade: a textura de cada malha nova, levada às coordenadas do mundo.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { COSMETICS, DEFAULT_APPEARANCE } from '../src/config.js';
import { MSG } from '../src/network/protocol.js';
import { Player } from '../src/player.js';
import { createCosmeticIconDataURL } from '../src/textures.js';
import { PROFILE_KEY, createFakeDocument, createStorage, mountMenu } from './fake_menu_dom.js';
import { connect, match, player as playerOf, sentOf } from './fake_party_game.js';

// Canvas com pixels de verdade, para o caso de a textura da sombra ser desenhada num canvas.
function installPixelCanvas() {
  const parse = (style) => {
    const text = String(style).trim();
    if (text.startsWith('#')) {
      const hex = text.length < 6 ? [...text.slice(1)].map((c) => c + c).join('') : text.slice(1);
      return [0, 2, 4, 6].map((i) => (i < hex.length ? parseInt(hex.slice(i, i + 2), 16) : 255));
    }
    const [r = 0, g = 0, b = 0, a = 1] = (text.match(/[\d.]+/g) ?? []).map(Number);
    return [r, g, b, Math.round(a * 255)];
  };
  const createElement = () => {
    const canvas = { width: 300, height: 150, style: {} };
    let pixels = null;
    const buffer = () => {
      if (pixels?.length !== canvas.width * canvas.height * 4) pixels = new Uint8ClampedArray(canvas.width * canvas.height * 4);
      return pixels;
    };
    const paint = (x, y, w, h, rgba) => {
      const data = buffer();
      for (let row = Math.max(0, Math.floor(y)); row < Math.min(canvas.height, y + h); row += 1) {
        for (let col = Math.max(0, Math.floor(x)); col < Math.min(canvas.width, x + w); col += 1) {
          data.set(rgba, (row * canvas.width + col) * 4);
        }
      }
    };
    const image = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
    const methods = {
      fillRect: (x, y, w, h) => {
        const [r, g, b, a] = parse(context.fillStyle);
        if (a > 0) paint(x, y, w, h, [r, g, b, Math.round(a * context.globalAlpha)]);
      },
      clearRect: (x, y, w, h) => paint(x, y, w, h, [0, 0, 0, 0]),
      createImageData: (w, h) => image(w.width ?? w, w.height ?? h),
      getImageData: (x, y, w, h) => {
        const out = image(w, h);
        for (let row = 0; row < h; row += 1) {
          const start = ((y + row) * canvas.width + x) * 4;
          out.data.set(buffer().subarray(start, start + w * 4), row * w * 4);
        }
        return out;
      },
      putImageData: (source, x, y) => {
        for (let row = 0; row < source.height; row += 1) {
          buffer().set(source.data.subarray(row * source.width * 4, (row + 1) * source.width * 4), ((y + row) * canvas.width + x) * 4);
        }
      },
      measureText: () => ({ width: 0 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
    };
    const context = new Proxy({ fillStyle: '#000000', globalAlpha: 1 }, {
      get: (target, key) => (key in target ? target[key] : methods[key] ?? (() => {})),
    });
    canvas.getContext = () => context;
    canvas.toDataURL = () => 'data:,';
    canvas.readPixels = () => buffer();
    return canvas;
  };
  globalThis.document = { createElement };
}
installPixelCanvas();

// Canvas do DOM falso do menu que anota o desenho: ícones iguais geram o mesmo texto.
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

// O módulo novo é carregado dentro do teste: sem ele, cada teste falha sozinho.
const loadStubble = () => import('../src/stubble.js');

const STUBBLES = ['stubble_full', 'stubble_goatee'];
const HEAD_CENTER = [0, 1.57, 0];
const HEAD_HALF = [0.15, 0.16, 0.15];
const HOOD_HALF = [0.168, 0.172, 0.168];
const PURPLE = [176, 124, 232];

const build = (appearance = {}) => new Player({ id: 'p1', name: 'p1', appearance: { ...DEFAULT_APPEARANCE, ...appearance } });
const withColors = (look, colors) => ({ ...look, colors: { ...DEFAULT_APPEARANCE.colors, ...colors } });
const rgbOf = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const toRgb = (value) => rgbOf(typeof value === 'number' ? value : new THREE.Color(value).getHex());
const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const isClose = (actual, expected, tolerance) => actual.every((value, i) => Math.abs(value - expected[i]) <= tolerance);

// ---- Leitura das malhas ----

function meshesOf(appearance) {
  const player = build(appearance);
  player.meshGroup.updateMatrixWorld(true);
  const found = [];
  player.meshGroup.traverse((mesh) => {
    if (!mesh.isMesh || ![mesh.material].flat().some((m) => m.visible)) return;
    const colors = [mesh.material].flat().map((m) => m.color.getHex()).join();
    const matrix = mesh.matrixWorld.elements.map((n) => n.toFixed(4)).join(',');
    found.push({ mesh, key: `${mesh.geometry.type}${JSON.stringify(mesh.geometry.parameters ?? {})}|${matrix}|${colors}` });
  });
  return found;
}

// Malhas que a peça de rosto acrescenta ao mesmo visual sem peça.
function addedBy(face, look = {}) {
  const left = meshesOf({ ...look, face: 'none' }).map((m) => m.key);
  return meshesOf({ ...look, face }).filter(({ key }) => {
    const index = left.indexOf(key);
    if (index >= 0) left.splice(index, 1);
    return index < 0;
  }).map((m) => m.mesh);
}

function textureOf(material) {
  const texture = material.map ?? material.alphaMap;
  if (!texture) return null;
  const { image } = texture;
  const data = image.data ?? image.readPixels();
  return { texture, data, width: image.width, height: image.height, maskOnly: !material.map };
}

// Na máscara (`alphaMap`) o Three.js lê o canal verde; no `map`, o canal alfa.
const alphaAt = (source, x, y) => source.data[(y * source.width + x) * 4 + (source.maskOnly ? 1 : 3)];

function texelAlpha(source, uv) {
  const { texture, width, height } = source;
  texture.updateMatrix();
  const at = uv.clone().applyMatrix3(texture.matrix);
  const wrap = (n) => (n >= 0 && n <= 1 ? n : n - Math.floor(n));
  const x = Math.min(width - 1, Math.floor(wrap(at.x) * width));
  const row = Math.min(height - 1, Math.floor(wrap(at.y) * height));
  return alphaAt(source, x, texture.flipY ? height - 1 - row : row);
}

// Pontos da superfície onde a sombra aparece, em coordenadas do mundo.
function paintedPoints(meshes, steps = 40) {
  const points = [];
  for (const mesh of meshes) {
    const { position, uv } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const group = mesh.geometry.groups.find((g) => i >= g.start && i < g.start + g.count);
      const material = Array.isArray(mesh.material) ? mesh.material[group.materialIndex] : mesh.material;
      if (!material.visible || material.opacity === 0) continue;
      const source = textureOf(material);
      const ids = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      const corners = ids.map((id) => new THREE.Vector3().fromBufferAttribute(position, id).applyMatrix4(mesh.matrixWorld));
      const uvs = ids.map((id) => (uv ? new THREE.Vector2().fromBufferAttribute(uv, id) : new THREE.Vector2()));
      for (let a = 0; a < steps; a += 1) {
        for (let b = 0; a + b < steps; b += 1) {
          const weights = [(a + 0.33) / steps, (b + 0.33) / steps];
          weights.push(1 - weights[0] - weights[1]);
          const at = uvs[0].clone().multiplyScalar(weights[0]).addScaledVector(uvs[1], weights[1]).addScaledVector(uvs[2], weights[2]);
          if (source && texelAlpha(source, at) === 0) continue;
          const point = corners[0].clone().multiplyScalar(weights[0]).addScaledVector(corners[1], weights[1]).addScaledVector(corners[2], weights[2]);
          points.push({ x: point.x, y: point.y, z: point.z, polygonOffset: material.polygonOffset });
        }
      }
    }
  }
  return points;
}

const offsetFromCenter = (p) => [p.x, p.y, p.z].map((value, i) => Math.abs(value - HEAD_CENTER[i]));
const isInside = (p, half) => offsetFromCenter(p).every((value, i) => value <= half[i] + 1e-5);
const distanceFromHead = (p) => Math.hypot(...offsetFromCenter(p).map((value, i) => Math.max(0, value - HEAD_HALF[i])));
// O que se vê: o que está dentro do bloco da cabeça fica escondido.
const visiblePoints = (face, look) => paintedPoints(addedBy(face, look))
  .filter((p) => p.polygonOffset || offsetFromCenter(p).some((value, i) => value > HEAD_HALF[i] + 1e-5));

const onChin = (p) => p.z < -0.149 && p.y < 1.47 && Math.abs(p.x) < 0.06;
const onMustache = (p) => p.z < -0.149 && p.y > 1.495 && p.y < 1.55 && Math.abs(p.x) < 0.08;
const onSide = (p) => Math.abs(p.x) > 0.149;

// Cor que a sombra mostra: cor do material multiplicada pela cor média dos pontos da textura.
function shadeColors(face, look) {
  return addedBy(face, look).flatMap((mesh) => [mesh.material].flat().filter((m) => m.visible && m.opacity > 0).map((material) => {
    const base = rgbOf(material.color.getHex());
    const source = textureOf(material);
    if (!source || source.maskOnly) return base;
    const sum = [0, 0, 0];
    let painted = 0;
    for (let i = 0; i < source.data.length; i += 4) {
      if (source.data[i + 3] === 0) continue;
      painted += 1;
      for (let c = 0; c < 3; c += 1) sum[c] += source.data[i + c];
    }
    return base.map((value, c) => Math.round((value * sum[c]) / painted / 255));
  }));
}

function assertShade(look, expected, label) {
  for (const face of STUBBLES) {
    const colors = shadeColors(face, look);

    assert.equal(colors.length > 0, true, `${label} ${face}: sem sombra`);
    for (const color of colors) assert.equal(isClose(color, expected, 6), true, `${label} ${face}: ${color} em vez de ${expected}`);
  }
}

// ---- Comportamentos 1 e 2: catálogo e forma ----

test('T-19 comp. 1 e 2: as duas peças estão no catálogo com id, nome e descrição', () => {
  const read = (id) => ['id', 'name', 'desc'].map((key) => COSMETICS.faces[id]?.[key]).join(' | ');

  assert.equal(read('stubble_full'), 'stubble_full | Barba por Fazer | Sombra no queixo, no bigode e nas laterais');
  assert.equal(read('stubble_goatee'), 'stubble_goatee | Cavanhaque por Fazer | Sombra só no bigode e no queixo');
});

test('T-19 comp. 1: a barba por fazer vai das costeletas ao queixo, com bigode, sem cobrir os olhos nem a nuca', () => {
  const points = visiblePoints('stubble_full');

  assert.equal(points.some(onChin), true, 'queixo');
  assert.equal(points.some(onMustache), true, 'bigode');
  for (const [label, side] of [['esquerda', -1], ['direita', 1]]) {
    const here = points.filter((p) => onSide(p) && p.x * side > 0);

    assert.equal(here.some((p) => p.y < 1.48), true, `maxilar da lateral ${label}`);
    assert.equal(here.some((p) => p.y > 1.53), true, `costeleta ${label}`);
  }
  assert.equal(points.filter((p) => p.y > 1.565 && Math.abs(p.x) < 0.1).length, 0, 'olhos');
  assert.equal(points.filter((p) => p.z > 0.1).length, 0, 'nuca');
});

test('T-19 comp. 2: o cavanhaque por fazer fica no bigode e no queixo, com as laterais limpas', () => {
  const points = visiblePoints('stubble_goatee');

  assert.equal(points.some(onChin), true, 'queixo');
  assert.equal(points.some(onMustache), true, 'bigode');
  assert.equal(points.filter((p) => Math.abs(p.x) > 0.1).length, 0, 'laterais');
  assert.equal(points.filter((p) => p.y > 1.565).length, 0, 'olhos');
});

// ---- Comportamento 3: cor ----

async function assertStubbleColor(cases) {
  const { stubbleColor } = await loadStubble();
  for (const [skin, expected] of cases) {
    const shade = toRgb(stubbleColor(skin));

    assert.equal(isClose(shade, expected, 1.5), true, `${skin}: ${shade} em vez de ${expected}`);
  }
}

test('T-19 comp. 3: stubbleColor mistura 65% da pele com 35% do cinza #4a4a4e', async () => {
  await assertStubbleColor([['#f8fafc', [187, 188, 191]], ['#facc15', [188, 159, 41]]]);
});

test('T-19 comp. 3: mistura com mais de 78% da luminância da pele é escurecida até 78%', async () => {
  await assertStubbleColor([['#d9a982', [163, 133, 109]], ['#7c4f2b', [87, 63, 45]], ['#505054', [62, 62, 65]]]);
});

test('T-19 comp. 3: pele com luminância menor ou igual à do cinza usa 55% do próprio brilho', async () => {
  await assertStubbleColor([
    ['#4a4a4e', [41, 41, 43]], ['#4a2c17', [41, 24, 13]], ['#2d1a0e', [25, 14, 8]], ['#1c1c21', [15, 15, 18]], ['#000000', [0, 0, 0]],
  ]);
});

test('T-19 comp. 3: a sombra tem no máximo 78% da luminância da pele, em todo tom e toda cor da paleta', async () => {
  const { stubbleColor } = await loadStubble();
  const skins = [
    ...Object.values(COSMETICS.skinTones).map((tone) => tone.hex),
    '#f8fafc', '#d6d3c8', '#ef5350', '#8e1b1b', '#66bb6a', '#1f5a2c', '#64a8f0', '#1e3a78', '#ffe066', '#b8860b',
    '#ffa552', '#b4500f', '#b07ce8', '#4f2683', '#f8a5c8', '#b02a68', '#3a3a40', '#1c1c21', '#b4b8be', '#5f646c',
  ];

  // A folga de 1 cobre o arredondamento de cada canal.
  const light = skins.filter((skin) => luminance(toRgb(stubbleColor(skin))) > 0.78 * luminance(toRgb(skin)) + 1);

  assert.deepEqual(light, []);
});

test('T-19 comp. 3: a sombra usa a cor do tom de pele escolhido', () => {
  assertShade({ skinTone: 'medio' }, [163, 133, 109], 'médio');
  assertShade({ skinTone: 'ebano' }, [25, 14, 8], 'ébano');
});

test('T-19 comp. 3: com a pele pintada pela paleta, a sombra vem da cor da paleta', () => {
  assertShade(withColors({ skinTone: 'ebano' }, { skin: 'gray_light' }), [141, 143, 149], 'pele cinza claro');
});

test('T-19 nunca: com a roupa de frango, a sombra do boneco vem do amarelo', () => {
  assertShade({ outfit: 'frango', skinTone: 'ebano' }, [188, 159, 41], 'frango');
});

// ---- Comportamento 4: pontilhado ----

const texturesOf = (face, look) => addedBy(face, look).flatMap((mesh) => [mesh.material].flat()).filter((m) => m.visible).map(textureOf);

test('T-19 comp. 4: a sombra é uma textura em pixel art, sem suavização e com fundo transparente', () => {
  for (const face of STUBBLES) {
    const materials = addedBy(face).flatMap((mesh) => [mesh.material].flat()).filter((m) => m.visible);

    assert.equal(materials.length > 0, true, `${face}: sem sombra`);
    for (const material of materials) {
      const source = textureOf(material);
      assert.equal(source !== null, true, `${face}: sem textura`);
      assert.equal(source.width <= 128 && source.height <= 128, true, `${face}: ${source.width}x${source.height}`);
      assert.equal(source.texture.magFilter, THREE.NearestFilter, `${face}: suavizada`);
      assert.equal(material.transparent, true, `${face}: sem meia opacidade`);
      assert.equal(material.alphaTest < 0.24, true, `${face}: o degrau de 25% some`);
    }
  }
});

const LEVELS = [0, 0.25, 0.5, 0.75, 1];
const levelOf = (alpha) => LEVELS.find((level) => Math.abs(level - alpha) <= 0.01);

test('T-19 comp. 4: a opacidade tem só o miolo de 100% e os degraus de 75%, 50% e 25%', () => {
  for (const face of STUBBLES) {
    const found = new Set();
    for (const material of addedBy(face).flatMap((mesh) => [mesh.material].flat())) {
      const source = textureOf(material);
      assert.equal(source !== null, true, `${face}: sem textura`);
      for (let y = 0; y < source.height; y += 1) {
        for (let x = 0; x < source.width; x += 1) {
          const alpha = (alphaAt(source, x, y) / 255) * material.opacity;
          found.add(levelOf(alpha) ?? Number(alpha.toFixed(3)));
        }
      }
    }

    assert.deepEqual([...found].filter((level) => level !== 0).sort(), [0.25, 0.5, 0.75, 1], face);
  }
});

// Rosto aberto numa faixa: `s` é a distância do meio; depois de 0,15 ela segue pela lateral até a nuca.
const STEP = 0.005;
const COLUMNS = 180;
const ROWS = 68; // do queixo até acima da cabeça
const columnS = (column) => (column - COLUMNS / 2) * STEP + STEP / 2;
const rowY = (row) => 1.41 + row * STEP + STEP / 2;

// Opacidade vista de fora em cada amostra: `seen` soma as malhas sobrepostas e `single` é a da mais forte.
function opacityMap(face, look) {
  const meshes = addedBy(face, look);
  const raycaster = new THREE.Raycaster();
  return Array.from({ length: ROWS }, (_, row) => Array.from({ length: COLUMNS }, (__, column) => {
    const s = columnS(column);
    const side = Math.abs(s) > 0.15 ? Math.sign(s) : 0;
    const origin = new THREE.Vector3(side || s, rowY(row), side ? Math.abs(s) - 0.3 : -1);
    raycaster.set(origin, new THREE.Vector3(-side, 0, side ? 0 : 1));
    const perMesh = new Map();
    for (const hit of raycaster.intersectObjects(meshes, false)) {
      const material = [hit.object.material].flat()[hit.face.materialIndex ?? 0];
      const source = textureOf(material);
      const alpha = ((source ? texelAlpha(source, hit.uv) : 255) / 255) * material.opacity;
      perMesh.set(hit.object, Math.max(alpha, perMesh.get(hit.object) ?? 0));
    }
    const alphas = [...perMesh.values()];
    return { seen: 1 - alphas.reduce((left, alpha) => left * (1 - alpha), 1), single: Math.max(0, ...alphas) };
  }));
}

const describeSample = (row, column) => `s=${columnS(column).toFixed(4)} y=${rowY(row).toFixed(4)}`;

// Grupos de amostras pintadas que se tocam.
function paintedRegions(map) {
  const left = new Set(map.flatMap((line, row) => line.flatMap(({ seen }, column) => (seen > 0 ? [row * COLUMNS + column] : []))));
  const regions = [];
  for (const first of left) {
    const region = [first];
    left.delete(first);
    for (const id of region) {
      for (const next of [id - 1, id + 1, id - COLUMNS, id + COLUMNS]) if (left.delete(next)) region.push(next);
    }
    regions.push(region.map((id) => map[Math.floor(id / COLUMNS)][id % COLUMNS].seen));
  }
  return regions;
}

test('T-19 comp. 4: a sombra não tem buracos nem cortes: entre vizinhos a opacidade muda no máximo um degrau', () => {
  for (const face of STUBBLES) {
    const map = opacityMap(face);
    const at = (row, column) => map[row]?.[column]?.seen ?? 0;

    const jumps = [];
    for (let row = -1; row < ROWS; row += 1) {
      for (let column = -1; column < COLUMNS; column += 1) {
        for (const [dy, dx] of [[0, 1], [1, 0]]) {
          if (Math.abs(at(row, column) - at(row + dy, column + dx)) > 0.26) jumps.push(describeSample(row, column));
        }
      }
    }

    assert.equal(map.flat().some(({ seen }) => seen > 0.99), true, `${face}: sem miolo`);
    assert.deepEqual(jumps.slice(0, 5), [], `${face}: ${jumps.length} saltos`);
  }
});

test('T-19 comp. 4: não há pontos soltos: toda mancha da sombra tem miolo de 100%', () => {
  for (const face of STUBBLES) {
    const regions = paintedRegions(opacityMap(face));

    assert.equal(regions.length > 0, true, `${face}: sem sombra`);
    assert.equal(regions.filter((region) => Math.max(...region) < 0.99).length, 0, `${face}: manchas sem miolo`);
  }
});

test('T-19 comp. 4: as emendas não formam faixa mais escura', () => {
  for (const face of STUBBLES) {
    const map = opacityMap(face);

    const darker = map.flatMap((line, row) => line.flatMap(({ seen, single }, column) => (
      seen > single + 0.01 || levelOf(seen) === undefined ? [`${describeSample(row, column)} ${seen.toFixed(2)}`] : [])));

    assert.deepEqual(darker.slice(0, 5), [], `${face}: ${darker.length} amostras`);
  }
});

test('T-19 comp. 4: o miolo cobre o queixo, o bigode, o maxilar e as costeletas', () => {
  const regions = {
    queixo: [(s) => Math.abs(s) < 0.04, (y) => y < 1.47],
    bigode: [(s) => Math.abs(s) < 0.06, (y) => y > 1.495 && y < 1.55],
  };
  const flanks = {
    'maxilar esquerdo': [(s) => s < -0.16, (y) => y < 1.48], 'maxilar direito': [(s) => s > 0.16, (y) => y < 1.48],
    'costeleta esquerda': [(s) => s < -0.16, (y) => y > 1.53], 'costeleta direita': [(s) => s > 0.16, (y) => y > 1.53],
  };
  const pieces = { stubble_full: { ...regions, ...flanks }, stubble_goatee: regions };

  for (const [face, wanted] of Object.entries(pieces)) {
    const map = opacityMap(face);
    for (const [label, [inS, inY]] of Object.entries(wanted)) {
      const solid = map.some((line, row) => inY(rowY(row)) && line.some(({ seen }, column) => inS(columnS(column)) && seen > 0.99));

      assert.equal(solid, true, `${face}: ${label}`);
    }
  }
});

test('T-19 comp. 4: a opacidade é a mesma em todas as peles', () => {
  const read = (face, look) => opacityMap(face, look).flat().map(({ seen }) => seen.toFixed(2)).join();

  for (const face of STUBBLES) {
    const expected = read(face, { skinTone: 'medio' });
    assert.equal(expected.includes('1.00'), true, `${face}: sem sombra`);

    for (const look of [{ skinTone: 'claro' }, { skinTone: 'ebano' }, { outfit: 'frango' }]) {
      assert.equal(read(face, look) === expected, true, `${face} ${JSON.stringify(look)}`);
    }
  }
});

// ---- Comportamento 5: rente à pele ----

test('T-19 comp. 5: a sombra fica rente à pele, sem volume de lado e sem faces no mesmo plano da cabeça', () => {
  for (const face of STUBBLES) {
    const points = visiblePoints(face);
    assert.equal(points.length > 0, true, `${face}: sem sombra`);

    const farthest = Math.max(...points.map(distanceFromHead));
    const flickering = points.filter((p) => !p.polygonOffset && distanceFromHead(p) < 0.0005);

    assert.equal(farthest <= 0.008, true, `${face}: ${farthest} da pele`);
    assert.equal(flickering.length, 0, `${face}: no mesmo plano da pele`);
  }
});

// Triângulos da sombra em coordenadas do mundo, na ordem dos vértices que o Three.js desenha.
function trianglesOf(face) {
  return addedBy(face).flatMap((mesh) => {
    const { position, uv, normal } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    const source = textureOf([mesh.material].flat()[0]);
    const rotation = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    return Array.from({ length: count / 3 }, (_, t) => {
      const ids = [0, 1, 2].map((k) => (index ? index.getX(t * 3 + k) : t * 3 + k));
      return {
        source,
        corners: ids.map((id) => new THREE.Vector3().fromBufferAttribute(position, id).applyMatrix4(mesh.matrixWorld)),
        uvs: ids.map((id) => new THREE.Vector2().fromBufferAttribute(uv, id)),
        normals: ids.map((id) => new THREE.Vector3().fromBufferAttribute(normal, id).applyMatrix3(rotation).normalize()),
      };
    });
  });
}

test('T-19 comp. 5: as normais da sombra apontam para fora da cabeça, na frente e nas duas laterais', () => {
  for (const face of STUBBLES) {
    const triangles = trianglesOf(face);
    const facing = new Set();

    for (const { corners, normals } of triangles) {
      const outward = corners[0].clone().add(corners[1]).add(corners[2]).divideScalar(3).sub(new THREE.Vector3(...HEAD_CENTER));
      const winding = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0])).normalize();
      assert.equal(winding.dot(outward) > 0, true, `${face}: ordem dos vértices para dentro`);
      assert.equal(normals.every((n) => n.dot(outward) > 0), true, `${face}: normal para dentro`);
      if (winding.z < -0.9) facing.add('frente');
      if (winding.x < -0.9) facing.add('esquerda');
      if (winding.x > 0.9) facing.add('direita');
    }

    const expected = face === 'stubble_full' ? 'direita,esquerda,frente' : 'frente';
    assert.equal([...facing].sort().join(), expected, face);
  }
});

// Faixas de `size` entre o menor e o maior valor que ficaram sem nenhum ponto pintado.
function emptyBands(values, size) {
  const low = Math.min(...values);
  const bands = Math.floor((Math.max(...values) - low) / size);
  return Array.from({ length: bands }, (_, i) => low + i * size)
    .filter((from) => !values.some((value) => value >= from && value < from + size));
}

test('T-19 comp. 1: a sombra lateral é contínua do queixo até a costeleta', () => {
  const points = visiblePoints('stubble_full');

  for (const [label, side] of [['esquerda', -1], ['direita', 1]]) {
    const flank = points.filter((p) => onSide(p) && p.x * side > 0).map((p) => p.y);
    const jaw = points.filter((p) => p.z < -0.149 && p.y < 1.47 && p.x * side >= 0).map((p) => p.x * side);

    assert.equal(Math.min(...flank) < 1.45 && Math.max(...flank) > 1.53, true, `${label}: do maxilar à costeleta`);
    assert.deepEqual(emptyBands(flank, 0.015), [], `${label}: falha na lateral`);
    assert.equal(Math.min(...jaw) < 0.02 && Math.max(...jaw) > 0.135, true, `${label}: do queixo ao canto`);
    assert.deepEqual(emptyBands(jaw, 0.015), [], `${label}: falha no maxilar`);
  }
});

// ---- Comportamento 6: aba "Rosto" e ícone ----

const openTab = (menu, tab) => menu.$(`[data-cust-tab="${tab}"]`).click();
const pick = (menu, id) => menu.$(`[data-cust-value="${id}"]`).click();
const cardIcon = (menu, id) => menu.$(`[data-cust-value="${id}"] img`).src;

test('T-19 comp. 6: cada peça tem ícone próprio entre as peças de rosto', () => {
  const draw = (id) => {
    const previous = globalThis.document;
    globalThis.document = createFakeDocument('');
    const url = createCosmeticIconDataURL('face', id, '#64748b', '#020304');
    globalThis.document = previous;
    return url;
  };

  for (const id of STUBBLES) {
    const icon = draw(id);
    const copies = [...Object.keys(COSMETICS.faces).filter((other) => other !== id), 'unknown_piece']
      .filter((other) => draw(other) === icon);

    assert.deepEqual(copies, [], id);
  }
});

test('T-19 comp. 6: o ícone na aba "Rosto" usa o tom de pele em uso', (t) => {
  const menu = mountMenu(t);
  const iconsWith = (tone) => {
    openTab(menu, 'skinTone');
    pick(menu, tone);
    openTab(menu, 'face');
    return STUBBLES.map((id) => cardIcon(menu, id).toLowerCase());
  };

  const dark = iconsWith('ebano');
  const light = iconsWith('claro');

  STUBBLES.forEach((id, i) => {
    assert.equal(dark[i].includes('#2d1a0e'), true, `${id}: pele ébano`);
    assert.equal(light[i].includes('#e6bc98'), true, `${id}: pele clara`);
    assert.equal(light[i].includes('#2d1a0e'), false, `${id}: pele anterior`);
  });
});

test('T-19 comp. 6: o ícone usa a cor de pele da paleta', (t) => {
  const menu = mountMenu(t, { profile: { appearance: withColors(DEFAULT_APPEARANCE, { skin: 'blue_light' }) } });

  openTab(menu, 'face');

  for (const id of STUBBLES) assert.equal(cardIcon(menu, id).toLowerCase().includes('#64a8f0'), true, id);
});

test('T-19 nunca: com a roupa de frango, o ícone usa o amarelo do boneco', (t) => {
  const appearance = withColors({ ...DEFAULT_APPEARANCE, outfit: 'frango', skinTone: 'ebano' }, { skin: 'blue_light' });
  const menu = mountMenu(t, { profile: { appearance } });

  openTab(menu, 'face');

  for (const id of STUBBLES) {
    const icon = cardIcon(menu, id).toLowerCase();
    assert.equal(icon.includes('#facc15'), true, `${id}: sem o amarelo`);
    assert.equal(icon.includes('#2d1a0e') || icon.includes('#64a8f0'), false, `${id}: outra pele`);
  }
});

test('T-19 comp. 6: o ícone do card ativo, com cor de rosto escolhida, acompanha a troca de pele', (t) => {
  for (const id of STUBBLES) {
    const appearance = withColors({ ...DEFAULT_APPEARANCE, face: id, skinTone: 'bronze' }, { face: 'green_dark' });
    const menu = mountMenu(t, { profile: { appearance } });
    openTab(menu, 'face');
    const before = cardIcon(menu, id).toLowerCase();

    openTab(menu, 'skinTone');
    pick(menu, 'carmesim');
    openTab(menu, 'face');
    const after = cardIcon(menu, id).toLowerCase();

    assert.equal(before.includes('#c68b59'), true, `${id}: pele de antes`);
    assert.equal(after.includes('#a82828'), true, `${id}: pele nova`);
    assert.equal(after.includes('#c68b59'), false, `${id}: ícone velho`);
  }
});

// ---- Comportamento 7: cor da sombra ----

test('T-19 comp. 7: a cor escolhida para o rosto muda a sombra', () => {
  assertShade(withColors({ skinTone: 'medio' }, { face: 'purple_light' }), PURPLE, 'roxo claro');
});

test('T-19 comp. 7: a fileira de cores da aba "Rosto" grava a cor da sombra', (t) => {
  for (const id of STUBBLES) {
    const storage = createStorage();
    const menu = mountMenu(t, { storage });
    openTab(menu, 'face');
    pick(menu, id);

    menu.$('#customize-overlay').querySelectorAll('button')
      .find((button) => button.getAttribute('aria-label') === 'Roxo claro').click();

    assert.equal(JSON.parse(storage.getItem(PROFILE_KEY)).appearance.colors.face, 'purple_light', id);
  }
});

// ---- Comportamento 8: máscaras ----

test('T-19 comp. 8: máscara de gás e cabeça de frango não desenham a sombra', () => {
  for (const face of STUBBLES) {
    assert.equal(addedBy(face).length > 0, true, `${face}: sem sombra`);
    for (const headgear of ['gas_mask', 'chicken_head']) assert.equal(addedBy(face, { headgear }).length, 0, `${face} ${headgear}`);
  }
});

test('T-19 comp. 8: a balaclava e a máscara caveira cobrem a sombra', () => {
  for (const face of STUBBLES) {
    assert.equal(addedBy(face).length > 0, true, `${face}: sem sombra`);
    for (const headgear of ['ski_mask', 'skull_mask']) {
      const outside = paintedPoints(addedBy(face, { headgear })).filter((p) => !isInside(p, HOOD_HALF));

      assert.equal(outside.length, 0, `${face} ${headgear}`);
    }
  }
});

// ---- Comportamento 9: perfil e rede ----

test('T-19 comp. 9: a escolha fica salva e o menu reabre com ela', (t) => {
  for (const id of STUBBLES) {
    const storage = createStorage();
    const menu = mountMenu(t, { storage });
    openTab(menu, 'face');

    pick(menu, id);
    const saved = JSON.parse(storage.getItem(PROFILE_KEY)).appearance.face;
    const reopened = mountMenu(t, { storage }).ui.selectedAppearance.face;

    assert.equal(saved, id);
    assert.equal(reopened, id);
  }
});

test('T-19 comp. 9: a escolha chega ao host e aos outros jogadores', async (t) => {
  for (const id of STUBBLES) {
    await t.test(id, async (sub) => {
      const host = await match(sub, { ids: ['a'] });
      host.game.net.connections.set('b', {});

      host.game._onEventMessage('b', { type: MSG.HELLO, name: 'b', appearance: { ...DEFAULT_APPEARANCE, face: id } });
      const guest = await connect(sub, host, 'c');

      assert.equal(playerOf(host, 'b').appearance.face, id);
      assert.equal(sentOf(host, MSG.PLAYER_JOINED)[0].player.appearance.face, id);
      assert.equal(playerOf(guest, 'b').appearance.face, id);
    });
  }
});

// ---- Nunca (as barbas que já existem estão no retrato de `new_cosmetics.test.js`) ----

function hitSignature(appearance) {
  const player = build(appearance);
  player.meshGroup.updateMatrixWorld(true);
  return [player.hitMesh, player.headHitMesh, ...player.armHitMeshes].map((mesh) => [
    mesh.geometry.type, JSON.stringify(mesh.geometry.parameters), mesh.matrixWorld.elements.join(','),
    mesh.userData.hitZone, mesh.userData.isHead, mesh.parent === player.meshGroup, mesh.material.visible,
  ].join('|')).join('\n');
}

test('T-19 nunca: as peças não mudam as malhas de acerto', () => {
  const expected = hitSignature({});

  for (const face of STUBBLES) {
    assert.equal(COSMETICS.faces[face]?.id, face, `${face}: fora do catálogo`);
    assert.equal(hitSignature({ face }) === expected, true, face);
  }
});
