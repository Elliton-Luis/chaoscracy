// Sombra da barba por fazer: a pele escurecida, sem volume e fora das malhas de acerto.

import * as THREE from 'three';

const STUBBLE_GRAY = [0x4a, 0x4a, 0x4e];
const GRAY_SHARE = 0.35;
// A textura de grão do boneco escurece a pele; a sombra precisa ficar abaixo disso.
const MAX_SHADOW_LUMINANCE = 0.78;
const DARK_SKIN_BRIGHTNESS = 0.55;

// Unidade dos desenhos: 1 cm = 0,01 do mundo.
const CM_PER_UNIT = 100;
const HEAD_HALF_WIDTH = 15;
// Folga da pele, para a sombra não cintilar.
const SKIN_GAP = 0.3;
const TEXELS_PER_CM = 2;
// Da borda para o miolo, em pixels da textura: os 3 degraus e a cor cheia.
const OPACITY_STEPS = [0.25, 0.5, 0.75, 1];

// Retângulos [s0, s1, base, topo] de meio rosto, em cm, espelhados. O "s" contorna a cabeça:
// parte do meio do rosto e, depois de HEAD_HALF_WIDTH, segue pela lateral até a orelha.
// Os retângulos formam um desenho só, então a emenda não escurece.
const MOUSTACHE = [[0, 8, -8, -2], [4, 8, -11, -8]];
// Sobe do queixo até a orelha pela linha do maxilar, e a costeleta vai até o cabelo de cima.
const JAW = [
  [0, 14, -16, -10], [12, 19, -15, -8], [17, 22, -14, -7], [20, 24, -13, -6],
  [22, 26, -11, -3], [24, 32, -8, -1], [26, 32, -2, 11],
];
const CHIN = [[0, 7, -16, -10]];

const STUBBLE_SHAPES = {
  stubble_full: [...MOUSTACHE, ...JAW],
  stubble_goatee: [...MOUSTACHE, ...CHIN],
};

export function isStubble(faceId) {
  return Object.hasOwn(STUBBLE_SHAPES, faceId);
}

function luminance([red, green, blue]) {
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

const channelsOf = (hex) => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));

function isDarkSkin(skinHex) {
  return luminance(channelsOf(skinHex)) <= luminance(STUBBLE_GRAY);
}

const hexOf = (channels) => `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;

export function stubbleColor(skinHex) {
  const skin = channelsOf(skinHex);
  if (isDarkSkin(skinHex)) return hexOf(skin.map((channel) => Math.round(channel * DARK_SKIN_BRIGHTNESS)));
  const mixed = skin.map((channel, index) => channel * (1 - GRAY_SHARE) + STUBBLE_GRAY[index] * GRAY_SHARE);
  const limit = luminance(skin) * MAX_SHADOW_LUMINANCE;
  if (luminance(mixed) <= limit) return hexOf(mixed.map(Math.round));
  // Arredonda para baixo, para o limite valer também na cor gravada.
  return hexOf(mixed.map((channel) => Math.floor(channel * (limit / luminance(mixed)))));
}

function covers(rects, s, y) {
  const side = Math.abs(s);
  return rects.some(([s0, s1, y0, y1]) => side >= s0 && side <= s1 && y >= y0 && y <= y1);
}

// Força da sombra no ponto [s, y] do rosto: 0 na pele limpa, 1 no miolo.
export function stubbleOpacity(faceId, s, y) {
  const rects = STUBBLE_SHAPES[faceId];
  if (!covers(rects, s, y)) return 0;
  // Conta quantos anéis de pixels em volta do ponto ainda estão dentro do desenho.
  const ringInside = (ring) => [-1, 0, 1].every((ds) => [-1, 0, 1].every((dy) => covers(
    rects, s + (ds * ring) / TEXELS_PER_CM, y + (dy * ring) / TEXELS_PER_CM,
  )));
  let depth = 0;
  while (depth < OPACITY_STEPS.length - 1 && ringInside(depth + 1)) depth += 1;
  return OPACITY_STEPS[depth];
}

function shapeBounds(rects) {
  const halfWidth = Math.max(...rects.map(([, s1]) => s1));
  const bottom = Math.min(...rects.map(([, , y0]) => y0));
  const top = Math.max(...rects.map(([, , , y1]) => y1));
  return { halfWidth, bottom, height: top - bottom };
}

const textureCache = new Map();

function stubbleTexture(faceId) {
  if (textureCache.has(faceId)) return textureCache.get(faceId);
  const { halfWidth, bottom, height } = shapeBounds(STUBBLE_SHAPES[faceId]);
  const width = 2 * halfWidth * TEXELS_PER_CM;
  const rows = height * TEXELS_PER_CM;
  // Branco em toda a textura: o material dá a cor e a redução não cria franja escura.
  const pixels = new Uint8Array(width * rows * 4).fill(255);
  for (let texel = 0; texel < width * rows; texel += 1) {
    const s = ((texel % width) + 0.5) / TEXELS_PER_CM - halfWidth;
    const y = bottom + (Math.floor(texel / width) + 0.5) / TEXELS_PER_CM;
    pixels[texel * 4 + 3] = Math.round(stubbleOpacity(faceId, s, y) * 255);
  }
  const texture = new THREE.DataTexture(pixels, width, rows);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  textureCache.set(faceId, texture);
  return texture;
}

// Ponto da superfície da cabeça na distância "s" do meio do rosto.
function headSurface(s, y, onSide) {
  const face = HEAD_HALF_WIDTH + SKIN_GAP;
  const [x, z] = onSide ? [Math.sign(s) * face, Math.abs(s) - 2 * HEAD_HALF_WIDTH] : [s, -face];
  return [x / CM_PER_UNIT, y / CM_PER_UNIT, z / CM_PER_UNIT];
}

// Um painel na frente e, se o desenho passa da quina, um em cada lateral.
function stubbleGeometry(faceId) {
  const { halfWidth, bottom, height } = shapeBounds(STUBBLE_SHAPES[faceId]);
  const corners = halfWidth > HEAD_HALF_WIDTH ? [-HEAD_HALF_WIDTH, HEAD_HALF_WIDTH] : [];
  const stops = [-halfWidth, ...corners, halfWidth];
  const positions = [];
  const uvs = [];
  for (let panel = 0; panel < stops.length - 1; panel += 1) {
    const [start, end] = [stops[panel], stops[panel + 1]];
    const onSide = Math.abs(start + end) / 2 > HEAD_HALF_WIDTH;
    for (const [s, rise] of [[start, 0], [start, 1], [end, 1], [start, 0], [end, 1], [end, 0]]) {
      positions.push(...headSurface(s, bottom + rise * height, onSide));
      uvs.push((s + halfWidth) / (2 * halfWidth), rise);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// Sem cor escolhida pelo jogador, a sombra vem da pele.
export function addStubble(head, faceId, skinHex, chosenColor) {
  const material = new THREE.MeshLambertMaterial({
    color: chosenColor ?? stubbleColor(skinHex), map: stubbleTexture(faceId), flatShading: true,
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  head.add(new THREE.Mesh(stubbleGeometry(faceId), material));
}
