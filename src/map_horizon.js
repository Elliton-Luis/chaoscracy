// Horizonte estático (silhuetas e nuvens) preso ao domo do céu: 2 draw calls.

import * as THREE from 'three';
import { mulberry32 } from './textures.js';

const SILHOUETTE_RADIUS = 1.15;
const CLOUD_RADIUS = 1.2;
const BASE_HEIGHT = -12;
const CLOUD_COUNT = 14;
const PUFFS_PER_CLOUD = 4;
const SNOW_LINE = 0.19;

// Cada camada é uma lista de formas [ângulo inicial, ângulo final, altura esquerda, altura direita] em frações.
function buildRidge(rand, segments, heightAt) {
  const heights = Array.from({ length: segments }, (_, i) => heightAt(i / segments, rand));
  return heights.map((height, i) => [i / segments, (i + 1) / segments, height, heights[(i + 1) % segments]]);
}

function buildBlocks(rand, count, minHeight, maxHeight, fill) {
  return Array.from({ length: count }, (_, i) => {
    const height = minHeight + rand() * (maxHeight - minHeight);
    return [i / count, (i + fill) / count, height, height];
  });
}

function buildPines(rand, count, minHeight, maxHeight) {
  return Array.from({ length: count }, (_, i) => {
    const height = minHeight + rand() * (maxHeight - minHeight);
    const middle = (i + 0.5) / count;
    return [[(i - 0.2) / count, middle, 0.02, height], [middle, (i + 1.2) / count, height, 0.02]];
  }).flat();
}

// Mastro, lança curta, contrapeso, tirante no topo, cabo e carga.
function buildCranes(rand, count) {
  return Array.from({ length: count }, (_, i) => {
    const at = (i + rand() * 0.4) / count;
    const top = 0.2 + rand() * 0.07;
    const jib = top - 0.014;
    return [
      [at, at + 0.007, top, top],
      [at - 0.011, at + 0.033, top, top, jib],
      [at - 0.011, at - 0.003, jib, jib, jib - 0.022],
      [at - 0.003, at + 0.0035, top, top + 0.04, top],
      [at + 0.0035, at + 0.012, top + 0.04, top, top],
      [at + 0.028, at + 0.0295, jib, jib, jib - 0.055],
      [at + 0.024, at + 0.0335, jib - 0.055, jib - 0.055, jib - 0.08],
    ];
  }).flat();
}

const SILHOUETTES = {
  mountains: {
    color: 0x35418a,
    build: (rand) => [
      buildRidge(rand, 36, (_, r) => 0.14 + r() * 0.17),
      buildRidge(rand, 48, (_, r) => 0.07 + r() * 0.08),
    ],
  },
  dunes: {
    color: 0xc4661f,
    build: (rand) => [
      buildRidge(rand, 72, (t) => 0.13 + Math.sin(t * Math.PI * 14) * 0.045 + Math.sin(t * Math.PI * 6) * 0.025),
      buildRidge(rand, 72, (t) => 0.08 + Math.sin(t * Math.PI * 22 + 2) * 0.03),
    ],
  },
  forest: {
    color: 0x10603c,
    build: (rand) => [buildPines(rand, 90, 0.13, 0.23), buildPines(rand, 110, 0.07, 0.15)],
  },
  city: {
    color: 0x2d2670,
    build: (rand) => [buildBlocks(rand, 56, 0.09, 0.29, 0.86), buildBlocks(rand, 74, 0.05, 0.16, 0.78)],
  },
  harbor: {
    color: 0x14486c,
    build: (rand) => [buildCranes(rand, 8), buildBlocks(rand, 64, 0.05, 0.12, 0.92)],
  },
};

function createMesh(positions, colors) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  return new THREE.Mesh(geometry, material);
}

function createSilhouettes(visual, mapSize, rand) {
  const { color, build } = SILHOUETTES[visual.silhouette];
  const haze = new THREE.Color(visual.sky.horizon);
  const positions = [];
  const colors = [];
  build(rand).forEach((shapes, layer) => {
    // Camada 0 é a distante: mais alta e mais lavada pela cor do horizonte.
    const radius = mapSize * SILHOUETTE_RADIUS * (layer === 0 ? 1.07 : 1);
    const body = new THREE.Color(color).lerp(haze, layer === 0 ? 0.5 : 0.18);
    const foot = body.clone().lerp(haze, 0.45);
    const snow = body.clone().lerp(new THREE.Color(0xffffff), 0.8);
    const vertex = (turn, height, tint) => {
      positions.push(Math.cos(turn * Math.PI * 2) * radius, height, Math.sin(turn * Math.PI * 2) * radius);
      colors.push(tint.r, tint.g, tint.b);
    };
    const tintAt = (height) => (visual.silhouette === 'mountains' && height > radius * SNOW_LINE ? snow : body);
    for (const [a0, a1, h0, h1, floor] of shapes) {
      const bottom = floor === undefined ? BASE_HEIGHT : floor * radius;
      const low = [a0, a1].map((turn) => [turn, bottom, floor === undefined ? foot : body]);
      const high = [[a0, h0 * radius, tintAt(h0 * radius)], [a1, h1 * radius, tintAt(h1 * radius)]];
      for (const corner of [low[0], low[1], high[1], low[0], high[1], high[0]]) vertex(...corner);
    }
  });
  return createMesh(positions, colors);
}

function createClouds(visual, mapSize, rand) {
  const puff = new THREE.IcosahedronGeometry(1, 0);
  const shape = puff.attributes.position;
  const light = new THREE.Color(visual.clouds);
  const shade = light.clone().lerp(new THREE.Color(visual.sky.top), 0.3);
  const tint = new THREE.Color();
  const positions = [];
  const colors = [];
  for (let cloud = 0; cloud < CLOUD_COUNT; cloud++) {
    const angle = ((cloud + rand() * 0.6) / CLOUD_COUNT) * Math.PI * 2;
    const height = mapSize * (0.34 + rand() * 0.28);
    const scale = mapSize * (0.035 + rand() * 0.025);
    for (let i = 0; i < PUFFS_PER_CLOUD; i++) {
      const spread = (i - (PUFFS_PER_CLOUD - 1) / 2) * scale * 1.1;
      const size = scale * (i === 1 || i === 2 ? 1.2 : 0.8);
      const x = Math.cos(angle) * mapSize * CLOUD_RADIUS - Math.sin(angle) * spread;
      const z = Math.sin(angle) * mapSize * CLOUD_RADIUS + Math.cos(angle) * spread;
      for (let v = 0; v < shape.count; v++) {
        // Base achatada dá o formato de nuvem de desenho.
        positions.push(x + shape.getX(v) * size, height + Math.max(-0.2, shape.getY(v)) * size * 0.75, z + shape.getZ(v) * size);
        tint.copy(shade).lerp(light, Math.max(0, Math.min(1, shape.getY(v) + 0.6)));
        colors.push(tint.r, tint.g, tint.b);
      }
    }
  }
  puff.dispose();
  return createMesh(positions, colors);
}

export function createHorizon(visual, mapSize) {
  const rand = mulberry32(1301);
  const horizon = new THREE.Group();
  horizon.add(createSilhouettes(visual, mapSize, rand), createClouds(visual, mapSize, rand));
  return horizon;
}
