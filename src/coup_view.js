// HUD, barra de ação, marcas das Seções e câmera de quem espera no Golpe de Estado.
import * as THREE from 'three';
import { createDeviceModel, updateDeviceModel } from './coup_device_model.js';
import { COUP_TIMES } from './coup_round.js';
import { teamName } from './team_view.js';
import { ZoneMarker } from './zone_marker.js';
import { ZONE_RADIUS } from './zone_spots.js';

const SITE_LETTERS = ['A', 'B'];
const PHASE_LABELS = { prep: 'Preparação', live: 'Rodada em jogo', armed: 'Interferidor ligado', over: 'Fim da rodada' };
const SIDE_NAMES = { saboteur: 'Sabotadores', clerk: 'Mesários' };
const PLAYER_SIDE_NAMES = { saboteur: 'Sabotador', clerk: 'Mesário' };
const REASON_TEXTS = {
  disarmed: 'Interferidor desligado', triggered: 'o Interferidor disparou',
  timeout: 'o tempo acabou', eliminated: 'o outro lado caiu',
};
const ACTION_TEXTS = { plant: 'Instalando o Interferidor', disarm: 'Desligando o Interferidor' };
const LETTER_SIZE = 4;
const LETTER_LIFT = 0.09;
const BLAST_COLOR = 0xb32d23;
const BLAST_RADIUS = 9;

const clock = (ms) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

const element = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));

function write(id, text) {
  const node = element(id);
  if (node && node.textContent !== text) node.textContent = text;
}

function createLetter(letter) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext?.('2d');
  if (!context) return null;
  context.font = 'bold 56px monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.fillText(letter, 32, 36);
  const geometry = new THREE.PlaneGeometry(LETTER_SIZE, LETTER_SIZE).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false });
  return new THREE.Mesh(geometry, material);
}

export class CoupView {
  constructor(game, controller) {
    this.game = game;
    this.controller = controller;
    this.marks = null;
  }

  hide() {
    element('hud')?.classList.remove('is-coup');
    element('coup-hud')?.classList.add('hidden');
    element('coup-action')?.classList.add('hidden');
    if (this.marks) this.marks.group.visible = false;
  }

  update() {
    const state = this.game.coupState;
    if (!state || this.game._matchEnded) return;
    this._updateMarks(state);
    this._updatePanel(state);
    this._updateAction(state);
  }

  _localSide(state) {
    const team = this.game.localPlayer?.teamId;
    if (team === null || team === undefined) return null;
    return team === state.attackTeam ? 'saboteur' : 'clerk';
  }

  _updatePanel(state) {
    element('hud')?.classList.add('is-coup');
    element('coup-hud')?.classList.remove('hidden');
    const side = this._localSide(state);
    write('coup-phase', `Rodada ${Math.max(1, state.round)} · ${PHASE_LABELS[state.phase]}`);
    write('coup-clock', clock(state.remainingMs - this.controller.elapsedMs));
    write('coup-alive', `${side ? `Você: ${PLAYER_SIDE_NAMES[side]} · ` : ''}${this._aliveText(state)}`);
    write('coup-note', state.phase === 'over' ? this._resultText(state) : this._carrierText(state, side));
  }

  _aliveText({ attackTeam }) {
    const alive = (team) => [...this.game.players.values()].filter((p) => p.alive && p.teamId === team).length;
    return `${SIDE_NAMES.saboteur} ${alive(attackTeam)} x ${alive(1 - attackTeam)} ${SIDE_NAMES.clerk}`;
  }

  _resultText({ lastResult }) {
    const { teamState } = this.game;
    if (!lastResult || !teamState) return '';
    return `Time ${teamName(teamState, lastResult.team)} venceu: ${REASON_TEXTS[lastResult.reason]}`;
  }

  _carrierText(state, side) {
    if (side !== 'saboteur' || state.armedAt) return '';
    if (state.dropped) return 'Interferidor no chão';
    if (state.carrierId === null) return '';
    if (state.carrierId === this.game.localPlayer?.id) return 'Você leva o Interferidor';
    return `${this.game.players.get(state.carrierId)?.name ?? 'Jogador'} leva o Interferidor`;
  }

  // Só o lado de quem age vê o progresso: a instalação não entrega o portador.
  _updateAction(state) {
    const box = element('coup-action');
    if (!box) return;
    const { action } = state;
    const actorSide = action?.kind === 'plant' ? 'saboteur' : 'clerk';
    // Morto não vê a barra: ela ficaria sobre a tela de morte.
    const shown = Boolean(action && this.game.localPlayer?.alive) && this._localSide(state) === actorSide;
    const hint = shown ? '' : this._hint(state);
    box.classList.toggle('hidden', !shown && !hint);
    element('coup-action-bar')?.classList.toggle('hidden', !shown);
    write('coup-action-text', shown ? ACTION_TEXTS[action.kind] : hint);
    if (!shown) return;
    const progress = (action.progressMs + this.controller.elapsedMs) / COUP_TIMES[action.kind];
    element('coup-action-fill').style.width = `${Math.min(100, progress * 100)}%`;
  }

  _hint(state) {
    const local = this.game.localPlayer;
    if (!local?.alive) return '';
    const near = (point, radius) => Math.hypot(local.x - point.x, local.z - point.z) <= radius;
    if (state.phase === 'live' && state.carrierId === local.id && state.sites.some((site) => near(site, ZONE_RADIUS))) {
      return 'Parado, segure E para instalar';
    }
    const canDisarm = state.phase === 'armed' && this._localSide(state) === 'clerk' && near(state.armedAt, 1.5);
    return canDisarm ? 'Parado, segure E para desligar' : '';
  }

  _createMarks(world, sites) {
    const group = new THREE.Group();
    world.group.add(group);
    sites.forEach((site, i) => {
      new ZoneMarker(group).update({ zone: site, next: null, holderId: null, holderTeam: null, contested: false });
      const letter = createLetter(SITE_LETTERS[i]);
      if (!letter) return;
      letter.position.set(site.x, site.y + LETTER_LIFT, site.z);
      group.add(letter);
    });
    const device = createDeviceModel();
    group.add(device.group);
    return { world, group, device };
  }

  _updateMarks(state) {
    const { world } = this.game;
    if (!world?.group) return;
    if (this.marks?.world !== world || this.marks.sites !== this.controller.places) {
      this.marks?.group.removeFromParent();
      this.marks = { ...this._createMarks(world, state.sites), sites: this.controller.places };
    }
    const { group, device } = this.marks;
    group.visible = true;
    updateDeviceModel(device, state.armedAt ?? state.dropped, Boolean(state.armedAt), this.game._gameTimeMs);
  }

  showBlast(point) {
    if (!point) return;
    this.game.world?.addExplosion?.(point, BLAST_RADIUS, BLAST_COLOR);
    this.game.audio?.playExplosion?.(true, point);
  }
}
