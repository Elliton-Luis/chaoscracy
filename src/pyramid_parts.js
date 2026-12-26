// Peças dos dois mapas das pirâmides: muros de ruína, colunas, esfinge, acampamento e estátuas.

export const RUIN_WALL_THICKNESS = 0.8;

export const makeBlock = (x, base, z, w, h, d, mat) => ({ x, y: base + h / 2, z, w, h, d, mat });

// Muro em trechos contíguos [comprimento, altura], a partir de (x, z) e no sentido +axis. Altura 0 é passagem.
export function makeRuinWall([x, z, axis, segments], mat) {
  const blocks = [];
  let offset = 0;
  for (const [length, height] of segments) {
    const middle = offset + length / 2;
    offset += length;
    if (height === 0) continue;
    blocks.push(axis === 'x'
      ? makeBlock(x + middle, 0, z, length, height, RUIN_WALL_THICKNESS, mat)
      : makeBlock(x, 0, z + middle, RUIN_WALL_THICKNESS, height, length, mat));
  }
  return blocks;
}

export const makeRuinWalls = (walls, mats) => walls.flatMap((wall, i) => makeRuinWall(wall, mats[i % mats.length]));

// Tambores de uma coluna tombada, alinhados no eixo e separados por frestas.
export function makeFallenColumn({ x, z, axis = 'x', drums = 4, mat = 'concrete' }) {
  return Array.from({ length: drums }, (_, i) => {
    const along = i * 2.6;
    const height = i === drums - 1 ? 1.2 : 1.8;
    return axis === 'x'
      ? makeBlock(x + along, 0, z, 2.3, height, 1.8, mat)
      : makeBlock(x, 0, z + along, 1.8, height, 2.3, mat);
  });
}

// Esfinge deitada que olha para -x; (x, z) é o meio do peito.
export function makeSphinx({ x, z, mat = 'brick', headdress = 'rust' }) {
  return [
    makeBlock(x + 5, 0, z, 8, 3.2, 4.6, mat),
    makeBlock(x + 7.4, 3.2, z, 3.2, 1.2, 4.6, mat),
    makeBlock(x, 0, z, 2, 4.2, 4.2, mat),
    makeBlock(x, 4.2, z, 2.4, 2, 2.4, mat),
    makeBlock(x, 6.2, z, 2.8, 0.7, 3.8, headdress),
    makeBlock(x - 2.75, 0, z - 1.55, 3.5, 1.2, 1.1, mat),
    makeBlock(x - 2.75, 0, z + 1.55, 3.5, 1.2, 1.1, mat),
  ];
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

// Andaime de 6 m com tábuas a 2,8 m e rampa que sobe de +x para -x; (x, z) é o meio das tábuas.
export function makeScaffold({ x, z, mat = 'wood' }) {
  const top = 2.8;
  const posts = [-2.75, 2.75].flatMap((dx) => [-1.25, 1.25].map((dz) =>
    makeBlock(x + dx, 0, z + dz, 0.35, top - 0.3, 0.35, mat)));
  return {
    obstacles: [
      ...posts,
      makeBlock(x, top - 0.3, z, 6, 0.3, 3, mat),
      makeBlock(x - 2.8, top, z, 0.3, 1.1, 3, 'crate'),
      makeBlock(x, top, z - 1.35, 3, 0.9, 0.3, 'crate'),
    ],
    ramps: [{ minX: x + 3, maxX: x + 9, minZ: z - 1.2, maxZ: z + 1.2, yLow: 0, yHigh: top, dir: '-x', mat }],
  };
}

// Estátua sentada sobre pedestal.
export function makeStatue({ x, z, mat = 'darkStone', trim = 'rust' }) {
  return [
    makeBlock(x, 0, z, 2, 1.2, 2, mat),
    makeBlock(x, 1.2, z, 1.1, 2.2, 1.1, mat),
    makeBlock(x, 3.4, z, 0.8, 0.8, 0.8, mat),
    makeBlock(x, 4.2, z, 1.2, 0.35, 1.2, trim),
  ];
}
