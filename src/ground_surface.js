// Piso em malha única (sem emendas entre ladrilhos) e a camada de sombras e detalhes sobre ele.

import * as THREE from 'three';
import { createGroundDetailTexture } from './ground_shadows.js';

const TEXTURE_TILE = 2.6;
const DETAIL_HEIGHT = 0.006;

function createFloorGeometry({ size, groundHoles = [] }) {
  const half = size / 2;
  const listCuts = (min, max) => [...new Set([-half, half, ...groundHoles.flatMap((hole) => [hole[min], hole[max]])])]
    .filter((value) => value >= -half && value <= half)
    .sort((a, b) => a - b);
  const xs = listCuts('minX', 'maxX');
  const zs = listCuts('minZ', 'maxZ');
  const positions = [];
  const uvs = [];
  const indices = [];
  const vertexIds = new Map();
  const addVertex = (i, j) => {
    const key = `${i},${j}`;
    if (!vertexIds.has(key)) {
      vertexIds.set(key, positions.length / 3);
      positions.push(xs[i], 0, zs[j]);
      uvs.push((xs[i] + half) / TEXTURE_TILE, (half - zs[j]) / TEXTURE_TILE);
    }
    return vertexIds.get(key);
  };
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
    const x = (xs[i] + xs[i - 1]) / 2;
    const z = (zs[j] + zs[j - 1]) / 2;
    if (groundHoles.some((h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ)) continue;
    const a = addVertex(i - 1, j - 1);
    const b = addVertex(i - 1, j);
    const c = addVertex(i, j - 1);
    indices.push(a, b, c, c, b, addVertex(i, j));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createGroundSurface(mapData, floorMaterial, visual) {
  const floorMesh = new THREE.Mesh(createFloorGeometry(mapData), floorMaterial);
  const texture = createGroundDetailTexture(mapData, visual);
  const detailMaterial = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: texture ? 1 : 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const groundDetailMesh = new THREE.Mesh(floorMesh.geometry, detailMaterial);
  groundDetailMesh.position.y = DETAIL_HEIGHT;
  // Antes dos outros transparentes: marcas, faíscas e fumaça ficam por cima.
  groundDetailMesh.renderOrder = -1;
  for (const mesh of [floorMesh, groundDetailMesh]) {
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
  }
  return { floorMesh, groundDetailMesh, texture };
}
