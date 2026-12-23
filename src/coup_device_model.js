// O Interferidor no chão: um aparelho em caixa, com tela, teclas, antena e lâmpada que pisca.
import * as THREE from 'three';

const PLASTIC = 0xc4c1b5;
const PLASTIC_SHADE = 0x7b786c;
const BEZEL = 0x2b2c28;
const SCREEN = 0xcdd8c4;
const KEY_COLORS = [0xf5f2e6, 0xd9822b, 0x3f8f4a];
const LAMPS = { armed: { color: 0xff3b30, blinkMs: 220 }, dropped: { color: 0xffb020, blinkMs: 600 } };
const ANTENNA_HEIGHT = 0.9;
const LAMP_HEIGHT = 0.5 + ANTENNA_HEIGHT;
const HALO_OPACITY = 0.35;

function addBox(group, [width, height, depth], [x, y, z], color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), new THREE.MeshBasicMaterial({ color }));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function addLamp(group, radius, options) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), new THREE.MeshBasicMaterial({ fog: false, ...options }));
  mesh.position.set(0.36, LAMP_HEIGHT, -0.2);
  group.add(mesh);
  return mesh;
}

export function createDeviceModel() {
  const group = new THREE.Group();
  addBox(group, [1, 0.08, 0.72], [0, 0.04, 0], PLASTIC_SHADE);
  addBox(group, [0.94, 0.38, 0.66], [0, 0.27, 0], PLASTIC);
  addBox(group, [0.46, 0.02, 0.42], [-0.19, 0.47, 0], BEZEL);
  addBox(group, [0.38, 0.02, 0.34], [-0.19, 0.485, 0], SCREEN);
  KEY_COLORS.forEach((color, i) => addBox(group, [0.16, 0.05, 0.1], [0.22, 0.485, i * 0.15 - 0.06], color));
  addBox(group, [0.05, ANTENNA_HEIGHT, 0.05], [0.36, 0.46 + ANTENNA_HEIGHT / 2, -0.2], BEZEL);
  const lamp = addLamp(group, 0.11, {});
  const halo = addLamp(group, 0.34, { transparent: true, opacity: HALO_OPACITY, depthWrite: false });
  return { group, lamp, halo };
}

export function updateDeviceModel({ group, lamp, halo }, point, armed, now) {
  group.visible = Boolean(point);
  if (!point) return;
  group.position.set(point.x, point.y, point.z);
  const { color, blinkMs } = armed ? LAMPS.armed : LAMPS.dropped;
  const lit = Math.floor(now / blinkMs) % 2 === 0;
  halo.visible = lit;
  halo.material.color.setHex(color);
  lamp.material.color.setHex(lit ? color : BEZEL);
}
