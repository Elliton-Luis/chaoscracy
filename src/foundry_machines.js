// Máquinas grandes do pátio: prensa, caldeira, britador e a esteira elevada. A turbina fica no galpão.
import { makeBlock, makeBox } from './map_blocks.js';

// Cada máquina é um corpo maciço apoiado no chão, com os detalhes em cima e dos lados.
function makePress(x, z) {
  return [
    makeBlock(x, 0, z, 5, 5.4, 3.6, 'darkStone'),
    makeBlock(x, 5.4, z, 6.2, 1.2, 4.2, 'rust'),
    makeBlock(x, 6.6, z, 1.4, 1.4, 1.4, 'darkStone'),
    ...[-2.9, 2.9].map((dx) => makeBlock(x + dx, 0, z, 0.8, 5.4, 4.2, 'rust')),
    makeBlock(x, 0, z + 2.3, 3, 1.3, 1, 'concrete'),
  ];
}

// Tambor deitado, com as tampas nas pontas e os canos em cima.
function makeBoiler(x, z) {
  return [
    makeBlock(x, 0, z, 7, 5.2, 4.4, 'rust'),
    ...[-4, 4].map((dx) => makeBlock(x + dx, 1.2, z, 1, 3.2, 3.2, 'darkStone')),
    ...[-2.5, 0, 2.5].map((dx) => makeBlock(x + dx, 5.2, z, 0.5, 0.3, 4.6, 'darkStone')),
    makeBlock(x + 1.3, 5.2, z, 1.2, 1.4, 1.2, 'darkStone'),
    makeBlock(x + 1.3, 6.6, z, 0.6, 2.2, 0.6, 'concrete'),
  ];
}

function makeCrusher(x, z) {
  return [
    makeBlock(x, 0, z, 4.2, 5.2, 3.8, 'darkStone'),
    makeBlock(x, 5.2, z, 5.6, 1, 4.8, 'rust'),
    makeBlock(x, 6.2, z, 4, 0.6, 3.4, 'crate'),
    ...[-2.5, 2.5].map((dx) => makeBlock(x + dx, 0, z, 0.8, 3, 2.6, 'rust')),
  ];
}

function makeConveyor(z) {
  const [from, to] = [-30, 30];
  // As duas falhas deixam passar as rampas que sobem para a ponte.
  const belts = [[from, -12], [-8.6, 8.6], [12, to]].map(([a, b]) => makeBox(a, b, 4.6, 5, z - 1, z + 1, 'rust'));
  const legs = [-27, -20, -14, -4, 4, 14, 20, 27].flatMap((x) => [-0.8, 0.8]
    .map((dz) => makeBlock(x, 0, z + dz, 0.35, 4.6, 0.35, 'darkStone')));
  const ore = [-24, -16, -7, 6, 15, 23].map((x) => makeBlock(x, 5, z, 1.6, 0.6, 1.1, 'crate'));
  return [
    ...legs, ...ore,
    ...belts,
    // Silo de carga numa ponta e moega na outra
    makeBox(from - 3, from, 0, 6.4, z - 1.6, z + 1.6, 'concrete'),
    makeBox(to, to + 3, 0, 3.6, z - 1.6, z + 1.6, 'darkStone'),
    makeBox(to, to + 2.4, 3.6, 6, z - 1.2, z + 1.2, 'rust'),
  ];
}

export const makeMachines = () => [
  ...makePress(-48.5, 12),
  ...makeBoiler(-12, 24),
  ...makeCrusher(48, 15),
  ...makeConveyor(-23),
];
