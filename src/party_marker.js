// Batata sobre o portador, com o tempo, visível através das paredes.

import * as THREE from 'three';

const TEXTURE_SIZE = 128;
const MARKER_SIZE = 1.1;
const MARKER_HEIGHT = 2.8;

export class PartyMarker {
  constructor() {
    this.sprite = null;
    this.seconds = null;
  }

  show(scene, holder, seconds) {
    if (!scene || typeof document === 'undefined') return;
    if (!this.sprite) this._create(scene);
    if (seconds !== this.seconds) this._draw(seconds);
    this.sprite.visible = true;
    this.sprite.position.set(holder.x, holder.y + MARKER_HEIGHT * (holder.chaosBodyScale ?? 1), holder.z);
  }

  hide() {
    if (this.sprite) this.sprite.visible = false;
  }

  _create(scene) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = TEXTURE_SIZE;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: this.texture, depthTest: false, depthWrite: false, fog: false });
    this.sprite = new THREE.Sprite(material);
    this.sprite.scale.set(MARKER_SIZE, MARKER_SIZE, 1);
    this.sprite.renderOrder = 22;
    scene.add(this.sprite);
  }

  _draw(seconds) {
    const context = this.canvas.getContext('2d');
    if (!context) return;
    this.seconds = seconds;
    context.clearRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '64px sans-serif';
    context.fillText('🥔', TEXTURE_SIZE / 2, 40);
    context.font = 'bold 48px sans-serif';
    context.lineWidth = 8;
    context.strokeStyle = '#000';
    context.strokeText(String(seconds), TEXTURE_SIZE / 2, 100);
    context.fillStyle = '#fde047';
    context.fillText(String(seconds), TEXTURE_SIZE / 2, 100);
    this.texture.needsUpdate = true;
  }
}
