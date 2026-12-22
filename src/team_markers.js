import * as THREE from 'three';
import { areAllies } from './teams.js';
import { teamColor } from './team_view.js';

const ALLY_RADIUS = 0.22;
const RIVAL_RADIUS = 0.24;
const RIVAL_LENGTH = 0.4;
const MARKER_HEIGHT = 2.5;
const MARKER_CROUCH_HEIGHT = 1.8;
// Ponta logo acima da placa de nome (topo em 2,29 em pé; agachado, o modelo encolhe para 0,78).
const RIVAL_TIP_HEIGHT = 2.32;
const RIVAL_CROUCH_TIP_HEIGHT = 1.82;

// Losango nos aliados, através das paredes; triângulo invertido nos rivais, escondido por elas.
export class TeamMarkers {
  constructor(parent) {
    this.parent = parent;
    this.allyGeometry = new THREE.OctahedronGeometry(ALLY_RADIUS, 0);
    this.rivalGeometry = new THREE.ConeGeometry(RIVAL_RADIUS, RIVAL_LENGTH, 4);
    this.rivalGeometry.rotateX(Math.PI);
    this.allyMaterial = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, fog: false });
    // Com névoa: o marcador não mostra quem ela esconde.
    this.rivalMaterial = new THREE.MeshBasicMaterial({ fog: true });
    this.meshes = [];
  }

  update(players, localPlayer, teamState) {
    let used = 0;
    const localTeam = localPlayer?.teamId;
    if (teamState && localTeam != null) {
      this.allyMaterial.color.setHex(teamColor(teamState, localTeam).hex);
      this.rivalMaterial.color.setHex(teamColor(teamState, 1 - localTeam).hex);
      for (const player of players.values()) {
        if (player.id === localPlayer.id || player.isDummy || !player.alive || player.teamId == null) continue;
        const ally = areAllies(localPlayer, player);
        if (!ally && (player.chaosInvisible || player.cloakInvisible || player.inSight === false)) continue;
        this._place(this._meshAt(used++), player, ally);
      }
    }
    for (let index = used; index < this.meshes.length; index++) this.meshes[index].visible = false;
  }

  // Um recurso sem mesh no momento escapa da varredura do World.
  dispose() {
    for (const resource of [this.allyGeometry, this.rivalGeometry, this.allyMaterial, this.rivalMaterial]) resource.dispose();
  }

  _meshAt(index) {
    if (!this.meshes[index]) {
      this.meshes[index] = new THREE.Mesh(this.allyGeometry, this.allyMaterial);
      this.parent.add(this.meshes[index]);
    }
    return this.meshes[index];
  }

  _place(mesh, player, ally) {
    mesh.geometry = ally ? this.allyGeometry : this.rivalGeometry;
    mesh.material = ally ? this.allyMaterial : this.rivalMaterial;
    mesh.renderOrder = ally ? 21 : 0;
    mesh.visible = true;
    mesh.position.set(player.x, player.y + this._heightOf(player, ally), player.z);
  }

  _heightOf(player, ally) {
    if (ally) return (player.crouching ? MARKER_CROUCH_HEIGHT : MARKER_HEIGHT) * (player.chaosBodyScale ?? 1);
    // Como a placa de nome, não acompanha a regra de tamanho do corpo.
    return (player.crouching ? RIVAL_CROUCH_TIP_HEIGHT : RIVAL_TIP_HEIGHT) + RIVAL_LENGTH / 2;
  }
}
