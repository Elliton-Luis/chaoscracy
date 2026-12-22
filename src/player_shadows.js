// Sombra redonda sob cada jogador visível, em uma única draw call.

import * as THREE from 'three';
import { DenseInstances } from './render_optimization.js';

const CAPACITY = 64;
const RADIUS = 0.6;
const MAX_HEIGHT = 6;
const SHRINK_AT_MAX_HEIGHT = 0.6;
const LIFT = 0.05;

const _matrix = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _rotation = new THREE.Quaternion();

export class PlayerShadows {
  constructor(parent) {
    const geometry = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({
      color: 0x080a1e, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
    this.mesh.frustumCulled = false;
    this.instances = new DenseInstances(this.mesh);
    parent.add(this.mesh);
  }

  update(players, getGroundBelow) {
    let used = 0;
    for (const player of players.values()) {
      // Sombra de jogador invisível entregaria a posição dele.
      if (!player.alive || player.chaosInvisible || player.cloakInvisible || used === CAPACITY) continue;
      // Jogador remoto não sincroniza `grounded`; `airborne` vem da velocidade vertical recebida.
      const onGround = player.grounded && !player.airborne;
      const groundY = onGround ? player.y + LIFT : getGroundBelow(player).y;
      const height = Math.max(0, player.y - groundY);
      if (height >= MAX_HEIGHT || groundY > player.y + 2 * LIFT) continue;
      const radius = RADIUS * (player.chaosBodyScale ?? 1) * (1 - (height / MAX_HEIGHT) * SHRINK_AT_MAX_HEIGHT);
      _matrix.compose(_position.set(player.x, groundY, player.z), _rotation, _scale.set(radius, 1, radius));
      this.instances.setMatrix(used++, _matrix);
    }
    for (let slot = used; slot < CAPACITY; slot++) this.instances.remove(slot);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
