import * as THREE from 'three';
import { teamColor } from './team_view.js';
import { ZONE_RADIUS } from './zone_round.js';

const COLOR_FREE = 0xffffff;
const COLOR_MINE = 0x22c55e;
const COLOR_OTHER = 0xef4444;
const COLOR_CONTESTED = 0xfacc15;
const RING_WIDTH = 0.3;
const RING_LIFT = 0.06;
const COLUMN_HEIGHT = 12;
const COLUMN_OPACITY = 0.16;
const NEXT_OPACITY = 0.08;
const DIAMOND_RADIUS = 0.45;
const DIAMOND_HEIGHT = 4.5;
const CONTESTED_BLINK_MS = 250;

function zoneColor({ contested, holderId, holderTeam }, localId, teamState) {
  if (contested) return COLOR_CONTESTED;
  if (teamState) return holderTeam === null ? COLOR_FREE : teamColor(teamState, holderTeam).hex;
  if (holderId === null) return COLOR_FREE;
  return holderId === localId ? COLOR_MINE : COLOR_OTHER;
}

// Anel, coluna e losango da zona, mais a coluna fraca do próximo lugar.
export class ZoneMarker {
  constructor(parent) {
    const column = new THREE.CylinderGeometry(ZONE_RADIUS, ZONE_RADIUS, COLUMN_HEIGHT, 32, 1, true);
    column.translate(0, COLUMN_HEIGHT / 2, 0);
    const ring = new THREE.RingGeometry(ZONE_RADIUS - RING_WIDTH, ZONE_RADIUS, 48);
    ring.rotateX(-Math.PI / 2);
    ring.translate(0, RING_LIFT, 0);
    const diamond = new THREE.OctahedronGeometry(DIAMOND_RADIUS, 0);
    diamond.translate(0, DIAMOND_HEIGHT, 0);
    this.ring = this._addMesh(parent, ring, {});
    this.column = this._addMesh(parent, column, { opacity: COLUMN_OPACITY });
    this.diamond = this._addMesh(parent, diamond, { depthTest: false });
    this.diamond.renderOrder = 21;
    this.nextColumn = this._addMesh(parent, column, { opacity: NEXT_OPACITY });
  }

  _addMesh(parent, geometry, options) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      // forceSinglePass: transparente com dois lados custaria duas draw calls.
      side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, fog: false,
      transparent: options.opacity !== undefined, ...options,
    }));
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  }

  update(state, localId, teamState = null, now = 0) {
    const zone = state?.zone;
    this._place(this.ring, zone);
    this._place(this.column, zone);
    this._place(this.diamond, zone);
    this._place(this.nextColumn, zone && state.next);
    if (!zone) return;
    // Só com times: o amarelo parado se confunde com o time Âmbar.
    if (teamState && state.contested && Math.floor(now / CONTESTED_BLINK_MS) % 2) {
      this.column.visible = this.diamond.visible = false;
    }
    const color = zoneColor(state, localId, teamState);
    this.ring.material.color.setHex(color);
    this.column.material.color.setHex(color);
    this.diamond.material.color.setHex(color);
  }

  _place(mesh, point) {
    mesh.visible = Boolean(point);
    if (point) mesh.position.set(point.x, point.y, point.z);
  }
}
