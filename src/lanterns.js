import * as THREE from 'three';
import { PLAYER } from './config.js';

// Apagão: um único foco real (o do jogador local); os outros são malhas que brilham, sem criar luz.
const LANTERN_COLOR = 0xffedb5;
const LANTERN_RANGE = 40;
const LANTERN_INTENSITY = 28;
const BEAM_LENGTH = 2;
const BEAM_RADIUS = 0.3;
const BEAM_OPACITY = 0.3;
// Cosseno entre o facho e a direção da câmera: começa a apagar no primeiro e some no segundo.
const BEAM_FADE_START = 0.2;
const BEAM_FADE_END = 0.8;
// Lanterna na mão: ao lado e à frente do rosto, mais afastada com Cabeção.
const HAND_HEIGHT = 1.35;
const HAND_SIDE = 0.42;
const HAND_FORWARD = -0.4;
const HAND_HEAD_GROWTH = 0.3;
// O brilho mantém o tamanho na tela a partir desta distância; no máximo, fica mais estreito que o corpo.
const GLOW_FULL_SIZE_DISTANCE = 8;
const GLOW_MAX_SCALE = 3.5;

export class Lanterns {
  constructor(scene) {
    this.scene = scene;
    this.spot = new THREE.SpotLight(LANTERN_COLOR, 0, LANTERN_RANGE, Math.PI / 6, 0.5, 1);
    this.spot.castShadow = false;
    scene.add(this.spot, this.spot.target);
    this.glows = [];
    this.glowGeometry = new THREE.SphereGeometry(0.08, 8, 6);
    this.beamGeometry = createBeamGeometry();
    this.toCamera = new THREE.Vector3();
    this.beamForward = new THREE.Vector3();
    this.glowMaterial = new THREE.MeshBasicMaterial({ color: LANTERN_COLOR, fog: false, depthTest: true });
    this.beamMaterial = new THREE.MeshBasicMaterial({ color: LANTERN_COLOR, fog: false, depthTest: true, depthWrite: false,
      vertexColors: true, transparent: true, opacity: BEAM_OPACITY, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  }

  update(camera, players) {
    let used = 0;
    for (const player of players) {
      const lit = player.alive && !player.crouching;
      if (player.isLocal) this._aimSpot(camera, lit);
      else if (lit && !player.chaosInvisible && !player.cloakInvisible) this._placeGlow(this._glowAt(used++), player, camera);
    }
    for (; used < this.glows.length; used++) this.glows[used].visible = false;
  }

  dispose() {
    this.scene.remove(this.spot, this.spot.target, ...this.glows);
    for (const glow of this.glows) glow.children[1].material.dispose();
    this.spot.dispose();
    for (const resource of [this.glowGeometry, this.beamGeometry, this.glowMaterial, this.beamMaterial]) resource.dispose();
  }

  _aimSpot(camera, lit) {
    this.spot.intensity = lit ? LANTERN_INTENSITY : 0;
    this.spot.position.copy(camera.position);
    camera.getWorldDirection(this.spot.target.position).add(camera.position);
  }

  _glowAt(index) {
    if (!this.glows[index]) {
      const glow = new THREE.Group();
      // Cada facho tem o próprio material, porque a opacidade depende do ângulo de cada um.
      glow.add(new THREE.Mesh(this.glowGeometry, this.glowMaterial), new THREE.Mesh(this.beamGeometry, this.beamMaterial.clone()));
      glow.rotation.order = 'YXZ';
      this.scene.add(glow);
      this.glows.push(glow);
    }
    return this.glows[index];
  }

  _placeGlow(glow, player, camera) {
    const bodyScale = player.chaosBodyScale ?? 1;
    const side = HAND_SIDE + HAND_HEAD_GROWTH * ((player.chaosHeadScale ?? 1) - 1);
    glow.position.set(player.x, player.y + HAND_HEIGHT * bodyScale, player.z);
    glow.rotation.set(player.pitch, player.yaw, 0);
    const [bulb, beam] = glow.children;
    bulb.position.set(side * bodyScale, 0, HAND_FORWARD * bodyScale);
    beam.position.copy(bulb.position);
    const distanceScale = camera.position.distanceTo(glow.position) / GLOW_FULL_SIZE_DISTANCE;
    bulb.scale.setScalar(THREE.MathUtils.clamp(distanceScale, 1, GLOW_MAX_SCALE));
    this._fadeBeam(glow, beam, camera);
    glow.visible = true;
  }

  // De frente, o facho vira um disco sobre a tela: ali fica só o brilho.
  _fadeBeam(glow, beam, camera) {
    this.beamForward.set(0, 0, -1).applyEuler(glow.rotation);
    this.toCamera.copy(beam.position).applyEuler(glow.rotation).add(glow.position);
    this.toCamera.subVectors(camera.position, this.toCamera).normalize();
    const facing = this.beamForward.dot(this.toCamera);
    const strength = 1 - THREE.MathUtils.smoothstep(facing, BEAM_FADE_START, BEAM_FADE_END);
    beam.material.opacity = BEAM_OPACITY * strength;
    beam.visible = strength > 0;
  }
}

// Com mistura aditiva, a cor preta não aparece: o facho some até a borda larga.
function createBeamGeometry() {
  const geometry = new THREE.ConeGeometry(BEAM_RADIUS, BEAM_LENGTH, 16, 4, true)
    .translate(0, -BEAM_LENGTH / 2, 0).rotateX(Math.PI / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    colors.fill(Math.max(0, 1 + position.getZ(i) / BEAM_LENGTH), i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}
