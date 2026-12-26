// Caixas e rampas do castelo descritas pelas bordas, com giro em quartos de volta.

import { makeBox, makeRamp } from './map_blocks.js';

export { makeBox, makeRamp };

const NEXT_DIRECTION = { '+x': '+z', '+z': '-x', '-x': '-z', '-z': '+x' };

const turnBox = (box) => ({ ...box, x: -box.z, z: box.x, w: box.d, d: box.w });

const turnRect = (rect) => ({ ...rect, minX: -rect.maxZ, maxX: -rect.minZ, minZ: rect.minX, maxZ: rect.maxX });

const turnRamp = (ramp) => ({ ...turnRect(ramp), dir: NEXT_DIRECTION[ramp.dir] });

export function mergeStructures(...parts) {
  const join = (key) => parts.flatMap((part) => part[key] ?? []);
  return { obstacles: join('obstacles'), ramps: join('ramps'), groundHoles: join('groundHoles'), waterZones: join('waterZones') };
}

// Repete a peça nos quatro lados do mapa: norte, leste, sul e oeste.
export function repeatOnFourSides({ obstacles = [], ramps = [], groundHoles = [], waterZones = [] }) {
  const sides = [{ obstacles, ramps, groundHoles, waterZones }];
  for (let turn = 1; turn < 4; turn++) {
    const last = sides[turn - 1];
    sides.push({ obstacles: last.obstacles.map(turnBox), ramps: last.ramps.map(turnRamp),
      groundHoles: last.groundHoles.map(turnRect), waterZones: last.waterZones.map(turnRect) });
  }
  return mergeStructures(...sides);
}

// Parede reta com vãos: porta (bottom = base) ou janela. `across` é a espessura [min, max].
export function makeWallWithOpenings({ axis, from, to, across, yMin, yMax, openings = [], mat }) {
  const piece = (start, end, bottom, top) => (axis === 'x'
    ? makeBox(start, end, bottom, top, across[0], across[1], mat)
    : makeBox(across[0], across[1], bottom, top, start, end, mat));
  const parts = [];
  let cursor = from;
  for (const opening of openings) {
    if (opening.from > cursor) parts.push(piece(cursor, opening.from, yMin, yMax));
    if (opening.bottom > yMin) parts.push(piece(opening.from, opening.to, yMin, opening.bottom));
    if (opening.top < yMax) parts.push(piece(opening.from, opening.to, opening.top, yMax));
    cursor = opening.to;
  }
  if (to > cursor) parts.push(piece(cursor, to, yMin, yMax));
  return parts;
}
