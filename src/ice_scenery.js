// Paisagem do Lago Congelado: icebergs de degraus, arco de gelo e cristas de gelo partido.
import { makeBox, makeRamp } from './map_blocks.js';

// [x, z, largura, altura] de cada iceberg.
const ICEBERGS = [
  [43, 41, 11, 14], [-43, -41, 10, 11], [41, -23, 7, 8],
  [19, 14, 6, 7], [-20, 14, 6, 6.2], [20, -14, 6, 6.5], [-19, -14, 6, 8], [-43, 16, 7, 9],
];
// Cada degrau: fração da altura, fração da largura e desvio (em larguras) do centro.
const TIERS = [[0.3, 1, 0, 0], [0.28, 0.76, 0.08, -0.06], [0.24, 0.52, -0.06, 0.05], [0.18, 0.3, 0.05, 0.08]];

function makeIceberg([x, z, width, height]) {
  let base = 0;
  const tiers = TIERS.map(([rise, scale, shiftX, shiftZ], index) => {
    const half = (width * scale) / 2;
    const [cx, cz] = [x + width * shiftX, z + width * shiftZ];
    const top = base + height * rise;
    const tier = makeBox(cx - half, cx + half, base, top, cz - half * 0.85, cz + half * 0.85, index === TIERS.length - 1 ? 'snow' : 'ice');
    base = top;
    return tier;
  });
  return [...tiers, ...makeShards(x, z, width, height)];
}

// Lascas encostadas na base, para o iceberg não parecer uma pilha de blocos iguais.
function makeShards(x, z, width, height) {
  const out = Math.sign(z);
  const edge = z + out * width * 0.425;
  const shard = (fromX, toX, depth, rise, mat) => makeBox(x + width * fromX, x + width * toX, 0, height * rise,
    Math.min(edge, edge + out * width * depth), Math.max(edge, edge + out * width * depth), mat);
  return [shard(-0.42, -0.14, 0.2, 0.55, 'snow'), shard(-0.14, 0.2, 0.14, 0.24, 'ice')];
}

// Mirante no iceberg grande do nordeste.
function makeLookout() {
  return {
    obstacles: [
      makeBox(34, 37.4, 3.9, 4.2, 39, 43, 'wood'),
      makeBox(34, 34.4, 0, 3.9, 39, 39.4, 'wood'),
      makeBox(34, 34.4, 0, 3.9, 42.6, 43, 'wood'),
      makeBox(34, 34.3, 4.2, 5.2, 39, 43, 'wood'),
    ],
    ramps: [makeRamp(34.6, 37, 0, 4.2, 30, 39, '+z', 'wood')],
  };
}

// Arco de gelo sobre o caminho do nascimento sul.
function makeIceArch(x, z) {
  const block = (minX, maxX, minY, maxY, depth, mat) =>
    makeBox(x + minX, x + maxX, minY, maxY, z - depth, z + depth, mat);
  return [-1, 1].flatMap((side) => {
    const span = (from, to, minY, maxY, depth, mat) =>
      block(Math.min(side * from, side * to), Math.max(side * from, side * to), minY, maxY, depth, mat);
    return [
      span(4.2, 7.6, 0, 3.2, 1.8, 'ice'),
      span(4.4, 7, 3.2, 6, 1.4, 'snow'),
      span(2.6, 6.4, 6, 7.4, 1.2, 'ice'),
      span(0, 4.4, 7.4, 8.6, 1, 'snow'),
      span(0.4, 1.4, 6.6, 7.4, 0.5, 'ice'),
    ];
  });
}

// Cristas de gelo partido: [x, z, eixo, trechos [comprimento, altura]]; altura 0 é passagem.
const RIDGES = [
  [-12, 27, 'x', [[4, 2.2], [2, 3.4], [3, 0], [4, 2.6]]],
  [5, 29, 'z', [[4, 3], [3, 2]]],
  [-4.5, 10, 'x', [[3, 2], [3, 0], [3, 3.2], [3, 2.2]]],
  [-12, -12, 'x', [[4, 2.8], [3, 0], [3, 2], [2, 3.4]]],
  [-13, -29, 'x', [[4, 2], [2, 3.6], [3, 0], [3, 2.4]]],
  [6, -27, 'z', [[3, 2.6], [3, 3.4]]],
  [24, 27, 'x', [[4, 3.2], [2, 2]]],
  [27, -31, 'z', [[4, 2.4], [3, 3]]],
  [-30, -31, 'x', [[4, 3], [3, 2.2]]],
  [-28, -16, 'z', [[4, 2.2], [3, 3.2]]],
  [27, 8, 'z', [[3, 3], [3, 2.2]]],
  [-27, 7, 'z', [[4, 2.6], [3, 2]]],
  [40, 8, 'x', [[4, 2.4], [3, 3.2]]],
  [-48, -16, 'x', [[4, 3.2], [3, 2.4]]],
  [28, 31, 'z', [[4, 2.8], [3, 2]]],
  [-7, 36, 'z', [[4, 2.2], [3, 3]]],
  [8, -41, 'z', [[4, 3], [3, 2]]],
  [-28, -48, 'z', [[4, 2.6], [3, 3.4]]],
  [31, -47, 'z', [[4, 3.2], [3, 2.2]]],
  [42, -12, 'x', [[4, 3], [3, 2]]],
  [-42, -26, 'x', [[4, 2.4], [3, 3]]],
  [42, 22, 'x', [[4, 2], [3, 3.4]]],
  // Cristas que cortam as linhas longas, inclusive sobre as tábuas
  [2, 17, 'z', [[4, 3.2], [3, 2.2]]],
  [-37, 11, 'x', [[4, 2.2], [3, 3]]],
  [-25, -26.5, 'z', [[4, 3], [3, 2.2]]],
  [30.5, 9.5, 'x', [[4, 2.4], [3, 3.2]]],
  [15.5, 21.5, 'z', [[4, 3.2], [3, 2.4]]],
  [9.5, -16, 'z', [[4, 2.6], [3, 3.4]]],
  [-26.5, 17, 'z', [[4, 3], [3, 2.2]]],
  [27.5, -40, 'z', [[4, 2.4], [3, 3]]],
  [29, -8.5, 'x', [[4, 2.2], [3, 3]]],
  [-38.5, -13, 'x', [[4, 3.2], [3, 2.4]]],
  [9.5, -25, 'x', [[4, 2.4], [3, 3]]],
  [-10, -44.5, 'z', [[4, 3], [3, 2.2]]],
  // Cobertura junto de cada nascimento
  [-2.5, 40, 'x', [[5, 2.2]]],
  [-2.5, -40, 'x', [[5, 2.2]]],
  [-41.5, -3, 'z', [[6, 2.2]]],
  [40.5, -3, 'z', [[6, 2.2]]],
];
const RIDGE_THICKNESS = 1.1;

function makeRidge([x, z, axis, stretches]) {
  let cursor = 0;
  return stretches.flatMap(([length, height], index) => {
    const from = cursor;
    cursor += length;
    if (!height) return [];
    const mat = index % 2 ? 'snow' : 'ice';
    return axis === 'x'
      ? makeBox(x + from, x + cursor, 0, height, z, z + RIDGE_THICKNESS, mat)
      : makeBox(x, x + RIDGE_THICKNESS, 0, height, z + from, z + cursor, mat);
  });
}

export function makeIceScenery() {
  const lookout = makeLookout();
  return {
    obstacles: [...ICEBERGS.flatMap(makeIceberg), ...makeIceArch(0, -33), ...RIDGES.flatMap(makeRidge), ...lookout.obstacles],
    ramps: lookout.ramps,
  };
}
