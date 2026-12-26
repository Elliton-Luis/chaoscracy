// Tochas, cristais e setas do labirinto. A cor diz o quarto do mapa; a seta aponta a subida mais próxima.
import { COUNT, TILE, listRampRuns, tileAt, tileRect } from './maze_layout.js';
import { COLORS, GLOWS, decoration, glow, wood } from './maze_shapes.js';

const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const QUARTER_GLOWS = [['orange', 'cyan'], ['green', 'magenta']];
const ARROW_HEIGHT = 1.9;
const THIN = 0.06;

const isWalkable = (col, row) => '.ABCDEFG'.includes(tileAt(col, row));
const quarterGlow = (col, row) => GLOWS[QUARTER_GLOWS[row < COUNT / 2 ? 0 : 1][col < COUNT / 2 ? 0 : 1]];

// Para cada quadro, o próximo passo no caminho mais curto até a base de uma rampa.
function findStepsToRamps() {
  const queue = listRampRuns().map(({ low, step }) => ({ col: low[0], row: low[1], next: step }));
  const steps = new Map(queue.map(({ col, row, next }) => [`${col},${row}`, next]));
  for (let head = 0; head < queue.length; head++) {
    const { col, row } = queue[head];
    for (const [dx, dz] of SIDES) {
      const key = `${col + dx},${row + dz}`;
      if (!isWalkable(col + dx, row + dz) || steps.has(key)) continue;
      steps.set(key, [-dx, -dz]);
      queue.push({ col: col + dx, row: row + dz });
    }
  }
  return steps;
}

// Caixa colada na face do muro: `along` corre pela parede e `out` sai dela.
function onFace(col, row, [wx, wz], along, base, length, height, out, color) {
  const r = tileRect(col, row);
  const x = (r.minX + r.maxX) / 2 + wx * (TILE / 2 - out / 2);
  const z = (r.minZ + r.maxZ) / 2 + wz * (TILE / 2 - out / 2);
  return wx ? glow(x, base, z + along, out, height, length, color) : glow(x + along, base, z, length, height, out, color);
}

// Haste e duas barras cada vez mais baixas, que formam a ponta no sentido do próximo quadro.
function makeArrow(col, row, wall, [dx, dz], color) {
  const sign = wall[0] ? dz : dx;
  return [[-0.1, 1.1, 0.18], [0.57, 0.18, 0.6], [0.75, 0.18, 0.3]]
    .map(([along, length, tall]) =>
      onFace(col, row, wall, sign * along, ARROW_HEIGHT - tall / 2, length, tall, THIN, color));
}

function makeTorch(col, row, wall) {
  const flame = onFace(col, row, wall, 1.2, 3.3, 0.24, 0.45, 0.3, quarterGlow(col, row));
  const holder = onFace(col, row, wall, 1.2, 2.8, 0.14, 0.5, 0.18, 0);
  return [flame, decoration(wood(holder.x, 2.8, holder.z, holder.w, holder.h, holder.d, COLORS.darkWood))];
}

const makeCrystals = (col, row, wall) => [[-1.5, 0.9, 0.22], [-1.25, 0.55, 0.18], [-1.72, 0.4, 0.16]]
  .map(([along, height, size]) => onFace(col, row, wall, along, 0, size, height, size, quarterGlow(col, row)));

function makeTileSigns(col, row, steps) {
  const walls = SIDES.filter(([dx, dz]) => tileAt(col + dx, row + dz) === '#');
  if (!walls.length) return [];
  const next = steps.get(`${col},${row}`);
  const parallel = next && walls.find(([dx, dz]) => dx * next[0] + dz * next[1] === 0);
  return [
    ...((col * 3 + row) % 5 === 0 ? makeTorch(col, row, walls[0]) : []),
    ...((col + row * 3) % 8 === 0 ? makeCrystals(col, row, walls.at(-1)) : []),
    ...(parallel && (col + row) % 3 === 0 ? makeArrow(col, row, parallel, next, quarterGlow(col, row)) : []),
  ];
}

export function makeSigns() {
  const steps = findStepsToRamps();
  const pieces = [];
  for (let row = 1; row < COUNT - 1; row++) {
    for (let col = 1; col < COUNT - 1; col++) {
      if (isWalkable(col, row)) pieces.push(...makeTileSigns(col, row, steps));
    }
  }
  return pieces;
}
