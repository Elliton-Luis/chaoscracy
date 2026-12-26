// Montagem do grafo e busca de rota do Caçador, em geradores que param quando gastam o trabalho do passo.
import { listPitNodes } from './hunter_terrain.js';

// Unidades de trabalho (cerca de um bloco conferido) por passo: perto de 4 ms de CPU.
const WORK_PER_STEP = 45_000;
const TWIN_SPACING = 0.6;
// Trecho mais longo do grafo em mapa grande: os pontos são densos, e ligação longa quase sempre bate em algo.
const MAX_EDGE = 18;
// Abaixo disto o grafo é pequeno: não vale limitar, e um ponto poderia ficar sem vizinho.
const SPARSE_GRAPH = 200;
const START = 0;
const GOAL = 1;
// Math.sqrt em vez de Math.hypot: a busca mede distâncias milhões de vezes, e hypot custa várias vezes mais.
function distance(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// Conta trabalho, e não relógio: a rota fica igual em toda execução.
function* pauseWhenSpent(navigation) {
  if (navigation.work < WORK_PER_STEP) return;
  navigation.work = 0;
  yield;
}

function listRampEnds(ramp) {
  const onX = ramp.dir.endsWith('x');
  const positive = ramp.dir.startsWith('+');
  const a = (onX ? ramp.minX : ramp.minZ) + 0.03;
  const b = (onX ? ramp.maxX : ramp.maxZ) - 0.03;
  const mid = onX ? (ramp.minZ + ramp.maxZ) / 2 : (ramp.minX + ramp.maxX) / 2;
  const at = (along, y) => (onX ? { x: along, y, z: mid } : { x: mid, y, z: along });
  const low = at(positive ? a : b, ramp.yLow);
  const high = at(positive ? b : a, ramp.yHigh);
  low.rampMate = high;
  high.rampMate = low;
  return [low, high];
}

// Quinas quase no mesmo lugar não abrem caminho novo e encarecem cada busca.
function dropTwins(nodes) {
  const taken = new Set();
  return nodes.filter((node) => {
    if (node.rampMate) return true;
    const cell = [node.x, node.y, node.z].map((value) => Math.round(value / TWIN_SPACING)).join(',');
    return !taken.has(cell) && taken.add(cell);
  });
}

export function* buildNodes(navigation) {
  const { expanded, half, ramps, holes } = navigation;
  const nodes = [];
  for (const box of expanded) {
    if (box.maxY <= 0.39 || box.minY > 0.02) continue;
    for (const x of [box.minX - 0.09, box.maxX + 0.09]) {
      for (const z of [box.minZ - 0.09, box.maxZ + 0.09]) {
        const corner = { x, y: 0, z };
        if (Math.abs(x) < half && Math.abs(z) < half && navigation.clear(corner, corner)) nodes.push(corner);
        yield* pauseWhenSpent(navigation);
      }
    }
  }
  nodes.push(...ramps.flatMap(listRampEnds));
  nodes.push(...navigation.extraNodes.filter((p) => navigation.clear(p, p) && navigation.supported(p, p)));
  if (holes.length) nodes.push(...listPitNodes(navigation).filter((p) => navigation.clear(p, p)));
  navigation.nodes = dropTwins(nodes);
}

// Ligações já recusadas ou aceitas. Entre pontos fixos a resposta vale para as próximas buscas.
function createEdgeMemory(navigation, nodes) {
  const own = new Map();
  const storeOf = (a, b) => (a > GOAL && b > GOAL ? navigation.staticEdges : own);
  const keyOf = (a, b) => Math.min(a, b) * nodes.length + Math.max(a, b);
  return {
    isRefused: (a, b) => storeOf(a, b).get(keyOf(a, b)) === false,
    isLinked(a, b) {
      const store = storeOf(a, b);
      const key = keyOf(a, b);
      if (!store.has(key)) store.set(key, navigation.link(nodes[a], nodes[b]));
      return store.get(key);
    },
  };
}

// No fundo de um buraco os pontos são poucos: lá o trecho pode ser longo.
const isTooLong = ({ nodes }, a, b, length) => length > MAX_EDGE && nodes.length > SPARSE_GRAPH &&
  (nodes[a].y > -0.38 || nodes[b].y > -0.38);

// Melhor pai que sobra para um ponto, entre os já fechados.
function reconnect(search, node) {
  const { nodes, closed, costs, parent, edges } = search;
  costs[node] = Infinity;
  for (const from of closed) {
    if (costs[from] >= costs[node]) continue;
    const length = distance(nodes[from], nodes[node]);
    const cost = costs[from] + length;
    if (cost >= costs[node] || isTooLong(search, from, node, length) || edges.isRefused(from, node)) continue;
    costs[node] = cost;
    parent[node] = from;
  }
}

function close(search, node) {
  const { nodes, closed, isClosed, costs, parent, edges } = search;
  closed.push(node);
  isClosed[node] = 1;
  for (let i = 1; i < nodes.length; i++) {
    if (isClosed[i] || costs[node] >= costs[i]) continue;
    const length = distance(nodes[node], nodes[i]);
    const cost = costs[node] + length;
    if (cost >= costs[i] || isTooLong(search, node, i, length) || edges.isRefused(node, i)) continue;
    costs[i] = cost;
    parent[i] = node;
  }
}

function pickOpenNode({ nodes, isClosed, costs, remaining }) {
  let best = -1;
  let score = Infinity;
  for (let i = 1; i < nodes.length; i++) {
    if (isClosed[i]) continue;
    const candidate = costs[i] + remaining[i];
    if (candidate < score) { best = i; score = candidate; }
  }
  return best;
}

// A* que só confere uma ligação quando o ponto dela é o próximo: confere muito menos e acha o mesmo caminho.
export function* searchPath(navigation, start, goal) {
  const nodes = [start, goal, ...navigation.nodes];
  const search = {
    nodes, closed: [], isClosed: new Uint8Array(nodes.length),
    costs: new Float64Array(nodes.length).fill(Infinity), parent: new Int32Array(nodes.length).fill(-1),
    edges: createEdgeMemory(navigation, nodes), remaining: Float64Array.from(nodes, (node) => distance(node, goal)),
  };
  search.costs[START] = 0;
  close(search, START);
  let closest = START;
  for (let best = pickOpenNode(search); best >= 0; best = pickOpenNode(search)) {
    navigation.work += nodes.length;
    yield* pauseWhenSpent(navigation);
    if (!search.edges.isLinked(search.parent[best], best)) {
      navigation.work += search.closed.length;
      reconnect(search, best);
      continue;
    }
    if (search.remaining[best] < search.remaining[closest]) closest = best;
    if (best === GOAL) break;
    close(search, best);
  }
  const path = [];
  for (let i = closest; i > START; i = search.parent[i]) path.unshift(nodes[i]);
  return path;
}

// Confere de antemão as ligações curtas entre pontos fixos, para a próxima busca longa já achar tudo pronto.
export function* warmEdges(navigation) {
  const nodes = [null, null, ...navigation.nodes];
  const edges = createEdgeMemory(navigation, nodes);
  for (let a = GOAL + 1; a < nodes.length; a++) {
    for (let b = a + 1; b < nodes.length; b++) {
      if (distance(nodes[a], nodes[b]) > MAX_EDGE) continue;
      edges.isLinked(a, b);
      yield* pauseWhenSpent(navigation);
    }
  }
}
