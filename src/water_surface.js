// Desenho da água: uma malha para todas as superfícies e o véu azul de quem está com a câmera embaixo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isOverZone } from './water.js';

const TEXTURE_TILE = 2.6;
const TEXTURE_PIXELS = 16;
const SURFACE_COLORS = [[38, 104, 160], [52, 128, 184], [96, 170, 214]];
const SURFACE_OPACITY = 0.66;
const DRIFT_PER_SECOND = 0.03;
const SWAY_PER_SECOND = 0.8;
const SWAY_AMOUNT = 0.05;
const TINT_COLOR = 0x2a6fb0;
const TINT_OPACITY = 0.3;
// Caixa em volta da câmera: maior que o plano de corte próximo.
const TINT_SIZE = 0.6;
const TINT_RENDER_ORDER = 999;

function createRippleTexture() {
  const pixels = new Uint8Array(TEXTURE_PIXELS * TEXTURE_PIXELS * 4);
  for (let row = 0; row < TEXTURE_PIXELS; row++) {
    for (let col = 0; col < TEXTURE_PIXELS; col++) {
      const wave = Math.sin(((col + row * 2) / TEXTURE_PIXELS) * Math.PI * 2) + Math.sin((row / TEXTURE_PIXELS) * Math.PI * 4);
      const color = SURFACE_COLORS[wave > 1 ? 2 : wave > -0.3 ? 1 : 0];
      pixels.set([...color, 255], (row * TEXTURE_PIXELS + col) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, TEXTURE_PIXELS, TEXTURE_PIXELS);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createZonePlane({ minX, maxX, minZ, maxZ, surfaceY }) {
  const plane = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ);
  plane.rotateX(-Math.PI / 2);
  plane.translate((minX + maxX) / 2, surfaceY, (minZ + maxZ) / 2);
  const { position, uv } = plane.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / TEXTURE_TILE, position.getZ(i) / TEXTURE_TILE);
  return plane;
}

function createSurface(zones, texture) {
  const planes = zones.map(createZonePlane);
  const geometry = mergeGeometries(planes);
  for (const plane of planes) plane.dispose();
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map: texture, transparent: true, opacity: SURFACE_OPACITY, depthWrite: false, side: THREE.DoubleSide,
  }));
}

function createTint() {
  const tint = new THREE.Mesh(new THREE.BoxGeometry(TINT_SIZE, TINT_SIZE, TINT_SIZE), new THREE.MeshBasicMaterial({
    color: TINT_COLOR, transparent: true, opacity: TINT_OPACITY, side: THREE.BackSide,
    depthTest: false, depthWrite: false, fog: false,
  }));
  tint.renderOrder = TINT_RENDER_ORDER;
  tint.frustumCulled = false;
  tint.visible = false;
  return tint;
}

export class WaterSurface {
  constructor(waterZones) {
    this.zones = waterZones;
    this.texture = createRippleTexture();
    this.surface = createSurface(waterZones, this.texture);
    this.tint = createTint();
  }

  update(camera, seconds = performance.now() / 1000) {
    const eye = camera.position;
    this.texture.offset.set((seconds * DRIFT_PER_SECOND) % 1, Math.sin(seconds * SWAY_PER_SECOND) * SWAY_AMOUNT);
    this.tint.visible = this.zones.some((zone) => isOverZone(eye, zone) && eye.y < zone.surfaceY);
    this.tint.position.copy(eye);
  }

  dispose() {
    this.texture.dispose();
    for (const mesh of [this.surface, this.tint]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
