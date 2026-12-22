// Troca de passos do menu inicial. A ordem dos passos é a das abas no HTML.

const ARROW_OFFSETS = { ArrowLeft: -1, ArrowRight: 1 };

export class MenuSteps {
  constructor({ tabs, panels, backButton, nextButton, finishButton }) {
    this.tabs = Array.from(tabs);
    this.panels = Array.from(panels);
    this.backButton = backButton;
    this.nextButton = nextButton;
    this.finishButton = finishButton;
    this.current = this.tabs[0]?.dataset.menuStep;

    for (const tab of this.tabs) {
      tab.addEventListener('click', () => this.show(tab.dataset.menuStep));
      tab.addEventListener('keydown', (event) => this._moveWithArrow(event, tab));
    }
    backButton?.addEventListener('click', () => this._moveWithButton(backButton, -1));
    nextButton?.addEventListener('click', () => this._moveWithButton(nextButton, 1));
    this.show(this.current);
  }

  show(stepId) {
    const currentIndex = this._indexOf(stepId);
    if (currentIndex < 0) return;
    this.current = stepId;
    this.tabs.forEach((tab, index) => {
      tab.classList.toggle('active', index === currentIndex);
      tab.classList.toggle('done', index < currentIndex);
      tab.setAttribute('aria-selected', String(index === currentIndex));
    });
    for (const panel of this.panels) {
      panel.classList.toggle('hidden', panel.dataset.menuPanel !== stepId);
    }
    this.backButton?.classList.toggle('hidden', currentIndex === 0);
    const isLastStep = currentIndex === this.tabs.length - 1;
    this.nextButton?.classList.toggle('hidden', isLastStep);
    this.finishButton?.classList.toggle('hidden', !isLastStep);
  }

  _indexOf(stepId) {
    return this.tabs.findIndex((tab) => tab.dataset.menuStep === stepId);
  }

  _showNeighbor(offset) {
    const neighbor = this.tabs[this._indexOf(this.current) + offset];
    if (neighbor) this.show(neighbor.dataset.menuStep);
    return neighbor;
  }

  _moveWithButton(button, offset) {
    const tab = this._showNeighbor(offset);
    // O botão que some perde o foco; a aba atual guarda o lugar do teclado.
    if (button.classList.contains('hidden')) tab?.focus();
  }

  _moveWithArrow(event, focusedTab) {
    const offset = ARROW_OFFSETS[event.key];
    if (!offset || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    this.show(focusedTab.dataset.menuStep);
    this._showNeighbor(offset)?.focus();
  }
}
