import { getRampHeightAt, hasLineOfSight } from './physics.js';
import { buildNodes, searchPath, warmEdges } from './hunter_search.js';
import { canWalkStraight } from './hunter_terrain.js';

export const HUNTER_RADIUS = 0.44;
export const HUNTER_HEIGHT = 2.15;
const CLEARANCE = HUNTER_RADIUS + 0.04;
const JUMP_LIMIT = 1.18;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class HunterNavigation {
  constructor(colliders, ramps, half, holes = [], extraNodes = []) {
    this.holes = holes;
    this.extraNodes = extraNodes;
    this.colliders = colliders;
    this.ramps = ramps;
    this.half = half;
    this.expanded = colliders.map((box) => ({
      minX: box.minX - CLEARANCE, maxX: box.maxX + CLEARANCE,
      minZ: box.minZ - CLEARANCE, maxZ: box.maxZ + CLEARANCE,
      minY: box.minY - HUNTER_HEIGHT + 0.04, maxY: box.maxY - 0.05,
    }));
    this.blockers = this.expanded.map((box) => [box]);
    // Os lados dos blocos num vetor só: o descarte em clear() roda milhões de vezes.
    this.bounds = Float64Array.from(this.expanded.flatMap((box) => [box.minX, box.maxX, box.minZ, box.maxZ]));
    this.nodes = null;
    this.staticEdges = new Map();
    this.work = 0;
    this.warming = null;
  }

  clear(a, b, jumpHeight = 0.4, rampTop = null) {
    // Degraus baixos são tratados pela física; plataformas contam como piso na altura dos pés.
    const floor = Math.min(a.y, b.y);
    const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x);
    const minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z);
    this.work += this.blockers.length;
    const bounds = this.bounds;
    for (let i = 0, at = 0; i < this.blockers.length; i++, at += 4) {
      // Bloco fora do retângulo do trecho não corta a linha: descartar antes economiza a conta.
      if (bounds[at] > maxX || bounds[at + 1] < minX || bounds[at + 2] > maxZ || bounds[at + 3] < minZ) continue;
      const entry = this.blockers[i];
      const box = entry[0];
      if (box.maxY <= floor + jumpHeight - 0.04) continue;
      if (rampTop && Math.abs(rampTop.y - this.colliders[i].maxY) < 0.12 &&
          rampTop.x >= box.minX && rampTop.x <= box.maxX && rampTop.z >= box.minZ && rampTop.z <= box.maxZ) continue;
      if (!hasLineOfSight(a.x, a.y + 0.035, a.z, b.x, b.y + 0.035, b.z, entry)) return false;
    }
    return true;
  }

  supported(a, b) {
    if (this.holes.length) return canWalkStraight(this, a, b, HUNTER_RADIUS);
    if (Math.max(a.y, b.y) < 0.38) return true;
    const steps = Math.max(2, Math.ceil(distance(a, b) / 0.85));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const y = a.y + (b.y - a.y) * t;
      if (y <= 0.38) continue;
      if (this.colliders.some((p) => Math.abs(p.maxY - y) < 0.38 && x >= p.minX - 0.2 && x <= p.maxX + 0.2 &&
          z >= p.minZ - 0.2 && z <= p.maxZ + 0.2)) continue;
      if (this.ramps.some((r) => x >= r.minX - 0.2 && x <= r.maxX + 0.2 && z >= r.minZ - 0.2 && z <= r.maxZ + 0.2 &&
          Math.abs(getRampHeightAt(r, x, z) - y) < 0.43)) continue;
      return false;
    }
    return true;
  }

  link(a, b) {
    if (a.rampMate === b) return this.clear(a, b, 0.4, a.y > b.y ? a : b);
    const onRamp = (p, r) => p.x >= r.minX - 0.15 && p.x <= r.maxX + 0.15 && p.z >= r.minZ - 0.15 && p.z <= r.maxZ + 0.15 &&
      Math.abs(getRampHeightAt(r, p.x, p.z) - p.y) < 0.5;
    return (Math.abs(a.y - b.y) < 0.42 || this.ramps.some((r) => onRamp(a, r) && onRamp(b, r))) &&
      this.clear(a, b) && this.supported(a, b);
  }

  // Alvo encostado num bloco: mira no ponto livre ao lado dele.
  findReachableGoal(goal) {
    if (this.clear(goal, goal)) return goal;
    // Num canto côncavo o ponto livre pede afastar nos dois eixos ao mesmo tempo.
    const xs = [goal.x];
    const zs = [goal.z];
    for (const box of this.expanded) {
      if (goal.y < box.minY || goal.y > box.maxY || goal.x < box.minX || goal.x > box.maxX ||
          goal.z < box.minZ || goal.z > box.maxZ) continue;
      xs.push(box.minX - 0.07, box.maxX + 0.07);
      zs.push(box.minZ - 0.07, box.maxZ + 0.07);
    }
    const alternatives = xs.flatMap((x) => zs.map((z) => ({ ...goal, x, z })));
    return alternatives.filter((p) => Math.abs(p.x) < this.half && Math.abs(p.z) < this.half &&
      distance(p, goal) < 0.95 && this.clear(p, p)).sort((a, b) => distance(a, goal) - distance(b, goal))[0] ?? goal;
  }

  canGoStraight(start, goal) {
    if (this.link(start, goal)) return true;
    return goal.y >= start.y - 0.4 && goal.y - start.y <= JUMP_LIMIT && this.clear(start, goal, JUMP_LIMIT) &&
      (goal.y <= 0.4 || distance(start, goal) <= 3.5) && (!this.holes.length || this.supported(start, goal));
  }

  // Gerador: cada next() gasta o trabalho de um passo e o último devolve a rota.
  *plan(start, wanted) {
    const goal = this.findReachableGoal(wanted);
    if (this.canGoStraight(start, goal)) return [goal];
    if (!this.nodes) yield* buildNodes(this);
    return yield* searchPath(this, start, goal);
  }

  route(start, goal) {
    const steps = this.plan(start, goal);
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
  }

  // Usa o passo sem busca. Só em mapa com buraco, onde a volta pelas pontes faz a busca ficar longa.
  warmUp() {
    if (!this.holes.length || !this.nodes) return;
    this.warming ??= warmEdges(this);
    this.warming.next();
  }

  // A rota sai de onde o cálculo começou: descarta os pontos que já ficaram para trás.
  dropPassed(from, path) {
    while (path.length > 1 && this.link(from, path[1])) path.shift();
    return path;
  }

  shouldJump(from, dx, dz) {
    const length = Math.hypot(dx, dz);
    if (length < 0.12) return false;
    const scale = Math.min(1, 1.1 / length);
    const ahead = { x: from.x + dx * scale, y: from.y, z: from.z + dz * scale };
    return !this.clear(from, ahead) && this.clear(from, ahead, JUMP_LIMIT);
  }
}
