// Planta da cidade sobre o labirinto: onde fica cada casa, muro, barraca e árvore.
import { CITY_Y } from './maze_layout.js';
import { COLORS, stone } from './maze_shapes.js';
import { makeOpenHouse, makeSolidHouse } from './maze_houses.js';
import { makeBridges, makeChurch, makeMonument, makeStall, makeTree } from './maze_landmarks.js';

const { cream, ochre, rose, blue, sage, roofRed, roofTeal, roofPlum } = COLORS;

// [x, z, largura, fundo, altura, parede, telhado]
const SOLID_HOUSES = [
  [-20, -44, 7, 6, 4.8, ochre, roofRed], [20, -44, 7, 6, 4.8, blue, roofPlum],
  [-44, -34, 7, 7, 5.4, rose, roofTeal], [44, -34, 7, 7, 5.4, ochre, roofRed],
  [-44, -26, 7, 6, 3.6, cream, roofRed], [44, -26, 7, 6, 3.6, sage, roofTeal],
  [-4, -35, 6, 5, 3.6, rose, roofRed], [-27, -6, 7, 6, 5.2, blue, roofRed],
  [21, -12, 6, 6, 4.4, rose, roofTeal], [46, -6, 7, 7, 5, cream, roofPlum],
  [-44, 14, 7, 6, 4.6, sage, roofPlum], [-44, 33, 7, 7, 5.4, ochre, roofRed],
  [32, 45, 7, 6, 4.6, sage, roofRed],
  [-10, 36, 6, 7, 5.2, blue, roofPlum], [12, 33, 6, 7, 4, cream, roofTeal], [44, 14, 7, 7, 4.8, blue, roofRed],
  [44, 44, 7, 7, 4.2, ochre, roofPlum], [-44, 44, 7, 6, 4.2, cream, roofTeal],
];
// [x, z, largura, fundo, eixo das portas, parede, telhado]
const OPEN_HOUSES = [
  [-46, -44, 7, 7, 'x', cream, roofTeal], [46, -44, 7, 7, 'x', rose, roofRed],
  [-22, -13.5, 7, 6, 'z', sage, roofPlum], [35, -12, 8, 7, 'x', ochre, roofTeal],
  [29, 4, 7, 7, 'x', blue, roofPlum], [-11, 22, 7, 7, 'z', cream, roofRed],
  [11, 22, 7, 7, 'z', ochre, roofTeal], [-24, 5, 7, 7, 'z', rose, roofRed],
];
// Muros baixos que cortam as linhas longas: [x, z, largura, fundo]
const WALLS = [
  [0, -40, 8, 0.6], [0, 40, 8, 0.6], [-24, -44, 0.6, 6], [24, -44, 0.6, 6], [-6, -44, 0.6, 5], [7.6, -44, 0.6, 5],
  [-32, 0, 0.6, 6], [16, -4, 0.6, 7], [-12, 12, 6, 0.6], [6, 14, 7, 0.6], [44, 38, 6, 0.6], [-44, 2, 6, 0.6],
  [-4, -12, 6, 0.6], [-14, 30, 0.6, 7], [16, 38, 0.6, 6], [0, 24, 0.6, 7], [-12, -2, 0.6, 5],
  [40, -12, 0.6, 6], [8, -34, 0.6, 6], [14, 6, 6, 0.6], [-32, -15.5, 6, 0.6],
  [0, -16.5, 0.6, 5], [44, 4, 6, 0.6], [-44, 24, 6, 0.6],
];
const STALLS = [[-42, -3, roofRed], [-36, 5, roofTeal], [-30, 0.5, roofPlum], [-36, -5, roofRed], [-42, 6, roofTeal]];
const TREES = [[-8, -8], [12, 9], [-8, 8], [20, -4], [-16, 40], [16, -35], [-16, -30], [40, 33], [44, -13], [-17, 8]];
const WALL_HEIGHT = 2.4;
const CHURCH = { x: 0.5, z: -25 };
const MONUMENT = { x: -5, z: 3 };

const makeHouses = () => [
  ...SOLID_HOUSES.flatMap(([x, z, w, d, height, wall, roof]) =>
    makeSolidHouse({ x, z, w, d, height, wall, roof })),
  ...OPEN_HOUSES.flatMap(([x, z, w, d, doors, wall, roof]) =>
    makeOpenHouse({ x, z, w, d, doors, wall, roof })),
];

export const makeCity = () => [
  ...makeHouses(),
  ...WALLS.map(([x, z, w, d]) => stone(x, CITY_Y, z, w, WALL_HEIGHT, d, COLORS.cream)),
  ...STALLS.flatMap(([x, z, roof]) => makeStall({ x, z, roof })),
  ...TREES.flatMap(([x, z]) => makeTree({ x, z })),
  ...makeChurch(CHURCH), ...makeMonument(MONUMENT), ...makeBridges(),
];
