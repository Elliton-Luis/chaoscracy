// Lugares do Golpe de Estado e as distâncias da regra.
export const REACH = 1.5;

const MAX_HEIGHT_GAP = 1.5;
const MIN_SITE_DISTANCE = 30;

export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const isNear = (a, b, radius) => distance(a, b) <= radius && Math.abs(a.y - b.y) <= MAX_HEIGHT_GAP;

export const nearestWithin = (players, point, radius) => players
  .filter((player) => isNear(player, point, radius))
  .sort((a, b) => distance(a, point) - distance(b, point))[0];

const pairsOf = (points) => points.flatMap((a, i) => points.slice(i + 1).map((b) => [a, b]));

// No empate vale o primeiro par da lista.
function farthestPair(points) {
  return pairsOf(points).reduce(
    (best, pair) => (distance(...pair) > distance(...best) ? pair : best), [points[0], points[1] ?? points[0]]);
}

export function pickCoupPlaces(spawns, spots) {
  const [attack, defense] = farthestPair(spawns);
  const candidates = spots.length >= 2 ? spots : spawns;
  const imbalance = (site) => Math.abs(distance(site, attack) - distance(site, defense));
  const cost = ([a, b]) => imbalance(a) + imbalance(b);
  let sites = null;
  for (const pair of pairsOf(candidates)) {
    if (distance(...pair) >= MIN_SITE_DISTANCE && (!sites || cost(pair) < cost(sites))) sites = pair;
  }
  return { attack, defense, sites: sites ?? farthestPair(candidates) };
}
