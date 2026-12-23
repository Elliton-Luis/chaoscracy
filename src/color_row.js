// Fileiras de cores da janela de personagem, acima da lista de peças.

import { COSMETICS } from './config.js';
import { hasOutfitTrim, PIECE_COLORS } from './piece_colors.js';

const ROWS_BY_TAB = {
  outfit: [['outfit', 'Roupa'], ['outfitTrim', 'Detalhes']],
  pants: [['pants', 'Calça'], ['pantsTrim', 'Detalhes'], ['shoes', 'Calçado']],
  hairstyle: [['hair', 'Cabelo']],
  headgear: [['headgear', 'Peça']],
  face: [['face', 'Peça']],
  vest: [['vest', 'Peça']],
  skinTone: [['skin', 'Pele']],
};

// Só as peças que têm a opção "Sem..."; a calça "Da Roupa" continua visível e aceita cor.
const EMPTY_PIECE_SLOTS = new Set(['headgear', 'face', 'vest']);

// Uma fileira sem nada que possa pintar fica desativada.
function hasNothingToPaint(slot, appearance) {
  if (slot === 'outfitTrim') return !hasOutfitTrim(COSMETICS.outfits[appearance.outfit]);
  if (slot === 'pantsTrim') return COSMETICS.pants[appearance.pants].detailColor === undefined;
  // O queixo fendido é pele, e a pele tem a própria fileira.
  if (slot === 'face' && appearance.face === 'cleft_chin') return true;
  return EMPTY_PIECE_SLOTS.has(slot) && appearance[slot] === 'none';
}

export function renderColorRows(container, tab, appearance) {
  const rows = (ROWS_BY_TAB[tab] ?? []).map(([slot, label]) => {
    const disabled = hasNothingToPaint(slot, appearance);
    return createColorRow({ slot, label, disabled, selected: appearance.colors[slot] });
  });
  const focused = document.activeElement;
  const hadFocus = Boolean(focused && container.contains?.(focused));
  container.replaceChildren(...rows);
  if (hadFocus) restoreFocus(rows, focused.dataset);
}

// Sem isso, escolher a cor pelo teclado joga o foco para o corpo da página.
function restoreFocus(rows, { colorSlot, colorValue }) {
  rows.flatMap((row) => [...row.children])
    .find((item) => item.dataset?.colorSlot === colorSlot && item.dataset.colorValue === colorValue)
    ?.focus();
}

function createColorRow({ slot, label, disabled, selected }) {
  const row = document.createElement('div');
  row.className = 'color-row';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', `Cor: ${label}`);
  const title = document.createElement('span');
  title.className = 'color-row-label';
  title.textContent = label;

  const createChoice = (value, name, className) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.dataset.colorSlot = slot;
    button.dataset.colorValue = value;
    button.title = name;
    button.disabled = disabled;
    button.setAttribute('aria-label', name);
    button.setAttribute('aria-pressed', String(selected === value));
    return button;
  };

  const original = createChoice('original', 'Cor original', 'color-original');
  original.textContent = 'Cor original';
  const swatches = Object.values(PIECE_COLORS).map((item) => {
    const swatch = createChoice(item.id, item.name, 'color-swatch');
    swatch.style.backgroundColor = item.hex;
    return swatch;
  });
  row.append(title, original, ...swatches);
  return row;
}
