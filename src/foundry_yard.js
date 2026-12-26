// Muros altos do pátio, com tubos em cima, em painéis: o painel que bateria em alguma coisa vira passagem.
import { makeBox } from './map_blocks.js';
import { fitsInFoundry } from './foundry_placement.js';

const HEIGHT = 4.4;
const THICKNESS = 0.6;
const PANEL = 4;
const PIPE = 0.45;

// [eixo, posição no outro eixo, de, até]
const WALL_RUNS = [
  ['x', -63, -64, -40], ['x', -63, -28, -20], ['x', -63, 20, 28], ['x', -63, 40, 64],
  ['x', -51, -40, -22], ['x', -51, -12, 12], ['x', -51, 22, 40],
  ['x', -41, -66, -50], ['x', -40, -36, -22], ['x', -40, 4, 16], ['x', -40, 22, 38], ['x', -40, 50, 66],
  ['x', -17, -52, -40], ['x', -18, 40, 52],
  ['x', -2, -70, -58], ['x', -2, -32, -12], ['x', -1, 8, 24],
  ['x', 8, -36, -20], ['x', 8, -12, 2], ['x', 9, 58, 70],
  ['x', 22, -66, -50], ['x', 18, -34, -22], ['x', 30, 58, 70],
  ['x', 33, -48, -40], ['x', 34, 4, 12], ['x', 33, 38, 52],
  ['x', 54, -56, -40], ['x', 53, -34, -22], ['x', 53, -14, 6], ['x', 52, 16, 34],
  ['x', 64, -52, -30], ['x', 64, -14, 8], ['x', 64, 18, 44],
  ['z', -66, -56, -40], ['z', -66, 4, 20], ['z', -66, 56, 68],
  ['z', -52, -40, -26], ['z', -52, 24, 34],
  ['z', -44, -2, 10],
  ['z', -31, -12, -2], ['z', -28, 50, 66],
  ['z', -24, -68, -54], ['z', -20, -2, 8],
  ['z', -12, -68, -54], ['z', -12, -48, -36], ['z', -10, 52, 66],
  ['z', -6, 10, 22], ['z', 9, -2, 8], ['z', 8, -64, -52], ['z', 8, 34, 44],
  ['z', 20, 52, 66], ['z', 24, -50, -38], ['z', 26, -68, -54],
  ['z', 41, -4, 12], ['z', 44, -68, -54], ['z', 44, 22, 34],
  ['z', 52, -44, -28], ['z', 66, 8, 30],
];

function listPanels([axis, at, from, to], minY, maxY, across, mat) {
  const count = Math.ceil((to - from) / PANEL);
  const step = (to - from) / count;
  return Array.from({ length: count }, (_, i) => {
    const [a, b] = [from + i * step, from + (i + 1) * step];
    const [low, high] = [at - across / 2, at + across / 2];
    return axis === 'x' ? makeBox(a, b, minY, maxY, low, high, mat) : makeBox(low, high, minY, maxY, a, b, mat);
  });
}

// Acrescenta direto ao mapa para cada painel enxergar os anteriores.
export function addYardWallsAndPipes(map) {
  WALL_RUNS.forEach((run, index) => {
    const mat = index % 3 === 0 ? 'brick' : 'concrete';
    for (const panel of listPanels(run, 0, HEIGHT, THICKNESS, mat)) {
      if (!fitsInFoundry(panel, map)) continue;
      map.obstacles.push(panel);
      if (index % 2 !== 0) continue;
      const pipe = { ...panel, y: HEIGHT + PIPE / 2, h: PIPE, mat: 'concrete' };
      if (fitsInFoundry(pipe, map)) map.obstacles.push(pipe);
    }
  });
}
