// Malhas da polo, do fone, da bandana, do gorro, da mochila e dos óculos redondos.
// Só aparência: nenhuma peça entra nas malhas de acerto.

import * as THREE from 'three';

// Afastamento entre faces sobrepostas, para não haver cintilação.
const SURFACE_GAP = 0.006;
const BUTTON_COLOR = 0x3f3f46;
const HEADPHONE_BAND_COLOR = 0x1f2937;
const HEADPHONE_CUP_COLOR = 0xf97316;
const BANDANA_COLOR = 0x14b8a6;
const BEANIE_COLOR = 0xeadfc8;
const BEANIE_TRIM_COLOR = 0xb9783f;
const BEANIE_EAR_CENTER_COLOR = 0xe3a3a0;
const BACKPACK_COLOR = 0x475569;
const BACKPACK_DETAIL_COLOR = 0x1e293b;
const GLASSES_FRAME_COLOR = 0x78350f;
const GLASSES_LENS_COLOR = 0xbae6fd;

function addBox(parent, material, size, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

export function addPoloDetails({ body, leftArm, rightArm }, trimColor, createMaterial, { buttons, stripe }) {
  const trim = createMaterial(trimColor);
  if (stripe) addPoloStripe(body, trim);
  addPoloCollar(body, trim);
  if (buttons) addPoloButtons(body, createMaterial(BUTTON_COLOR));
  addBox(leftArm, trim, [0.152, 0.05, 0.172], [0, -0.425 - SURFACE_GAP, 0]);
  // Mesma inclinação da manga direita, na ponta do punho.
  const rightCuff = addBox(rightArm, trim, [0.152, 0.05, 0.162], [0, -0.068 - SURFACE_GAP / 4, -0.388 - 2 * SURFACE_GAP]);
  rightCuff.rotation.x = Math.PI / 2 - 0.15;
}

function addPoloStripe(body, trim) {
  addBox(body, trim, [0.475, 0.07, 0.3], [0, 1.18, 0]);
}

function addPoloCollar(body, trim) {
  addBox(body, trim, [0.3 - 2 * SURFACE_GAP, 0.05, 0.04], [0, 1.415 + SURFACE_GAP, 0.12 + SURFACE_GAP]);
  for (const side of [-1, 1]) {
    const flap = addBox(body, trim, [0.11, 0.055, 0.03], [side * 0.068, 1.385, -0.15 - SURFACE_GAP]);
    flap.rotation.z = side * 0.35;
  }
}

function addPoloButtons(body, material) {
  for (const height of [1.325, 1.26]) {
    addBox(body, material, [0.025, 0.025, 0.015], [0, height, -0.152]);
  }
}

export function addHeadphones(head, createMaterial, cupColor = HEADPHONE_CUP_COLOR) {
  const band = createMaterial(HEADPHONE_BAND_COLOR);
  const cup = createMaterial(cupColor);
  addBox(head, band, [0.37 - 2 * SURFACE_GAP, 0.035, 0.05], [0, 0.22, 0]);
  for (const side of [-1, 1]) {
    addBox(head, band, [0.025, 0.21, 0.05 - 2 * SURFACE_GAP], [side * 0.175, 0.12, 0]);
    addBox(head, cup, [0.06, 0.13, 0.11], [side * 0.185, 0, 0]);
  }
}

export function addBandana(head, createMaterial, clothColor = BANDANA_COLOR) {
  const cloth = createMaterial(clothColor);
  addBox(head, cloth, [0.35, 0.055, 0.35], [0, 0.09, 0]);
  addBox(head, cloth, [0.09, 0.065, 0.05], [0, 0.09, 0.19]);
  for (const side of [-1, 1]) {
    const tail = addBox(head, cloth, [0.04, 0.13, 0.02], [side * 0.035, 0.01, 0.195 + (side > 0 ? SURFACE_GAP : 0)]);
    tail.rotation.z = side * 0.3;
  }
}

// A barra termina acima da alça do tapa-olho, para o rosto inteiro ficar à mostra.
export function addBearBeanie(head, createMaterial, knitColor = BEANIE_COLOR) {
  const knit = createMaterial(knitColor);
  const trim = createMaterial(BEANIE_TRIM_COLOR);
  addBeanieCrown(head, knit, trim);
  addBeanieEars(head, trim, createMaterial(BEANIE_EAR_CENTER_COLOR));
  addBeanieFlaps(head, knit, trim);
}

function addBeanieCrown(head, knit, trim) {
  addBox(head, trim, [0.35, 0.055, 0.35], [0, 0.1175, 0]);
  addBox(head, knit, [0.33, 0.09, 0.33], [0, 0.19, 0]);
  addBox(head, knit, [0.27, 0.035, 0.27], [0, 0.2525, 0]);
  for (const height of [0.17, 0.207]) addBox(head, trim, [0.33 + 2 * SURFACE_GAP, 0.012, 0.33 + 2 * SURFACE_GAP], [0, height, 0]);
}

function addBeanieEars(head, fur, center) {
  for (const side of [-1, 1]) {
    addDisc(head, fur, { radius: 0.072, thickness: 0.05 }, [side * 0.18, 0.225, 0]);
    // Mais grosso que a orelha, para o centro aparecer na frente e atrás.
    addDisc(head, center, { radius: 0.038, thickness: 0.058 }, [side * 0.188, 0.228, 0]);
  }
}

// As abas começam atrás das hastes dos óculos.
function addBeanieFlaps(head, knit, trim) {
  for (const side of [-1, 1]) {
    addBox(head, knit, [0.022, 0.1, 0.11], [side * (0.164 - SURFACE_GAP), 0.045, 0.05]);
    addBox(head, trim, [0.014, 0.105, 0.014], [side * 0.164, -0.055, 0.05]);
    const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), trim);
    pompom.position.set(side * 0.164, -0.12, 0.05);
    head.add(pompom);
  }
}

function addDisc(parent, material, { radius, thickness }, position) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 16), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(...position);
  parent.add(mesh);
}

export function addBackpack(body, createMaterial, fabricColor = BACKPACK_COLOR) {
  const fabric = createMaterial(fabricColor);
  const detail = createMaterial(BACKPACK_DETAIL_COLOR);
  addBox(body, fabric, [0.36, 0.44, 0.16], [0, 1.12, 0.225]);
  addBox(body, detail, [0.27, 0.17, 0.05], [0, 1.02, 0.325]);
  for (const side of [-1, 1]) {
    addBox(body, detail, [0.06, 0.48, 0.025], [side * 0.15, 1.17, -0.166]);
    addBox(body, detail, [0.06 - 2 * SURFACE_GAP, 0.03, 0.34], [side * 0.15, 1.42, -0.005]);
  }
}

export function addRoundGlasses(head, createMaterial, frameColor = GLASSES_FRAME_COLOR) {
  const frame = createMaterial(frameColor);
  const lens = new THREE.MeshBasicMaterial({
    color: GLASSES_LENS_COLOR, transparent: true, opacity: 0.35, depthWrite: false,
  });
  addBox(head, frame, [0.04, 0.008, 0.008], [0, 0.03, -0.172]);
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.006, 6, 16), frame);
    rim.position.set(side * 0.065, 0.02, -0.172);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), lens);
    glass.position.set(side * 0.065, 0.02, -0.17);
    glass.rotation.y = Math.PI;
    head.add(rim, glass);
    addBox(head, frame, [0.055, 0.008, 0.008], [side * 0.132, 0.03, -0.17]);
    addBox(head, frame, [0.008, 0.008, 0.16], [side * 0.157, 0.03 - SURFACE_GAP, -0.092]);
  }
}
