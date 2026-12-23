// O brilho em estrela da careca.

import * as THREE from 'three';

let cachedGlintTexture = null;
function getGlintTexture() {
  if (cachedGlintTexture || typeof document === 'undefined') return cachedGlintTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(16, 0);
  for (const [x, y] of [[19, 13], [32, 16], [19, 19], [16, 32], [13, 19], [0, 16], [13, 13]]) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
  cachedGlintTexture = new THREE.CanvasTexture(canvas);
  cachedGlintTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedGlintTexture;
}

// Um desenho sobre a careca; não é luz e não ilumina o cenário.
export function createGlint() {
  const material = new THREE.SpriteMaterial({ map: getGlintTexture(), transparent: true, depthWrite: false });
  const glint = new THREE.Sprite(material);
  glint.position.set(-0.07, 0.19, -0.11);
  glint.scale.set(0.11, 0.11, 1);
  glint.visible = false;
  return glint;
}
