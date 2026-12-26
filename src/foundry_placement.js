// Diz se uma peça cabe na Fundição sem bater em nada: usado pelos muros e pelas pernas das passarelas.
const TOUCH = 0.05;
const RAMP_MARGIN = 0.3;
const RAMP_FRONT = 2.3;
const HOLE_MARGIN = 0.8;
const JUMP_ROUTE_HALF_WIDTH = 3.6;
const SITE_CLEARANCE = 4.2;
const SPAWN_CLEARANCE = 3;
const HEAD_ROOM = 1.9;
// Faixa que a torre da bandeira ocupa em volta do `flagSpot`.
const FLAG_LANE = { side: 2.9, back: 10.6, front: 13.1, height: 6.6 };

const overlaps = (aMin, aMax, bMin, bMax) => Math.min(aMax, bMax) - Math.max(aMin, bMin) > TOUCH;

const bounds = (box) => ({
  minX: box.x - box.w / 2, maxX: box.x + box.w / 2, minY: box.y - box.h / 2, maxY: box.y + box.h / 2,
  minZ: box.z - box.d / 2, maxZ: box.z + box.d / 2,
});

const overlapsFlat = (a, b) => overlaps(a.minX, a.maxX, b.minX, b.maxX) && overlaps(a.minZ, a.maxZ, b.minZ, b.maxZ);

const grow = (rect, by) => ({
  minX: rect.minX - by, maxX: rect.maxX + by, minZ: rect.minZ - by, maxZ: rect.maxZ + by,
});

// A rampa mais o chão livre diante da ponta baixa.
function rampKeepOut(ramp) {
  const zone = grow(ramp, RAMP_MARGIN);
  const axis = ramp.dir.endsWith('x') ? 'X' : 'Z';
  if (ramp.dir.startsWith('+')) zone[`min${axis}`] -= RAMP_FRONT;
  else zone[`max${axis}`] += RAMP_FRONT;
  return zone;
}

const distanceToRect = (point, rect) => Math.hypot(
  point.x - Math.max(rect.minX, Math.min(rect.maxX, point.x)),
  point.z - Math.max(rect.minZ, Math.min(rect.maxZ, point.z)));

function crossesJumpRoute(area, pads) {
  return pads.some((pad) => distanceToRect(pad, area) < JUMP_ROUTE_HALF_WIDTH);
}

const blocksFlagLane = (area, { x, z }) => area.minY < FLAG_LANE.height && overlapsFlat(area, {
  minX: x - FLAG_LANE.side, maxX: x + FLAG_LANE.side, minZ: z - FLAG_LANE.back, maxZ: z + FLAG_LANE.front,
});

export function fitsInFoundry(box, map) {
  const area = bounds(box);
  if (blocksFlagLane(area, map.flagSpot)) return false;
  if (map.coupSites.some((site) => distanceToRect(site, area) < SITE_CLEARANCE)) return false;
  if (map.spawns.some((spawn) => distanceToRect(spawn, area) < SPAWN_CLEARANCE)) return false;
  if (crossesJumpRoute(area, map.skyRoute.pads)) return false;
  if ((map.groundHoles ?? []).some((hole) => overlapsFlat(area, grow(hole, HOLE_MARGIN)))) return false;
  if (map.ramps.some((ramp) => area.maxY > ramp.yLow + TOUCH && area.minY < ramp.yHigh + HEAD_ROOM &&
      overlapsFlat(area, rampKeepOut(ramp)))) return false;
  return !map.obstacles.some((other) => {
    const taken = bounds(other);
    return overlaps(area.minY, area.maxY, taken.minY, taken.maxY) && overlapsFlat(area, taken);
  });
}
