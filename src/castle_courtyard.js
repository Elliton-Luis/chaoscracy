// Pátio do castelo: muros internos com portas, biombos dos portões, poço, estábulo, forja e barracas.
import { makeBox, makeWallWithOpenings } from './castle_geometry.js';
import { RAMPART } from './castle_parts.js';

const WALL_HEIGHT = 3.4;

const doorway = (from, to) => ({ from, to, bottom: 0, top: 2.8 });

function makeInnerWalls() {
  const openings = [doorway(-16.4, -13.8), doorway(-1.6, 1.6), doorway(13.8, 16.4)];
  return [[-9.9, -9.3], [9.3, 9.9]].flatMap((across) => makeWallWithOpenings({
    axis: 'z', from: -RAMPART.INNER, to: RAMPART.INNER, across, yMin: 0, yMax: WALL_HEIGHT, openings, mat: 'brick' }));
}

// Muro atrás de cada portão: quem entra contorna, e ninguém atira de fora a fora.
const makeGateScreens = () => [
  makeBox(-3.2, 3.2, 0, 3.2, -20.8, -20.2, 'darkStone'),
  makeBox(-3.2, 3.2, 0, 3.2, 20.2, 20.8, 'darkStone'),
  makeBox(-20.8, -20.2, 0, 3.2, -3.2, 3.2, 'darkStone'),
  makeBox(20.2, 20.8, 0, 3.2, -3.2, 3.2, 'darkStone'),
];

const makeTent = (x, z, mat) => [
  ...[[-1.5, -1.1], [1.2, -1.1], [-1.5, 0.8], [1.2, 0.8]].map(([dx, dz]) =>
    makeBox(x + dx, x + dx + 0.3, 0, 2.4, z + dz, z + dz + 0.3, 'wood')),
  makeBox(x - 1.8, x + 1.8, 2.4, 2.8, z - 1.4, z + 1.4, mat),
  makeBox(x - 0.9, x + 0.7, 0, 1.1, z - 0.4, z + 0.6, 'crate'),
];

const makeWell = (x, z) => [
  makeBox(x - 1.4, x + 1.4, 0, 1.1, z - 1.4, z - 1, 'darkStone'),
  makeBox(x - 1.4, x + 1.4, 0, 1.1, z + 1, z + 1.4, 'darkStone'),
  makeBox(x - 1.4, x - 1, 0, 3, z - 1, z + 1, 'darkStone'),
  makeBox(x + 1, x + 1.4, 0, 3, z - 1, z + 1, 'darkStone'),
  makeBox(x - 1.6, x + 1.6, 3, 3.4, z - 1.2, z + 1.2, 'wood'),
  // Boca cheia até perto da borda: quem cair dentro sai a pé.
  makeBox(x - 1, x + 1, 0, 0.8, z - 1, z + 1, 'darkStone'),
];

const makeStable = () => [
  ...[11.4, 14.4, 17.4].flatMap((x) => [
    makeBox(x, x + 0.4, 0, 1.6, 11.4, 14.6, 'wood'),
    makeBox(x, x + 0.4, 0, 3, 17, 17.4, 'wood'),
  ]),
  makeBox(11.2, 18.2, 3, 3.4, 13, 17.8, 'wood'),
  makeBox(12.2, 13.8, 0, 1.2, 15.4, 17, 'crate'),
];

const makeForge = () => [
  makeBox(16.4, 19, 0, 2.6, -18.4, -16, 'darkStone'),
  makeBox(17.1, 18.3, 2.6, 6.2, -17.8, -16.6, 'darkStone'),
  makeBox(13.6, 14.8, 0, 0.9, -17, -16.2, 'rust'),
  makeBox(11.8, 16.6, 0, 3.2, -13.2, -12.6, 'brick'),
];

const makeCrateStack = (x, z) => [
  makeBox(x - 0.8, x + 0.8, 0, 1.5, z - 0.8, z + 0.8, 'crate'),
  makeBox(x - 0.55, x + 0.55, 1.5, 2.6, z - 0.55, z + 0.55, 'wood'),
];

export function makeCourtyard() {
  const obstacles = [
    ...makeInnerWalls(),
    ...makeGateScreens(),
    // Pátios norte e sul: cobertura em volta das Seções, fora do disco dos murinhos.
    ...makeCrateStack(-6.6, -11), ...makeCrateStack(6.4, -19), ...makeCrateStack(6.6, 11), ...makeCrateStack(-6.4, 19),
    makeBox(5, 9.3, 0, 3.2, -14.2, -13.6, 'brick'),
    makeBox(-9.3, -5, 0, 3.2, 13.6, 14.2, 'brick'),
    // Pátio oeste: a faixa do meio fica livre para a torre da bandeira.
    ...makeWell(-11.7, -4.5), ...makeCrateStack(-11.3, 7),
    makeBox(-16.5, -9.9, 0, 3.2, -14.4, -13.8, 'brick'),
    makeBox(-20.6, -14, 0, 3.2, 13.6, 14.2, 'brick'),
    ...makeTent(-18, 18, 'rust'), ...makeTent(-13.5, -18.6, 'wood'),
    // Pátio leste: muros desencontrados, estábulo e forja.
    makeBox(9.9, 16.4, 0, 3.4, -6.6, -6, 'brick'),
    makeBox(14, 20.2, 0, 3.4, 5.6, 6.2, 'brick'),
    ...makeStable(), ...makeForge(), ...makeCrateStack(14.6, 0.4), ...makeCrateStack(19, 11),
  ];
  return { obstacles };
}
