// Cabelos e calvícies: catálogo, montagem, balanço e brilho da careca.
// Só aparência: nada aqui entra nas malhas de acerto.

import { createGlint } from './hair_glint.js';
import { addDefaultHair, addCombOver, addFriarHair, addSideTufts, addTopBlock } from './hair_bald.js';
import { addFullHair, FULL_STYLES } from './hair_full.js';
import { addSparseHairs, addStrand, STRAND_STYLES } from './hair_strands.js';

const style = (id, name, desc, { bald = false } = {}) => [id, { id, name, desc, bald }];

// "bald" diz se o avatar da lista mostra o alto da cabeça careca.
export const HAIRSTYLES = Object.fromEntries([
  style('default', 'Cabelo Comum', 'O cabelo de sempre'),
  style('afro', 'Afro', 'Volume grande e redondo'),
  style('long_straight', 'Longo Liso', 'Liso até o meio das costas'),
  style('long_wavy', 'Longo Ondulado', 'Até os ombros, com ondas'),
  style('curly', 'Cacheado', 'Cachos até a altura do queixo'),
  style('dreads', 'Dreads', 'Dreads grossos até os ombros'),
  style('box_braids', 'Tranças', 'Tranças finas até as costas'),
  style('cornrows', 'Trança Nagô', 'Fileiras rentes à cabeça'),
  style('ponytail', 'Rabo de Cavalo', 'Preso atrás, com a ponta solta'),
  style('bun', 'Coque', 'Preso em um coque no alto'),
  style('mohawk', 'Moicano', 'Faixa alta no meio'),
  style('quiff', 'Topete', 'Frente alta jogada para trás'),
  style('bob', 'Chanel', 'Corte reto com franja'),
  style('buzz', 'Raspado', 'Bem baixo, rente à cabeça'),
  style('mullet', 'Mullet', 'Curto na frente, comprido na nuca'),
  style('friar', 'Frade', 'Coroa de cabelo com o alto redondo careca', { bald: true }),
  style('sides_only', 'Só dos Lados', 'Dois tufos cheios acima das orelhas', { bald: true }),
  style('top_only', 'Só o Tampo', 'Um bloco no alto, com os lados raspados'),
  style('comb_over', 'Tiozinho', 'Mechas penteadas por cima e têmporas grisalhas'),
  style('sparse_top', 'Poucos Fios', 'Sete fiozinhos no alto', { bald: true }),
  style('shiny_bald', 'Careca Brilhante', 'Sem cabelo e com brilho', { bald: true }),
  style('strand_wavy', 'Fio Ondulado', 'Um fio em pé com três ondas', { bald: true }),
  style('strand_braid', 'Fio Trançado', 'Uma trança fina com elástico', { bald: true }),
]);

const COVERS_ALL_HAIR = new Set(['ski_mask', 'skull_mask', 'gas_mask', 'chicken_head', 'army_helmet', 'heisenberg_hat']);
const COVERS_TOP_HAIR = new Set(['cap', 'police_hat', 'top_hat', 'bear_beanie']);
const GLINT_PERIOD = 6;
const GLINT_DURATION = 0.4;
const SWAY_ANGLE = 0.14;
const SWAY_SPEED = 9;
const SETTLE_RATE = 10;
// O comprimento só abre para trás: nunca balança para dentro do tronco.
const TAIL_ANGLE = 0.08;

const BUILDERS = {
  default: addDefaultHair,
  friar: addFriarHair,
  sides_only: addSideTufts,
  top_only: addTopBlock,
  comb_over: addCombOver,
  sparse_top: (head, { hairMaterial, topHidden }) => {
    if (!topHidden) addSparseHairs(head, hairMaterial);
  },
  shiny_bald: () => {},
};

// Monta o cabelo na cabeça e devolve o que se mexe: o fio e o brilho.
export function addHairstyle(head, { hairstyle, headId, vestId, highCollar, hairMaterial, createMaterial }) {
  const rig = { strand: null, tail: null, glint: null, swayClock: 0, glintClock: 0 };
  const id = Object.hasOwn(HAIRSTYLES, hairstyle) ? hairstyle : 'default';
  // O capacete deixa o comprimento de trás à mostra; as demais peças fechadas escondem tudo.
  const helmetShows = headId === 'army_helmet' && FULL_STYLES.has(id);
  if (COVERS_ALL_HAIR.has(headId) && !helmetShows) return rig;
  if (FULL_STYLES.has(id)) {
    rig.tail = addFullHair(head, id, { headId, vestId, highCollar, hairMaterial });
    return rig;
  }
  const topHidden = COVERS_TOP_HAIR.has(headId);
  if (STRAND_STYLES.has(id)) {
    if (!topHidden) rig.strand = addStrand(head, id, hairMaterial, createMaterial, headId);
    return rig;
  }
  BUILDERS[id](head, { headId, hairMaterial, createMaterial, topHidden });
  if (id === 'shiny_bald' && headId === 'none') {
    rig.glint = createGlint();
    head.add(rig.glint);
  }
  return rig;
}

function swayStrand(rig, dt, moving) {
  const { sway, swayAngle = SWAY_ANGLE } = rig.strand.userData;
  if (moving) {
    rig.swayClock += dt;
    rig.strand.rotation[sway] = Math.sin(rig.swayClock * SWAY_SPEED) * swayAngle;
    return;
  }
  const rest = rig.strand.rotation[sway] * Math.max(0, 1 - dt * SETTLE_RATE);
  rig.strand.rotation[sway] = Math.abs(rest) < 0.002 ? 0 : rest;
}

function swayTail(rig, dt, moving) {
  if (moving) {
    rig.swayClock += dt;
    rig.tail.rotation.x = -TAIL_ANGLE * (0.5 + 0.5 * Math.sin(rig.swayClock * SWAY_SPEED));
    return;
  }
  const rest = rig.tail.rotation.x * Math.max(0, 1 - dt * SETTLE_RATE);
  rig.tail.rotation.x = Math.abs(rest) < 0.002 ? 0 : rest;
}

// "moving" vale andando ou no ar; "canShine" é falso com o jogador morto ou invisível.
export function updateHairstyle(rig, dt, { moving, canShine }) {
  if (rig.strand) swayStrand(rig, dt, moving);
  if (rig.tail) swayTail(rig, dt, moving);
  if (!rig.glint) return;
  rig.glintClock = (rig.glintClock + dt) % GLINT_PERIOD;
  rig.glint.visible = canShine && rig.glintClock < GLINT_DURATION;
}
