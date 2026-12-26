// Medida de abertura dos mapas (contrato 33) e busca a pé, comuns aos testes de mapa.
import { PLAYER } from '../src/config.js';
import { buildCollidersFromMap, getRampHeightAt } from '../src/physics.js';

const SAMPLE_SPACING = 4;
const SAMPLE_OFFSET = 3;
const RAY_COUNT = 16;
const EYE_HEIGHT = 1.6;
const FAR_LINE = 30;
// Folga em volta do ponto de amostra. Com 0,4 m a arena_01 dá os 13,2 m do contrato.
const FREE_MARGIN = 0.4;

// Distância em que o raio horizontal entra no bloco; Infinity se não entra.
export function rayDistance(box, x, z, dx, dz) {
  const tx1 = (box.minX - x) / dx;
  const tx2 = (box.maxX - x) / dx;
  const tz1 = (box.minZ - z) / dz;
  const tz2 = (box.maxZ - z) / dz;
  const enter = Math.max(Math.min(tx1, tx2), Math.min(tz1, tz2));
  const leave = Math.min(Math.max(tx1, tx2), Math.max(tz1, tz2));
  return enter <= leave && leave > 0 ? Math.max(0, enter) : Infinity;
}

export const distanceToBox = (box, x, z) => Math.hypot(
  x - Math.max(box.minX, Math.min(box.maxX, x)), z - Math.max(box.minZ, Math.min(box.maxZ, z)));

export const isInRect = (rect, x, z) => x > rect.minX && x < rect.maxX && z > rect.minZ && z < rect.maxZ;

// Nenhum bloco da altura do corpo a menos de `radius` do ponto.
export function isStandingRoom(boxes, x, z, radius) {
  return boxes.every((box) => box.minY >= PLAYER.HEIGHT || box.maxY <= 0.05 || distanceToBox(box, x, z) >= radius);
}

// A área que addFlagTower reserva para a torre está mesmo livre no mapa.
export function isFlagSpotFree(map, { x, z }) {
  const area = { minX: x - 2.8, maxX: x + 2.8, minZ: z - 10.5, maxZ: z + 13 };
  const overlaps = (rect) => rect.minX < area.maxX && rect.maxX > area.minX &&
    rect.minZ < area.maxZ && rect.maxZ > area.minZ;
  return ![
    ...buildCollidersFromMap(map).filter((box) => box.maxY > 0),
    ...(map.ramps ?? []), ...(map.groundHoles ?? []),
    ...(map.spawns ?? []).map((p) => ({ minX: p.x - 1, maxX: p.x + 1, minZ: p.z - 1, maxZ: p.z + 1 })),
  ].some(overlaps);
}

export function measureSightlines(map) {
  const half = map.size / 2;
  const boxes = buildCollidersFromMap(map);
  const standing = boxes.filter((box) => box.minY < PLAYER.HEIGHT && box.maxY > 0.05);
  const atEye = boxes.filter((box) => box.minY <= EYE_HEIGHT && box.maxY >= EYE_HEIGHT);
  const lines = [];
  for (let x = -half + SAMPLE_OFFSET; x < half; x += SAMPLE_SPACING) {
    for (let z = -half + SAMPLE_OFFSET; z < half; z += SAMPLE_SPACING) {
      // Chão livre: nenhum bloco da altura do corpo sobre o quadrado em volta do ponto.
      const feet = { minX: x - FREE_MARGIN, maxX: x + FREE_MARGIN, minZ: z - FREE_MARGIN, maxZ: z + FREE_MARGIN };
      if (standing.some((box) => feet.maxX > box.minX && feet.minX < box.maxX &&
        feet.maxZ > box.minZ && feet.minZ < box.maxZ)) continue;
      for (let k = 0; k < RAY_COUNT; k++) {
        const angle = (k + 0.5) * ((Math.PI * 2) / RAY_COUNT);
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        lines.push(atEye.reduce((near, box) => Math.min(near, rayDistance(box, x, z, dx, dz)), Infinity));
      }
    }
  }
  lines.sort((a, b) => a - b);
  return {
    median: lines[Math.floor(lines.length / 2)],
    farShare: lines.filter((length) => length > FAR_LINE).length / lines.length,
  };
}

const CELL = 0.4;
const STEP_UP = 0.42;

// Busca a pé própria do teste: grade de 0,4 m, raio e altura do jogador, degraus, rampas, quedas e buracos.
export function walkGrid(map) {
  const half = map.size / 2;
  const side = Math.floor(map.size / CELL) + 1;
  const center = (i) => -half + i * CELL;
  const index = (v) => Math.round((v + half) / CELL);
  const boxes = Array.from({ length: side * side }, () => []);
  const ramps = Array.from({ length: side * side }, () => []);
  const fill = (buckets, shape) => {
    const r = PLAYER.RADIUS;
    for (let i = Math.max(0, index(shape.minX - r) - 1); i <= Math.min(side - 1, index(shape.maxX + r) + 1); i++) {
      for (let j = Math.max(0, index(shape.minZ - r) - 1); j <= Math.min(side - 1, index(shape.maxZ + r) + 1); j++) {
        const x = center(i);
        const z = center(j);
        const cx = Math.max(shape.minX, Math.min(shape.maxX, x));
        const cz = Math.max(shape.minZ, Math.min(shape.maxZ, z));
        if (Math.hypot(x - cx, z - cz) < r) buckets[i * side + j].push({ shape, cx, cz });
      }
    }
  };
  for (const box of buildCollidersFromMap(map)) fill(boxes, box);
  for (const ramp of map.ramps ?? []) fill(ramps, ramp);
  const holes = map.groundHoles ?? [];
  // Célula lisa: só o chão, sem bloco, rampa ou buraco. É a maioria e não precisa de cálculo.
  const plain = Uint8Array.from(boxes, (list, cell) => {
    const x = center(Math.floor(cell / side));
    const z = center(cell % side);
    const open = !holes.some((h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ);
    return open && list.length === 0 && ramps[cell].length === 0 ? 1 : 0;
  });

  const standAt = (cell, fromY) => {
    if (plain[cell] && fromY >= -STEP_UP) return 0;
    const x = center(Math.floor(cell / side));
    const z = center(cell % side);
    let y = -Infinity;
    const offer = (top) => { if (top <= fromY + STEP_UP && top > y) y = top; };
    if (!holes.some((h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ)) offer(0);
    for (const { shape } of boxes[cell]) offer(shape.maxY);
    for (const { shape, cx, cz } of ramps[cell]) offer(getRampHeightAt(shape, cx, cz));
    if (y === -Infinity) return null;
    const top = y + PLAYER.HEIGHT - 0.01;
    for (const { shape } of boxes[cell]) if (shape.maxY > y + 0.05 && shape.minY < top) return null;
    for (const { shape, cx, cz } of ramps[cell]) {
      if (getRampHeightAt(shape, cx, cz) > y + STEP_UP && shape.yLow < top) return null;
    }
    return y;
  };

  // Com `goal`, expande primeiro as células mais próximas dele e para ao chegar ao chão desse ponto.
  // `allow` limita os lugares em que a busca entra e `stopWhen` para no primeiro que serve.
  // `onStep` recebe cada passo possível (de, para), para quem precisa do caminho de volta.
  // A resposta diz se o chão de um ponto foi alcançado; `places` lista tudo o que foi alcançado.
  return (start, goal, { allow, stopWhen, onStep } = {}) => {
    const places = [];
    let found = false;
    const ground = new Uint8Array(side * side);
    const elevated = new Set();
    const goalCell = goal ? index(goal.x) * side + index(goal.z) : -1;
    const stacks = Array.from({ length: goal ? side * 2 : 1 }, () => []);
    let nearest = 0;
    const visit = (cell, y) => {
      if (Math.abs(y) < 0.05) {
        if (ground[cell]) return;
        ground[cell] = 1;
      } else {
        const key = cell * 2048 + Math.round(y * 5) + 512;
        if (elevated.has(key)) return;
        elevated.add(key);
      }
      const place = { x: center(Math.floor(cell / side)), y, z: center(cell % side) };
      places.push(place);
      if (stopWhen?.(place)) found = true;
      const far = goal ? Math.abs(Math.floor(cell / side) - index(goal.x)) + Math.abs(cell % side - index(goal.z)) : 0;
      stacks[far].push(cell, y);
      nearest = Math.min(nearest, far);
    };
    visit(index(start.x) * side + index(start.z), start.y);
    while (ground[goalCell] !== 1 && !found) {
      while (nearest < stacks.length && stacks[nearest].length === 0) nearest++;
      if (nearest === stacks.length) break;
      const y = stacks[nearest].pop();
      const cell = stacks[nearest].pop();
      const column = cell % side;
      const next = [cell >= side ? cell - side : -1, cell + side < side * side ? cell + side : -1,
        column > 0 ? cell - 1 : -1, column < side - 1 ? cell + 1 : -1];
      for (const neighbor of next) {
        if (neighbor < 0) continue;
        const reached = standAt(neighbor, y);
        if (reached === null) continue;
        if (allow && !allow({ x: center(Math.floor(neighbor / side)), y: reached, z: center(neighbor % side) })) continue;
        onStep?.({ x: center(Math.floor(cell / side)), y, z: center(column) },
          { x: center(Math.floor(neighbor / side)), y: reached, z: center(neighbor % side) });
        visit(neighbor, reached);
      }
    }
    const reaches = (p) => ground[index(p.x) * side + index(p.z)] === 1;
    return Object.assign(reaches, { places, found });
  };
}
