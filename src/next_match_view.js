import { MATCH_OBJECTIVES } from './match_objectives.js';
import { ROOM_MODES } from './network/protocol.js';
import { ANY_CHOICE, mayLoseCoup, mayLoseCtf, NEXT_MATCH_OPTIONS } from './next_match_vote.js';

const LINE_TITLES = { map: 'Mapa', objective: 'Modo', roomMode: 'Regras' };
const OPTION_LABELS = {
  map: { same: 'Mesmo mapa', other: 'Outro mapa' },
  // O nome longo do CTF não cabe numa tecla.
  objective: { ...Object.fromEntries(Object.entries(MATCH_OBJECTIVES).map(([id, { label }]) => [id, label])), ctf: 'CTF' },
  roomMode: Object.fromEntries(Object.entries(ROOM_MODES).map(([id, { label }]) => [id, label])),
};
const CTF_WARNING = 'CTF não existe em FPS: se os dois vencerem, vale Mata-mata.';
const COUP_WARNING = 'Golpe de Estado aceita até 8 pessoas: se vencer, vale Mata-mata.';
const OPTION_ICONS = { same: 'again', other: 'map', normal: 'fps' };

function createElement(tag, className, text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function createOption(line, option) {
  const button = createElement('button', 'next-match-option');
  button.type = 'button';
  button.dataset.line = line;
  button.dataset.option = option;
  if (option !== ANY_CHOICE) {
    const icon = `<svg class="urna-icon" aria-hidden="true"><use href="./menu-icons.svg#${OPTION_ICONS[option] ?? option}" /></svg>`;
    button.innerHTML = icon;
  }
  const label = createElement('span', 'next-match-label', OPTION_LABELS[line][option] ?? 'Tanto faz');
  button.append(label, createElement('strong', 'next-match-count'));
  return button;
}

// Painel da votação na tela de fim de partida. Monta uma vez, para o foco do teclado não se perder.
export class NextMatchView {
  constructor(panel, playAgainButton) {
    this.panel = panel;
    this.playAgainButton = playAgainButton;
    if (!panel) return;
    this.summary = createElement('p', 'next-match-summary');
    this.warning = createElement('p', 'next-match-warning hidden');
    this.warning.setAttribute('role', 'status');
    this.panel.append(this.summary);
    for (const [line, options] of Object.entries(NEXT_MATCH_OPTIONS)) {
      const group = createElement('fieldset', `next-match-line next-match-line-${line}`);
      group.append(createElement('legend', '', LINE_TITLES[line]), ...options.map((option) => createOption(line, option)));
      this.panel.append(group);
    }
    this.panel.append(this.warning);
  }

  bind({ onChoose, onPlayAgain }) {
    this.panel?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-option]');
      if (button) onChoose({ [button.dataset.line]: button.dataset.option });
    });
    this.playAgainButton?.addEventListener('click', () => onPlayAgain());
  }

  clear() {
    this.panel?.classList.add('hidden');
    this.playAgainButton?.classList.add('hidden');
  }

  // Só escreve quando muda: o leitor de tela anuncia cada escrita.
  _warn(text) {
    this.warning.classList.toggle('hidden', !text);
    if (this.warning.textContent !== text) this.warning.textContent = text;
  }

  render({ counts, previous, voted, total }, choice, seconds) {
    if (!this.panel) return;
    this.panel.classList.remove('hidden');
    this.playAgainButton.classList.remove('hidden');
    this.summary.textContent = `Próxima partida em ${seconds} s · ${voted} de ${total} votaram`;
    this._warn([
      mayLoseCtf(counts, previous) && CTF_WARNING,
      mayLoseCoup(counts, previous, total) && COUP_WARNING,
    ].filter(Boolean).join(' '));
    for (const button of this.panel.querySelectorAll('[data-option]')) {
      const { line, option } = button.dataset;
      button.setAttribute('aria-pressed', String(choice[line] === option));
      button.querySelector('.next-match-count').textContent = counts[line][option];
    }
  }
}
