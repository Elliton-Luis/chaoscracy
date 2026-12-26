// Salas cobertas pela cidade: cripta com colunas, forja e depósito.
import { SLAB_BOTTOM, roomRect } from './maze_layout.js';
import { COLORS, GLOWS, decoration, glow, stone, wood } from './maze_shapes.js';

const center = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });

function makeCrypt() {
  const { x, z } = center(roomRect('E'));
  const columns = [-3, 3].flatMap((dx) => [-3, 3].flatMap((dz) => [
    stone(x + dx, 0, z + dz, 0.9, SLAB_BOTTOM - 0.4, 0.9),
    decoration(stone(x + dx, SLAB_BOTTOM - 0.4, z + dz, 1.4, 0.4, 1.4)),
    glow(x + dx, 2.6, z + dz + 0.5, 0.22, 0.4, 0.1, GLOWS.green),
  ]));
  const tombs = [-4.6, 4.6].flatMap((dx) => [
    stone(x + dx, 0, z, 1.2, 0.8, 2.6, COLORS.darkStone),
    stone(x + dx, 0.8, z, 1.4, 0.25, 2.8, COLORS.sage),
  ]);
  return [...columns, ...tombs];
}

// Fornalha na parede oeste, longe do ponto do Golpe no meio da sala.
function makeForge() {
  const r = roomRect('F');
  const { z } = center(r);
  return [
    stone(r.minX + 0.9, 0, z, 1.8, 2, 4, COLORS.rose),
    stone(r.minX + 0.6, 2, z, 1.2, SLAB_BOTTOM - 2, 2, COLORS.darkStone),
    glow(r.minX + 1.85, 0.4, z, 0.1, 1, 2, GLOWS.orange),
    wood(r.minX + 1, 0, z - 4.8, 1.6, 1, 1.6, COLORS.darkWood),
    stone(r.minX + 1, 0, z + 4.8, 1.4, 0.5, 0.8, COLORS.darkStone),
    stone(r.minX + 1, 0.5, z + 4.8, 1.8, 0.35, 0.6, COLORS.darkStone),
    ...[r.minZ + 3, r.maxZ - 3].map((at) => glow(r.maxX - 3, SLAB_BOTTOM - 0.5, at, 0.6, 0.5, 0.6, GLOWS.orange)),
  ];
}

function makeStore() {
  const { x, z } = center(roomRect('G'));
  const crates = [[-4, -4, 1.6], [-2.3, -4.4, 1.1], [-4.4, -2.2, 1.1], [4, 4, 1.6], [4.3, 2.1, 1.2],
    [3.8, -4.2, 1.4], [-4.2, 3.8, 1.4]].map(([dx, dz, size]) => wood(x + dx, 0, z + dz, size, size, size));
  return [...crates, wood(x - 4, 1.6, z - 4, 1.1, 1.1, 1.1, COLORS.darkWood),
    wood(x, 0, z, 3.2, 1.2, 1.2, COLORS.darkWood),
    glow(x, SLAB_BOTTOM - 0.4, z, 0.7, 0.4, 0.7, GLOWS.window)];
}

export const makeVaults = () => [...makeCrypt(), ...makeForge(), ...makeStore()];
