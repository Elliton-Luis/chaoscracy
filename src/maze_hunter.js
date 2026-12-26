// Pontos de passagem do Caçador na cidade: a malha comum só cria quinas do que nasce no chão.
import { CITY_Y, COUNT, hasSlab, tileRect } from './maze_layout.js';

const CORNER_GAP = 0.6;
const MIN_HEIGHT = 0.4;
const MIN_SIDE = 2;

// Centro dos quadros alternados da laje: contorna vãos, buracos e bocas de rampa.
function listStreetPoints() {
  const points = [];
  for (let row = 1; row < COUNT; row += 2) {
    for (let col = 1; col < COUNT; col += 2) {
      if (!hasSlab(col, row)) continue;
      const r = tileRect(col, row);
      points.push({ x: (r.minX + r.maxX) / 2, y: CITY_Y, z: (r.minZ + r.maxZ) / 2 });
    }
  }
  return points;
}

// Quinas das casas, muros e marcos que ficam de pé sobre a laje.
const listCorners = (obstacles) => obstacles
  .filter((box) => !box.noCollision && Math.abs(box.y - box.h / 2 - CITY_Y) < 0.1 && box.h > MIN_HEIGHT &&
    Math.max(box.w, box.d) >= MIN_SIDE)
  .flatMap((box) => [-1, 1].flatMap((sideX) => [-1, 1].map((sideZ) => ({
    x: box.x + sideX * (box.w / 2 + CORNER_GAP), y: CITY_Y, z: box.z + sideZ * (box.d / 2 + CORNER_GAP) }))));

export const listHunterNodes = (obstacles) => [...listStreetPoints(), ...listCorners(obstacles)];
