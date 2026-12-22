// Aviso na tela, anel e pedra do meteoro e marcador da batata. Cria os próprios elementos e os reaproveita.

import * as THREE from 'three';
import { METEOR_RADIUS } from './party_blasts.js';
import { PartyMarker } from './party_marker.js';

const CHAIRS_COUNTDOWN_MS = 3000;
const METEOR_DROP_HEIGHT = 30;
const METEOR_COLOR = 0xf97316;
const LIGHT_TEXTS = { green: '🟢 Corre!', yellow: '🟡 1, 2, 3...', red: '🔴 PARADO!' };

function bannerText(state, elapsedMs, localId) {
  const lines = [];
  if (state.light) lines.push(LIGHT_TEXTS[state.light.phase]);
  const chairsMs = state.chairsInMs === null ? Infinity : state.chairsInMs - elapsedMs;
  if (chairsMs <= CHAIRS_COUNTDOWN_MS) lines.push(`🪑 Troca em ${Math.max(1, Math.ceil(chairsMs / 1000))}`);
  if (state.potato && state.potato.holderId === localId) {
    lines.push(`🥔 PASSE A BATATA! ${Math.ceil(Math.max(0, state.potato.remainingMs - elapsedMs) / 1000)}`);
  }
  return lines.join('\n');
}

export class PartyView {
  constructor(game) {
    this.game = game;
    this.banner = null;
    this.text = '';
    this.meteors = [];
    this.marker = new PartyMarker();
  }

  update(state, elapsedMs) {
    this._showText(bannerText(state, elapsedMs, this.game.localPlayer?.id));
    const holder = state.potato && this.game.players?.get(state.potato.holderId);
    if (holder?.alive) this.marker.show(this.game.scene, holder, Math.ceil(Math.max(0, state.potato.remainingMs - elapsedMs) / 1000));
    else this.marker.hide();
    this._stepMeteors();
  }

  showMeteor({ x, y, z, delayMs }) {
    if (!this.game.scene) return;
    const meteor = this.meteors.find((entry) => !entry.ring.visible) ?? this._createMeteor();
    meteor.startedAt = this.game._gameTimeMs;
    meteor.delayMs = delayMs;
    meteor.ring.position.set(x, y + 0.05, z);
    meteor.rock.position.set(x, y + METEOR_DROP_HEIGHT, z);
    meteor.groundY = y;
    meteor.ring.visible = meteor.rock.visible = true;
  }

  showBlast(point) {
    this.game.world?.addExplosion?.(point, METEOR_RADIUS, METEOR_COLOR);
    this.game.audio?.playExplosion?.(true, point);
  }

  clearMeteors() {
    for (const meteor of this.meteors) meteor.ring.visible = meteor.rock.visible = false;
  }

  clear() {
    this.clearMeteors();
    this.marker.hide();
    this._showText('');
  }

  _stepMeteors() {
    for (const { ring, rock, startedAt, delayMs, groundY } of this.meteors) {
      if (!ring.visible) continue;
      const progress = (this.game._gameTimeMs - startedAt) / delayMs;
      if (progress < 1) {
        rock.position.y = groundY + METEOR_DROP_HEIGHT * (1 - progress);
        continue;
      }
      ring.visible = rock.visible = false;
      this.showBlast({ x: ring.position.x, y: groundY, z: ring.position.z });
    }
  }

  _createMeteor() {
    this.ringGeometry ??= new THREE.RingGeometry(METEOR_RADIUS - 0.3, METEOR_RADIUS, 32).rotateX(-Math.PI / 2);
    this.rockGeometry ??= new THREE.IcosahedronGeometry(0.9, 0);
    this.ringMaterial ??= new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, fog: false });
    this.rockMaterial ??= new THREE.MeshBasicMaterial({ color: METEOR_COLOR });
    const meteor = {
      ring: new THREE.Mesh(this.ringGeometry, this.ringMaterial),
      rock: new THREE.Mesh(this.rockGeometry, this.rockMaterial),
    };
    this.game.scene.add(meteor.ring, meteor.rock);
    this.meteors.push(meteor);
    return meteor;
  }

  _showText(text) {
    if (text === this.text || typeof document === 'undefined') return;
    this.text = text;
    if (!this.banner) {
      this.banner = document.createElement('div');
      this.banner.className = 'party-banner';
      (document.getElementById('hud') ?? document.body)?.appendChild(this.banner);
    }
    this.banner.textContent = text;
  }
}
