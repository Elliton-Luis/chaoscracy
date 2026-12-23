// Pernas do boneco: calça, short, bermuda e calçado.
// Só aparência: nenhuma peça entra nas malhas de acerto.

import * as THREE from 'three';
import { COSMETICS, DEFAULT_APPEARANCE } from './config.js';
import { pantsDetailColor, pieceColor } from './piece_colors.js';

const HIP_HEIGHT = 0.78;
const HIP_OFFSET = 0.12;
const LEG_LENGTH = 0.64;
const SOCIAL_SHINE_COLOR = 0x52525b;
// Afastamento entre faces sobrepostas, para não haver cintilação.
const SURFACE_GAP = 0.002;

// O valor vem da rede e do perfil salvo: uma lista ou um objeto não pode virar chave.
export function resolvePantsId(value) {
  const known = typeof value === 'string' && Object.hasOwn(COSMETICS.pants, value);
  return known ? value : DEFAULT_APPEARANCE.pants;
}

export function createLegPivots({ pantsId, outfit, colors, skinMaterial, createMaterial }) {
  const piece = pantsId === 'none'
    ? { color: outfit.pantsColor, shoeColor: outfit.shoeColor }
    : COSMETICS.pants[pantsId];
  const style = {
    ...piece,
    color: pieceColor(colors, 'pants', piece.color),
    shoeColor: pieceColor(colors, 'shoes', piece.shoeColor),
    detailColor: pantsDetailColor(colors, piece.detailColor),
  };
  const optional = (color) => (color === undefined ? null : createMaterial(color));
  const materials = {
    cloth: createMaterial(style.color),
    detail: optional(style.detailColor),
    shoe: createMaterial(style.shoeColor),
    sole: optional(style.soleColor),
    shine: style.footwear === 'social' ? createMaterial(SOCIAL_SHINE_COLOR) : null,
    skin: skinMaterial,
  };
  const flashMaterials = [{ mat: materials.cloth, base: style.color }];
  if (materials.detail) flashMaterials.push({ mat: materials.detail, base: style.detailColor });
  return {
    left: createLeg(-1, style, materials),
    right: createLeg(1, style, materials),
    flashMaterials,
  };
}

function createLeg(side, style, materials) {
  const pivot = new THREE.Group();
  pivot.position.set(side * HIP_OFFSET, HIP_HEIGHT, 0);
  const length = style.length ?? LEG_LENGTH;
  addSolid(pivot, materials.cloth, [0.18, length, 0.2], [0, -length / 2, 0]);
  if (length < LEG_LENGTH) {
    addSolid(pivot, materials.skin, [0.15, LEG_LENGTH - length, 0.17], [0, -(length + LEG_LENGTH) / 2, 0]);
  }
  PATTERNS[style.pattern]?.(pivot, side, materials, length);
  addFootwear(pivot, style.footwear, materials);
  return pivot;
}

function addBox(parent, material, size, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

function addSolid(parent, material, size, position) {
  addBox(parent, material, size, position).castShadow = true;
}

const PATTERNS = {
  jeans(pivot, side, { detail }) {
    addBox(pivot, detail, [0.008, 0.62, 0.022], [side * 0.092, -0.32, 0]);
    addBox(pivot, detail, [0.1, 0.1, 0.008], [0, -0.13, 0.102]);
    const pocket = addBox(pivot, detail, [0.085, 0.014, 0.008], [side * 0.035, -0.08, -0.102]);
    pocket.rotation.z = side * 0.55;
  },
  ripped(pivot, side, { cloth, detail }) {
    addBox(pivot, detail, [0.11, 0.055, 0.008], [side * 0.01, -0.34, -0.101]);
    addBox(pivot, cloth, [0.13, 0.008, 0.008], [side * 0.01, -0.33, -0.106]);
    addBox(pivot, cloth, [0.12, 0.008, 0.008], [side * 0.01, -0.352, -0.106]);
  },
  cargo(pivot, side, { cloth, detail }) {
    addBox(pivot, cloth, [0.035, 0.15, 0.13], [side * 0.1, -0.35, 0]);
    addBox(pivot, detail, [0.042, 0.038, 0.14], [side * 0.1, -0.272, 0]);
  },
  plaid(pivot, side, { detail }) {
    for (const height of [-0.12, -0.32, -0.52]) {
      addBox(pivot, detail, [0.184, 0.028, 0.204], [0, height, 0]);
    }
    addBox(pivot, detail, [0.028, 0.636, 0.208], [side * 0.025, -0.32, 0]);
    addBox(pivot, detail, [0.188, 0.636 - 2 * SURFACE_GAP, 0.028], [0, -0.32, 0]);
  },
  sideStripe(pivot, side, { detail }, length) {
    addBox(pivot, detail, [0.008, length - 2 * SURFACE_GAP, 0.055], [side * 0.092, -length / 2, 0]);
  },
  foldedHem(pivot, side, { detail }, length) {
    addBox(pivot, detail, [0.196, 0.055, 0.216], [0, -length + 0.028 + SURFACE_GAP, 0]);
    addBox(pivot, detail, [0.085, 0.014, 0.008], [side * 0.035, -0.08, -0.102]);
  },
  flowers(pivot, side, { detail }) {
    addFlower(pivot, detail, [side * 0.035, -0.1, -0.102], [1, 0]);
    addFlower(pivot, detail, [-side * 0.035, -0.28, -0.102], [1, 0]);
    addFlower(pivot, detail, [0, -0.19, 0.102], [1, 0]);
    addFlower(pivot, detail, [side * 0.092, -0.24, 0], [0, 1]);
  },
};

// `across` diz em que eixo horizontal a flor se abre: x na frente e atrás, z na lateral.
function addFlower(pivot, material, position, [alongX, alongZ]) {
  const petal = (width, height, depth) => [alongX ? width : depth, height, alongZ ? width : depth];
  addBox(pivot, material, petal(0.05, 0.02, 0.008), position);
  addBox(pivot, material, petal(0.02, 0.05, 0.008 + 2 * SURFACE_GAP), position);
}

function addFootwear(pivot, footwear, materials) {
  if (footwear === 'flipFlop') {
    addFlipFlop(pivot, materials);
    return;
  }
  const { shoe, sole, shine } = materials;
  // Com sola, o fundo do calçado fica um pouco acima do fundo dela.
  const lift = sole ? SURFACE_GAP : 0;
  addSolid(pivot, shoe, [0.19, 0.14 - 2 * lift, 0.27], [0, -0.71 + lift, -0.03]);
  if (sole) addBox(pivot, sole, [0.198, 0.034, 0.282], [0, -0.763, -0.03]);
  if (footwear === 'boot') addSolid(pivot, shoe, [0.2, 0.12, 0.218], [0, -0.6, 0]);
  if (shine) addBox(pivot, shine, [0.11, 0.012, 0.06], [0, -0.637, -0.11]);
}

function addFlipFlop(pivot, { shoe, skin }) {
  addSolid(pivot, shoe, [0.19, 0.046, 0.27], [0, -0.757, -0.03]);
  addSolid(pivot, skin, [0.15 - 2 * SURFACE_GAP, 0.098, 0.22], [0, -0.686, -0.02]);
  addBox(pivot, shoe, [0.158, 0.018, 0.035], [0, -0.634, -0.07]);
}
