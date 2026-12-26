// Murinhos das Seções do Golpe de Estado.
import { pickCoupPlaces } from './coup_places.js';
import { COUP_SITE_TABLE } from './coup_site_table.js';

const QUARTER_TURN = Math.PI / 2;
const HALF_SIDE = 2.15;
const THICKNESS = 0.45;
const HEIGHT = 1.1;
const MIN_LENGTH = 0.2;
const TEAM_HALF_WIDTH = (36 * Math.PI) / 180;
const SPARE_HALF_WIDTH = (15 * Math.PI) / 180;

// Dois lados por onde os times chegam, em ângulo visto da Seção.
function listTeamAngles(site, attack, defense) {
  // Lados mais juntos que isto empilham os trechos e cobrem pouco da volta.
  const MIN_SIDE_GAP = (80 * Math.PI) / 180;
  const angleTo = (point) => Math.atan2(point.z - site.z, point.x - site.x);
  const first = angleTo(attack);
  const turn = Math.atan2(Math.sin(angleTo(defense) - first), Math.cos(angleTo(defense) - first));
  const middle = first + turn / 2;
  const halfGap = (Math.sign(turn) || 1) * Math.max(Math.abs(turn), MIN_SIDE_GAP) / 2;
  return [middle - halfGap, middle + halfGap];
}

// O terceiro trecho vai no meio do maior vão, para sobrarem passagens dos dois lados dele.
function findWidestGapMiddle([first, second]) {
  const turn = Math.PI * 2;
  const between = (((second - first) % turn) + turn) % turn;
  return between > Math.PI ? first + between / 2 : second + (turn - between) / 2;
}

// Os trechos ficam num quadrado em volta do ponto. Só os lados de x usam o canto:
// assim dois blocos encostam, mas nunca se cruzam.
function createSideBlock(site, side, from, to, mat) {
  const sideAngle = side * QUARTER_TURN;
  const facesX = side % 2 === 0;
  const reach = facesX ? HALF_SIDE + THICKNESS / 2 : HALF_SIDE - THICKNESS / 2;
  // Trecho que passa do canto vai até o limite do lado.
  const offsetAt = (angle) => {
    const local = angle - sideAngle;
    if (Math.abs(local) >= QUARTER_TURN / 2) return Math.sign(local) * reach;
    return Math.max(-reach, Math.min(reach, HALF_SIDE * Math.tan(local)));
  };
  const start = offsetAt(from);
  const end = offsetAt(to);
  const normalX = Math.round(Math.cos(sideAngle));
  const normalZ = Math.round(Math.sin(sideAngle));
  const middle = (start + end) / 2;
  return {
    x: site.x + normalX * HALF_SIDE - normalZ * middle,
    y: site.y + HEIGHT / 2,
    z: site.z + normalZ * HALF_SIDE + normalX * middle,
    w: facesX ? THICKNESS : end - start,
    h: HEIGHT,
    d: facesX ? end - start : THICKNESS,
    mat,
  };
}

// Um trecho vira um bloco por lado do quadrado que ele toca.
function createArcBlocks(site, middle, halfWidth, mat) {
  const from = middle - halfWidth;
  const to = middle + halfWidth;
  const blocks = [];
  for (let side = Math.round(from / QUARTER_TURN); side <= Math.round(to / QUARTER_TURN); side++) {
    const wrapped = ((side % 4) + 4) % 4;
    const shift = (side - wrapped) * QUARTER_TURN;
    const block = createSideBlock(site, wrapped, from - shift, to - shift, mat);
    if (Math.max(block.w, block.d) >= MIN_LENGTH) blocks.push(block);
  }
  return blocks;
}

function createSiteCover(site, attack, defense, mat) {
  const teamAngles = listTeamAngles(site, attack, defense);
  const spare = createArcBlocks(site, findWidestGapMiddle(teamAngles), SPARE_HALF_WIDTH, mat);
  // Um bloco só no terceiro trecho: o total fica de 3 a 5.
  spare.sort((a, b) => Math.max(b.w, b.d) - Math.max(a.w, a.d));
  return [...teamAngles.flatMap((angle) => createArcBlocks(site, angle, TEAM_HALF_WIDTH, mat)), spare[0]];
}

function pickCommonMaterial(obstacles) {
  const counts = new Map();
  for (const { mat, noCollision } of obstacles) {
    if (mat && !noCollision) counts.set(mat, (counts.get(mat) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'concrete';
}

// Um mapa que define coupSites precisa deixar 3,5 m livres em volta de cada ponto.
export function addCoupCover(map) {
  map.coupSites ??= COUP_SITE_TABLE[map.id].map(([x, z]) => ({ x, y: 0, z }));
  const { attack, defense } = pickCoupPlaces(map.spawns, map.coupSites);
  const mat = pickCommonMaterial(map.obstacles);
  for (const site of map.coupSites) map.obstacles.push(...createSiteCover(site, attack, defense, mat));
}
