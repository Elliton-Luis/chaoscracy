// Task 45: medidas do mapa com dois andares (labirinto no chão, cidade a 7 m), só pelos dados do mapa.
import { PLAYER } from '../src/config.js';
import { buildCollidersFromMap, getRampHeightAt } from '../src/physics.js';
import { distanceToBox, rayDistance } from './map_sightlines.js';

export const CITY_Y = 7;
// Um muro do labirinto é maciço do chão até aqui; o piso da cidade ocupa o resto até 7 m.
const WALL_HEIGHTS = [0.25, 0.9, 1.7, 2.5, 3.3, 4.1, 4.9, 5.7, 6.55];
const SLAB_HEIGHT = 6.95;

// Grade quadrada sobre o mapa: `cells[i * side + j]` é o ponto (x(i), x(j)).
export function makeGrid(map, cell) {
  const side = Math.round(map.size / cell);
  const at = (i) => -map.size / 2 + (i + 0.5) * cell;
  const index = (v) => Math.max(0, Math.min(side - 1, Math.floor((v + map.size / 2) / cell)));
  const paint = (cells, rect, value, margin = 0) => {
    for (let i = index(rect.minX - margin); i <= index(rect.maxX + margin); i++) {
      for (let j = index(rect.minZ - margin); j <= index(rect.maxZ + margin); j++) {
        const [x, z] = [at(i), at(j)];
        if (x > rect.minX - margin && x < rect.maxX + margin && z > rect.minZ - margin && z < rect.maxZ + margin) {
          cells[i * side + j] = typeof value === 'function' ? value(cells[i * side + j], x, z) : value;
        }
      }
    }
  };
  return { side, cell, at, index, paint, blank: () => new Uint8Array(side * side) };
}

// Grupos de células marcadas que se tocam por um lado.
export function listRegions(grid, mask) {
  const { side, at, cell } = grid;
  const seen = new Uint8Array(mask.length);
  const regions = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const cells = [start];
    seen[start] = 1;
    for (let head = 0; head < cells.length; head++) {
      for (const next of neighbors(side, cells[head])) {
        if (mask[next] && !seen[next]) { seen[next] = 1; cells.push(next); }
      }
    }
    const xs = cells.map((c) => at(Math.floor(c / side)));
    const zs = cells.map((c) => at(c % side));
    const bounds = { minX: Math.min(...xs) - cell / 2, maxX: Math.max(...xs) + cell / 2,
      minZ: Math.min(...zs) - cell / 2, maxZ: Math.max(...zs) + cell / 2 };
    regions.push({ cells, ...bounds, w: bounds.maxX - bounds.minX, d: bounds.maxZ - bounds.minZ,
      area: cells.length * cell * cell });
  }
  return regions;
}

function neighbors(side, c) {
  const list = [];
  if (c >= side) list.push(c - side);
  if (c + side < side * side) list.push(c + side);
  if (c % side > 0) list.push(c - 1);
  if (c % side < side - 1) list.push(c + 1);
  return list;
}

// ---- Labirinto ----

// Muros: colunas maciças do chão ao piso da cidade. Pilar solto de até 1,6 m não conta como muro.
export function measureWalls(map, cell = 0.25) {
  const grid = makeGrid(map, cell);
  const bits = new Uint16Array(grid.side * grid.side);
  for (const box of buildCollidersFromMap(map).slice(4)) {
    const mask = WALL_HEIGHTS.reduce((m, y, k) => (box.minY < y && box.maxY > y ? m | (1 << k) : m), 0);
    if (mask) grid.paint(bits, box, (old) => old | mask);
  }
  const full = (1 << WALL_HEIGHTS.length) - 1;
  const walls = Uint8Array.from(bits, (value) => (value === full ? 1 : 0));
  for (const pillar of listRegions(grid, walls).filter((r) => r.w <= 1.6 && r.d <= 1.6)) {
    for (const c of pillar.cells) walls[c] = 0;
  }
  return { grid, walls };
}

// Células cobertas por um quadrado de lado `size` sem nenhuma célula marcada.
export function coverFreeSquares(grid, blocked, size) {
  const { side, cell } = grid;
  const span = Math.round(size / cell);
  const sum = new Int32Array((side + 1) * (side + 1));
  for (let i = 0; i < side; i++) {
    for (let j = 0; j < side; j++) {
      sum[(i + 1) * (side + 1) + j + 1] = blocked[i * side + j] + sum[i * (side + 1) + j + 1] +
        sum[(i + 1) * (side + 1) + j] - sum[i * (side + 1) + j];
    }
  }
  const starts = new Int32Array((side + 1) * (side + 1));
  for (let i = 0; i + span <= side; i++) {
    for (let j = 0; j + span <= side; j++) {
      const total = sum[(i + span) * (side + 1) + j + span] - sum[i * (side + 1) + j + span] -
        sum[(i + span) * (side + 1) + j] + sum[i * (side + 1) + j];
      if (total) continue;
      starts[i * (side + 1) + j]++;
      starts[(i + span) * (side + 1) + j]--;
      starts[i * (side + 1) + j + span]--;
      starts[(i + span) * (side + 1) + j + span]++;
    }
  }
  const covered = grid.blank();
  const column = new Int32Array(side + 1);
  for (let i = 0; i < side; i++) {
    let running = 0;
    for (let j = 0; j < side; j++) {
      column[j] += starts[i * (side + 1) + j];
      running += column[j];
      covered[i * side + j] = running > 0 ? 1 : 0;
    }
  }
  return covered;
}

export const listRooms = ({ grid, walls }) => listRegions(grid, coverFreeSquares(grid, walls, 8));

// Lugares livres em que o vão mais estreito entre muros (em x ou em z) é menor que `minimum`.
export function listNarrowSpots({ grid, walls }, minimum) {
  const { side, cell, at } = grid;
  const narrow = grid.blank();
  const scan = (cellOf) => {
    const spans = new Float32Array(side * side);
    for (let a = 0; a < side; a++) {
      for (let b = 0, from = 0; b <= side; b++) {
        if (b < side && !walls[cellOf(a, b)]) continue;
        for (let k = from; k < b; k++) spans[cellOf(a, k)] = (b - from) * cell;
        from = b + 1;
      }
    }
    return spans;
  };
  const alongX = scan((a, b) => b * side + a);
  const alongZ = scan((a, b) => a * side + b);
  for (let c = 0; c < walls.length; c++) {
    if (!walls[c] && Math.min(alongX[c], alongZ[c]) < minimum - 1e-6) narrow[c] = 1;
  }
  return listRegions(grid, narrow).map((r) => ({ x: at(Math.floor(r.cells[0] / side)), z: at(r.cells[0] % side), area: r.area }));
}

// Lugares no chão em que o corpo de uma pessoa cabe.
export function measureGroundFloor(map, cell = 0.5) {
  const grid = makeGrid(map, cell);
  const free = grid.blank().fill(1);
  const clear = (rect) => {
    for (let i = grid.index(rect.minX - 1); i <= grid.index(rect.maxX + 1); i++) {
      for (let j = grid.index(rect.minZ - 1); j <= grid.index(rect.maxZ + 1); j++) {
        if (distanceToBox(rect, grid.at(i), grid.at(j)) < PLAYER.RADIUS) free[i * grid.side + j] = 0;
      }
    }
  };
  for (const box of buildCollidersFromMap(map)) if (box.maxY > 0.42 && box.minY < PLAYER.HEIGHT) clear(box);
  for (const ramp of map.ramps ?? []) {
    if (ramp.yLow >= PLAYER.HEIGHT || ramp.yHigh <= 0.42) continue;
    grid.paint(free, ramp, (old, x, z) => (getRampHeightAt(ramp, x, z) > 0.42 ? 0 : old), PLAYER.RADIUS);
  }
  return { grid, free };
}

// Fecha a passagem (de parede a parede, no vão mais estreito) em cada ponto e vê o que se separa do resto.
export function measureCuts({ grid, free }, { widest = 6, step = 2 } = {}) {
  const { side, cell, at, index } = grid;
  const label = new Int32Array(free.length);
  const queue = new Int32Array(free.length);
  // Partes livres ligadas: trechos [início, fim] de `queue`, a maior primeiro. Roda milhares de vezes.
  let tail = 0;
  const flood = (closed, mark) => {
    const parts = [];
    label.fill(0);
    tail = 0;
    const push = (next) => {
      if (free[next] && !label[next] && closed[next] !== mark) {
        label[next] = 1;
        queue[tail++] = next;
      }
    };
    for (let start = 0; start < free.length; start++) {
      if (!free[start] || label[start] || closed[start] === mark) continue;
      const from = tail;
      push(start);
      for (let head = from; head < tail; head++) {
        const c = queue[head];
        const column = c % side;
        if (c >= side) push(c - side);
        if (c + side < free.length) push(c + side);
        if (column > 0) push(c - 1);
        if (column < side - 1) push(c + 1);
      }
      parts.push([from, tail]);
    }
    return parts.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  };
  const cellsOf = ([from, to]) => Array.from(queue.subarray(from, to));
  const closed = new Int32Array(free.length);
  const pockets = flood(closed, -1).slice(1).map(([from, to]) => (to - from) * cell * cell).filter((area) => area > 4);

  // Distância, em metros, do ponto mais fundo da parte separada até a passagem fechada.
  const depthOf = (part, mark) => {
    const depth = new Map(part.filter((c) => neighbors(side, c).some((n) => closed[n] === mark)).map((c) => [c, 1]));
    const inPart = new Set(part);
    for (const [c, far] of depth) {
      for (const next of neighbors(side, c)) if (inPart.has(next) && !depth.has(next)) depth.set(next, far + 1);
    }
    return Math.max(0, ...depth.values()) * cell;
  };

  const severed = grid.blank();
  let deepest = { depth: 0 };
  let mark = 0;
  // Células livres seguidas que passam por (i, j), na direção (di, dj).
  const stripThrough = (i, j, di, dj) => {
    const isFree = (k) => {
      const [x, z] = [i + di * k, j + dj * k];
      return x >= 0 && z >= 0 && x < side && z < side && free[x * side + z] === 1;
    };
    let [from, to] = [0, 0];
    while (isFree(from - 1)) from--;
    while (isFree(to + 1)) to++;
    return Array.from({ length: to - from + 1 }, (_, k) => (i + di * (from + k)) * side + j + dj * (from + k));
  };
  const tried = new Set();
  const half = (side * cell) / 2;
  for (let x = -half + step / 2; x < half; x += step) {
    for (let z = -half + step / 2; z < half; z += step) {
      const [i, j] = [index(x), index(z)];
      if (!free[i * side + j]) continue;
      const [alongX, alongZ] = [stripThrough(i, j, 1, 0), stripThrough(i, j, 0, 1)];
      const strip = alongX.length <= alongZ.length ? alongX : alongZ;
      const key = `${strip[0]}:${strip.at(-1)}`;
      if (strip.length * cell > widest || tried.has(key)) continue;
      tried.add(key);
      mark++;
      for (const c of strip) closed[c] = mark;
      const parts = flood(closed, mark);
      // Bolsões que já existem sem a passagem fechada não contam.
      for (const part of parts.slice(1).map(cellsOf)) {
        const depth = depthOf(part, mark);
        if (!depth) continue;
        for (const c of part) severed[c] = 1;
        if (depth > deepest.depth) deepest = { depth, x, z, area: part.length * cell * cell,
          at: [at(Math.floor(part[0] / side)), at(part[0] % side)] };
      }
    }
  }
  const deadEnds = listRegions(grid, severed).filter((r) => r.area >= 4);
  return { pockets, deepest, deadEnds };
}

// ---- Cidade ----

export function measureCityFloor(map, cell = 0.25) {
  const grid = makeGrid(map, cell);
  const covered = grid.blank();
  for (const box of buildCollidersFromMap(map).slice(4)) {
    if (box.minY < SLAB_HEIGHT && box.maxY > SLAB_HEIGHT) grid.paint(covered, box, 1);
  }
  const ramps = grid.blank();
  for (const ramp of map.ramps ?? []) grid.paint(ramps, ramp, 1, 0.3);
  const share = covered.reduce((sum, v) => sum + v, 0) / covered.length;
  const openings = listRegions(grid, Uint8Array.from(covered, (v) => (v ? 0 : 1)));
  const withoutRamp = openings.filter((r) => !r.cells.some((c) => ramps[c]));
  const holes = withoutRamp.filter((r) => Math.min(r.w, r.d) >= 2.9 && Math.max(r.w, r.d) <= 6.1);
  return { grid, covered, ramps, share, holes };
}

// Pontes: piso com vão aberto dos dois lados, a 5 m ou menos.
export function listBridges({ grid, covered, ramps }, isWalkable) {
  const { side, cell, at } = grid;
  const reach = Math.round(5 / cell);
  const isVoid = (i, j) => i >= 0 && j >= 0 && i < side && j < side && !covered[i * side + j] && !ramps[i * side + j];
  const opensTo = (i, j, di, dj) => Array.from({ length: reach }, (_, k) => k + 1).some((k) => isVoid(i + di * k, j + dj * k));
  const bridge = Uint8Array.from(covered, (value, c) => {
    const [i, j] = [Math.floor(c / side), c % side];
    if (!value) return 0;
    const between = (opensTo(i, j, 1, 0) && opensTo(i, j, -1, 0)) || (opensTo(i, j, 0, 1) && opensTo(i, j, 0, -1));
    return between && isWalkable(at(i), at(j)) ? 1 : 0;
  });
  return listRegions(grid, bridge).filter((r) => r.area >= 4);
}

// Linhas de visão na cidade, pela medida da task 33, com os olhos a 1,6 m do piso de 7 m.
export function measureCitySightlines(map) {
  const half = map.size / 2;
  const boxes = buildCollidersFromMap(map);
  const eye = CITY_Y + 1.6;
  const atEye = boxes.slice(4).filter((b) => b.minY <= eye && b.maxY >= eye);
  const standing = boxes.slice(4).filter((b) => b.minY < CITY_Y + PLAYER.HEIGHT && b.maxY > CITY_Y + 0.05);
  const floor = boxes.slice(4).filter((b) => b.minY < SLAB_HEIGHT && b.maxY > SLAB_HEIGHT);
  let total = 0;
  let far = 0;
  for (let x = -half + 3; x < half; x += 4) {
    for (let z = -half + 3; z < half; z += 4) {
      if (!floor.some((b) => distanceToBox(b, x, z) === 0) || standing.some((b) => distanceToBox(b, x, z) < 0.4)) continue;
      for (let k = 0; k < 16; k++) {
        const angle = (k + 0.5) * (Math.PI / 8);
        const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
        const edge = Math.min((dx > 0 ? half - x : -half - x) / dx, (dz > 0 ? half - z : -half - z) / dz);
        const length = atEye.reduce((near, b) => Math.min(near, rayDistance(b, x, z, dx, dz)), edge);
        total++;
        if (length > 30) far++;
      }
    }
  }
  return { samples: total / 16, farShare: total ? far / total : 1 };
}
