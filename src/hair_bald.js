// Cabelo de sempre e calvícies: frade, lados, tampo e tiozinho.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addBox } from './cosmetic_accessories.js';
import { addCombStreaks, createTuftGeometry } from './hair_strands.js';

export const GRAY_HAIR_COLOR = 0xa3a3a3;
const GRAY_LENGTH = 0.045;

export function addDefaultHair(head, { hairMaterial, topHidden }) {
  if (!topHidden) addBox(head, hairMaterial, [0.32, 0.1, 0.32], [0, 0.15, 0.005]);
  addBox(head, hairMaterial, [0.316, 0.18, 0.06], [0, 0.01, 0.14]);
}

// Anel deitado: um quadrado com um furo, levantado de "bottom" até "bottom + height".
function addRing(head, material, { width, hole, bottom, height }) {
  const half = width / 2;
  const shape = new THREE.Shape()
    .moveTo(-half, -half).lineTo(half, -half).lineTo(half, half).lineTo(-half, half);
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(geometry, material);
  ring.position.y = bottom;
  head.add(ring);
}

// Coroa baixa, aberta na frente para não tampar os olhos: nuca e laterais até "height".
function addLowCrown(head, material, headId, height) {
  const { panelZ: [front, rear] } = combSides(headId);
  addBox(head, material, [0.322, height, 0.028], [0, height / 2, 0.155]);
  for (const side of [-1, 1]) {
    addBox(head, material, [0.012, height - 0.01, rear - front], [side * 0.1555, height / 2, (front + rear) / 2]);
  }
}

// A volta inteira só existe da testa para cima.
function addCrownRing(head, material, bottom, height) {
  const inner = 0.146;
  const square = new THREE.Path()
    .moveTo(-inner, -inner).lineTo(-inner, inner).lineTo(inner, inner).lineTo(inner, -inner);
  addRing(head, material, { width: 0.318, hole: square, bottom, height });
}

export function addFriarHair(head, { hairMaterial, headId, topHidden }) {
  if (topHidden) {
    addLowCrown(head, hairMaterial, headId, 0.084);
    return;
  }
  if (headId === 'bandana') {
    addLowCrown(head, hairMaterial, headId, 0.056);
    addCrownRing(head, hairMaterial, 0.122, 0.036);
  } else {
    addCrownRing(head, hairMaterial, 0.066, 0.088);
  }
  const tonsure = new THREE.Path().absarc(0, 0, 0.095, 0, Math.PI * 2, true);
  addRing(head, hairMaterial, { width: 0.304, hole: tonsure, bottom: 0.15, height: 0.022 });
}

// Com peça na lateral, o tufo recua para trás dela ou desce para baixo da faixa.
function tuftPlacement(headId) {
  if (headId === 'headphones' || headId === 'bear_beanie') return { x: 0.155, y: 0.03, z: 0.166, radius: 0.045 };
  if (headId === 'bandana') return { x: 0.166, y: -0.022, z: 0.03, radius: 0.056 };
  return { x: 0.166, y: 0.048, z: 0.025, radius: 0.06 };
}

export function addSideTufts(head, { hairMaterial, headId }) {
  const { x, y, z, radius } = tuftPlacement(headId);
  for (const side of [-1, 1]) {
    const tuft = new THREE.Mesh(createTuftGeometry(radius, side), hairMaterial);
    // Estreito para dentro, para sair da lateral em vez de boiar ao lado dela.
    tuft.scale.set(0.7, 0.9, z > 0.1 ? 0.8 : 1.3);
    tuft.position.set(side * x, y, z);
    head.add(tuft);
  }
}

export function addTopBlock(head, { hairMaterial, topHidden }) {
  if (!topHidden) addBox(head, hairMaterial, [0.22, 0.042, 0.25], [0, 0.175, 0.008]);
}

// Onde o cabelo lateral cabe em volta de cada peça. "back" e "panel" são [altura, y] da nuca e
// da lateral; "panelZ" é a faixa da lateral, da têmpora à nuca.
function combSides(headId) {
  const sides = { back: [0.145, 0.002], panel: [0.105, 0.032], panelZ: [0, 0.138], sideburn: true };
  if (headId === 'headphones') return { ...sides, panelZ: [0.066, 0.138], sideburn: false };
  if (headId === 'bear_beanie') return { ...sides, panelZ: [0.114, 0.14] };
  if (headId === 'bandana') return { ...sides, back: [0.125, -0.008], panel: [0.075, 0.017] };
  return sides;
}

// Junta blocos [tamanho, posição] de mesma cor numa malha só, para o personagem ficar leve.
function addBlocks(head, material, blocks) {
  const parts = blocks.map(([size, position]) => new THREE.BoxGeometry(...size).translate(...position));
  head.add(new THREE.Mesh(mergeGeometries(parts), material));
}

export function addCombOver(head, { hairMaterial, createMaterial, headId, topHidden }) {
  const gray = createMaterial(GRAY_HAIR_COLOR);
  const { back, panel: [height, y], panelZ: [front, rear], sideburn } = combSides(headId);
  const grayLength = Math.min(GRAY_LENGTH, (rear - front) / 2);
  const darkLength = rear - front - grayLength;
  const dark = [[[0.322, back[0], 0.028], [0, back[1], 0.155]]];
  // A metade direita do T-800 é metal: lá não nasce cabelo.
  for (const side of headId === 't800_head' ? [-1] : [-1, 1]) {
    // A têmpora grisalha é o começo do próprio cabelo do lado, na mesma espessura.
    const x = side * 0.1555;
    const temple = [[[0.012, height, grayLength], [x, y, front + grayLength / 2]]];
    // A costeleta desce da têmpora, abaixo da haste dos óculos.
    if (sideburn) temple.push([[0.012, 0.05, 0.024], [x, y - height / 2 - 0.025, front + 0.012]]);
    addBlocks(head, gray, temple);
    dark.push([[0.012, height, darkLength], [x, y, rear - darkLength / 2]]);
  }
  addBlocks(head, hairMaterial, dark);
  if (!topHidden) addCombStreaks(head, hairMaterial, { overBandana: headId === 'bandana' });
}
