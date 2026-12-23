// Desenhos dos fios: o fio único dos estilos "strand_*", as mechas do tiozinho e os fios curtos.
// Cada fio é um tubo só, para nunca parecer dois.

import * as THREE from 'three';
import { addBox } from './cosmetic_accessories.js';

const HEAD_TOP = 0.16;
const STRAND_RADIUS = 0.0075;
const SPARSE_RADIUS = 0.006;
export const ELASTIC_COLOR = 0x14b8a6;

// "root" é o ponto da cabeça onde o fio nasce; "path" parte dele. Nenhum fio cruza o meio do alto
// (z perto de zero), onde passa o arco do fone. "sway" é o eixo do balanço que não entra na cabeça.
const STRANDS = {
  strand_wavy: {
    root: [0, HEAD_TOP, -0.075], sway: 'z',
    path: [[0, 0, 0], [0.032, 0.026, 0], [-0.032, 0.066, 0], [0.032, 0.106, 0], [0, 0.135, 0]],
  },
  strand_braid: {
    root: [0, HEAD_TOP, 0.05], sway: 'z', radius: 0.008, straight: true, elastic: [0, -0.2, 0.128],
    // A trança é comprida: com o ângulo dos outros fios, a ponta andaria mais de 5 cm.
    swayAngle: 0.1,
    path: [[0, 0, 0], [0.008, 0.018, 0.03], [-0.008, 0.02, 0.06], [0.008, 0.016, 0.09],
      [-0.008, 0.002, 0.117], [0.008, -0.025, 0.128], [-0.008, -0.05, 0.128], [0.008, -0.075, 0.128],
      [-0.008, -0.1, 0.128], [0.008, -0.125, 0.128], [-0.008, -0.15, 0.128], [0.008, -0.175, 0.128],
      [0, -0.2, 0.128]],
    // Com a bandana, a trança só sai por baixo do pano, na nuca.
    bandana: { root: [0, 0.045, 0.158], elastic: [0, -0.11, 0], path: [[0, 0, 0], [0.008, -0.022, 0],
      [-0.008, -0.044, 0], [0.008, -0.066, 0], [-0.008, -0.088, 0], [0, -0.11, 0]] },
  },
};

// Posição no alto, altura (de 4 a 7 cm) e inclinação de cada fio curto: nenhum fica em fila.
const SPARSE_HAIRS = [
  { at: [-0.092, -0.096], height: 0.064, tilt: [0.25, 0.3] },
  { at: [0.028, -0.07], height: 0.051, tilt: [-0.35, -0.1] },
  { at: [0.096, -0.118], height: 0.069, tilt: [0.1, -0.4] },
  { at: [-0.034, -0.046], height: 0.046, tilt: [0.4, 0.15] },
  { at: [0.072, 0.058], height: 0.059, tilt: [-0.15, -0.3] },
  { at: [-0.084, 0.086], height: 0.055, tilt: [-0.3, 0.35] },
  { at: [0.012, 0.112], height: 0.041, tilt: [0.3, -0.2] },
];

export const STRAND_STYLES = new Set(Object.keys(STRANDS));

// Devolve o grupo que balança, com a base na raiz do fio.
export function addStrand(head, style, hairMaterial, createMaterial, headId) {
  const drawing = { ...STRANDS[style], ...(headId === 'bandana' ? STRANDS[style].bandana : null) };
  const { root, path, sway, swayAngle, radius = STRAND_RADIUS, straight, elastic } = drawing;
  const strand = new THREE.Group();
  strand.position.set(...root);
  strand.userData.sway = sway;
  strand.userData.swayAngle = swayAngle;
  const points = path.map((point) => new THREE.Vector3(...point));
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', straight ? 0.1 : 0.5);
  strand.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, radius, 6), hairMaterial));
  if (elastic) strand.add(createElastic(elastic, radius, createMaterial));
  head.add(strand);
  return strand;
}

function createElastic(position, radius, createMaterial) {
  const geometry = new THREE.CylinderGeometry(radius * 2, radius * 2, 0.018, 8);
  const elastic = new THREE.Mesh(geometry, createMaterial(ELASTIC_COLOR));
  elastic.position.set(...position);
  return elastic;
}

export function addSparseHairs(head, hairMaterial) {
  for (const { at: [x, z], height, tilt: [tiltX, tiltZ] } of SPARSE_HAIRS) {
    const geometry = new THREE.CylinderGeometry(SPARSE_RADIUS, SPARSE_RADIUS, height, 6);
    // A origem fica na base, para o fio inclinar sem sair do couro cabeludo.
    geometry.translate(0, height / 2, 0);
    const hair = new THREE.Mesh(geometry, hairMaterial);
    hair.position.set(x, HEAD_TOP - 0.002, z);
    hair.rotation.set(tiltX, 0, tiltZ);
    head.add(hair);
  }
}

// Comprimento e posição de cada mecha do tiozinho, da risca (orelha esquerda) para o outro lado.
const COMB_STREAKS = [
  { z: 0.09, length: 0.24 },
  { z: 0.035, length: 0.29 },
  { z: -0.045, length: 0.27 },
  { z: -0.11, length: 0.11 },
];

// Mechas chatas, meio enterradas no couro cabeludo: nenhuma fica em pé nem em arco.
export function addCombStreaks(head, material, { overBandana }) {
  // A bandana fica entre a lateral e o alto: a subida e a ponta solta começam acima dela.
  const [riserHeight, riserY] = overBandana ? [0.033, 0.137] : [0.066, 0.12];
  const [looseHeight, looseY] = overBandana ? [0.03, 0.146] : [0.07, 0.13];
  for (const { z, length } of COMB_STREAKS) {
    addBox(head, material, [length, 0.016, 0.026], [-0.157 + length / 2, 0.162, z]);
    addBox(head, material, [0.026, riserHeight, 0.012], [-0.156, riserY, z]);
  }
  // A ponta da última mecha escapa sobre a testa.
  const loose = addBox(head, material, [0.022, looseHeight, 0.01], [-0.05, looseY, -0.158]);
  loose.rotation.z = -0.45;
}

// Mechas para fora e para dentro. O desvio depende só da posição: os vértices repetidos andam juntos.
export function createTuftGeometry(radius, side) {
  const geometry = new THREE.IcosahedronGeometry(radius, 1);
  const points = geometry.attributes.position;
  const point = new THREE.Vector3();
  for (let index = 0; index < points.count; index++) {
    point.fromBufferAttribute(points, index);
    const [x, y, z] = point.clone().normalize().toArray();
    point.multiplyScalar(1 + 0.24 * Math.sin(x * 7 + side) * Math.sin(y * 9 + 1) + 0.12 * Math.sin(z * 11 + 2));
    points.setXYZ(index, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}
