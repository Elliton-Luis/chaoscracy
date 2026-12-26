// Fora do fosso: muros quebrados, cabeças de ponte, vila, acampamento de cerco e pedras.
import { makeBox, makeRamp, mergeStructures, repeatOnFourSides } from './castle_geometry.js';
import { makeMultiStoryHouse } from './map_structures.js';

// Muro em ruína, atravessado na faixa: trechos [z inicial, z final, altura].
const makeRuinedWall = (x, stretches) => stretches.map(([minZ, maxZ, height]) =>
  makeBox(x, x + 0.8, 0, height, minZ, maxZ, 'brick'));

function makeSideRuins() {
  return { obstacles: [
    // Cobertura nas cabeças da ponte e na frente do nascimento.
    makeBox(-8, -3.2, 0, 2.3, -37.6, -36.8, 'darkStone'),
    makeBox(3.2, 6.4, 0, 1.2, -37, -36.2, 'brick'),
    makeBox(6.4, 8, 0, 3.6, -37.4, -36, 'brick'),
    makeBox(-3.8, 3.8, 0, 2.4, -41.8, -41, 'brick'),
    ...makeRuinedWall(-13, [[-52, -48, 2], [-48, -43, 5.2], [-43, -39.5, 3.2]]),
    ...makeRuinedWall(12, [[-47, -42, 3], [-42, -37, 4.6], [-37, -34, 1.6]]),
    ...makeRuinedWall(-24, [[-41, -37.5, 2.2], [-37.5, -34, 4.4]]),
    ...makeRuinedWall(23, [[-52, -46, 3.4], [-46, -41, 6], [-38, -34, 3]]),
    makeBox(-20, -17, 0, 1.7, -46.5, -44.2, 'darkStone'),
    makeBox(16.4, 19, 0, 2.2, -41, -38.8, 'darkStone'),
    makeBox(-31, -28.6, 0, 1.5, -39, -36.8, 'darkStone'),
    makeBox(2.6, 5, 0, 1.4, -50, -48, 'darkStone'),
  ] };
}

// Plataforma de madeira com rampa, usada como torre de cerco e como mirante em ruína.
function makeSiegePlatform() {
  const top = 4.5;
  const post = (x, z) => makeBox(x, x + 0.6, 0, top - 0.4, z, z + 0.6, 'wood');
  return {
    obstacles: [
      post(38.2, -46), post(43.2, -46), post(38.2, -41), post(43.2, -41),
      makeBox(38, 44, top - 0.4, top, -46.2, -40.2, 'wood'),
      makeBox(38, 44, top, top + 1.1, -46.2, -45.8, 'wood'),
      makeBox(43.6, 44, top, top + 1.1, -45.8, -40.2, 'wood'),
      makeBox(39.5, 43.6, top, top + 1.1, -40.6, -40.2, 'wood'),
      makeBox(40.2, 41.8, 0, 1.6, -44, -42.4, 'crate'),
    ],
    ramps: [makeRamp(30, 38, 0, top, -45.6, -43, '+x', 'wood')],
  };
}

// Acampamento de cerco no nordeste: paliçada, catapulta e barracas.
const makeSiegeCamp = () => ({ obstacles: [
  makeBox(30, 36.5, 0, 2.6, -37.4, -36.6, 'wood'),
  makeBox(46.5, 47.3, 0, 2.6, -40, -34.5, 'wood'),
  makeBox(36, 39.6, 0, 1.2, -50, -48.4, 'wood'),
  makeBox(37.4, 38.2, 1.2, 4, -49.6, -48.8, 'wood'),
  makeBox(47, 50, 0, 2, -49, -46.6, 'rust'),
  makeBox(30, 32.4, 0, 1.5, -49.6, -47.6, 'crate'),
] });

// Muros altos em ruína no sudoeste, junto do mirante.
const makeSouthwestRuins = () => ({ obstacles: [
  makeBox(-37, -30, 0, 3.4, 36.6, 37.4, 'darkStone'),
  makeBox(-47.3, -46.5, 0, 5, 34.5, 40, 'darkStone'),
  makeBox(-40, -36.4, 0, 2, 48.4, 50, 'darkStone'),
  makeBox(-50, -47, 0, 2.6, 46.6, 49, 'darkStone'),
] });

function makeVillage() {
  const houses = [[-42, -41], [42, 41]].map(([x, z]) => makeMultiStoryHouse({ x, z, w: 10, d: 9, floors: 1,
    wallMat: 'brick', interiorMat: 'wood', floorMat: 'wood', roofMat: 'wood' }));
  return mergeStructures(...houses, { obstacles: [
    makeBox(-34.2, -31.8, 0, 1.3, -47, -45, 'crate'),
    makeBox(-50, -46, 0, 1.2, -33.4, -32.6, 'wood'),
    makeBox(31.8, 34.2, 0, 1.3, 45, 47, 'crate'),
    makeBox(46, 50, 0, 1.2, 32.6, 33.4, 'wood'),
  ] });
}

// O mirante do sudoeste é o do nordeste, girado em meia volta.
function makeCornerPlatforms() {
  const platform = makeSiegePlatform();
  const turned = {
    obstacles: platform.obstacles.map((box) => ({ ...box, x: -box.x, z: -box.z })),
    ramps: platform.ramps.map((ramp) => makeRamp(-ramp.maxX, -ramp.minX, ramp.yLow, ramp.yHigh, -ramp.maxZ, -ramp.minZ, '-x', ramp.mat)),
  };
  return mergeStructures(platform, turned);
}

export function makeOutskirts() {
  return mergeStructures(repeatOnFourSides(makeSideRuins()), makeVillage(), makeCornerPlatforms(),
    makeSiegeCamp(), makeSouthwestRuins());
}
