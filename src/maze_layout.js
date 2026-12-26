// Traçado fixo do labirinto em quadros de 4 m, com as medidas comuns do mapa.
// '#' muro, '.' corredor, A-G salas (A-D a céu aberto), < > ^ v rampa (sentido da subida).
export const MAZE_SIZE = 100;
export const TILE = 4;
export const CITY_Y = 7;
export const SLAB_BOTTOM = 6.5;

export const LAYOUT = [
  '#########################',
  '#.>>>##...........##<<<.#',
  '#.#####.#v#.#.#v#.#####.#',
  '#..AAAAA#v#EEE#v#BBBBB..#',
  '#.#AAAAA#v#EEE#v#BBBBB#.#',
  '#..AAAAA###EEE###BBBBB..#',
  '#.#AAAAA###.#.###BBBBB#.#',
  '#..AAAAA.........BBBBB..#',
  '#.#####.#v#.#.#.#.#.#.#.#',
  '#.>>>##.#v#.............#',
  '#.#####.#v#.#.#v#.#####.#',
  '#FFF....###GGG#v#.##<<<.#',
  '#FFF#.#.###GGG#v#.#####.#',
  '#FFF.......GGG###.......#',
  '#.#.#####.#.#.###.#.#.#.#',
  '#...>>>##........DDDDD..#',
  '#.#.#####.#.#.#.#DDDDD###',
  '#..CCCCC.........DDDDD###',
  '#.#CCCCC#.#.#v#.#DDDDD#^#',
  '#..CCCCC....#v#..DDDDD#^#',
  '#.#CCCCC#.#.#v#.#DDDDD#^#',
  '#..CCCCC....###..DDDDD..#',
  '#.#.#####.#.###.####..#.#',
  '#...>>>##.......>>>##...#',
  '#########################',
];

export const OPEN_SKY = 'ABCD';
// Pontes de madeira sobre os pátios: sala, distância da parede leste e largura.
export const BRIDGE = { rooms: 'ABC', fromEast: 7, width: 3 };
const RAMP_DIRECTIONS = { '>': '+x', '<': '-x', v: '+z', '^': '-z' };
// Quadros [coluna, linha] por onde se cai da cidade num corredor.
export const HOLES = [[9, 13], [1, 7], [23, 7], [19, 9], [7, 11], [1, 17], [21, 13], [11, 17], [9, 23], [17, 13]];

const HALF = MAZE_SIZE / 2;
export const COUNT = LAYOUT.length;

export const tileAt = (col, row) => LAYOUT[row]?.[col] ?? '#';
export const isRampTile = (col, row) => tileAt(col, row) in RAMP_DIRECTIONS;
export const isHole = (col, row) => HOLES.some(([c, r]) => c === col && r === row);
export const hasSlab = (col, row) => col >= 0 && row >= 0 && col < COUNT && row < COUNT &&
  !OPEN_SKY.includes(tileAt(col, row)) && !isRampTile(col, row) && !isHole(col, row);

export const tileRect = (col, row) => ({
  minX: col * TILE - HALF, maxX: (col + 1) * TILE - HALF, minZ: row * TILE - HALF, maxZ: (row + 1) * TILE - HALF,
});

// Área de uma sala, achada pela letra dela no traçado.
export function roomRect(letter) {
  const rows = LAYOUT.flatMap((line, row) => (line.includes(letter) ? [row] : []));
  const start = tileRect(LAYOUT[rows[0]].indexOf(letter), rows[0]);
  const end = tileRect(LAYOUT[rows[0]].lastIndexOf(letter), rows.at(-1));
  return { minX: start.minX, maxX: end.maxX, minZ: start.minZ, maxZ: end.maxZ };
}

// Junta quadros vizinhos em poucos retângulos: menos blocos e menos triângulos.
export function mergeTiles(matches) {
  const used = new Set();
  const free = (col, row) => col < COUNT && row < COUNT && !used.has(`${col},${row}`) && matches(col, row);
  const rects = [];
  for (let row = 0; row < COUNT; row++) {
    for (let col = 0; col < COUNT; col++) {
      if (!free(col, row)) continue;
      let width = 1;
      while (free(col + width, row)) width++;
      let depth = 1;
      while (Array.from({ length: width }, (_, i) => free(col + i, row + depth)).every(Boolean)) depth++;
      for (let i = 0; i < width; i++) for (let j = 0; j < depth; j++) used.add(`${col + i},${row + j}`);
      const end = tileRect(col + width - 1, row + depth - 1);
      rects.push({ ...tileRect(col, row), maxX: end.maxX, maxZ: end.maxZ });
    }
  }
  return rects;
}

function readRamp(col, row) {
  const mark = tileAt(col, row);
  const stepX = mark === '>' ? 1 : mark === '<' ? -1 : 0;
  const stepZ = mark === 'v' ? 1 : mark === '^' ? -1 : 0;
  if (tileAt(col - stepX, row - stepZ) === mark) return null;
  let length = 1;
  while (tileAt(col + stepX * length, row + stepZ * length) === mark) length++;
  const tiles = Array.from({ length }, (_, i) => [col + stepX * i, row + stepZ * i]);
  return { dir: RAMP_DIRECTIONS[mark], tiles, low: [col - stepX, row - stepZ], step: [stepX, stepZ] };
}

export const listRampRuns = () => LAYOUT.flatMap((line, row) =>
  [...line].flatMap((_, col) => (isRampTile(col, row) ? readRamp(col, row) ?? [] : [])));
