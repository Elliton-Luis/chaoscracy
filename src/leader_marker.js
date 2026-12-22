import * as THREE from 'three';

const MARKER_RADIUS = 0.24;
const MARKER_COLOR = 0xffc400;
const MARKER_HEIGHT = 2.5;
const MARKER_CROUCH_HEIGHT = 1.8;
const MARKER_SPIN_MS = 320;

// Marcador dourado que atravessa paredes sobre o líder vivo.
export class LeaderMarker {
  constructor(parent) {
    this.mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(MARKER_RADIUS, 0),
      new THREE.MeshBasicMaterial({ color: MARKER_COLOR, depthTest: false, depthWrite: false, fog: false }),
    );
    this.mesh.renderOrder = 21;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  update(leader, now) {
    this.mesh.visible = Boolean(leader?.alive);
    if (!this.mesh.visible) return;
    const height = (leader.crouching ? MARKER_CROUCH_HEIGHT : MARKER_HEIGHT) * (leader.chaosBodyScale ?? 1);
    this.mesh.position.set(leader.x, leader.y + height, leader.z);
    this.mesh.rotation.y = now / MARKER_SPIN_MS;
  }
}
