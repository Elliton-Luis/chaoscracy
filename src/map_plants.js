// Cacto e palmeira low-poly. O tronco vem primeiro na lista: é a parte que para tiro.
import * as THREE from 'three';

const PALM_TILT = 0.13;
const PALM_TRUNK_HEIGHT = 4.6;
const PALM_LEAF_COUNT = 6;
const PALM_LEAF_REACH = 1.25;
const PALM_LEAF_DROOP = 0.3;

export function createPlantShapes() {
  return {
    cactusTrunk: new THREE.CylinderGeometry(0.34, 0.42, 4.5, 6),
    cactusElbow: new THREE.CylinderGeometry(0.2, 0.2, 0.8, 6).rotateZ(Math.PI / 2),
    cactusArm: new THREE.CylinderGeometry(0.2, 0.22, 1.5, 6),
    palmTrunk: new THREE.CylinderGeometry(0.24, 0.42, PALM_TRUNK_HEIGHT, 6),
    // Cone achatado e deitado: uma folha que afina para a ponta.
    palmLeaf: new THREE.ConeGeometry(0.45, 2.6, 4).rotateZ(-Math.PI / 2).scale(1, 0.18, 1),
  };
}

// Giro tirado da posição: igual no host e no convidado, diferente entre plantas vizinhas.
const turnOf = ({ x, z }) => (x * 12.9 + z * 7.3) % (Math.PI * 2);

function placePart(tree, shape, material, { side = 0, height, yaw, roll = 0 }) {
  const scale = tree.scale ?? 1;
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(tree.x + Math.cos(yaw) * side * scale, height * scale, tree.z - Math.sin(yaw) * side * scale);
  mesh.rotation.set(0, yaw, roll, 'YXZ');
  mesh.scale.setScalar(scale);
  return mesh;
}

function createCactus(tree, shapes, materials) {
  const yaw = turnOf(tree);
  const part = (shape, side, height) => placePart(tree, shape, materials.foliage, { side, height, yaw });
  return [
    part(shapes.cactusTrunk, 0, 2.25),
    part(shapes.cactusElbow, -0.65, 2.1),
    part(shapes.cactusArm, -0.98, 2.75),
    part(shapes.cactusElbow, 0.65, 2.8),
    part(shapes.cactusArm, 0.98, 3.45),
  ];
}

function createPalm(tree, shapes, materials) {
  const yaw = turnOf(tree);
  const half = PALM_TRUNK_HEIGHT / 2;
  const lean = Math.sin(PALM_TILT) * half;
  const trunk = placePart(tree, shapes.palmTrunk, materials.bark,
    { side: lean, height: Math.cos(PALM_TILT) * half, yaw, roll: -PALM_TILT });
  const crownHeight = Math.cos(PALM_TILT) * PALM_TRUNK_HEIGHT;
  const scale = tree.scale ?? 1;
  const top = { ...tree, x: tree.x + Math.cos(yaw) * lean * 2 * scale, z: tree.z - Math.sin(yaw) * lean * 2 * scale };
  const leaves = Array.from({ length: PALM_LEAF_COUNT }, (_, i) => {
    const turn = yaw + (i / PALM_LEAF_COUNT) * Math.PI * 2;
    return placePart(top, shapes.palmLeaf, materials.foliage,
      { side: PALM_LEAF_REACH, height: crownHeight - 0.25, yaw: turn, roll: -PALM_LEAF_DROOP });
  });
  return [trunk, ...leaves];
}

const BUILDERS = { cactus: createCactus, palm: createPalm };

export const isPlant = (tree) => Object.hasOwn(BUILDERS, tree.kind ?? '');

export const createPlant = (tree, shapes, materials) => BUILDERS[tree.kind](tree, shapes, materials);
