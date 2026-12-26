// Peças comuns dos mapas: caixa pelas bordas, bloco pela base, rampa e tendas.

export function makeBox(minX, maxX, minY, maxY, minZ, maxZ, mat) {
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2,
    w: maxX - minX, h: maxY - minY, d: maxZ - minZ, mat };
}

export const makeBlock = (x, base, z, w, h, d, mat) => ({ x, y: base + h / 2, z, w, h, d, mat });

export function makeRamp(minX, maxX, yLow, yHigh, minZ, maxZ, dir, mat) {
  return { minX, maxX, minZ, maxZ, yLow, yHigh, dir, mat };
}

// Tenda aberta nas duas pontas do eixo z.
export function makeTent({ x, z, wall = 'wood', roof = 'rust' }) {
  return [
    makeBlock(x - 2.1, 0, z, 0.25, 2.3, 4, wall),
    makeBlock(x + 2.1, 0, z, 0.25, 2.3, 4, wall),
    makeBlock(x, 2.3, z, 4.8, 0.25, 4.4, roof),
    makeBlock(x, 2.55, z, 2.4, 0.45, 4.4, roof),
  ];
}

// Toldo sobre quatro estacas, com um caixote embaixo.
export function makeCanopyTent({ x, z, roof = 'rust' }) {
  return [
    ...[[-1.5, -1.1], [1.2, -1.1], [-1.5, 0.8], [1.2, 0.8]].map(([dx, dz]) =>
      makeBox(x + dx, x + dx + 0.3, 0, 2.4, z + dz, z + dz + 0.3, 'wood')),
    makeBox(x - 1.8, x + 1.8, 2.4, 2.8, z - 1.4, z + 1.4, roof),
    makeBox(x - 0.9, x + 0.7, 0, 1.1, z - 0.4, z + 0.6, 'crate'),
  ];
}
