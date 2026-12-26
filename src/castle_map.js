// Fortaleza do Abismo: castelo com fosso d'água, muralha, quatro torres e torre principal.
import { makeCourtyard } from './castle_courtyard.js';
import { mergeStructures } from './castle_geometry.js';
import { makeKeep } from './castle_keep.js';
import { makeOutskirts } from './castle_outskirts.js';
import { makeMoat, makeRampartsAndTowers } from './castle_parts.js';

const TREES = [[-49, -20], [-49, 19], [49, -19], [49, 21], [-20, -49], [19, 49], [-30, 49], [49, -30]];

export function createCanyonFortressMap() {
  const { obstacles, ramps, groundHoles, waterZones } = mergeStructures(
    makeMoat(), makeRampartsAndTowers(), makeKeep(), makeCourtyard(), makeOutskirts());
  return {
    id: 'canyon_fortress',
    name: 'Fortaleza do Abismo',
    summary: "104×104 · Castelo com fosso d'água, muralha, 4 torres e torre de 3 andares",
    size: 104,
    noAutoExpand: true,
    wallHeight: 8.5,
    wallThickness: 1.4,
    skyColor: 0x7b98b8,
    fogColor: 0xc29b82,
    floorMat: 'grass',
    perimeterMat: 'brick',
    obstacles,
    ramps,
    groundHoles,
    waterZones,
    trees: TREES.map(([x, z]) => ({ x, z, scale: 1.1 })),
    // A ordem vale: o Golpe usa o primeiro par mais distante, oeste e leste.
    spawns: [
      { x: -46, y: 0, z: 0, yaw: -Math.PI / 2 },
      { x: 46, y: 0, z: 0, yaw: Math.PI / 2 },
      { x: 0, y: 0, z: 46, yaw: 0 },
      { x: 0, y: 0, z: -46, yaw: Math.PI },
    ],
    coupSites: [{ x: 0, y: 0, z: -16 }, { x: 0, y: 0, z: 16 }],
  };
}
