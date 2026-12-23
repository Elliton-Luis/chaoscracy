// Janela de quem chega pelo link de convite: a janela de personagem com nome, sala e entrada.

import { roomCodeFromSearch } from './network/protocol.js';

const ROOM_PARAMETERS = ['room', 'sala'];

export class InviteEntry {
  constructor({ ui, location, history }) {
    this.ui = ui;
    this.location = location;
    this.history = history;
    this.code = roomCodeFromSearch(location.search);
    this.active = Boolean(this.code);
    this.busy = false;
    ui.invite = this;
    // A classe vem do index.html e esconde o menu só até o JavaScript assumir.
    document.documentElement?.classList.remove('has-invite-link');
  }

  open() {
    if (!this.active) return;
    this.overlay = document.getElementById('customize-overlay');
    this.nameInput = document.getElementById('invite-name');
    this.status = document.getElementById('invite-status');
    this.joinButton = document.getElementById('btn-invite-join');
    this.menuButton = document.getElementById('btn-invite-menu');

    this.nameInput.value = document.getElementById('player-name').value;
    document.getElementById('invite-room-code').textContent = this.code;
    this.overlay.classList.add('is-invite');
    this._bindActions();
    try {
      this.ui.showCustomize();
    } catch (error) {
      // A prévia 3D é enfeite: sem ela, o convidado ainda entra na sala.
      console.error('[InviteEntry]', error);
    }

    // Em tela de toque, o foco abriria o teclado por cima da janela.
    if (globalThis.matchMedia?.('(pointer: fine)').matches) {
      this.nameInput.focus();
      this.nameInput.select();
    }
  }

  setBusy(busy, message = '', isError = false) {
    this.busy = busy;
    this.joinButton.disabled = busy;
    // Sair durante a conexão deixaria a entrada terminar por trás do menu.
    this.menuButton.disabled = busy;
    this.status.textContent = message;
    this.status.classList.toggle('error', isError);
    if (isError) this.joinButton.focus();
  }

  close() {
    if (!this.active) return;
    this.active = false;
    this.overlay.classList.remove('is-invite');
  }

  leaveToMenu() {
    if (!this.active || this.busy) return;
    this._saveName();
    this.close();
    this.clearAddress();
    document.getElementById('room-code-input').value = '';
    this.ui.hideCustomize();
  }

  clearAddress() {
    const parameters = new URLSearchParams(this.location.search);
    if (!ROOM_PARAMETERS.some((name) => parameters.has(name))) return;
    for (const name of ROOM_PARAMETERS) parameters.delete(name);
    const query = parameters.toString();
    const search = query ? `?${query}` : '';
    this.history.replaceState(null, '', `${this.location.pathname}${search}${this.location.hash || ''}`);
  }

  _bindActions() {
    this.nameInput.addEventListener('input', () => this._saveName());
    this.nameInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.repeat) this._join();
    });
    this.joinButton.addEventListener('click', () => this._join());
    this.menuButton.addEventListener('click', () => this.leaveToMenu());
  }

  _saveName() {
    document.getElementById('player-name').value = this.nameInput.value.trim();
    this.ui._saveProfile();
  }

  _join() {
    if (!this.active || this.busy) return;
    this._saveName();
    this.ui.joinRoom(this.code);
  }
}
