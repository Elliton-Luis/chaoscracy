// Posição do modelo na mão ao mirar.
import * as THREE from 'three';
import { WEAPONS } from './config.js';

export const AIM_DEPTH = -0.35;
const AIM_HEIGHT = -0.145;
// Faixa livre abaixo do centro, em fração da altura da tela.
const CLEAR_SCREEN_FRACTION = 0.031;
const CAMERA_NEAR = 0.05;

// Desce o modelo só o bastante para o topo dele não entrar no centro da mira.
export function aimHeightFor(model, weaponId) {
  const config = WEAPONS[weaponId];
  const fov = config?.adsFov || config?.scopeFov || 58;
  const screenHeightAtUnitDepth = 2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  const point = new THREE.Vector3();
  let height = AIM_HEIGHT;
  model.updateMatrixWorld(true);
  model.traverseVisible((part) => {
    const positions = part.isMesh ? part.geometry.getAttribute('position') : null;
    for (let index = 0; index < (positions?.count ?? 0); index++) {
      point.fromBufferAttribute(positions, index).applyMatrix4(part.matrixWorld);
      const depth = -(AIM_DEPTH + point.z);
      if (depth < CAMERA_NEAR) continue;
      height = Math.min(height, -CLEAR_SCREEN_FRACTION * screenHeightAtUnitDepth * depth - point.y);
    }
  });
  return height;
}
