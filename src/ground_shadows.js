// Sombras projetadas no chão (cálculo puro) e a textura única com os detalhes do piso.

import { configureRetroTexture, createCanvas, mulberry32 } from './textures.js';

const MAX_CASTER_BASE = 6;
const TEXTURE_SIZE = 1024;
const TEXTURE_TILE = 2.6;
const SHADOW_ALPHA = 0.42;
const EDGE_WIDTH_METERS = 2.6;
const STAIN_COUNT = 46;
const STAIN_CORNERS = 13;
const NEUTRAL_LIGHT = 0xd8d4cc;
const TREE_TRUNK_RADIUS = 0.44;
const TREE_CROWNS = {
  pine: { radius: 1.7, height: 4.6 },
  cactus: { radius: 0.9, height: 3.5 },
  palm: { radius: 1.6, height: 4.6 },
};

const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);

function buildConvexHull(points) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
  const buildChain = (list) => {
    const chain = [];
    for (const point of list) {
      while (chain.length > 1 && cross(chain.at(-2), chain.at(-1), point) <= 0) chain.pop();
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return [...buildChain(sorted), ...buildChain(sorted.reverse())];
}

function listBoxShadowPoints({ x, y, z, w, h, d }, slide) {
  const base = y - h / 2;
  const top = y + h / 2;
  if (top <= 0 || base > MAX_CASTER_BASE) return null;
  const corners = [[-w, -d], [w, -d], [w, d], [-w, d]];
  return [Math.max(0, base), top].flatMap((height) => corners.map(([cw, cd]) => (
    { x: x + cw / 2 + slide.x * height, z: z + cd / 2 + slide.z * height }
  )));
}

function listTreeShadowPoints({ x, z, scale = 1, kind = 'pine' }, slide) {
  const crown = TREE_CROWNS[kind] ?? TREE_CROWNS.pine;
  const height = crown.height * scale;
  return [[TREE_TRUNK_RADIUS, 0], [crown.radius, height]].flatMap(([radius, at]) => (
    Array.from({ length: 8 }, (_, i) => ({
      x: x + Math.cos((i / 8) * Math.PI * 2) * radius * scale + slide.x * at,
      z: z + Math.sin((i / 8) * Math.PI * 2) * radius * scale + slide.z * at,
    }))
  ));
}

export function computeGroundShadows(mapData, sunDirection) {
  const half = mapData.size / 2;
  const slide = { x: -sunDirection.x / sunDirection.y, z: -sunDirection.z / sunDirection.y };
  const clamp = (value) => Math.max(-half, Math.min(half, value));
  const casters = [
    ...(mapData.obstacles ?? []).map((obstacle) => listBoxShadowPoints(obstacle, slide)),
    ...(mapData.trees ?? []).map((tree) => listTreeShadowPoints(tree, slide)),
  ];
  return casters.filter(Boolean).map((points) => ({
    points: buildConvexHull(points.map((p) => ({ x: clamp(p.x), z: clamp(p.z) }))),
  }));
}

const toRgba = (hex, alpha) => `rgba(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255}, ${alpha})`;

function fillIrregularBlob(ctx, rand, x, y, radius, color) {
  const outline = Array.from({ length: STAIN_CORNERS }, () => 0.55 + rand() * 0.7);
  ctx.fillStyle = color;
  // Camadas encolhidas somam opacidade no centro e deixam a borda suave.
  for (const shrink of [1.25, 1.1, 0.95, 0.8, 0.65]) {
    ctx.beginPath();
    outline.forEach((reach, i) => {
      const angle = (i / STAIN_CORNERS) * Math.PI * 2;
      ctx.lineTo(x + Math.cos(angle) * radius * reach * shrink, y + Math.sin(angle) * radius * reach * shrink);
    });
    ctx.fill();
  }
}

function paintStains(ctx, visual) {
  const rand = mulberry32(1201);
  const ground = visual.hemisphere.ground;
  const gray = ((ground >> 16) + ((ground >> 8) & 255) + (ground & 255)) / 3;
  const mute = (shift) => Math.round((((ground >> shift) & 255) + gray) / 2);
  const tones = [(mute(16) << 16) | (mute(8) << 8) | mute(0), NEUTRAL_LIGHT];
  for (let i = 0; i < STAIN_COUNT; i++) {
    const color = toRgba(tones[i % tones.length], 0.012 + rand() * 0.014);
    const x = rand() * TEXTURE_SIZE;
    const y = rand() * TEXTURE_SIZE;
    for (let blob = 0; blob < 3; blob++) {
      fillIrregularBlob(ctx, rand, x + (rand() - 0.5) * 90, y + (rand() - 0.5) * 90, 18 + rand() * 40, color);
    }
  }
}

function paintTrails(ctx, spawns, toPixel, pixelsPerMeter) {
  const rand = mulberry32(1202);
  const center = TEXTURE_SIZE / 2;
  ctx.lineCap = 'round';
  for (const spawn of spawns ?? []) {
    const bendX = (rand() - 0.5) * 260;
    const bendY = (rand() - 0.5) * 260;
    for (const [width, alpha] of [[3.4, 0.08], [1.6, 0.1]]) {
      const startX = toPixel(spawn.x);
      const startY = toPixel(spawn.z);
      ctx.strokeStyle = `rgba(255, 232, 190, ${alpha})`;
      ctx.lineWidth = width * pixelsPerMeter;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo((startX + center) / 2 + bendX, (startY + center) / 2 + bendY, center, center);
      ctx.stroke();
    }
  }
}

function paintWallEdges(ctx, width) {
  const s = TEXTURE_SIZE;
  const sides = [
    [0, 0, 0, width, 0, 0, s, width], [0, s, 0, s - width, 0, s - width, s, width],
    [0, 0, width, 0, 0, 0, width, s], [s, 0, s - width, 0, s - width, 0, width, s],
  ];
  for (const [x0, y0, x1, y1, ...rect] of sides) {
    const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
    gradient.addColorStop(0, 'rgba(8, 10, 26, 0.5)');
    gradient.addColorStop(1, 'rgba(8, 10, 26, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(...rect);
  }
}

// As sombras vão opacas para uma camada própria, para a sobreposição não escurecer em dobro.
function paintShadows(ctx, shadows, toPixel) {
  const layer = createCanvas(TEXTURE_SIZE, TEXTURE_SIZE);
  const layerCtx = layer.getContext('2d');
  layerCtx.fillStyle = '#0a0e2c';
  for (const { points } of shadows) {
    layerCtx.beginPath();
    for (const point of points) layerCtx.lineTo(toPixel(point.x), toPixel(point.z));
    layerCtx.fill();
  }
  ctx.globalAlpha = SHADOW_ALPHA;
  ctx.drawImage(layer, 0, 0);
  ctx.globalAlpha = 1;
}

export function createGroundDetailTexture(mapData, visual) {
  if (typeof document === 'undefined') return null;
  const canvas = createCanvas(TEXTURE_SIZE, TEXTURE_SIZE);
  const ctx = canvas.getContext('2d');
  const pixelsPerMeter = TEXTURE_SIZE / mapData.size;
  const toPixel = (meters) => (meters + mapData.size / 2) * pixelsPerMeter;
  paintStains(ctx, visual);
  paintTrails(ctx, mapData.spawns, toPixel, pixelsPerMeter);
  paintWallEdges(ctx, EDGE_WIDTH_METERS * pixelsPerMeter);
  paintShadows(ctx, computeGroundShadows(mapData, visual.sun.direction), toPixel);
  // As UVs do piso contam ladrilhos de 2,6 m; a repetição as converte para o mapa inteiro.
  const repeat = TEXTURE_TILE / mapData.size;
  return configureRetroTexture(canvas, repeat, repeat);
}
