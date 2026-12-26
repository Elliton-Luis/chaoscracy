// Coordenador principal do jogo:
// conecta renderização Three.js (sem sombras dinâmicas), simulação fixa a 60 Hz,
// rede P2P a 30 Hz, proteção de respawn, validação no host, sprite 2.5D, áudio e diagnóstico F3.

import * as THREE from 'three';
import { DEFAULT_UTILITIES, GRAPHICS_PRESETS, GRENADES, MAPS, MATCH, PLAYABLE_MAP_IDS, PLAYER, SIMULATION, UTILITY_IDS, WEAPONS, WEAPON_CATEGORIES, WEAPON_LIST } from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { updateHairstyle } from './hairstyles.js';
import { PracticeBot } from './practice_bot.js';
import { PracticeChallenges } from './practice_challenges.js';
import { addFlagTower, FlagRound, normalizeMatchObjective, rankMatchPlayers } from './flag_mode.js';
import { ObjectiveController } from './objective_controller.js';
import { CoupController } from './coup_controller.js';
import { admitGoldenStrike, countsAsHit, findGoldenBurstHits, resolveGoldenBurst, spawnGoldenBurst } from './golden_sword.js';
import { TeamController } from './team_controller.js';
import { NextMatchController } from './next_match_controller.js';
import { PartyController } from './party_controller.js';
import { areAllies } from './teams.js';
import { applyNearMiss } from './near_miss.js';
import { teamName } from './team_view.js';
import { adjustChaosMovement, getLovePull, getRicochetLimit, isBlinkHidden, modifyChaosDamage, trimBouncePoints } from './extra_chaos.js';
import { Weapon } from './weapon.js';
import { HUNTER_ID, HUNTER_NAME } from './hunter.js';
import { CRYSTAL_BOSS_HEALTH, CRYSTAL_BOSS_ID, CRYSTAL_BOSS_NAME, GHOST_ID } from './company.js';
import { hasLineOfSight, stepPlayerPhysics } from './physics.js';
import { InputManager } from './input.js';
import { AudioEngine } from './audio.js';
import { UI } from './ui.js';
import { MenuTheme, normalizeMenuTheme } from './menu_theme.js';
import { InviteEntry } from './invite_entry.js';
import { PeerNetwork } from './network/peer.js';
import { MSG, ROOM_MODES, createShotMessage, createStateMessage } from './network/protocol.js';
import { StateInterpolator, SyncScheduler } from './network/sync.js';
import { CHAOS_RULES, DEFAULT_CHAOS_INTERVAL_SECONDS, getChaosEffects, normalizeChaosIntervalSeconds, PLAYER_RULE_REQUEST_COOLDOWN_MS, RuleVoteRound, TEST_RULE_IDS } from './rule_vote.js';

const INFINITE_THROW_INTERVAL = 0.35;
const TEAM_NOTICE_MS = 4000;

const EVENTS_WITHOUT_WORLD = new Set([
  MSG.HELLO, MSG.WELCOME, MSG.LOBBY_STATE, MSG.LOBBY_TO_VOTE, MSG.MATCH_START, MSG.MATCH_END, MSG.MAP_CHANGE,
  MSG.MAP_VOTE_START, MSG.MAP_VOTE_CAST, MSG.MAP_VOTE_STATE, MSG.TEAM_STATE, MSG.ROOM_FULL, MSG.PING, MSG.PONG,
  MSG.NEXT_MATCH_CAST, MSG.NEXT_MATCH_STATE,
]);
const EVENTS_DURING_RULE_VOTE = new Set([
  MSG.HELLO, MSG.WELCOME, MSG.PLAYER_JOINED, MSG.PLAYER_LEFT,
  MSG.RULE_VOTE_REQUEST, MSG.RULE_VOTE_CAST, MSG.RULE_VOTE_STATE, MSG.FLAG_STATE, MSG.OBJECTIVE_STATE, MSG.TEAM_STATE, MSG.PARTY_STATE, MSG.PING, MSG.PONG,
]);

const SETTINGS_KEY = 'arena97_settings_v1';
const BASE_FOV = 75;
// Velocidade vertical mínima para tratar um jogador remoto como no ar.
const AIRBORNE_MIN_SPEED = 0.01;
const markerFrustum = new THREE.Frustum();
const markerProjection = new THREE.Matrix4();
const markerBounds = new THREE.Sphere(new THREE.Vector3(), 3.4);

// Multiplicador de queda de dano por distância (todas as armas perdem dano longe,
// exceto a Carabina Relâmpago que possui noDistanceFalloff: true, e o Estilingue
// de Gude que possui reverseDistanceFalloff: true — dá mais dano quanto mais longe).
export function computeDistanceFalloff(weaponCfg, distance = 0) {
  if (!weaponCfg || weaponCfg.melee || weaponCfg.noDistanceFalloff || !Number.isFinite(distance) || distance <= 0) {
    return 1;
  }
  const maxRange = weaponCfg.maxRange || 80;
  const start = weaponCfg.falloffStart ?? Math.min(24, Math.max(8, maxRange * 0.22));
  const end = weaponCfg.falloffEnd ?? Math.max(start + 18, maxRange * 0.72);
  const minMult = weaponCfg.minFalloffMult ?? 0.4;
  if (weaponCfg.reverseDistanceFalloff) {
    const maxMult = weaponCfg.maxLongRangeMult ?? 2.2;
    if (distance <= start) return minMult;
    if (distance >= end) return maxMult;
    const t = (distance - start) / Math.max(1, end - start);
    return minMult + t * (maxMult - minMult);
  }
  if (distance <= start) return 1;
  if (distance >= end) return minMult;
  const t = (distance - start) / Math.max(1, end - start);
  return 1 - t * (1 - minMult);
}

// Cálculo puro de dano (exportado para testes automatizados).
export function computeWeaponDamage(weaponCfg, isHead, distance = 0, hitZone = null, penetrationIndex = 0, firstHitZone = null) {
  const zone = hitZone || (isHead ? 'head' : 'body');
  const falloff = computeDistanceFalloff(weaponCfg, distance);
  const scale = (base) => (base > 0 ? Math.max(1, Math.round(base * falloff)) : 0);

  if (weaponCfg.penetration && penetrationIndex > 0) {
    if (firstHitZone === 'head' && zone === 'head') {
      if (weaponCfg.headshotFalloffStart && distance > weaponCfg.headshotFalloffStart) {
        return scale(Math.round((weaponCfg.penetrationHeadDamage ?? 70) * 0.5));
      }
      return scale(weaponCfg.penetrationHeadDamage ?? 70);
    }
    if (zone === 'arm') {
      return scale(weaponCfg.penetrationArmDamage ?? 8);
    }
    return scale(weaponCfg.penetrationBodyDamage ?? 15);
  }

  if (zone === 'arm' && weaponCfg.armDamage !== undefined) {
    return scale(weaponCfg.armDamage);
  }

  if (zone === 'head' && weaponCfg.headshotDamage !== undefined) {
    if (weaponCfg.noHeadshotFalloff) return weaponCfg.headshotDamage;
    if (weaponCfg.headshotFalloffStart && distance > weaponCfg.headshotFalloffStart) {
      return scale(weaponCfg.headshotFarDamage ?? Math.round(weaponCfg.headshotDamage * 0.5));
    }
    return scale(weaponCfg.headshotDamage);
  }
  if (zone === 'head' && weaponCfg.headshotMultiplier) {
    return scale(Math.round(weaponCfg.damage * weaponCfg.headshotMultiplier));
  }
  return scale(weaponCfg.damage);
}

// Vetores reutilizáveis para evitar alocações por tiro/frame
const _shotDir = new THREE.Vector3();
const _muzzleOffset = new THREE.Vector3();
const _tracerStart = new THREE.Vector3();
const _meleeRay = new THREE.Raycaster();
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpMat3 = new THREE.Matrix3();
const BLINK_REVEAL_MS = 1500;
const BLINK_DUST_INTERVAL_MS = 400;
const BLINK_DUST_MIN_SPEED = 2;
const DEAD_CURSES = ['float', 'mustard', 'slip', 'startle'];
const CURSE_NOTICE_MS = 2000;
const MAX_PHYSICS_SUBSTEPS = 4;
const COUP_ACTION_MESSAGES = new Set([
  MSG.SHOT, MSG.ROCKET_SPAWN, MSG.GRENADE_THROW, MSG.MELEE_ATTACK, MSG.WEAPON_EFFECT,
]);

export class Game {
  constructor(container) {
    this.container = container;
    this.running = false;
    this.inMatch = false;
    this.isHost = false;

    this.players = new Map();
    this.localPlayer = null;
    this.loadout = { ...MATCH.DEFAULT_LOADOUT };
    this.activeLoadoutSlot = 'primary';
    this._pendingWeaponChoice = null;
    this._weaponRequestSeq = 0;
    this._roomMode = 'democracy';
    this._matchObjective = 'deathmatch';
    this.objectiveRound = null;
    this.objectiveState = null;
    this.teamState = null;
    this.coupState = null;
    this._chaosIntervalSeconds = DEFAULT_CHAOS_INTERVAL_SECONDS;
    this._bannedWeapons = new Set();
    this.weapon = new Weapon(WEAPONS[MATCH.DEFAULT_LOADOUT.primary]);

    // Configurações persistentes do usuário
    this.settings = this._loadSettings();

    // Three.js (sem sombras dinâmicas nem pós-processamento pesado — máximo FPS)
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 420);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.container.appendChild(this.renderer.domElement);
    // Fora da partida o fundo é a imagem do CSS: o mapa 3D só é montado quando alguém joga.
    this._setSceneVisible(false);

    // Módulos
    this.mapData = MAPS[MATCH.DEFAULT_MAP];
    this.world = null;
    this.input = new InputManager(this.renderer.domElement);
    this.audio = new AudioEngine();
    this.ui = new UI();
    this.invite = new InviteEntry({ ui: this.ui, location: window.location, history: window.history });
    this.nextMatch = new NextMatchController(this);
    this.net = new PeerNetwork();
    this.interpolator = new StateInterpolator();
    this.syncScheduler = new SyncScheduler();

    // Timers de simulação, ping e diagnóstico
    this._lastTime = performance.now();
    this._accumulator = 0;
    this._gameTimeMs = 0;
    this._ruleRound = new RuleVoteRound();
    this._ruleVoteOpen = false;
    this._ruleVoteState = null;
    this._ruleVoteDeadline = 0;
    this._ruleVoteTimeout = null;
    this._ruleRequestCooldowns = new Map();
    this._localRuleRequestReadyAt = 0;
    this._chaosEffects = {};
    this._chaosPhysics = PLAYER;
    this._swapCooldowns = new Map();
    this._pingTimer = 0;
    this._lastPingMs = null;
    this._nextSpawnSlot = 0;

    // Estado autoritativo do host por jogador (cadência e munição)
    this._hostLastShotTime = new Map();
    this._hostAmmo = new Map();
    this._rocketSeq = 0;
    this._grenadeSeq = 0;
    this._skillCooldowns = new Map();
    this._grenadeCooldowns = this._createEmptyUtilityCooldowns();
    this.equippedUtilities = [...DEFAULT_UTILITIES];
    this._lastUtilityThrowAt = new Map();
    this._firePatches = new Map();
    this._smokeClouds = new Map();
    this._pendingExplosions = [];
    this._pendingBurst = null;
    this._flashBlind = 0;
    this._cloakReadyAt = 0;
    this._secretPortalCooldown = 0;
    this._mapVoteOpen = false;
    this._mapVoteActive = false;
    this._mapVoteTimer = 0;
    this._mapVotes = new Map();
    this._lobbyPhase = null; // null | 'waiting' | 'voting'
    this._lobbyPlayers = new Map();
    this._hostId = null;
    this._roomCode = '';
    this._previousMapId = null;
    this._matchDurationMin = 5;
    this._matchRemainingSec = 300;
    this._matchEnded = false;
    this._localPendingInfo = null;
    this._previewPlayer = null;
    this._previewStageGroup = null;
    this._previewRenderer = null;
    this._previewScene = null;
    this._previewCamera = null;
    this._customizeOpen = false;
    this._previewYaw = Math.PI;
    this._previewPitch = 0.08;
    this._previewDist = 3.2;
    this._previewAutoSpin = false;
    this._localDeathRagdoll = null;

    // Animação da arma em primeira pessoa, mira (ADS/Scope), tremor de tela e câmera de morte
    this._cameraKick = 0;
    this._screenShake = 0;
    this._camBounceY = 0;
    this._camBounceVel = 0;
    this._camStrafeRoll = 0;
    this._camRunPhase = 0;
    this._deathCamRise = 0;
    this._fpBobPhase = 0;
    this._fpSwayX = 0;
    this._fpSwayY = 0;
    this._fpRecoil = 0;
    this._fpReloadDrop = 0;
    this._fpFlashTimer = 0;
    this._isAiming = false;
    this._arsenalOpen = false;

    // Métricas de diagnóstico (F3)
    this._dbgFrames = 0;
    this._dbgElapsed = 0;

    this._applySettings(this.settings);
    this.ui.applySettingsToInputs(this.settings);

    this._setupBindings();
    this.invite.open();
    this._startLoop();
  }

  get objective() {
    return this._objectiveController ??= new ObjectiveController(this);
  }

  get teams() {
    return this._teamController ??= new TeamController(this);
  }

  get party() {
    return this._partyController ??= new PartyController(this);
  }

  get coup() {
    return this._coupController ??= new CoupController(this);
  }

  _loadSettings() {
    const defaults = {
      sensitivity: 1.0,
      adsSensitivity: 1.0,
      volume: 0.8,
      sfxEnabled: true,
      musicEnabled: true,
      graphics: 'medium',
      autoFps: true,
      debug: false,
      menuTheme: 'auto',
    };
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      const settings = { ...defaults, ...saved };
      return { ...settings, menuTheme: normalizeMenuTheme(settings.menuTheme) };
    } catch (_) {
      return defaults;
    }
  }

  _applySettings(next) {
    this.settings = { ...this.settings, ...next };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch (_) {}
    this._menuTheme ??= new MenuTheme({
      root: globalThis.document?.documentElement,
      matchMedia: globalThis.matchMedia?.bind(globalThis),
    });
    this._menuTheme.apply(this.settings.menuTheme);

    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    const baseRatio = preset.scale < 1 ? preset.scale : Math.min(window.devicePixelRatio || 1, preset.scale);
    this._basePixelRatio = baseRatio;
    this._dynamicPixelRatio = baseRatio;
    this._autoFpsFrames = 0;
    this._autoFpsElapsed = 0;
    this.renderer.setPixelRatio(baseRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.domElement.classList.toggle('retro-pixel', this.settings.graphics === 'low' || this.settings.graphics === 'ultra_low');
    if (this.world) this.world.particleScale = preset.particleScale ?? 1;

    this.audio.setMasterVolume(this.settings.volume);
    this.audio.setSfxEnabled(this.settings.sfxEnabled !== false);
    this.audio.setMusicEnabled(this.settings.musicEnabled !== false);
    this.ui.setMusicEnabled(this.settings.musicEnabled !== false);
    this.ui.setDebugVisible(Boolean(this.settings.debug));
  }

  _setupBindings() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      if (this._customizeOpen) this._resizePreviewRenderer();
    });

    this.ui.bindCallbacks({
      onCreateRoom: (opts) => this._createRoom(opts),
      onJoinRoom: (opts) => this._joinRoom(opts),
      onStartTestRange: (opts) => this._startTestRange(opts),
      onCustomizeToggle: (open, appearance) => {
        this._setCustomizePreview(open, appearance);
      },
      onAppearanceChange: (appearance) => {
        if (this._previewPlayer) {
          this._updatePreviewMannequin(appearance);
        }
      },
      onPreviewRotate: (dYaw, dPitch) => {
        if (!this._previewPlayer) return;
        this._previewAutoSpin = false;
    this._localDeathRagdoll = null;
        this._previewYaw += dYaw;
        this._previewPitch = Math.max(-0.35, Math.min(0.45, this._previewPitch + dPitch));
        this._previewPlayer.meshGroup.rotation.y = this._previewYaw;
        this._updatePreviewCamera();
      },
      onPreviewZoom: (delta) => {
        if (!this._previewPlayer) return;
        this._previewDist = Math.max(2.0, Math.min(4.4, this._previewDist + delta));
        this._updatePreviewCamera();
      },
      onPreviewSetAngle: (yaw, autoSpin) => {
        if (!this._previewPlayer) return;
        this._previewAutoSpin = Boolean(autoSpin);
        if (yaw !== null && yaw !== undefined) {
          this._previewYaw = yaw;
          this._previewPitch = 0.08;
          this._previewPlayer.meshGroup.rotation.y = this._previewYaw;
          this._updatePreviewCamera();
        }
      },
      onLobbyStartVote: () => {
        if (this.isHost && this._lobbyPhase === 'waiting') {
          this._hostStartLobbyVote();
        }
      },
      onLobbyLeave: () => this._leaveMatch(),
      onMatchDurationChange: (minutes) => {
        if (this.isHost && this._lobbyPhase === 'waiting') {
          this._matchDurationMin = Math.max(1, Math.min(60, Math.round(Number(minutes) || 5)));
          this._hostBroadcastLobbyState();
        }
      },
      onMatchRematch: () => this.nextMatch.startNow(),
      onCastNextMatch: (choice) => this.nextMatch.cast(choice),
      onPlayAgain: () => this.nextMatch.playAgain(),
      onResume: () => {
        this.ui.setPaused(false);
        this.input.requestPointerLock();
      },
      onLeave: () => this._leaveMatch(),
      onToggleMusic: () => {
        this._applySettings({ musicEnabled: !this.settings.musicEnabled });
      },
      onSettingsChange: (s) => this._applySettings(s),
      onOpenArsenal: () => {
        if (this._canSwitchLocalWeapon(true, true)) this._setArsenalOpen(true);
      },
      onCloseArsenal: () => {
        this._confirmArsenalDraft();
      },
      onOpenMapVote: () => {
        if (!this.inMatch || this._isTestMode) return;
        this._openMapVote();
      },
      onCloseMapVote: () => {
        this._setMapVoteOpen(false);
        this.input.requestPointerLock();
      },
      onCastMapVote: (mapId) => {
        this._castMapVote(mapId);
      },
      onRequestRuleVote: () => this._requestRuleVote(),
      onCastRuleVote: (slot) => this._castRuleVote(slot),
      onChangeTestRules: (action, rule) => this._changeTestRules(action, rule),
      onSelectArsenalWeapon: (cat, weaponId) => {
        this._stageArsenalWeapon(cat, weaponId);
      },
    });

    this.input.onLockChange = (locked) => {
      if (!this.inMatch || this._ruleVoteOpen || this._matchEnded) return;
      if (!locked) {
        this._setScoped(false);
        if (!this._arsenalOpen && !this._mapVoteOpen) {
          this.ui.setPaused(true);
        }
      } else {
        this._arsenalOpen = false;
        this._mapVoteOpen = false;
        this.ui.setArsenalVisible(false);
        this.ui.setMapVoteVisible(false);
        this.ui.setPaused(false);
      }
    };

    this.input.onReloadPressed = () => {
      if (!this.localPlayer?.alive) return;
      if (this.weapon.startReload()) {
        this._setScoped(false);
        this.audio.playReload();
      }
    };

    this.input.onRequestRuleVote = () => this._requestRuleVote();
    this.input.onCastRuleVote = (slot) => this._castRuleVote(slot);

    this.input.onScopeToggle = () => {
      if (!this.localPlayer?.alive || this.weapon.reloading) return;
      if (this.weapon.config.isCloak) {
        const invisRem = Math.max(0, ((this.localPlayer.cloakUntil || 0) - this._gameTimeMs) / 1000);
        const cdRem = Math.max(0, (this._cloakReadyAt - this._gameTimeMs) / 1000);
        const label = invisRem > 0.05 ? `INVIS ${Math.ceil(invisRem)}s` : cdRem > 0.05 ? `${Math.ceil(cdRem)}s` : 'PRONTO';
        const sub = invisRem > 0.05 ? 'INVISÍVEL' : cdRem > 0.05 ? 'COOLDOWN' : '10s';
        this.ui.updateWeapon(label, false, 0, sub);
      } else if (this.weapon.config.melee) {
        this._performMeleeSkill();
        return;
      }
      this._setAiming(!this._isAiming);
    };

    this.input.onArsenalTogglePressed = () => {
      if (!this.inMatch || !this.localPlayer || this._chaosEffects.forcedWeapon || this._ruleVoteOpen) return;
      if (this._arsenalOpen) {
        this._confirmArsenalDraft();
      } else if (this._canSwitchLocalWeapon(true, true)) {
        this._setArsenalOpen(true);
      }
    };

    this.input.onMapVoteTogglePressed = () => {
      if (!this.inMatch || this._isTestMode) return;
      if (this._mapVoteOpen) {
        this._setMapVoteOpen(false);
        this.input.requestPointerLock();
      } else {
        this._openMapVote();
      }
    };

    this.input.onGrenadePressed = (slotOrId) => {
      if (!this.inMatch || !this.localPlayer?.alive) return;
      const grenadeId = typeof slotOrId === 'number'
        ? (this.equippedUtilities?.[slotOrId] || DEFAULT_UTILITIES[slotOrId])
        : slotOrId;
      if (grenadeId) this._throwGrenade(grenadeId);
    };

    const SLOT_ORDER = ['primary', 'secondary', 'melee'];
    this.input.onWeaponSlotPressed = (slot) => {
      if (this.objective.limitsWeapons) return this.objective.selectSlot(slot);
      const cat = SLOT_ORDER[slot - 1];
      if (cat) this._requestWeaponSwitch(cat, this.loadout[cat]);
    };

    this.input.onWeaponScroll = (delta) => {
      if (this.objective.limitsWeapons) return this.objective.toggleWeapon();
      const idx = SLOT_ORDER.indexOf(this.activeLoadoutSlot);
      const nextIdx = (idx + delta + SLOT_ORDER.length) % SLOT_ORDER.length;
      const nextCat = SLOT_ORDER[nextIdx];
      this._requestWeaponSwitch(nextCat, this.loadout[nextCat]);
    };

    this.input.onScoreboardToggle = (visible) => {
      if (!this.inMatch) return;
      this.ui.setScoreboardVisible(visible);
    };

    this.input.onMusicTogglePressed = () => {
      this._applySettings({ musicEnabled: !this.settings.musicEnabled });
    };

    this.input.onDebugTogglePressed = () => {
      this._applySettings({ debug: !this.settings.debug });
    };

    // Callbacks de rede
    this.net.onPeerConnected = (peerId) => this._onPeerConnected(peerId);
    this.net.onPeerDisconnected = (peerId) => this._onPeerDisconnected(peerId);
    this.net.onStateMessage = (peerId, msg) => this._onStateMessage(peerId, msg);
    this.net.onEventMessage = (peerId, msg) => this._onEventMessage(peerId, msg);
    this.net.onError = (err) => {
      console.error('[PeerNetwork]', err);
      if (!this.inMatch) {
        this.ui.setMenuBusy(false, `Erro de conexão: ${err.message || err.type}`, true);
      }
    };
  }

  _ensurePreviewRenderer() {
    if (this._previewRenderer) return true;
    const canvas = document.getElementById('cust-preview-canvas');
    if (!canvas) return false;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.15);
    const key = new THREE.DirectionalLight(0xfff7e6, 1.2);
    key.position.set(2.5, 4, 4);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rim.position.set(-3, 2.5, -3);
    scene.add(hemi, key, rim);

    const stage = new THREE.Group();
    const pedMat = new THREE.MeshLambertMaterial({ color: 0x1e293b, flatShading: true });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 0.16, 20), pedMat);
    pedestal.position.y = -0.08;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 0.92, 24),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    stage.add(pedestal, ring);
    scene.add(stage);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 30);

    this._previewRenderer = renderer;
    this._previewScene = scene;
    this._previewStageGroup = stage;
    this._previewCamera = camera;
    return true;
  }

  _resizePreviewRenderer() {
    if (!this._previewRenderer || !this._previewCamera) return;
    const stageEl = document.getElementById('cust-preview-stage');
    if (!stageEl) return;
    const w = Math.max(200, stageEl.clientWidth);
    const h = Math.max(100, stageEl.clientHeight);
    this._previewRenderer.setSize(w, h, false);
    this._previewCamera.aspect = w / h;
    this._previewCamera.updateProjectionMatrix();
  }

  _setCustomizePreview(open, appearance) {
    this._customizeOpen = Boolean(open && !this.inMatch);
    if (!this._customizeOpen) {
      if (this._previewPlayer?.meshGroup && this._previewStageGroup) {
        this._previewPlayer.disposeVisuals();
      }
      this._previewPlayer = null;
      return;
    }

    if (!this._ensurePreviewRenderer()) return;
    this._previewYaw = Math.PI;
    this._previewPitch = 0.08;
    this._previewDist = 3.2;
    this._previewAutoSpin = false;
    this._localDeathRagdoll = null;

    this._updatePreviewMannequin(appearance);
    this._resizePreviewRenderer();
    this._updatePreviewCamera();
    this._previewRenderer.render(this._previewScene, this._previewCamera);
  }

  _updatePreviewCamera() {
    if (!this._previewCamera) return;
    const targetY = 0.98;
    const camY = targetY + Math.sin(this._previewPitch) * this._previewDist;
    const camZ = Math.cos(this._previewPitch) * this._previewDist;
    this._previewCamera.position.set(0, camY, camZ);
    this._previewCamera.lookAt(0, targetY, 0);
  }

  // O boneco da prévia não anda: o fio balança quando ele gira, e o brilho da careca pisca.
  _animatePreviewHair(dt) {
    const mannequin = this._previewPlayer;
    if (!mannequin?.hairRig) return;
    const yaw = mannequin.meshGroup.rotation.y;
    updateHairstyle(mannequin.hairRig, dt, { moving: yaw !== this._previewHairYaw, canShine: true });
    this._previewHairYaw = yaw;
  }

  _updatePreviewMannequin(appearance) {
    if (!this._previewStageGroup) return;
    if (this._previewPlayer?.meshGroup) {
      this._previewYaw = this._previewPlayer.meshGroup.rotation.y;
      this._previewPlayer.disposeVisuals();
    }
    const mannequin = new Player({
      id: 'preview-mannequin',
      name: this.ui.getPlayerName(),
      isLocal: false,
      appearance,
      weaponId: this.ui.selectedWeapon || MATCH.DEFAULT_WEAPON,
    });
    if (mannequin.nameTag) mannequin.nameTag.visible = false;
    if (mannequin.spotMarker) mannequin.spotMarker.visible = false;
    mannequin.meshGroup.position.set(0, 0, 0);
    mannequin.meshGroup.rotation.y = this._previewYaw;
    this._previewStageGroup.add(mannequin.meshGroup);
    this._previewPlayer = mannequin;
  }

  _loadMap(mapId) {
    const baseMap = MAPS[mapId] || MAPS[MATCH.DEFAULT_MAP];
    const withFlag = this._matchObjective === 'ctf' && baseMap.id !== 'shooting_range';
    if (this.world && this.mapData?.id === baseMap.id && Boolean(this.mapData.flagTower) === withFlag) return;
    const nextMap = withFlag ? addFlagTower(baseMap) : baseMap;
    if (this.world) {
      this.world.dispose();
    }
    this._firePatches.clear();
    this._smokeClouds?.clear();
    this.mapData = nextMap;
    this.world = new World(this.scene, this.mapData);
    const preset = GRAPHICS_PRESETS[this.settings?.graphics] || GRAPHICS_PRESETS.medium;
    this.world.particleScale = preset.particleScale ?? 1;
    this.world.setHurricane(Boolean(this._chaosEffects?.hurricane));
    this.world.setCompanyRoster(this._companyRoster ?? [], this.players);
    if (this.camera) {
      const nextFar = Math.max(180, (this.mapData?.size || 90) * 2.6);
      if (this.camera.far !== nextFar) {
        this.camera.far = nextFar;
        this.camera.updateProjectionMatrix();
      }
    }
  }

  _releaseWorld() {
    this._setSceneVisible(false);
    this.world?.dispose?.();
    this.world = null;
    this.mapData = MAPS[MATCH.DEFAULT_MAP];
    this._firePatches?.clear();
    this._smokeClouds?.clear();
  }

  _setSceneVisible(visible) {
    const canvas = this.renderer?.domElement;
    if (canvas) canvas.hidden = !visible;
  }

  _startTestRange({ name, skinId, appearance, weaponId }) {
    this._setCustomizePreview(false);
    this.net.disconnect();
    this.isHost = true;
    this._isTestMode = true;
    this._roomMode = 'normal';
    this._matchObjective = 'deathmatch';
    this.teams.clear();
    this._loadMap('shooting_range');
    this._enterMatch({
      localId: 'local-tester',
      playerName: name,
      skinId,
      appearance,
      weaponId,
      roomCode: 'TESTE',
      spawnIndex: 0,
    });
    this.localPlayer.spawnProtectionTimer = 0;
    this.ui.setSpawnProtection(false);
    this.ui.setTestRules([]);
    let storage;
    try { storage = window.localStorage; } catch { /* Perfil opcional. */ }
    this.practiceChallenges = new PracticeChallenges(storage);
    this.ui.setPracticeChallenges(this.practiceChallenges);
    const bots = this.mapData.practiceBots || [];
    this.ui.setNetworkStatus(`Estande livre · ${bots.length} bots móveis · [T] Regras · [M] Arsenal`);

    for (const d of [...(this.mapData.dummies || []), ...bots]) {
      const dummy = this._addRemotePlayer({
        id: d.id,
        name: d.name,
        skinId: d.skinId,
        weaponId: d.weaponId,
        spawnIndex: 0,
      });
      dummy.isDummy = true;
      if (d.route) dummy.practiceBot = new PracticeBot(d);
      dummy.dummySpawn = { x: d.x, y: d.y, z: d.z, yaw: d.yaw };
      dummy.spawnAt(dummy.dummySpawn);
      dummy.spawnProtectionTimer = 0;
      dummy.syncVisuals();
    }
  }

  async _createRoom({ name, skinId, appearance, weaponId, mode, matchMinutes, chaosIntervalSeconds, objective, teams: teamChoice }) {
    this._setCustomizePreview(false);
    this._isTestMode = false;
    this._chaosIntervalSeconds = normalizeChaosIntervalSeconds(chaosIntervalSeconds);
    this._matchDurationMin = Math.max(1, Math.min(60, Math.round(Number(matchMinutes) || 5)));
    this._matchRemainingSec = this._matchDurationMin * 60;
    this._matchEnded = false;
    this.ui.setMenuBusy(true, 'Criando sala P2P...');
    try {
      const { roomCode, peerId, mode: roomMode } = await this.net.createRoom(mode);
      this.isHost = true;
      this._roomMode = roomMode;
      this._matchObjective = normalizeMatchObjective(roomMode, objective);
      this._hostId = peerId;
      this.teams.create(this._matchObjective, teamChoice);
      this.teams.join(peerId);
      this._roomCode = roomCode;
      this._nextSpawnSlot = 1;
      this._lobbyPhase = 'waiting';
      this._lobbyPlayers.clear();
      this._mapVotes.clear();
      this._previousMapId = null;
      this._localPendingInfo = {
        localId: peerId,
        playerName: name,
        skinId,
        appearance,
        weaponId,
        roomCode,
        spawnIndex: 0,
      };
      this._lobbyPlayers.set(peerId, {
        id: peerId,
        name,
        skinId,
        appearance,
        weaponId,
        spawnIndex: 0,
      });
      this.ui.setMenuBusy(false, '');
      this.ui.showLobby(roomCode, true, this._roomMode, this._matchDurationMin, this._matchObjective);
      this._showLobbyPlayers();
    } catch (err) {
      this.ui.setMenuBusy(false, `Não foi possível criar sala: ${err.message || err.type}`, true);
    }
  }

  async _joinRoom({ name, skinId, appearance, weaponId, code }) {
    this._isTestMode = false;
    if (!code) {
      this.ui.setMenuBusy(false, 'Digite o código da sala.', true);
      return;
    }
    this.ui.setMenuBusy(true, `Conectando à sala ${code}...`);
    try {
      const { roomCode, peerId } = await this.net.joinRoom(code);
      this.isHost = false;
      // O modo é do host: fica vazio até a primeira mensagem dele.
      this._roomMode = null;
      this._matchObjective = 'deathmatch';
      this.teams.clear();
      this._roomCode = roomCode;
      this._lobbyPhase = 'waiting';
      this._lobbyPlayers.clear();
      this._mapVotes.clear();
      this._localPendingInfo = {
        localId: peerId,
        playerName: name,
        skinId,
        appearance,
        weaponId,
        roomCode,
        spawnIndex: 1,
      };
      this._lobbyPlayers.set(peerId, {
        id: peerId,
        name,
        skinId,
        appearance,
        weaponId,
        spawnIndex: 1,
      });
      this.ui.setMenuBusy(false, '');
      // Só aqui: se a entrada falhar, a janela de convite continua com a prévia ligada.
      this._setCustomizePreview(false);
      this.ui.showLobby(roomCode, false, this._roomMode);
      this._showLobbyPlayers();
      this.net.broadcastEvent({
        type: MSG.HELLO,
        id: peerId,
        name,
        skinId,
        appearance,
        weaponId,
        loadout: { ...(this.ui?.selectedLoadout || MATCH.DEFAULT_LOADOUT) },
      });
    } catch (err) {
      this.net.disconnect();
      const failure = err.type === 'peer-unavailable'
        ? `Não encontramos a sala ${code}. Ela pode ter fechado: peça um link novo.`
        : `Falha ao entrar: ${err.message || err.type}`;
      this.ui.setMenuBusy(false, failure, true);
    }
  }

  _hostBroadcastLobbyState() {
    if (!this.isHost || !this._lobbyPhase) return;
    const payload = {
      type: MSG.LOBBY_STATE,
      roomMode: this._roomMode,
      objective: this._matchObjective,
      teams: this.teamState ?? null,
      hostId: this._hostId,
      phase: this._lobbyPhase,
      matchMinutes: this._matchDurationMin,
      players: [...this._lobbyPlayers.values()],
      votes: Object.fromEntries(this._mapVotes.entries()),
      remaining: this._mapVoteTimer,
    };
    this._showLobbyPlayers();
    if (this._roomMode === 'democracy') {
      for (const peerId of this.net.connections.keys()) {
        this.net.sendEvent(peerId, { ...payload, votes: this._privateMapVotes(peerId), totalVotes: this._mapVotes.size });
      }
    } else this.net.broadcastEvent(payload);
  }

  _showLobbyPlayers() {
    const localId = this._localPendingInfo?.localId;
    this.ui.updateTeams?.(this.teamState, localId, Boolean(this.inMatch));
    this.ui.updateLobbyPlayers(this._lobbyPlayers.values(), localId, this._hostId);
  }

  _hostStartLobbyVote() {
    if (!this.isHost) return;
    this._lobbyPhase = 'voting';
    this.ui.hideLobby();
    this._mapVoteOpen = true;
    this.ui.setMapVoteVisible(true, false);
    this._hostStartMapVote();
    this.net.broadcastEvent({
      type: MSG.LOBBY_TO_VOTE,
      roomMode: this._roomMode,
      teams: this.teamState ?? null,
      remaining: this._mapVoteTimer,
      votes: Object.fromEntries(this._mapVotes.entries()),
    });
  }

  _startMatchFromLobby(mapId, wasRandom, playersList, matchMinutes = null) {
    if (matchMinutes != null) {
      this._matchDurationMin = Math.max(1, Math.min(60, Math.round(Number(matchMinutes) || 5)));
    }
    this._matchRemainingSec = this._matchDurationMin * 60;
    this._matchEnded = false;
    this._lobbyPhase = null;
    this._mapVoteActive = false;
    this._mapVoteOpen = false;
    this._mapVoteTimer = 0;
    this._mapVotes.clear();
    this.nextMatch.reset();
    this.ui.hideLobby();
    this.ui.hideMatchEnd();
    this.ui.setMapVoteVisible(false, true);

    this._loadMap(mapId);

    const list = Array.isArray(playersList) && playersList.length > 0
      ? playersList
      : [...this._lobbyPlayers.values()];
    const localId = this._localPendingInfo?.localId || this.localPlayer?.id || this.net.localId;
    const me = list.find((p) => p.id === localId);

    this._enterMatch({
      localId: me?.id || localId,
      playerName: me?.name || this._localPendingInfo?.playerName || 'Jogador',
      skinId: me?.skinId || this._localPendingInfo?.skinId || 'casual',
      appearance: me?.appearance || this._localPendingInfo?.appearance || null,
      weaponId: me?.weaponId || this._localPendingInfo?.weaponId || MATCH.DEFAULT_WEAPON,
      roomCode: this._roomCode,
      spawnIndex: me?.spawnIndex ?? this._localPendingInfo?.spawnIndex ?? 0,
    });

    for (const pData of list) {
      if (pData.id === this.localPlayer?.id) continue;
      this._addRemotePlayer(pData);
    }
    this.objective.enrollAll();
    this._refreshScoreboard();

    const mapName = this.mapData?.name || mapId;
    this.ui.setNetworkStatus(
      wasRandom ? `Aleatório sorteou: ${mapName}` : `Mapa selecionado: ${mapName}`
    );
    // Depois do nome do mapa: o aviso de troca de time vale mais.
    this._syncTeamViews();
  }

  _enterMatch({ localId, playerName, skinId, appearance, weaponId, roomCode, spawnIndex }) {
    if (!this.world) this._loadMap(this.mapData.id);
    this._setSceneVisible(true);
    this._clearPlayers();
    this.inMatch = true;
    this._resetRuleRound();
    this._gameTimeMs = 0;
    this._teamNoticeUntil = 0;
    this._curseNotice = null;
    this._nextSpawnSlot = 1;
    this._hostLastShotTime.clear();
    this._hostAmmo.clear();
    this._grenadeCooldowns = this._createEmptyUtilityCooldowns();
    this._lastUtilityThrowAt.clear();
    this._firePatches.clear();
    this._smokeClouds?.clear();
    this._pendingExplosions = [];
    this._flashBlind = 0;
    this._cloakReadyAt = 0;
    this._secretPortalCooldown = 0;
    this._mapVoteOpen = false;
    this._mapVoteActive = false;
    this._mapVoteTimer = 0;
    this._mapVotes = new Map();
    this._lobbyPhase = null; // null | 'waiting' | 'voting'
    this._lobbyPlayers = new Map();
    this._hostId = null;
    this._roomCode = roomCode;
    this._matchEnded = false;
    this._localPendingInfo = null;
    this._previewPlayer = null;
    this._previewStageGroup = null;
    this._previewRenderer = null;
    this._previewScene = null;
    this._previewCamera = null;
    this._customizeOpen = false;
    this._previewYaw = Math.PI;
    this._previewPitch = 0.08;
    this._previewDist = 3.2;
    this._previewAutoSpin = false;
    this._localDeathRagdoll = null;
    const menuUtilities = this.ui?.selectedUtilities;
    this.equippedUtilities = this._sanitizeUtilities(menuUtilities);
    this.ui.setFlashBlind(0);
    this.ui.updateGrenadeCooldowns(this._grenadeCooldowns, false, this.equippedUtilities);

    // Usa o loadout de 3 armas escolhido no menu (Principal, Secundária e Corpo a Corpo)
    const menuLoadout = this.ui?.selectedLoadout;
    this.loadout = {
      primary: WEAPON_CATEGORIES.primary.includes(menuLoadout?.primary) ? menuLoadout.primary : MATCH.DEFAULT_LOADOUT.primary,
      secondary: WEAPON_CATEGORIES.secondary.includes(menuLoadout?.secondary) ? menuLoadout.secondary : MATCH.DEFAULT_LOADOUT.secondary,
      melee: WEAPON_CATEGORIES.melee.includes(menuLoadout?.melee) ? menuLoadout.melee : MATCH.DEFAULT_LOADOUT.melee,
    };
    if (weaponId && WEAPON_CATEGORIES.primary.includes(weaponId)) {
      this.loadout.primary = weaponId;
    }
    this.activeLoadoutSlot = 'primary';

    const chosenWeapon = WEAPONS[this.loadout.primary];
    this.weapon.setWeapon(chosenWeapon, true);
    this.syncScheduler.reset();
    this.interpolator.clearAll();

    const local = new Player({
      id: localId,
      name: playerName,
      isLocal: true,
      skinId,
      appearance,
      weaponId: chosenWeapon.id,
      spawnIndex,
    });
    local.spawnAt(this.world.getRandomSpawnPoint(this.players.values(), localId));
    this.camera.add(local.createViewmodel());

    this.localPlayer = local;
    local.loadout = this.loadout;
    this.players.set(localId, local);
    this.teams.applyTo(local);
    this._syncCamera(true);

    this.ui.setMenuBusy(false, '');
    this.ui.showGame(roomCode, chosenWeapon, this._roomMode, this._isTestMode, this._matchObjective);
    this._resetFlagRound();
    this.objective.start();
    this.coup.start();
    this.ui.updateLoadoutDisplay(this.loadout, this.activeLoadoutSlot, this.equippedUtilities);
    this._updateWeaponSwitchHud();
    this.ui.updateHealth(local.health, PLAYER.MAX_HEALTH);
    this.ui.updateWeapon(this.weapon.hudAmmo, false, 0, this.weapon.hudReserve);
    this.ui.setSpawnProtection(true, local.spawnProtectionTimer);
    this.ui.updateMatchTimer(this._matchRemainingSec, !this._isTestMode && !this.coup.active);
    this._refreshScoreboard();

    this.input.setActive(true);
    this.input.requestPointerLock();
    this.audio.startMusic(true);
  }

  _setScoped(aiming) {
    this._setAiming(aiming);
  }

  _setAiming(aiming) {
    const next = Boolean(aiming && this.localPlayer?.alive);
    if (this._isAiming === next) return;
    this._isAiming = next;
    if (this.localPlayer) this.localPlayer.isAiming = next;
    // Luneta telescópica na Sniper; mira transparente na Bazuca, RPG e Minigun
    this.ui.setScoped(next && Boolean(this.weapon.config.hasScope));
    this.ui.setBazookaSight(next && Boolean(this.weapon.config.transparentSight));
  }

  _addScreenShake(amount) {
    this._screenShake = Math.min(1.2, this._screenShake + amount);
  }

  _createEmptyUtilityCooldowns() {
    const map = {};
    for (const id of UTILITY_IDS) map[id] = 0;
    return map;
  }

  _sanitizeUtilities(list) {
    const valid = Array.isArray(list) ? list.filter((id, i, arr) => UTILITY_IDS.includes(id) && arr.indexOf(id) === i) : [];
    for (const def of DEFAULT_UTILITIES) {
      if (valid.length >= 2) break;
      if (!valid.includes(def)) valid.push(def);
    }
    return valid.slice(0, 2);
  }

  _setArsenalOpen(open) {
    this._arsenalOpen = open;
    this.ui.setArsenalVisible(open);
    if (open) {
      this._arsenalDraft = { ...this.loadout };
      this._arsenalUtilitiesDraft = this._sanitizeUtilities(this.equippedUtilities);
      this._arsenalLastCat = this.activeLoadoutSlot;
      this.ui.updateHubDraft(this._arsenalDraft, this._arsenalUtilitiesDraft);
      this._setMapVoteOpen(false);
      this._setScoped(false);
      this.ui.setPaused(false);
      if (typeof document !== 'undefined' && document.pointerLockElement) {
        document.exitPointerLock();
      }
    } else {
      this._arsenalDraft = null;
      this._arsenalUtilitiesDraft = null;
    }
  }

  _stageArsenalWeapon(category, weaponId) {
    if (!this._arsenalOpen) return;
    if (category === 'utility') {
      if (!UTILITY_IDS.includes(weaponId)) return;
      const cur = this._sanitizeUtilities(this._arsenalUtilitiesDraft || this.equippedUtilities);
      this._arsenalUtilitiesDraft = (cur[0] === weaponId || cur[1] === weaponId)
        ? [cur[1], cur[0]]
        : [cur[1], weaponId];
      this.ui.updateHubDraft(this._arsenalDraft || { ...this.loadout }, this._arsenalUtilitiesDraft);
      return;
    }
    if (!WEAPON_CATEGORIES[category]?.includes(weaponId) || !this._allowsChaosWeapon(weaponId)) return;
    if (!this._arsenalDraft) this._arsenalDraft = { ...this.loadout };
    this._arsenalDraft[category] = weaponId;
    this._arsenalLastCat = category;
    this.ui.updateHubDraft(this._arsenalDraft, this._arsenalUtilitiesDraft || this.equippedUtilities);
  }

  _confirmArsenalDraft() {
    const draft = this._arsenalDraft;
    const utilDraft = this._arsenalUtilitiesDraft ? this._sanitizeUtilities(this._arsenalUtilitiesDraft) : null;
    const lastCat = this._arsenalLastCat || this.activeLoadoutSlot;
    this._setArsenalOpen(false);
    if (utilDraft && this._canSwitchLocalWeapon(true, true)) {
      const curUtils = this._sanitizeUtilities(this.equippedUtilities);
      const utilChanged = utilDraft[0] !== curUtils[0] || utilDraft[1] !== curUtils[1];
      if (utilChanged) {
        this.equippedUtilities = utilDraft;
        this.ui.updateLoadoutDisplay?.(this.loadout, this.activeLoadoutSlot, this.equippedUtilities);
        this.ui.updateGrenadeCooldowns?.(this._grenadeCooldowns || {}, Boolean(this._chaosEffects?.infiniteAmmo), this.equippedUtilities);
      }
    }
    if (draft && this._canSwitchLocalWeapon(true, true)) {
      const changed = ['primary', 'secondary', 'melee'].some((cat) => draft[cat] && draft[cat] !== this.loadout[cat]);
      if (changed) {
        const equipCat = draft[lastCat] !== this.loadout[lastCat] ? lastCat : this.activeLoadoutSlot;
        this._requestLoadoutUpdate(draft, equipCat);
      }
    }
    if (this.localPlayer?.alive) {
      this.input.requestPointerLock();
    }
  }

  _setMapVoteOpen(open) {
    this._mapVoteOpen = open;
    this.ui.setMapVoteVisible(open);
    if (open) {
      this._arsenalOpen = false;
      this.ui.setArsenalVisible(false);
      this._setScoped(false);
      this.ui.setPaused(false);
      if (typeof document !== 'undefined' && document.pointerLockElement) {
        document.exitPointerLock();
      }
      this._syncMapVoteUi();
    }
  }

  _openMapVote() {
    this._setMapVoteOpen(true);
    if (!this._mapVoteActive) {
      if (this.isHost) {
        this._hostStartMapVote();
      } else {
        this.net.broadcastEvent({ type: MSG.MAP_VOTE_START });
      }
    }
  }

  _castMapVote(mapId) {
    if ((!this.inMatch && this._lobbyPhase !== 'voting') || this._isTestMode) return;
    if (mapId !== 'random' && !PLAYABLE_MAP_IDS.includes(mapId)) return;
    const voterId = this.localPlayer?.id || this._localPendingInfo?.localId;
    if (!voterId) return;
    if (this.isHost) {
      if (!this._mapVoteActive) this._hostStartMapVote();
      this._hostRecordMapVote(voterId, mapId);
    } else {
      this.net.broadcastEvent({ type: MSG.MAP_VOTE_CAST, mapId });
    }
  }

  _hostStartMapVote() {
    // No fim da partida quem vota é a votação da próxima: nunca as duas.
    if (!this.isHost || (this.inMatch && this._matchEnded)) return;
    this._mapVoteActive = true;
    this._mapVoteTimer = 25.0;
    this._mapVotes.clear();
    this._hostBroadcastMapVoteState();
  }

  _hostRecordMapVote(voterId, mapId) {
    if (!this.isHost || !this._mapVoteActive) return;
    if (mapId !== 'random' && !PLAYABLE_MAP_IDS.includes(mapId)) return;
    this._mapVotes.set(voterId, mapId);

    const totalVoters = this._lobbyPhase === 'voting'
      ? this._lobbyPlayers.size
      : [...this.players.values()].filter((p) => !p.isDummy).length;
    if (totalVoters > 0 && this._mapVotes.size >= totalVoters && this._mapVoteTimer > 1.2) {
      this._mapVoteTimer = 1.2;
    }
    this._hostBroadcastMapVoteState();
  }

  _hostBroadcastMapVoteState() {
    const votesObj = Object.fromEntries(this._mapVotes.entries());
    const payload = {
      type: MSG.MAP_VOTE_STATE,
      active: this._mapVoteActive,
      remaining: this._mapVoteTimer,
      votes: votesObj,
    };
    this._applyMapVoteState(payload);
    if (this._roomMode === 'democracy') {
      for (const peerId of this.net.connections.keys()) {
        this.net.sendEvent(peerId, { ...payload, votes: this._privateMapVotes(peerId), totalVotes: this._mapVotes.size });
      }
    } else this.net.broadcastEvent(payload);
  }

  _privateMapVotes(viewerId) {
    return this._mapVotes.has(viewerId) ? { [viewerId]: this._mapVotes.get(viewerId) } : {};
  }

  _applyMapVoteState(msg) {
    this._mapVoteActive = Boolean(msg.active);
    this._mapVoteTimer = msg.remaining ?? 0;
    this._mapVotes = new Map(Object.entries(msg.votes || {}));
    this._mapVoteTotal = msg.totalVotes ?? this._mapVotes.size;
    this._syncMapVoteUi();
    if (this._mapVoteActive && !this._mapVoteOpen) {
      this.ui.setNetworkStatus('Votação de mapa aberta! Pressione [V] para votar');
    }
  }

  _syncMapVoteUi() {
    const counts = { random: 0 };
    for (const id of PLAYABLE_MAP_IDS) counts[id] = 0;
    for (const choice of this._mapVotes.values()) {
      if (counts[choice] !== undefined) counts[choice] += 1;
    }
    const localId = this.localPlayer?.id || this._localPendingInfo?.localId;
    const myVote = localId ? this._mapVotes.get(localId) || null : null;
    const totalPlayers = this._lobbyPhase === 'voting'
      ? this._lobbyPlayers.size
      : [...this.players.values()].filter((p) => !p.isDummy).length;
    const activeMapId = this.inMatch ? this.mapData?.id : null;
    this.ui.updateMapVote(counts, myVote, this._mapVoteTimer, activeMapId, totalPlayers,
      this._roomMode === 'democracy', this.isHost ? this._mapVotes.size : this._mapVoteTotal);
  }

  _hostFinishMapVote() {
    if (!this.isHost) return;
    this._mapVoteActive = false;
    this._mapVoteTimer = 0;

    const counts = new Map();
    for (const choice of this._mapVotes.values()) {
      counts.set(choice, (counts.get(choice) || 0) + 1);
    }

    let bestVotes = 0;
    let leaders = [];
    for (const [choice, count] of counts.entries()) {
      if (count > bestVotes) {
        bestVotes = count;
        leaders = [choice];
      } else if (count === bestVotes) {
        leaders.push(choice);
      }
    }

    let winnerChoice = leaders.length > 0
      ? leaders[Math.floor(Math.random() * leaders.length)]
      : 'random';

    let wasRandom = false;
    let targetMapId = winnerChoice;
    if (winnerChoice === 'random' || !MAPS[winnerChoice]) {
      wasRandom = true;
      const playedMapId = this.inMatch ? this.mapData?.id : this._previousMapId;
      const others = PLAYABLE_MAP_IDS.filter((id) => id !== playedMapId);
      const pool = others.length > 0 ? others : PLAYABLE_MAP_IDS;
      targetMapId = pool[Math.floor(Math.random() * pool.length)];
    }

    this._mapVotes.clear();
    if (this._lobbyPhase === 'voting') {
      this._hostStartLobbyMatch(targetMapId, wasRandom);
      return;
    }

    this.teams.restart();
    this.teams.balance();
    const msg = { type: MSG.MAP_CHANGE, mapId: targetMapId, wasRandom, matchMinutes: this._matchDurationMin,
      roomMode: this._roomMode, teams: this.teamState ?? null };
    this._applyMapChange(targetMapId, wasRandom, this._matchDurationMin);
    this.net.broadcastEvent(msg);
    this._hostStartRuleVote();
  }

  _hostStartLobbyMatch(mapId, wasRandom) {
    this.teams.balance();
    const players = [...this._lobbyPlayers.values()];
    const startMsg = {
      type: MSG.MATCH_START,
      roomMode: this._roomMode,
      teams: this.teamState ?? null,
      objective: this._matchObjective,
      mapId,
      wasRandom,
      matchMinutes: this._matchDurationMin,
      players,
    };
    this._previousMapId = null;
    this._startMatchFromLobby(mapId, wasRandom, players, this._matchDurationMin);
    this.net.broadcastEvent(startMsg);
    this._hostStartRuleVote();
  }

  _applyMapChange(mapId, wasRandom = false, matchMinutes = null) {
    if (matchMinutes != null) {
      this._matchDurationMin = Math.max(1, Math.min(60, Math.round(Number(matchMinutes) || 5)));
    }
    this._matchRemainingSec = this._matchDurationMin * 60;
    this._matchEnded = false;
    this.ui.hideMatchEnd();
    this.ui.updateMatchTimer(this._matchRemainingSec, !this._isTestMode && !this.coup.active);
    this._resetRuleRound();
    this._mapVoteActive = false;
    this._mapVoteTimer = 0;
    this._mapVotes.clear();
    this._setMapVoteOpen(false);

    this._loadMap(mapId);
    this._resetFlagRound();
    this.objective.start();
    this.coup.start();
    this._pendingExplosions = [];
    this._flashBlind = 0;
    this._cloakReadyAt = 0;
    this._secretPortalCooldown = 0;
    this.ui.setFlashBlind(0);
    this.interpolator.clearAll();

    this._clearLocalDeathRagdoll();
    const placed = [];
    for (const p of this.players.values()) {
      const spawn = this.world.getRandomSpawnPoint(placed, p.id);
      p.spawnAt(spawn);
      placed.push(p);
      p.setAlive(true);
      p.weaponSwitchReadyAt = 0;
      if (p.id === this.localPlayer?.id) {
        this._deathCamRise = 0;
        this.weapon.reset();
        this.ui.updateHealth(p.health, PLAYER.MAX_HEALTH);
        this.ui.updateWeapon(this.weapon.hudAmmo, false, 0, this.weapon.hudReserve);
        this.ui.setSpawnProtection(true, p.spawnProtectionTimer);
        this._updateWeaponSwitchHud();
        this.ui.setDeathState(false);
      }
    }
    this._refreshScoreboard();

    const mapName = this.mapData?.name || mapId;
    this._setPassiveStatus(wasRandom ? `Aleatório sorteou: ${mapName}` : `Mapa alterado: ${mapName}`);
    this.input.requestPointerLock();
  }

  _switchLocalWeapon(weaponId) {
    const cfg = WEAPONS[weaponId];
    if (!cfg || !this.localPlayer) return;

    this._setScoped(false);
    // Se tirou a Camuflagem Óptica da mão, aparece imediatamente independente do tempo!
    if (this.localPlayer && cfg.id !== 'cloak_device' && (this.localPlayer.cloakUntil > 0 || this.localPlayer.cloakInvisible)) {
      this.localPlayer.cloakUntil = 0;
      this.localPlayer.cloakInvisible = false;
    }
    this.weapon.setWeapon(cfg, false);
    this.localPlayer.setWeaponModel(cfg.id);
    this.ui.setActiveWeapon(cfg);
    this.ui.updateWeapon(this.weapon.hudAmmo, false, 0, this.weapon.hudReserve);
    this.audio.playWeaponSwitch();
  }

  _canSwitchLocalWeapon(changeLoadout = true, allowWhenDead = false) {
    return this.inMatch && this.localPlayer && (allowWhenDead || this.localPlayer.alive) && !this._ruleVoteOpen &&
      !(changeLoadout && (this.objective.limitsWeapons || this.coup.blocksLoadout)) &&
      !this._chaosEffects.forcedWeapon && !this._pendingWeaponChoice &&
      (this._isTestMode || this.coup.active || !changeLoadout || this._gameTimeMs >= this.localPlayer.weaponSwitchReadyAt);
  }

  _requestLoadoutUpdate(nextLoadout, equipCategory = this.activeLoadoutSlot) {
    const sanitized = {
      primary: WEAPON_CATEGORIES.primary.includes(nextLoadout.primary) && this._allowsChaosWeapon(nextLoadout.primary)
        ? nextLoadout.primary : this.loadout.primary,
      secondary: WEAPON_CATEGORIES.secondary.includes(nextLoadout.secondary) && this._allowsChaosWeapon(nextLoadout.secondary)
        ? nextLoadout.secondary : this.loadout.secondary,
      melee: WEAPON_CATEGORIES.melee.includes(nextLoadout.melee) && this._allowsChaosWeapon(nextLoadout.melee)
        ? nextLoadout.melee : this.loadout.melee,
    };
    const changed = ['primary', 'secondary', 'melee'].some((cat) => sanitized[cat] !== this.loadout[cat]);
    if (!changed || !this._canSwitchLocalWeapon(true, true)) return;
    const targetCat = ['primary', 'secondary', 'melee'].includes(equipCategory) ? equipCategory : this.activeLoadoutSlot;
    const weaponId = sanitized[targetCat];
    const requestId = ++this._weaponRequestSeq;
    this._pendingWeaponChoice = { requestId, deadline: performance.now() + 2500 };
    if (this.isHost) this._hostSwitchWeapon(this.localPlayer.id, weaponId, requestId, sanitized);
    else this.net.broadcastEvent({ type: MSG.WEAPON_CHANGE, weaponId, loadout: sanitized, requestId });
  }

  _requestWeaponSwitch(category, weaponId) {
    const changesLoadout = !this.objective.limitsWeapons && this.loadout[category] !== weaponId;
    if (!this._canSwitchLocalWeapon(changesLoadout) || !WEAPON_CATEGORIES[category]?.includes(weaponId) ||
      !this._allowsChaosWeapon(weaponId) || this.weapon.config.id === weaponId) return;
    const requestId = ++this._weaponRequestSeq;
    this._pendingWeaponChoice = { requestId, weaponId, deadline: performance.now() + 2500 };
    if (this.isHost) this._hostSwitchWeapon(this.localPlayer.id, weaponId, requestId);
    else this.net.broadcastEvent({ type: MSG.WEAPON_CHANGE, weaponId, requestId });
  }

  _hostSwitchWeapon(playerId, weaponId, requestId, nextLoadout = null) {
    const player = this.players.get(playerId);
    if (!player) return;
    const category = Object.keys(WEAPON_CATEGORIES).find((key) => WEAPON_CATEGORIES[key].includes(weaponId));
    const mergedLoadout = { ...player.loadout };
    let changeLoadout = false;
    // No Gun Game a troca é só para a arma atual: o loadout não muda.
    const gunGame = this.objective.limitsWeapons;
    if (!gunGame && nextLoadout && typeof nextLoadout === 'object') {
      for (const cat of ['primary', 'secondary', 'melee']) {
        const pick = nextLoadout[cat];
        if (pick && WEAPON_CATEGORIES[cat]?.includes(pick) && this._allowsChaosWeapon(pick) && mergedLoadout[cat] !== pick) {
          mergedLoadout[cat] = pick;
          changeLoadout = true;
        }
      }
    } else if (!gunGame && category && mergedLoadout[category] !== weaponId) {
      mergedLoadout[category] = weaponId;
      changeLoadout = true;
    }

    const canAct = changeLoadout ? true : player.alive;
    const allowed = canAct && category && !this._chaosEffects.forcedWeapon && this._allowsChaosWeapon(weaponId, playerId) &&
      (changeLoadout || weaponId !== player.weaponId) && !(changeLoadout && this.coup.blocksLoadout) &&
      (this._isTestMode || this.coup.active || !changeLoadout || this._gameTimeMs >= player.weaponSwitchReadyAt);
    if (allowed && changeLoadout && !this._isTestMode && !this.coup.active) {
      player.weaponSwitchReadyAt = this._gameTimeMs + PLAYER.WEAPON_SWITCH_COOLDOWN_MS;
    }
    const event = {
      type: MSG.WEAPON_CHANGE, playerId, weaponId: allowed ? weaponId : player.weaponId,
      category: allowed && !gunGame ? category : null,
      loadout: allowed && changeLoadout ? mergedLoadout : null,
      requestId,
      cooldownMs: Math.max(0, player.weaponSwitchReadyAt - this._gameTimeMs),
    };
    this._applyWeaponSwitch(event);
    if (allowed) this.net.broadcastEvent(event);
    else if (player !== this.localPlayer) this.net.sendEvent(playerId, event);
  }

  _applyWeaponSwitch({ playerId, weaponId, cooldownMs, category, loadout, requestId }) {
    const player = this.players.get(playerId);
    if (player === this.localPlayer && this._pendingWeaponChoice?.requestId === requestId) this._pendingWeaponChoice = null;
    if (!player || !WEAPONS[weaponId] || !this._allowsChaosWeapon(weaponId, playerId)) return;
    if (loadout && typeof loadout === 'object') {
      for (const cat of ['primary', 'secondary', 'melee']) {
        if (loadout[cat] && WEAPON_CATEGORIES[cat]?.includes(loadout[cat])) {
          player.loadout[cat] = loadout[cat];
        }
      }
    } else if (category) {
      player.loadout[category] = weaponId;
    }
    if (player !== this.localPlayer) {
      if (weaponId !== 'cloak_device') {
        player.cloakUntil = 0;
        player.cloakInvisible = false;
      }
      if (player.weaponId !== weaponId) player.setWeaponModel(weaponId);
      return;
    }
    player.weaponSwitchReadyAt = this._gameTimeMs + cooldownMs;
    if (category) this.activeLoadoutSlot = category;
    if (this.weapon.config.id !== weaponId) {
      this._switchLocalWeapon(weaponId);
    }
    this.ui.updateLoadoutDisplay(this.loadout, this.activeLoadoutSlot, this.equippedUtilities);
    this._updateWeaponSwitchHud();
  }

  _updateWeaponSwitchHud() {
    if (this._pendingWeaponChoice && performance.now() >= this._pendingWeaponChoice.deadline) this._pendingWeaponChoice = null;
    const remaining = Math.max(0, (this.localPlayer?.weaponSwitchReadyAt ?? 0) - this._gameTimeMs);
    const gunGame = this.objective.limitsWeapons;
    this.ui.updateWeaponSwitch(remaining, gunGame || Boolean(this._chaosEffects.forcedWeapon),
      gunGame ? 'Gun Game: só a arma atual' : undefined);
  }

  _hostEndMatch() {
    if (!this.isHost || this._matchEnded) return;
    const entries = [...this.players.values()]
      .filter((p) => !p.isDummy)
      .map((p) => ({
        id: p.id,
        name: p.name,
        teamId: p.teamId ?? null,
        kills: p.kills || 0,
        deaths: p.deaths || 0,
        damageDealt: Math.round(p.damageDealt || 0),
        flagPoints: this.flagRound?.scores.get(p.id) ?? 0,
        objectiveScore: this.objectiveRound?.score(p.id) ?? 0,
      }));
    const rankings = rankMatchPlayers(entries, this._matchObjective);

    const winnerId = this.objectiveRound?.snapshot().winnerId ?? null;
    const teamResult = this.teams.match?.result() ?? null;
    const msg = { type: MSG.MATCH_END, rankings, winnerId, teamResult };
    this._applyMatchEnd(rankings, winnerId, teamResult);
    this.net.broadcastEvent(msg);
    this.nextMatch.open(msg);
  }

  _resetFlagRound() {
    this.flagRound = this.mapData.flagTower && this.isHost ? new FlagRound(this.mapData.flagTower, this.teams.roundOptions()) : null;
    this.flagState = this.mapData.flagTower ? { carrierId: null, position: this.mapData.flagTower, dropped: false, scores: [] } : null;
    this._updateFlagDisplay();
  }

  _publishFlag() {
    this.flagState = this.flagRound.snapshot();
    this.net.broadcastEvent({ type: MSG.FLAG_STATE, mapId: this.mapData.id, state: this.flagState });
    this._updateFlagDisplay();
    this._refreshScoreboard();
  }

  _updateFlagDisplay() {
    const state = this.flagState;
    const carrier = state?.carrierId ? this.players.get(state.carrierId) : null;
    this.world?.setFlagPose(state, carrier, this.localPlayer?.id, this._gameTimeMs);
    this.ui.updateFlagHud(state, carrier, this.localPlayer?.id, this.teamState);
  }

  _dropFlag(player) {
    if (this.flagRound?.drop(player, this._gameTimeMs, (p) => this.world.getGroundBelow(p))) this._publishFlag();
  }

  _applyMatchEnd(rankings, winnerId = null, teamResult = null) {
    this._matchEnded = true;
    this._matchRemainingSec = 0;
    this._resetRuleRound();
    this._setScoped(false);
    this._arsenalOpen = false;
    this._mapVoteOpen = false;
    this._mapVoteActive = false;
    this.nextMatch.reset();
    this.ui.setArsenalVisible(false);
    this.ui.setMapVoteVisible(false);
    this.ui.setPaused(false);
    this.ui.updateMatchTimer(0, !this.coup.active);
    this.coup.view.hide();
    this.input.setActive(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.updateTeams?.(this.teamState, this.localPlayer?.id);
    this.ui.showMatchEnd(rankings, this.localPlayer?.id, this.isHost, this._matchObjective, winnerId, teamResult);
  }

  _applyRoomMode(roomMode) {
    if (Object.hasOwn(ROOM_MODES, roomMode)) this._roomMode = roomMode;
  }

  _hostPlayNextMatch({ map, objective, roomMode }) {
    if (!this.isHost || !this._matchEnded) return;
    this._applyRoomMode(roomMode);
    this._matchObjective = normalizeMatchObjective(this._roomMode, objective);
    this.teams.retarget(this._matchObjective, [...this._ruleVoters()]);
    if (map === 'other') {
      this._hostRematchToMapVote();
      return;
    }
    const mapId = this.mapData.id;
    this._collectLobbyPlayers();
    this._tearDownEndedMatch();
    this.teams.restart();
    this._hostStartLobbyMatch(mapId, false);
  }

  _rememberLocalPlayer() {
    if (!this.localPlayer || this._localPendingInfo) return;
    this._localPendingInfo = {
      localId: this.localPlayer.id,
      playerName: this.localPlayer.name,
      skinId: this.localPlayer.skinId,
      appearance: this.localPlayer.appearance,
      weaponId: this.localPlayer.weaponId,
      spawnIndex: this.localPlayer.spawnIndex ?? 0,
    };
  }

  _collectLobbyPlayers() {
    this._lobbyPlayers.clear();
    let slot = 0;
    for (const p of this.players.values()) {
      if (p.isDummy) continue;
      this._lobbyPlayers.set(p.id, {
        id: p.id,
        name: p.name,
        skinId: p.skinId,
        appearance: p.appearance,
        // A arma da mão pode ser a do Gun Game ou de uma regra: vale a escolhida.
        weaponId: p.loadout?.primary || p.weaponId,
        loadout: { ...p.loadout },
        spawnIndex: slot++,
      });
    }
  }

  // Desmonta o mundo: a próxima partida nasce sem marcador, fogo nem fumaça da anterior.
  _tearDownEndedMatch() {
    this._rememberLocalPlayer();
    this.objective.hideMarkers();
    this.coup.stop();
    this._clearPlayers();
    this._syncTeamViews();
    this.interpolator.clearAll();
    this._releaseWorld();
  }

  _hostRematchToMapVote() {
    if (!this.isHost) return;
    this._matchEnded = false;
    this.inMatch = false;
    this._setSceneVisible(false);
    this._resetRuleRound();
    this.nextMatch.reset();
    this.ui.hideMatchEnd();
    this.teams.restart();
    this.teams.balance();
    this._previousMapId = this.mapData.id;
    this._rememberLocalPlayer();
    this._collectLobbyPlayers();
    this.objective.hideMarkers();
    this.coup.stop();
    this._clearPlayers();
    this._syncTeamViews();
    this._hostStartLobbyVote();
  }

  _leaveMatch() {
    this.inMatch = false;
    this._matchEnded = false;
    this.nextMatch.reset();
    this._previousMapId = null;
    this.ui.hideMatchEnd();
    this._resetRuleRound();
    this._isTestMode = false;
    this._matchObjective = 'deathmatch';
    this.flagRound = this.flagState = null;
    this.objective.stop();
    this.coup.stop();
    this.teams.clear();
    this._setScoped(false);
    this._arsenalOpen = false;
    this._mapVoteOpen = false;
    this._mapVoteActive = false;
    this._lobbyPhase = null;
    this._lobbyPlayers.clear();
    this._mapVotes.clear();
    this.ui.hideLobby();
    this.ui.setArsenalVisible(false);
    this.ui.setMapVoteVisible(false);
    this.input.setActive(false);
    this.audio.stopMusic();
    this.net.disconnect();
    this._clearPlayers();
    this.interpolator.clearAll();
    this._lastPingMs = null;
    this._releaseWorld();
    this.invite?.clearAddress();
    this.ui.showMenu();
  }

  _resetRuleRound() {
    clearTimeout(this._ruleVoteTimeout);
    this._ruleRound.reset();
    this._ruleVoteOpen = false;
    this._ruleVoteState = null;
    this._ruleVoteDeadline = 0;
    this._ruleRequestCooldowns.clear();
    this._localRuleRequestReadyAt = 0;
    this._pendingWeaponChoice = null;
    this._applyChaosEffects([]);
    this.input.setRuleVoteOpen(false);
    this.ui.setRuleVoteState(null);
  }

  _ruleVoters() {
    return new Set([...this.players.values()].filter((p) => !p.isDummy).map((p) => p.id));
  }

  _requestRuleVote() {
    if (this.inMatch && this._isTestMode) {
      this._setArsenalOpen(false);
      this.ui.setPaused(true);
      this.ui.openRulesCatalog();
      if (document.pointerLockElement) document.exitPointerLock();
      return;
    }
    if (!this.inMatch || this._ruleVoteOpen || this._roomMode !== 'democracy' || !this.localPlayer || this.coup.active) return;
    const now = performance.now();
    const remainingMs = this._localRuleRequestReadyAt - now;
    if (remainingMs > 0) {
      const secs = Math.ceil(remainingMs / 1000);
      const label = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      this.ui.setNetworkStatus(`Aguarde ${label} para pedir uma nova regra`);
      this.ui.setRuleRequestCooldown(remainingMs);
      this.audio.playEmptyClick();
      return;
    }

    if (this.isHost) {
      this._hostRequestRuleVote(this.localPlayer.id, now);
    } else {
      this._localRuleRequestReadyAt = now + PLAYER_RULE_REQUEST_COOLDOWN_MS;
      this.ui.setRuleRequestCooldown(PLAYER_RULE_REQUEST_COOLDOWN_MS);
      this.net.broadcastEvent({ type: MSG.RULE_VOTE_REQUEST });
    }
  }

  _changeTestRules(action, ruleId) {
    if (!this.inMatch || !this._isTestMode) return;
    const active = new Set(this._ruleRound.activeRules);
    if (action === 'all') TEST_RULE_IDS.forEach((id) => active.add(id));
    else if (action === 'none') active.clear();
    else if (action === 'toggle' && TEST_RULE_IDS.includes(ruleId)) {
      if (!active.delete(ruleId)) {
        active.add(ruleId);
        const suggested = CHAOS_RULES[ruleId].effects.forcedWeapon;
        const category = suggested && Object.keys(WEAPON_CATEGORIES).find((key) => WEAPON_CATEGORIES[key].includes(suggested));
        if (category && this.localPlayer?.alive && suggested !== this.weapon.config.id) {
          this._hostSwitchWeapon(this.localPlayer.id, suggested, null);
        }
      }
    } else return;
    this._ruleRound.activeRules = [...active];
    this._ruleRound.syncCompanySelection();
    this._applyChaosEffects(this._ruleRound.activeRules, [], this._ruleRound.getCompanyRoster());
    this.ui.setTestRules(this._ruleRound.activeRules);
  }

  _hostRequestRuleVote(requesterId, now = performance.now()) {
    if (!this.inMatch || !this.isHost || this._roomMode !== 'democracy' || this.coup.active) return false;
    if (!this._ruleVoters().has(requesterId)) return false;
    const readyAt = this._ruleRequestCooldowns.get(requesterId) || 0;
    if (now < readyAt) return false;
    if (!this._ruleRound.start(now)) return false;

    this._ruleRequestCooldowns.set(requesterId, now + PLAYER_RULE_REQUEST_COOLDOWN_MS);
    if (requesterId === this.localPlayer?.id) {
      this._localRuleRequestReadyAt = now + PLAYER_RULE_REQUEST_COOLDOWN_MS;
      this.ui.setRuleRequestCooldown(PLAYER_RULE_REQUEST_COOLDOWN_MS);
    }
    this._publishRuleVoteState(now);
    this._scheduleRuleVoteDeadline();
    return true;
  }

  _castRuleVote(slot) {
    const state = this._ruleVoteState;
    const choice = state?.options[slot];
    if (!choice || !this.localPlayer || state.votes.some(([id]) => id === this.localPlayer.id)) return;
    if (this.isHost) this._hostCastRuleVote(this.localPlayer.id, state.id, choice);
    else this.net.broadcastEvent({ type: MSG.RULE_VOTE_CAST, id: state.id, choice });
  }

  _hostStartRuleVote(now = performance.now()) {
    if (!this.inMatch || !this.isHost || this._roomMode !== 'democracy' || this.coup.active ||
      !this._ruleRound.start(now)) return;
    this._publishRuleVoteState(now);
    this._scheduleRuleVoteDeadline();
  }

  _scheduleRuleVoteDeadline() {
    clearTimeout(this._ruleVoteTimeout);
    if (this._ruleRound.open) {
      this._ruleVoteTimeout = setTimeout(() => this._hostUpdateRuleVote(), Math.max(1, Math.ceil(this._ruleRound.deadline - performance.now())));
    }
  }

  _hostCastRuleVote(voterId, id, choice) {
    const now = performance.now();
    if (this._ruleRound.cast(id, voterId, choice, now, this._ruleVoters())) this._hostUpdateRuleVote(now);
  }

  _hostUpdateRuleVote(now = performance.now()) {
    if (!this.isHost || !this._ruleRound.open) return;
    if (this._ruleRound.shouldFinish(now, this._ruleVoters())) {
      this._ruleRound.finish(now);
      this._scheduleRuleVoteDeadline();
    }
    this._publishRuleVoteState(now);
  }

  _publishRuleVoteState(now) {
    const eligibleCount = this._ruleVoters().size;
    const state = this._ruleRound.snapshot(now, eligibleCount, this.localPlayer?.id);
    this._applyRuleVoteState(state, now);
    for (const peerId of this.net.connections.keys()) {
      this.net.sendEvent(peerId, { type: MSG.RULE_VOTE_STATE, state: this._ruleRound.snapshot(now, eligibleCount, peerId) });
    }
  }

  _applyRuleVoteState(state, now = performance.now()) {
    const wasOpen = this._ruleVoteOpen;
    const previousStage = this._ruleVoteState?.stage;
    this._ruleVoteOpen = state.options.length > 0;
    this._ruleVoteState = state;
    this._ruleVoteDeadline = now + state.remainingMs;
    this._applyChaosEffects(state.activeRules, state.bannedWeapons, state.companyRoster);

    if (this._ruleVoteOpen !== wasOpen) {
      this._accumulator = 0;
      this.input.setRuleVoteOpen(this._ruleVoteOpen);
      if (this._ruleVoteOpen) {
        this._pendingWeaponChoice = null;
        this.ui.setPaused(false);
      } else {
        this.interpolator.clearAll();
        if (!this.input.isLocked && !this._arsenalOpen && !this._mapVoteOpen) this.ui.setPaused(true);
      }
    }
    if (this._ruleVoteOpen && state.stage !== 'rules' && state.stage !== previousStage && this.input.isLocked) {
      document.exitPointerLock();
    }
    this.ui.setRuleVoteState(state, this.localPlayer?.id);
    this.ui.updateRuleVoteClock(state.remainingMs);
  }

  _applyChaosEffects(activeRules, bannedWeapons = [], companyRoster = []) {
    const previous = this._chaosEffects;
    const effects = getChaosEffects(activeRules, { unrestrictedWeapons: this._isTestMode });
    this._chaosEffects = effects;
    this.party.apply(effects);
    this.ui.updateGrenadeCooldowns(this._grenadeCooldowns, Boolean(effects.infiniteAmmo));
    const bansChanged = this._bannedWeapons.size !== bannedWeapons.length || bannedWeapons.some((id) => !this._bannedWeapons.has(id));
    if (bansChanged) {
      this._bannedWeapons = new Set(bannedWeapons);
      this.ui.setBannedWeapons(this._bannedWeapons);
    }
    const bodyScale = effects.playerScale ?? 1;
    if (this.localPlayer) this.localPlayer.currentEyeHeight *= bodyScale / (previous.playerScale ?? 1);
    this._chaosPhysics = {
      ...PLAYER,
      GRAVITY: PLAYER.GRAVITY * (effects.gravity ?? 1),
      MOVE_SPEED: PLAYER.MOVE_SPEED * (effects.speed ?? 1),
      JUMP_SPEED: PLAYER.JUMP_SPEED * (effects.jump ?? 1),
      HEIGHT: PLAYER.HEIGHT * bodyScale,
      EYE_HEIGHT: PLAYER.EYE_HEIGHT * bodyScale,
      CROUCH_EYE_HEIGHT: PLAYER.CROUCH_EYE_HEIGHT * bodyScale,
      RADIUS: PLAYER.RADIUS * bodyScale,
      flapWings: effects.flapWings,
      doubleJump: effects.doubleJump,
      diveGravity: effects.diveGravity,
      sprintJumpLaunch: effects.sprintJumpLaunch,
    };
    this.world?.setChaosIce(Boolean(effects.ice));
    this.world?.setChaosBlackout(Boolean(effects.blackout));
    // Compila de uma vez os materiais com a lanterna, para não travar durante o combate.
    if (effects.blackout && !previous.blackout) this.renderer?.compile?.(this.scene, this.camera);
    this.world?.setHurricane(Boolean(effects.hurricane));
    this._companyRoster = companyRoster;
    this.world?.setCompanyRoster(companyRoster, this.players);
    this._updateCompanyBossHud();
    if (effects.hurricane) this._firePatches.clear();
    if (previous.infiniteAmmo !== effects.infiniteAmmo) {
      this.weapon.setInfiniteAmmo(Boolean(effects.infiniteAmmo));
      if (this.localPlayer && !this.weapon.config.melee) this.ui.updateWeapon(this.weapon.hudAmmo, this.weapon.reloading, 0, this.weapon.hudReserve);
    }
    if (bansChanged || previous.forcedWeapon !== effects.forcedWeapon) {
      if (this._arsenalOpen) this._setArsenalOpen(false);
      for (const category of Object.keys(this.loadout)) {
        this.loadout[category] = this._replaceBannedWeapon(this.loadout[category]);
      }
      const weaponId = effects.forcedWeapon || this.loadout[this.activeLoadoutSlot];
      if (this.localPlayer && weaponId !== this.weapon.config.id) this._switchLocalWeapon(weaponId);
      if (this.localPlayer) this.ui.updateLoadoutDisplay(this.loadout, this.activeLoadoutSlot);
    }
    this.ui.setChaosWeaponRestriction(Boolean(effects.forcedWeapon) || this.objective.limitsWeapons);
    for (const player of this.players.values()) this._applyPlayerChaosEffects(player);
  }

  _applyPlayerChaosEffects(player) {
    if (player.isLocal) return;
    const { forcedWeapon, headScale, playerScale } = this._chaosEffects;
    for (const category of Object.keys(player.loadout)) {
      player.loadout[category] = this._replaceBannedWeapon(player.loadout[category]);
    }
    this._updateBlink(player);
    player.chaosHeadScale = headScale ?? 1;
    player.chaosBodyScale = playerScale ?? 1;
    player.meshGroup.visible = !player.chaosInvisible && (player.alive || Boolean(player.ragdoll?.active));
    if (forcedWeapon) {
      player.weaponBeforeChaos ??= player.weaponId;
      if (player.weaponId !== forcedWeapon) player.setWeaponModel(forcedWeapon);
    } else if (player.weaponBeforeChaos) {
      player.setWeaponModel(this._replaceBannedWeapon(player.weaponBeforeChaos));
      player.weaponBeforeChaos = null;
    } else if (this._bannedWeapons.has(player.weaponId)) {
      player.setWeaponModel(this._replaceBannedWeapon(player.weaponId));
    }
  }

  // Cada máquina calcula o Pisca-Pisca com o próprio relógio; morto nunca some.
  _updateBlink(player) {
    const hidden = Boolean(this._chaosEffects?.invisible) && player.alive &&
      isBlinkHidden(player.id, this._gameTimeMs, player.oddStatus?.blinkShownUntil);
    if (!hidden && !player.chaosInvisible) return;
    player.chaosInvisible = hidden;
    player.meshGroup.visible = !hidden && !player.cloakInvisible && (player.alive || Boolean(player.ragdoll?.active));
  }

  _leaveBlinkDust(player) {
    if (!player.chaosInvisible || Math.hypot(player.vx, player.vz) < BLINK_DUST_MIN_SPEED) return;
    if (this._gameTimeMs < (player.oddStatus.nextDustAt ?? 0)) return;
    player.oddStatus.nextDustAt = this._gameTimeMs + BLINK_DUST_INTERVAL_MS;
    this.world.addSmokePuff({ x: player.x, y: player.y + 0.1, z: player.z },
      { color: 0xbfa98a, startScale: 0.25, endScale: 0.7, duration: 0.5 });
  }

  _revealBlinking(player) {
    if (this._chaosEffects?.invisible && player?.alive) player.oddStatus.blinkShownUntil = this._gameTimeMs + BLINK_REVEAL_MS;
  }

  _replaceBannedWeapon(weaponId) {
    if (!this._bannedWeapons.has(weaponId)) return weaponId;
    const category = Object.keys(WEAPON_CATEGORIES).find((key) => WEAPON_CATEGORIES[key].includes(weaponId));
    return [MATCH.DEFAULT_LOADOUT[category], ...WEAPON_CATEGORIES[category]].find((id) => !this._bannedWeapons.has(id));
  }

  _allowsChaosWeapon(weaponId, playerId = this.localPlayer?.id) {
    return !this._bannedWeapons.has(weaponId) && (!this._chaosEffects.forcedWeapon || this._chaosEffects.forcedWeapon === weaponId) &&
      this.objective.allowsWeapon(playerId, weaponId);
  }

  _stepRuleVote(now) {
    if (this.coup.active) return;
    if (this._roomMode === 'chaos') {
      if (this.isHost && !this._matchEnded) {
        const starting = this._ruleRound.nextVoteAt === 0;
        const changed = this._ruleRound.stepAutomatic(now, this._chaosIntervalSeconds);
        if (starting || changed) this._publishRuleVoteState(now);
      }
      if (this._ruleVoteState) this.ui.updateRuleVoteClock(Math.max(0, this._ruleVoteDeadline - now));
      return;
    }
    if (this._roomMode !== 'democracy') return;
    this.ui.setRuleRequestCooldown(Math.max(0, this._localRuleRequestReadyAt - now));
    if (this.isHost) {
      if (this._ruleRound.open && now >= this._ruleRound.deadline) this._hostUpdateRuleVote(now);
      if (!this._ruleRound.open && this._ruleRound.nextVoteAt > 0 && now >= this._ruleRound.nextVoteAt) this._hostStartRuleVote(now);
    }
    if (this._ruleVoteState) this.ui.updateRuleVoteClock(Math.max(0, this._ruleVoteDeadline - now));
  }

  _clearPlayers() {
    this._clearLocalDeathRagdoll();
    for (const p of this.players.values()) {
      p.disposeVisuals();
    }
    this.players.clear();
    this.localPlayer = null;
    this.world?.playerShadows?.update(this.players, this.world.findGroundBelow);
  }

  _addRemotePlayer({
    id,
    name,
    skinId = MATCH.DEFAULT_SKIN,
    appearance = null,
    weaponId = MATCH.DEFAULT_WEAPON,
    loadout = null,
    spawnIndex,
    kills = 0,
    deaths = 0,
    damageDealt = 0,
    health = PLAYER.MAX_HEALTH,
    alive = true,
  }) {
    if (this.players.has(id)) return this.players.get(id);

    const remote = new Player({
      id,
      name,
      isLocal: false,
      skinId,
      appearance,
      weaponId,
      spawnIndex,
    });
    remote.loadout = { ...MATCH.DEFAULT_LOADOUT, ...loadout };
    const category = Object.keys(WEAPON_CATEGORIES).find((key) => WEAPON_CATEGORIES[key].includes(weaponId));
    if (!loadout && category) remote.loadout[category] = weaponId;
    const initialSpawn = this.world.getRandomSpawnPoint(this.players.values(), id);
    remote.spawnAt(initialSpawn);
    remote.health = health;
    remote.kills = kills;
    remote.deaths = deaths;
    remote.damageDealt = damageDealt;
    remote.setAlive(alive);

    this.scene.add(remote.meshGroup);
    this.players.set(id, remote);
    this.teams.applyTo(remote);
    this._applyPlayerChaosEffects(remote);
    this._refreshScoreboard();
    return remote;
  }

  // ---- Eventos de Rede ----

  _onPeerConnected() {
    if (this.isHost) {
      this.ui.setNetworkStatus('Adversário conectado');
    } else {
      this.ui.setNetworkStatus('Conectado ao host');
    }
  }

  _onPeerDisconnected(peerId) {
    if (this._lobbyPhase) {
      this._lobbyPlayers.delete(peerId);
      this._mapVotes.delete(peerId);
      if (this.isHost) {
        this.teams.leave(peerId);
        this.teams.balance();
        this._hostBroadcastLobbyState();
        if (this._lobbyPhase === 'voting') this._hostBroadcastMapVoteState();
      } else {
        this._leaveMatch();
      }
      return;
    }

    // Recusado por sala cheia nunca entrou.
    if (this.isHost && !this.players.has(peerId) && this.teams.isOutsider(peerId)) return;

    const p = this.players.get(peerId);
    if (p) {
      if (this.isHost) {
        this._dropFlag(p);
        this.coup.removePlayer(p);
      }
      this.ui.addPlayerPresenceCard(p.name, false, p.appearance);
      p.disposeVisuals();
      this.players.delete(peerId);
      this.interpolator.clearPlayer(peerId);
      this._hostAmmo.delete(peerId);
      this._hostLastShotTime.delete(peerId);
      this._refreshScoreboard();
    }

    if (this.isHost) {
      this.net.broadcastEvent({ type: MSG.PLAYER_LEFT, id: peerId });
      this.objective.removePlayer(peerId);
      this.teams.leave(peerId);
      this.party.playerLeft(peerId);
      this.nextMatch.removePlayer(peerId);
      if (this._ruleRound.open) {
        this._ruleRound.votes.delete(peerId);
        this._hostUpdateRuleVote();
      }
      this.ui.setNetworkStatus(
        this.net.hasConnectedPeers() ? 'Adversário conectado' : 'Adversário saiu. Aguardando...'
      );
    } else if (this.inMatch) {
      this.ui.setNetworkStatus('Host desconectou');
      if (this._matchEnded) this.nextMatch.hostLeft();
    }
  }

  _onStateMessage(peerId, msg) {
    if (!this.inMatch || !msg || msg.type !== MSG.STATE) return;
    if (this._ruleVoteOpen || msg.ruleVoteId !== this._ruleVoteState?.id) return;
    if (!this.isHost && peerId === msg.id && msg.hunterPose) this.world.hunter?.receive(msg.hunterPose);
    if (!this.isHost && peerId === msg.id && msg.companyPose) this.world.company?.receive(msg.companyPose);

    const vortex = this.world.hurricane;
    // O host envia a fase do percurso para corrigir o relógio de quem entra depois ou fica em segundo plano.
    if (!this.isHost && peerId === msg.id && vortex && Number.isFinite(msg.hurricaneTime) && msg.hurricaneTime >= 0 &&
        Math.abs(vortex.travelTime - msg.hurricaneTime) > 0.3) {
      vortex.moveToTime(msg.hurricaneTime);
    }
    const targetId = this.isHost ? peerId : msg.id;
    if (targetId === this.localPlayer?.id) return;
    if ((msg.warpId ?? null) !== (this.players.get(targetId)?.warpId ?? null)) return;

    this.interpolator.pushSnapshot(targetId, msg, performance.now());

    if (this.isHost) {
      this.net.broadcastState({ ...msg, id: peerId }, peerId);
      this._hostCheckVoidFall(this.players.get(targetId), msg.y);
    }
  }

  _onEventMessage(peerId, msg) {
    if ((!this.inMatch && !this._lobbyPhase) || !msg) return;
    // Sala de espera sem mapa montado: uma mensagem atrasada de jogo não tem onde agir.
    if (!this.inMatch && !this.world && !EVENTS_WITHOUT_WORLD.has(msg.type)) return;
    if (this._ruleVoteOpen && !EVENTS_DURING_RULE_VOTE.has(msg.type)) return;
    if (this.isHost && this.coup.active && COUP_ACTION_MESSAGES.has(msg.type)) {
      if (this.coup.blocksActions) return;
      // A utilitária só conta quando sai de verdade: ver _handleIncomingGrenadeThrow.
      if (msg.type !== MSG.GRENADE_THROW) this.coup.playerFired(peerId);
    }

    switch (msg.type) {
      case MSG.HELLO: {
        if (!this.isHost || this.teams.turnAway(peerId)) return;
        const spawnIndex = this._nextSpawnSlot++;
        this.teams.join(peerId);

        // Se ainda estamos na Sala de Espera / Votação de Mapa, adiciona ao lobby!
        if (this._lobbyPhase) {
          this._lobbyPlayers.set(peerId, {
            id: peerId,
            name: msg.name || 'Jogador',
            skinId: msg.skinId || MATCH.DEFAULT_SKIN,
            appearance: msg.appearance || null,
            weaponId: msg.weaponId || MATCH.DEFAULT_WEAPON,
            loadout: msg.loadout || null,
            spawnIndex,
          });
          this._hostBroadcastLobbyState();
          if (this._lobbyPhase === 'voting') {
            this._hostBroadcastMapVoteState();
          }
          break;
        }

        const remote = this._addRemotePlayer({
          id: peerId,
          name: msg.name || 'Jogador',
          skinId: msg.skinId || MATCH.DEFAULT_SKIN,
          appearance: msg.appearance || null,
          weaponId: msg.weaponId || MATCH.DEFAULT_WEAPON,
          loadout: msg.loadout || null,
          spawnIndex,
        });
        this.ui.addPlayerPresenceCard(remote.name, true, remote.appearance);
        this.objective.joinPlayer(peerId);
        this.coup.admit(remote);

        const playersPayload = [...this.players.values()].map((p) => ({
          id: p.id,
          name: p.name,
          skinId: p.skinId,
          appearance: p.appearance,
          weaponId: p.isLocal && !this.objective.limitsWeapons ? this.loadout[this.activeLoadoutSlot] : p.weaponBeforeChaos ?? p.weaponId,
          loadout: { ...p.loadout },
          spawnIndex: p.spawnIndex,
          kills: p.kills,
          deaths: p.deaths,
          damageDealt: p.damageDealt || 0,
          health: p.health,
          alive: p.alive,
          warpId: p.warpId,
          ...p.getStateSnapshot(),
        }));

        this.net.sendEvent(peerId, {
          type: MSG.WELCOME,
          roomMode: this._roomMode,
          objective: this._matchObjective,
          teams: this.teamState ?? null,
          flag: this.flagState,
          objectiveState: this.objective.zone.welcomeState(),
          mapId: this.mapData.id,
          yourSpawnIndex: spawnIndex,
          yourSpawn: { x: remote.x, y: remote.y, z: remote.z, yaw: remote.yaw },
          matchMinutes: this._matchDurationMin,
          matchRemainingSec: this._matchRemainingSec,
          players: playersPayload,
          firePatches: [...this._firePatches].map(([id, { point, remaining }]) => ({ id, point, duration: remaining })),
          coupState: this.coup.welcomeState(peerId),
          ruleVote: !this.coup.active && this._roomMode !== 'normal' && (this._roomMode === 'democracy' || this._ruleRound.nextVoteAt > 0)
            ? this._ruleRound.snapshot(performance.now(), this._ruleVoters().size, peerId) : null,
          hunterPose: this.world.hunter?.snapshot(),
          companyPose: this.world.company?.snapshot(),
        });

        this.net.broadcastEvent(
          {
            type: MSG.PLAYER_JOINED,
            player: {
              id: remote.id,
              name: remote.name,
              skinId: remote.skinId,
              appearance: remote.appearance,
              weaponId: remote.weaponBeforeChaos ?? remote.weaponId,
              spawnIndex: remote.spawnIndex,
              kills: 0,
              deaths: 0,
              damageDealt: 0,
              health: remote.health,
              alive: remote.alive,
            },
          },
          peerId
        );
        if (this._ruleRound.open) this._hostUpdateRuleVote();
        this.nextMatch.welcome(peerId);
        break;
      }

      case MSG.LOBBY_STATE: {
        if (this.isHost) return;
        this._applyRoomMode(msg.roomMode);
        this._matchObjective = normalizeMatchObjective(this._roomMode, msg.objective);
        this.teams.apply(msg.teams);
        this._hostId = msg.hostId;
        this._lobbyPhase = msg.phase || 'waiting';
        if (msg.matchMinutes != null) {
          this._matchDurationMin = Math.max(1, Math.min(60, Math.round(Number(msg.matchMinutes) || 5)));
        }
        this._lobbyPlayers.clear();
        for (const p of msg.players || []) {
          this._lobbyPlayers.set(p.id, p);
          if (p.id === this._localPendingInfo?.localId) {
            this._localPendingInfo.spawnIndex = p.spawnIndex;
          }
        }
        if (this._lobbyPhase === 'waiting') {
          this.ui.showLobby(this._roomCode, false, this._roomMode, this._matchDurationMin, this._matchObjective);
          this._showLobbyPlayers();
        } else if (this._lobbyPhase === 'voting') {
          this.ui.hideLobby();
          this.ui.hideMatchEnd();
          this._mapVoteOpen = true;
          this._mapVoteActive = true;
          this._mapVoteTimer = msg.remaining ?? 15;
          this._mapVotes = new Map(Object.entries(msg.votes || {}));
          this._mapVoteTotal = msg.totalVotes ?? this._mapVotes.size;
          this.ui.setMapVoteVisible(true, false);
          this._syncMapVoteUi();
        }
        break;
      }

      case MSG.LOBBY_TO_VOTE: {
        if (this.isHost) return;
        this._applyRoomMode(msg.roomMode);
        this.nextMatch.reset();
        this.teams.apply(msg.teams);
        this._matchEnded = false;
        this.inMatch = false;
        this._setSceneVisible(false);
        this._resetRuleRound();
        this._rememberLocalPlayer();
        this.objective.hideMarkers();
        this._clearPlayers();
        this._syncTeamViews();
        this._lobbyPhase = 'voting';
        this.ui.hideLobby();
        this.ui.hideMatchEnd();
        this._mapVoteOpen = true;
        this._mapVoteActive = true;
        this._mapVoteTimer = msg.remaining ?? 15;
        this._mapVotes = new Map(Object.entries(msg.votes || {}));
        this._mapVoteTotal = msg.totalVotes ?? this._mapVotes.size;
        this.ui.setMapVoteVisible(true, false);
        this._syncMapVoteUi();
        break;
      }

      case MSG.MATCH_START: {
        if (this.isHost) return;
        this._applyRoomMode(msg.roomMode);
        // "Mesmo mapa": a partida anterior ainda está montada.
        if (this.inMatch && this._matchEnded) this._tearDownEndedMatch();
        this._matchObjective = normalizeMatchObjective(this._roomMode, msg.objective);
        this.teams.apply(msg.teams);
        this._startMatchFromLobby(msg.mapId, Boolean(msg.wasRandom), msg.players, msg.matchMinutes);
        break;
      }

      case MSG.MATCH_END: {
        if (this.isHost) return;
        this._applyMatchEnd(msg.rankings || [], msg.winnerId ?? null, msg.teamResult ?? null);
        break;
      }

      case MSG.FLAG_STATE: {
        if (!this.isHost && this.mapData.flagTower && msg.mapId === this.mapData.id) {
          this.flagState = msg.state;
          this._updateFlagDisplay();
          this._refreshScoreboard();
        }
        break;
      }

      case MSG.OBJECTIVE_STATE: {
        this.objective.receive(msg);
        break;
      }

      case MSG.COUP_STATE: {
        this.coup.receive(msg);
        break;
      }

      case MSG.COUP_USE: {
        if (this.isHost) this.coup.receiveUse(peerId, msg);
        break;
      }

      case MSG.TEAM_STATE: {
        this.teams.receive(msg.state);
        break;
      }

      case MSG.PARTY_STATE:
      case MSG.PARTY_WARP:
      case MSG.PARTY_METEOR: {
        this.party.receive(msg);
        break;
      }

      case MSG.ROOM_FULL: {
        if (!this.isHost) this.teams.leaveFullRoom();
        break;
      }

      case MSG.WELCOME: {
        if (this.isHost) return;
        this._applyRoomMode(msg.roomMode);
        this.teams.apply(msg.teams);
        this._matchObjective = normalizeMatchObjective(this._roomMode, msg.objective);
        if (msg.matchMinutes != null) {
          this._matchDurationMin = Math.max(1, Math.min(60, Math.round(Number(msg.matchMinutes) || 5)));
        }
        if (msg.matchRemainingSec != null) {
          this._matchRemainingSec = Math.max(0, Number(msg.matchRemainingSec));
        }
        if (msg.mapId) {
          this._loadMap(msg.mapId);
        }
        // Se o jogador entrou com a partida já rolando, sai da sala de espera direto para o jogo
        if (!this.inMatch && this._localPendingInfo) {
          this._lobbyPhase = null;
          this.ui.hideLobby();
          this._enterMatch({
            ...this._localPendingInfo,
            spawnIndex: msg.yourSpawnIndex ?? 1,
          });
        }
        const spawn = msg.yourSpawn || this.world.getRandomSpawnPoint(this.players.values(), this.localPlayer.id);
        this.localPlayer.spawnIndex = msg.yourSpawnIndex;
        this.localPlayer.spawnAt(spawn);

        for (const pData of msg.players) {
          if (pData.id === this.localPlayer.id) continue;
          const remote = this._addRemotePlayer(pData);
          // Quem chega durante a pausa precisa ver as posições sem depender da simulação.
          remote.x = pData.x;
          remote.y = pData.y;
          remote.z = pData.z;
          remote.yaw = pData.yaw;
          remote.pitch = pData.pitch;
          remote.umbrellaOpen = remote.alive && remote.weaponId === 'spring_umbrella' && Boolean(pData.umbrellaOpen);
          remote.warpId = pData.warpId ?? null;
          remote.syncVisuals();
          this.interpolator.pushSnapshot(remote.id, pData, performance.now());
        }
        // Antes do fogo: o primeiro estado da rodada limpa a arena.
        this.coup.receiveWelcome(msg.coupState, msg.players);
        for (const patch of msg.firePatches || []) this._addFirePatch(patch);
        if (msg.ruleVote && this._roomMode !== 'normal') this._applyRuleVoteState(msg.ruleVote);
        if (msg.hunterPose) this.world.hunter?.receive(msg.hunterPose);
        if (msg.companyPose) this.world.company?.receive(msg.companyPose);
        if (this.mapData.flagTower && msg.flag) this.flagState = msg.flag;
        this._updateFlagDisplay();
        this.objective.receiveWelcome(msg.objectiveState);
        this._refreshScoreboard();
        break;
      }

      case MSG.PLAYER_JOINED: {
        if (msg.player.id !== this.localPlayer?.id) {
          const remote = this._addRemotePlayer(msg.player);
          this.ui.addPlayerPresenceCard(remote.name, true, remote.appearance);
        }
        break;
      }

      case MSG.PLAYER_LEFT: {
        const p = this.players.get(msg.id);
        if (p) {
          this.ui.addPlayerPresenceCard(p.name, false, p.appearance);
          p.disposeVisuals();
          this.players.delete(msg.id);
          this.interpolator.clearPlayer(msg.id);
          this.objective.refreshDisplay();
          this._refreshScoreboard();
        }
        break;
      }

      case MSG.WEAPON_CHANGE: {
        if (this.isHost) this._hostSwitchWeapon(peerId, msg.weaponId, msg.requestId, msg.loadout || null);
        else this._applyWeaponSwitch(msg);
        break;
      }

      case MSG.SHOT: {
        this._handleIncomingShot(peerId, msg);
        break;
      }

      case MSG.MELEE_ATTACK: {
        this._handleIncomingMelee(peerId, msg);
        break;
      }

      case MSG.WEAPON_EFFECT: {
        this._handleWeaponEffect(peerId, msg);
        break;
      }

      case MSG.ROCKET_SPAWN: {
        this._handleIncomingRocketSpawn(peerId, msg);
        break;
      }

      case MSG.ROCKET_EXPLODE: {
        if (!this.isHost) this._applyRocketExplode(msg);
        break;
      }
      case MSG.GRENADE_THROW: {
        this._handleIncomingGrenadeThrow(peerId, msg);
        break;
      }

      case MSG.MAP_VOTE_START: {
        if (this.isHost) {
          this._hostStartMapVote();
        }
        break;
      }

      case MSG.MAP_VOTE_CAST: {
        if (this.isHost && !this.teams.isOutsider(peerId)) {
          this._hostRecordMapVote(peerId, msg.mapId);
        }
        break;
      }

      case MSG.MAP_VOTE_STATE: {
        if (!this.isHost) {
          this._applyMapVoteState(msg);
        }
        break;
      }

      case MSG.MAP_CHANGE: {
        if (!this.isHost) {
          this._applyRoomMode(msg.roomMode);
          this.teams.apply(msg.teams);
          this._applyMapChange(msg.mapId, Boolean(msg.wasRandom), msg.matchMinutes);
        }
        break;
      }

      case MSG.NEXT_MATCH_CAST: {
        if (this.isHost) this.nextMatch.receiveCast(peerId, msg.choice);
        break;
      }

      case MSG.NEXT_MATCH_STATE: {
        if (!this.isHost) this.nextMatch.receiveState(msg);
        break;
      }

      case MSG.RULE_VOTE_REQUEST: {
        if (this.isHost && this.inMatch) this._hostRequestRuleVote(peerId);
        break;
      }

      case MSG.RULE_VOTE_CAST: {
        if (this.isHost && this.inMatch) this._hostCastRuleVote(peerId, msg.id, msg.choice);
        break;
      }

      case MSG.RULE_VOTE_STATE: {
        if (!this.isHost && this.inMatch && this._roomMode !== 'normal') this._applyRuleVoteState(msg.state);
        break;
      }

      case MSG.GRENADE_EXPLODE: {
        if (!this.isHost) this._applyGrenadeExplode(msg);
        break;
      }

      case MSG.SHIELD_BREAK: {
        const target = this.players.get(msg.playerId);
        if (target) {
          target.spawnProtectionTimer = 0;
          this.world.addImpactSparks({ x: target.x, y: target.y + 1.1, z: target.z }, null, 0x38bdf8, 12);
          if (target.id === this.localPlayer?.id) {
            this.ui.setSpawnProtection(false);
          }
        }
        break;
      }

      case MSG.DAMAGE: {
        this._applyDamageEvent(msg);
        break;
      }

      case MSG.HEALTH_UPDATE: {
        if (!this.isHost) this._applyHealthUpdate(msg);
        break;
      }

      case MSG.DEATH: {
        if (!this.isHost) this._applyDeathEvent(msg);
        break;
      }

      case MSG.RESPAWN: {
        if (!(this.isHost && this.coup.active)) this._applyRespawnEvent(msg);
        break;
      }

      case MSG.PING: {
        this.net.sendEvent(peerId, { type: MSG.PONG, t: msg.t });
        break;
      }

      case MSG.PONG: {
        this._lastPingMs = Math.round(performance.now() - msg.t);
        const label = this.isHost ? 'Adversário conectado' : 'Conectado ao host';
        this._setPassiveStatus(`${label} · ${this._lastPingMs} ms`);
        break;
      }
    }
  }

  _hostValidateAmmoAndCadence(shooterId, weaponCfg) {
    if (this.players.get(shooterId)?.oddStatus?.startle > this._gameTimeMs) return false;
    if (!this._allowsChaosWeapon(weaponCfg.id, shooterId)) return false;
    const now = this._gameTimeMs;
    const last = this._hostLastShotTime.get(shooterId) ?? -Infinity;
    const baseInterval = (60 / weaponCfg.rpm) * 750;
    const minIntervalMs = weaponCfg.burstCount > 1
      ? Math.min(baseInterval, (weaponCfg.burstDelay || 0.065) * 650)
      : baseInterval;
    if (now - last < minIntervalMs) return false;
    if (this._chaosEffects.infiniteAmmo) {
      this._hostLastShotTime.set(shooterId, now);
      return true;
    }
    const limitedShots = weaponCfg.totalAmmo == null ? null : this.players.get(shooterId).limitedWeaponShots;
    const shotsUsed = limitedShots?.get(weaponCfg.id) ?? 0;
    if (limitedShots && shotsUsed >= weaponCfg.totalAmmo) return false;

    let state = this._hostAmmo.get(shooterId);
    if (!state || state.weaponId !== weaponCfg.id) {
      state = { weaponId: weaponCfg.id, ammo: weaponCfg.magSize, reloadUntil: 0 };
      this._hostAmmo.set(shooterId, state);
    }

    // Se passou tempo suficiente desde o último disparo, assume que recarregou
    const reloadMs = weaponCfg.reloadTime * 900;
    if (now - last >= reloadMs) {
      state.ammo = weaponCfg.magSize;
      state.reloadUntil = 0;
    }

    if (now < state.reloadUntil) return false;
    if (state.ammo <= 0) {
      state.reloadUntil = now + reloadMs;
      state.ammo = weaponCfg.magSize;
      return false;
    }

    state.ammo -= 1;
    if (limitedShots) limitedShots.set(weaponCfg.id, shotsUsed + 1);
    if (state.ammo === 0) {
      state.reloadUntil = now + reloadMs;
      state.ammo = weaponCfg.magSize;
    }
    this._hostLastShotTime.set(shooterId, now);
    return true;
  }

  _handleIncomingShot(peerId, msg) {
    const shooterId = this.isHost ? peerId : msg.shooterId;
    const shooter = this.players.get(shooterId);
    if (!shooter || !shooter.alive) return;

    const weaponCfg = WEAPONS[msg.weaponId] || WEAPONS[shooter.weaponId] || WEAPONS[MATCH.DEFAULT_WEAPON];
    if (weaponCfg.melee || weaponCfg.isThrowingKnife || weaponCfg.windImpulse || weaponCfg.utilityImpact || !this._allowsChaosWeapon(weaponCfg.id, shooterId) || (this.isHost && shooter.weaponId !== weaponCfg.id)) return;

    if (this.isHost && !this._hostValidateAmmoAndCadence(shooterId, weaponCfg)) {
      return;
    }

    // Disparar encerra imediatamente a proteção de respawn do atirador
    shooter.spawnProtectionTimer = 0;
    this._markChaosShooter(shooter);
    this._forgiveRecoil(shooter.id, weaponCfg);

    const bounceLimit = getRicochetLimit(weaponCfg, this._chaosEffects);
    const pellets = (Array.isArray(msg.pellets) ? msg.pellets.slice(0, weaponCfg.pellets) : [])
      .map((p) => trimBouncePoints(p, bounceLimit));
    const sparkPerPellet = weaponCfg.pellets > 1 ? 1 : 3;
    for (const p of pellets) {
      if (weaponCfg.isFlamethrower) {
        this.world.addFlameStream(msg.origin, p.hitPoint);
      } else {
        this._drawWeaponTracer(msg.origin, p, weaponCfg);
      }
      if (weaponCfg.explosive) {
        this.world.addExplosion(p.hitPoint, weaponCfg.splashRadius, weaponCfg.tracerColor);
        this.audio.playExplosion(false, p.hitPoint);
      } else if (this._chaosEffects.explosiveShots && !weaponCfg.isFlamethrower && p.hitPoint) {
        this.world.addExplosion(p.hitPoint, 2.2, 0xf97316);
      } else if (p.hitNormal && !weaponCfg.noBulletHole) {
        this.world.addBulletHole(p.hitPoint, p.hitNormal);
        this.world.addImpactSparks(p.hitPoint, p.hitNormal, 0xfde047, sparkPerPellet);
      } else if (p.hitPlayerId) {
        this.world.addImpactSparks(p.hitPoint, null, 0xef4444, sparkPerPellet);
      }
    }
    shooter.triggerMuzzleFlash();
    this.audio.playShoot(false, weaponCfg.soundProfile, msg.origin || shooter);

    if (this.isHost) {
      this.net.broadcastEvent({ ...msg, shooterId, pellets }, peerId);
      this._hostResolveShotDamage(shooterId, weaponCfg, pellets);
    }
  }

  _handleIncomingRocketSpawn(peerId, msg) {
    const shooterId = this.isHost ? peerId : msg.shooterId;
    const shooter = this.players.get(shooterId);
    if (!shooter || !shooter.alive) return;

    const weaponCfg = WEAPONS[msg.weaponId] || WEAPONS.bazooka;
    if (!(weaponCfg.explosive || weaponCfg.isThrowingKnife) || !this._allowsChaosWeapon(weaponCfg.id, shooterId) || (this.isHost && shooter.weaponId !== weaponCfg.id)) return;
    if (this.isHost && !this._hostValidateAmmoAndCadence(shooterId, weaponCfg)) {
      return;
    }

    shooter.spawnProtectionTimer = 0;
    if (weaponCfg.isThrowingKnife) shooter.playRemoteKnifeThrow();
    else shooter.triggerMuzzleFlash();
    this._markChaosShooter(shooter);
    this._forgiveRecoil(shooter.id, weaponCfg);
    this.audio.playShoot(false, weaponCfg.soundProfile || 'rocket', msg.origin || shooter);

    this.world.spawnRocket({
      id: msg.id,
      shooterId,
      ownerDeaths: shooter.deaths,
      weaponId: weaponCfg.id,
      origin: msg.origin,
      direction: msg.direction,
      speed: weaponCfg.projectileSpeed || 24,
      splashRadius: weaponCfg.splashRadius || 4.5,
      damage: weaponCfg.damage ?? 120,
      gravity: weaponCfg.projectileGravity || 0,
    });

    if (this.isHost) {
      this.net.broadcastEvent({ ...msg, shooterId }, peerId);
    }
  }

  _hostDetonateRocket(rocket, point, directHitPlayerId = null, detonatedById = null) {
    if (!this.isHost || !rocket) return;
    const weaponCfg = WEAPONS[rocket.weaponId];
    if (this.world.company && rocket.damage > 0) {
      for (const id of [CRYSTAL_BOSS_ID, GHOST_ID]) {
        const target = this.world.company.getTarget(id);
        if (!target) continue;
        if (directHitPlayerId === id) {
          this.world.company.hit(id, rocket.damage);
        } else if (!rocket.isPellet) {
          const distance = Math.hypot(target.x - point.x, target.y + 1.15 - point.y, target.z - point.z);
          if (distance <= rocket.splashRadius && hasLineOfSight(point.x - rocket.dx * 0.14, point.y - rocket.dy * 0.14,
              point.z - rocket.dz * 0.14, target.x, target.y + 1.15, target.z, this.world.getColliders())) {
            this.world.company.hit(id, rocket.damage * (1 - distance / rocket.splashRadius * 0.75));
          }
        }
      }
    }
    const hunter = this.world.hunter;
    if (hunter && weaponCfg && (directHitPlayerId === HUNTER_ID ||
        (hunter.contains(point.x, point.y, point.z, rocket.splashRadius) &&
          hasLineOfSight(point.x - rocket.dx * 0.14, point.y - rocket.dy * 0.14, point.z - rocket.dz * 0.14,
            hunter.x, hunter.y + 1.45, hunter.z, this.world.getColliders())))) {
      if (weaponCfg.utilityImpact === 'glue') hunter.slowTime = Math.max(hunter.slowTime, weaponCfg.glueDuration);
      if (weaponCfg.windImpulse || rocket.damage > 0) {
        const source = directHitPlayerId === HUNTER_ID ? { x: hunter.x - rocket.dx, z: hunter.z - rocket.dz } : point;
        hunter.repel(source, weaponCfg.windImpulse ? Math.min(26, weaponCfg.windImpulse * 1.12) : Math.min(14, rocket.damage * 0.22), rocket.dx, rocket.dz);
      }
    }
    const explodeEvent = {
      type: MSG.ROCKET_EXPLODE,
      id: rocket.id,
      point: { x: point.x, y: point.y, z: point.z },
      splashRadius: rocket.splashRadius,
      weaponId: rocket.weaponId,
      shooterId: rocket.shooterId,
    };
    if (weaponCfg?.windImpulse) {
      explodeEvent.impulses = this._computeWindImpulses(rocket, point, directHitPlayerId, weaponCfg.windImpulse);
    }
    if (weaponCfg?.utilityImpact) {
      this._resolveUtilityImpact(explodeEvent, weaponCfg, rocket, directHitPlayerId, detonatedById);
    }
    this._applyRocketExplode(explodeEvent);
    this.net.broadcastEvent(explodeEvent);

    const travelDist = rocket.originX !== undefined
      ? Math.hypot(point.x - rocket.originX, point.y - rocket.originY, point.z - rocket.originZ)
      : 0;
    const distFalloff = computeDistanceFalloff(weaponCfg, travelDist);

    if (weaponCfg?.isThrowingKnife) {
      if (directHitPlayerId) {
        const dmg = Math.max(1, Math.round(rocket.damage * distFalloff));
        this._hostProcessHit(rocket.shooterId, directHitPlayerId, dmg, false, false, rocket.weaponId);
      }
      return;
    }
    if (rocket.damage <= 0 || weaponCfg?.windImpulse) return;

    const attackerId = detonatedById || rocket.shooterId;
    if (weaponCfg?.utilityImpact === 'pellet' || weaponCfg?.utilityImpact === 'flare') {
      const victim = this.players.get(directHitPlayerId);
      if (victim) {
        const isHead = Boolean(weaponCfg.isThrowingKnife && point.y >= victim.y + (victim.crouching ? 0.95 : 1.45));
        const bounceDamageMult = 1 + (weaponCfg.bounceDamageBonus || 0) * (rocket.bounceCount || 0);
        const damage = isHead
          ? Math.max(1, Math.round(computeWeaponDamage(weaponCfg, true, travelDist) * bounceDamageMult))
          : Math.max(1, Math.round(rocket.damage * distFalloff * bounceDamageMult));
        this._hostProcessHit(attackerId, victim.id, damage, isHead, false, rocket.weaponId);
      }
      return;
    }
    const radius = rocket.splashRadius || 4.5;
    // Pistola Morteiro: dano máximo antes de quicar (bounceCount === 0) ou no último toque (bouncesLeft === 0); menor no meio!
    const bounceMult = weaponCfg?.middleBounceDamageMult && rocket.bounceCount > 0 && rocket.bouncesLeft > 0
      ? weaponCfg.middleBounceDamageMult
      : 1;
    const effectiveRocketDamage = Math.max(1, Math.round(rocket.damage * distFalloff * bounceMult));

    for (const victim of this.players.values()) {
      if (!victim.alive) continue;

      // Impacto direto no jogador (também sofre queda por distância se disparado muito longe)
      if (directHitPlayerId && victim.id === directHitPlayerId) {
        this._hostProcessHit(attackerId, victim.id, effectiveRocketDamage, false, true, rocket.weaponId);
        continue;
      }

      const dist = Math.hypot(
        victim.x - point.x,
        victim.y + 0.9 - point.y,
        victim.z - point.z
      );
      if (dist <= radius) {
        const falloff = Math.max(0.25, 1 - (dist / radius) * 0.75);
        const selfFactor = victim.id === attackerId ? 0.5 : 1;
        const dmg = Math.round(effectiveRocketDamage * falloff * selfFactor);
        if (dmg > 0) {
          this._hostProcessHit(attackerId, victim.id, dmg, false, true, rocket.weaponId);
        }
      }
    }
  }

  _computeWindImpulses(rocket, point, directHitPlayerId, strength) {
    const impulses = [];
    for (const player of this.players.values()) {
      if (!player.alive) continue;
      const dx = player.x - point.x;
      const dy = player.y + (player.crouching ? PLAYER.CROUCH_EYE_HEIGHT : PLAYER.HEIGHT) * 0.5 - point.y;
      const dz = player.z - point.z;
      const dist = Math.hypot(dx, dy, dz);
      const direct = player.id === directHitPlayerId;
      if (!direct && dist >= rocket.splashRadius) continue;

      // Impacto direto segue o voo; a rajada em área afasta do ponto da explosão.
      const useFlightDir = direct || dist < 0.01;
      const push = strength * (direct ? 1 : 1 - (dist / rocket.splashRadius) * 0.8);
      const y = useFlightDir ? rocket.dy : dy / dist;
      const lift = Math.abs(y) < 0.2 ? 0.2 : y;
      const upY = Math.min(18, lift * push);
      let hx = useFlightDir ? rocket.dx : dx;
      let hz = useFlightDir ? rocket.dz : dz;
      let hLen = Math.hypot(hx, hz);
      if (hLen < 0.05) {
        hx = -rocket.dx || Math.sin(player.yaw || 0);
        hz = -rocket.dz || Math.cos(player.yaw || 0);
        hLen = Math.hypot(hx, hz) || 1;
      }
      const rawHoriz = Math.hypot((useFlightDir ? rocket.dx : dx / dist) * push, (useFlightDir ? rocket.dz : dz / dist) * push);
      const horizMag = Math.max(Math.abs(upY), rawHoriz);
      impulses.push({
        playerId: player.id,
        x: (hx / hLen) * horizMag,
        y: upY,
        z: (hz / hLen) * horizMag,
      });
    }
    return impulses;
  }

  _resolveUtilityImpact(event, cfg, rocket, directHitPlayerId, detonatedById) {
    const point = event.point;
    const direct = this.players.get(directHitPlayerId);
    if (cfg.utilityImpact === 'overdrive') {
      if (direct?.alive && direct.id !== rocket.shooterId && !(direct.spawnProtectionTimer > 0) && !detonatedById) {
        this._emitOddWeaponEffect({ kind: 'overdrive', targetId: direct.id, weaponId: cfg.id, durationMs: (1 + Math.floor(Math.random() * 5)) * 1000 });
      }
      return;
    }
    if (cfg.utilityImpact === 'float' || cfg.utilityImpact === 'mustard') {
      const candidates = cfg.utilityImpact === 'float' ? [direct] : this.players.values();
      for (const p of candidates) {
        if (!p?.alive || p.id === rocket.shooterId || p.spawnProtectionTimer > 0) continue;
        if (p !== direct && (Math.hypot(p.x - point.x, p.y + 0.8 - point.y, p.z - point.z) > rocket.splashRadius ||
            !hasLineOfSight(point.x - rocket.dx * 0.14, point.y - rocket.dy * 0.14, point.z - rocket.dz * 0.14,
              p.x, p.y + 0.8, p.z, this.world.getColliders()))) continue;
        this._emitOddWeaponEffect({ kind: cfg.utilityImpact, targetId: p.id, weaponId: cfg.id });
      }
      return;
    }
    if (cfg.utilityImpact === 'swap') {
      const shooter = this.players.get(rocket.shooterId);
      if (!shooter?.alive || shooter.deaths !== rocket.ownerDeaths || detonatedById) return;
      if (direct?.alive && direct !== shooter && !(direct.spawnProtectionTimer > 0)) {
        event.swaps = [shooter, direct].map((p) => ({ playerId: p.id, from: { x: p.x, y: p.y + 0.8, z: p.z },
          landing: { x: p === shooter ? direct.x : shooter.x, y: p === shooter ? direct.y : shooter.y, z: p === shooter ? direct.z : shooter.z } }));
      } else if (!directHitPlayerId) {
        const landing = this.world.findBlinkLanding(point, rocket, this.players, shooter.id);
        if (landing) event.warp = { playerId: shooter.id, from: { x: shooter.x, y: shooter.y + 0.8, z: shooter.z }, landing };
      }
      return;
    }
    if (cfg.utilityImpact === 'magnet') {
      event.redirects = [];
      for (const [group, projectiles] of [['rocket', this.world.rockets], ['grenade', this.world.grenades]]) {
        for (const projectile of projectiles.values()) {
          if (projectile === rocket) continue;
          const dx = point.x - projectile.x;
          const dy = point.y - projectile.y;
          const dz = point.z - projectile.z;
          const d = Math.hypot(dx, dy, dz);
          if (d < 0.1 || d > rocket.splashRadius ||
              !hasLineOfSight(point.x - rocket.dx * 0.14, point.y - rocket.dy * 0.14, point.z - rocket.dz * 0.14,
                projectile.x, projectile.y, projectile.z, this.world.getColliders())) continue;
          const strength = (group === 'rocket' ? 19 : 13) / d;
          event.redirects.push({ group, id: projectile.id, vx: dx * strength, vy: dy * strength, vz: dz * strength });
        }
      }
      return;
    }
    if (cfg.utilityImpact === 'heal') {
      const shooter = this.players.get(rocket.shooterId);
      if (shooter?.alive && shooter.deaths === rocket.ownerDeaths && !detonatedById &&
          Math.hypot(shooter.x - point.x, shooter.y + 0.5 - point.y, shooter.z - point.z) <= rocket.splashRadius &&
          hasLineOfSight(shooter.x, shooter.y + 0.5, shooter.z,
            point.x - rocket.dx * 0.14, point.y - rocket.dy * 0.14, point.z - rocket.dz * 0.14, this.world.getColliders())) {
        this._hostHeal(shooter, cfg.healAmount);
      }
      return;
    }
    if (cfg.utilityImpact === 'blink') {
      const shooter = this.players.get(rocket.shooterId);
      if (!shooter?.alive || shooter.deaths !== rocket.ownerDeaths || detonatedById) return;
      const landing = this.world.findBlinkLanding(point, rocket, this.players, shooter.id);
      if (landing) event.warp = { playerId: shooter.id, from: { x: shooter.x, y: shooter.y + 0.8, z: shooter.z }, landing };
      return;
    }
    if (cfg.utilityImpact !== 'glue' && cfg.utilityImpact !== 'pull') return;

    const colliders = this.world.getColliders();
    const source = { x: point.x - rocket.dx * 0.14, y: point.y - rocket.dy * 0.14, z: point.z - rocket.dz * 0.14 };
    if (cfg.utilityImpact === 'pull') {
      source.y = Math.max(0.12, source.y);
      event.pullCenter = source;
      event.pulled = [];
    } else {
      event.glued = [];
    }
    for (const player of this.players.values()) {
      if (!player.alive) continue;
      if (cfg.utilityImpact === 'glue' && player.id === rocket.shooterId) continue;
      const centerY = player.y + (player.crouching ? 0.55 : 0.9);
      const dx = source.x - player.x;
      const dy = source.y - centerY;
      const dz = source.z - player.z;
      const dist = Math.hypot(dx, dy, dz);
      if (player.id !== directHitPlayerId && (dist >= rocket.splashRadius ||
        !hasLineOfSight(source.x, source.y, source.z, player.x, centerY, player.z, colliders))) continue;
      if (cfg.utilityImpact === 'glue') {
        event.glued.push(player.id);
      } else event.pulled.push(player.id);
    }
  }

  _applyRocketExplode(msg) {
    this.world.removeRocket(msg.id);
    const weaponCfg = WEAPONS[msg.weaponId] || WEAPONS.bazooka;
    const radius = msg.splashRadius || weaponCfg.splashRadius || 4.5;
    if (weaponCfg.isThrowingKnife) {
      this.world.addImpactSparks(msg.point, null, 0xcbd5e1, 4);
      return;
    }

    const local = this.localPlayer;
    const dist = local
      ? Math.hypot(local.x - msg.point.x, local.y - msg.point.y, local.z - msg.point.z)
      : 0;
    if (weaponCfg.utilityImpact === 'pellet') {
      this.world.addImpactSparks(msg.point, null, weaponCfg.tracerColor, 6);
      return;
    }
    if (weaponCfg.utilityImpact === 'flare') {
      this.world.addImpactSparks(msg.point, null, weaponCfg.tracerColor, 10);
      this.world.addExplosion(msg.point, 1.8, weaponCfg.tracerColor);
      this._addFirePatch({
        id: `flare-${msg.id}`,
        point: msg.point,
        duration: weaponCfg.fireDuration || 3.5,
        shooterId: msg.shooterId,
      });
      this.audio.playWindBurst(dist < 22, true, msg.point);
      return;
    }
    if (weaponCfg.utilityImpact === 'smoke') {
      for (let i = 0; i < 7; i++) {
        const angle = i * Math.PI / 3;
        const offset = i === 6 ? 0 : radius * 0.45;
        this.world.addSmokePuff({ x: msg.point.x + Math.cos(angle) * offset, y: msg.point.y + 0.9,
          z: msg.point.z + Math.sin(angle) * offset }, {
          color: weaponCfg.tracerColor, startScale: radius, endScale: radius * 1.6,
          duration: weaponCfg.smokeDuration, maxOpacity: 0.95, vy: 0.35,
        });
      }
      this.audio.playWindBurst(dist < 22, true, msg.point);
      return;
    }
    if (weaponCfg.windImpulse || weaponCfg.utilityImpact) {
      this.world.addWindBurst(msg.point, radius, weaponCfg.tracerColor);
      this.audio.playWindBurst(dist < 22, true, msg.point);
      for (const impulse of msg.impulses || []) {
        this.party.shoved(impulse.playerId);
        const target = this.players.get(impulse.playerId);
        if (!target?.alive || (target !== local && !target.isDummy)) continue;
        target.vx += impulse.x;
        target.vy += impulse.y;
        target.vz += impulse.z;
        if (target.vy > 0) target.grounded = false;
      }
      for (const playerId of msg.glued || []) {
        const target = this.players.get(playerId);
        if (!target?.alive) continue;
        target.gluedUntil = this._gameTimeMs + weaponCfg.glueDuration * 1000;
        target.glueSpeedMult = weaponCfg.glueSpeedMult;
        target.setGlueVisual(true);
        if (target === local || target.isDummy) {
          target.vx *= weaponCfg.glueSpeedMult;
          target.vz *= weaponCfg.glueSpeedMult;
        }
      }
      if (msg.glued?.length && msg.shooterId === local?.id) this.ui.showHitmarker();
      if (msg.pullCenter) {
        this.world.addSmokePuff(msg.pullCenter, { color: weaponCfg.tracerColor, startScale: 2.5, endScale: 0.6, duration: weaponCfg.pullDuration, maxOpacity: 0.9, vy: 0 });
        for (const playerId of msg.pulled || []) {
          this.party.shoved(playerId);
          const target = this.players.get(playerId);
          if (!target?.alive || (target !== local && !target.isDummy)) continue;
          target.gravityPull = { center: msg.pullCenter, until: this._gameTimeMs + weaponCfg.pullDuration * 1000, cfg: weaponCfg };
        }
      }
      if (msg.warp) this._applyBlinkWarp(msg.id, msg.warp, weaponCfg.tracerColor);
      for (const swap of msg.swaps || []) this._applyBlinkWarp(msg.id, swap, weaponCfg.tracerColor);
      for (const redirect of msg.redirects || []) {
        const p = (redirect.group === 'rocket' ? this.world.rockets : this.world.grenades).get(redirect.id);
        if (p) this.world.redirectProjectile(p, redirect.vx, redirect.vy, redirect.vz);
      }
      if (dist < 16) this._addScreenShake((1 - dist / 16) * 0.7);
      return;
    }
    this.world.addExplosion(msg.point, radius, weaponCfg.tracerColor);
    this.audio.playExplosion(dist < 22, msg.point);

    // Tremor forte na tela proporcional à proximidade da explosão + empurrão de rocket-jump!
    if (dist < 24) {
      const shakePower = Math.max(0.18, (1 - dist / 24) * 1.15);
      this._addScreenShake(shakePower);
    }
    const blastR = radius * 1.25;
    if (local?.alive && dist > 0.01 && dist < blastR) {
      const factor = (1 - dist / blastR) * 11.5;
      const dx = (local.x - msg.point.x) / dist;
      const dy = Math.max(0.35, (local.y + 0.9 - msg.point.y) / dist);
      const dz = (local.z - msg.point.z) / dist;
      local.vx += dx * factor;
      local.vy = Math.min(18, local.vy + dy * factor);
      local.vz += dz * factor;
      local.grounded = false;
    }
  }

  _applyBlinkWarp(id, { playerId, from, landing }, color) {
    const target = this.players.get(playerId);
    if (!target?.alive) return;
    target.warpId = id;
    this.party.teleported(playerId);
    Object.assign(target, landing, { vx: 0, vy: 0, vz: 0, grounded: false });
    this.interpolator.clearPlayer(playerId);
    target.syncVisuals();
    this.audio.playTeleport(target.isLocal, landing);
    this.world.addWindBurst(from, 1.5, color);
    this.world.addWindBurst(landing, 1.5, color);
    if (target === this.localPlayer) this._syncCamera(true);
  }

  _stepGravityPull(player, dt) {
    if (!player.gravityPull) return;
    const { center, until, cfg } = player.gravityPull;
    if (until <= this._gameTimeMs) {
      player.gravityPull = null;
      return;
    }
    const y = player.y + 0.9;
    const dx = center.x - player.x;
    const dy = center.y - y;
    const dz = center.z - player.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance > cfg.splashRadius || !hasLineOfSight(center.x, center.y, center.z, player.x, y, player.z, this.world.getColliders())) return;
    // Converge para o centro sem arremessar o alvo para o outro lado.
    const blend = Math.min(1, dt * 11);
    const speedScale = Math.min(4, cfg.pullAcceleration / (11 * Math.max(distance, 1)));
    player.vx += (dx * speedScale - player.vx) * blend;
    player.vz += (dz * speedScale - player.vz) * blend;
    if (dy > 0.35) player.vy += (Math.min(6, dy * 4) - player.vy) * blend;
  }

  _emitOddWeaponEffect(effect) {
    const msg = { type: MSG.WEAPON_EFFECT, ...effect };
    this._applyOddWeaponEffect(msg);
    this.net.broadcastEvent(msg);
  }

  _applyOddWeaponEffect({ kind, targetId, shooterId, weaponId, impulse, removed, durationMs, curseFrom }) {
    const color = WEAPONS[weaponId]?.tracerColor ?? WEAPONS[weaponId]?.skill?.color ?? 0xf9a8d4;
    if (removed) {
      for (const { id, group, point } of removed) {
        if (group === 'rocket') this.world.removeRocket(id);
        else this.world.removeGrenade(id);
        this.world.addImpactSparks(point, null, color, 5);
      }
      return;
    }
    const p = this.players.get(targetId);
    if (!p?.alive) return;
    if (kind === 'overdrive') {
      if (!Number.isFinite(durationMs) || durationMs < 1000 || durationMs > 5000) return;
      p.oddStatus.overdrive = { until: this._gameTimeMs + durationMs, speedBoost: WEAPONS.overdrive_pistol.speedBoost };
    }
    if (kind === 'flash') {
      if (p === this.localPlayer) {
        const blindSec = WEAPONS[weaponId]?.blindDuration ?? 3.0;
        const strength = blindSec / GRENADES.flash.blindDuration;
        this._flashBlind = Math.max(this._flashBlind, strength);
        this.ui.setFlashBlind(Math.min(1, this._flashBlind));
        this.audio.playFlashbang(1);
      }
      this.world.addImpactSparks({ x: p.x, y: p.y + 1.4, z: p.z }, null, 0xfef9c3, 10);
      return;
    }
    if (kind === 'levitate') {
      const dur = Math.min(8000, Math.max(1000, Number(durationMs) || ((WEAPONS[weaponId]?.levitateDuration ?? 5.0) * 1000)));
      p.oddStatus.levitate = this._gameTimeMs + dur;
      if (p === this.localPlayer || p.isDummy) {
        p.vy = Math.max(p.vy, 2.2);
        p.grounded = false;
      }
      const center = this._weaponEffectCenter(p);
      this.world.addWindBurst?.(center, 1.8, 0xc084fc);
      this.world.addSmokePuff(center, { color: 0xc084fc, startScale: 0.7, endScale: 2.2, duration: 0.7, maxOpacity: 0.75, vy: 1.4 });
      this.audio?.playWindBurst?.(p === this.localPlayer, false, p === this.localPlayer ? null : center);
      return;
    }
    if (kind === 'cloak') {
      const dur = Math.min(10_000, Math.max(1000, Number(durationMs) || 10_000));
      if (p.weaponId === 'cloak_device') {
        p.cloakUntil = this._gameTimeMs + dur;
        p.cloakInvisible = true;
      }
      this.world.addSmokePuff({ x: p.x, y: p.y + 1.0, z: p.z }, { color: 0xa5b4fc, startScale: 0.7, endScale: 1.5, duration: 0.45 });
      if (p === this.localPlayer) this.audio.playWindBurst(true, true);
      return;
    }
    if (kind === 'reveal') {
      if (shooterId === this.localPlayer?.id) p.oddStatus.reveal = this._gameTimeMs + 4000;
      return;
    }
    const duration = { float: 1100, mustard: 2000, startle: 1000, slip: 2500 }[kind];
    if (duration) p.oddStatus[kind] = this._gameTimeMs + duration;
    if (curseFrom && p === this.localPlayer) this._showCurseNotice(curseFrom);
    if (impulse) this.party.shoved(p.id);
    if (p === this.localPlayer || p.isDummy) {
      if (kind === 'float' || kind === 'rhythm') {
        p.vy = Math.max(p.vy, kind === 'float' ? 5.4 : 8.4);
        p.grounded = false;
      }
      if (impulse) {
        p.vx += impulse.x;
        p.vz += impulse.z;
        p.vy = Math.max(p.vy, impulse.y);
        p.grounded = false;
      }
    }
    this.world.addWindBurst({ x: p.x, y: p.y + 0.8, z: p.z }, 0.95, color);
    if (p === this.localPlayer) this.audio.playWindBurst(true, true);
  }

  _hostResolveShotDamage(shooterId, weaponCfg, pellets) {
    const practice = this._isTestMode && shooterId === this.localPlayer?.id ? this.practiceChallenges : null;
    const practiceHits = practice ? new Map() : null;
    // Se uma bala acertou um míssil/RPG no ar, explode o míssil imediatamente!
    for (const p of pellets) {
      if (p.hitRocketId) {
        const rocket = this.world.rockets.get(p.hitRocketId);
        if (rocket) {
          this._hostDetonateRocket(rocket, p.hitPoint || { x: rocket.x, y: rocket.y, z: rocket.z }, null, shooterId);
        }
      }
    }

    const damageByVictim = new Map();
    const headByVictim = new Map();
    for (const p of pellets) {
      // Sniper atravessa jogadores em linha (penetração)
      if (Array.isArray(p.piercedPlayers) && p.piercedPlayers.length > 0) {
        const firstZone = p.piercedPlayers[0].hitZone || (p.piercedPlayers[0].isHead ? 'head' : 'body');
        for (let i = 0; i < p.piercedPlayers.length; i++) {
          const pp = p.piercedPlayers[i];
          if (!pp.playerId || pp.playerId === shooterId) continue;
          const dmg = computeWeaponDamage(weaponCfg, Boolean(pp.isHead), pp.distance || 0, pp.hitZone, i, firstZone);
          if (practiceHits) practiceHits.set(pp.playerId, { distance: pp.distance, bounces: 0 });
          damageByVictim.set(pp.playerId, (damageByVictim.get(pp.playerId) || 0) + dmg);
          if (pp.isHead) headByVictim.set(pp.playerId, true);
        }
        continue;
      }

      if (p.hitPlayerId && p.hitPlayerId !== shooterId) {
        if (practiceHits && (!practiceHits.has(p.hitPlayerId) || p.distance > practiceHits.get(p.hitPlayerId).distance)) {
          practiceHits.set(p.hitPlayerId, { distance: p.distance, bounces: p.bouncePoints?.length ?? 0 });
        }
        const dmg = computeWeaponDamage(weaponCfg, Boolean(p.isHead), p.distance || 0, p.hitZone, 0, null);
        damageByVictim.set(p.hitPlayerId, (damageByVictim.get(p.hitPlayerId) || 0) + dmg);
        if (p.isHead) headByVictim.set(p.hitPlayerId, true);
      }
    }
    for (const [victimId, totalDamage] of damageByVictim.entries()) {
      if (victimId === CRYSTAL_BOSS_ID || victimId === GHOST_ID) {
        const shooter = this.players.get(shooterId);
        const target = this.world.company?.getTarget(victimId);
        if (shooter && target && Math.hypot(shooter.x - target.x, shooter.y - target.y, shooter.z - target.z) <= weaponCfg.maxRange + 4 &&
            hasLineOfSight(shooter.x, shooter.y + 1.4, shooter.z, target.x, target.y + 1.25, target.z, this.world.getColliders())) {
          this.world.company.hit(victimId, totalDamage);
        }
        continue;
      }
      if (victimId === HUNTER_ID) {
        const shooter = this.players.get(shooterId);
        const hunter = this.world.hunter;
        if (shooter && hunter && Math.hypot(shooter.x - hunter.x, shooter.y - hunter.y, shooter.z - hunter.z) <= weaponCfg.maxRange + 4 &&
            hasLineOfSight(shooter.x, shooter.y + 1.4, shooter.z, hunter.x, hunter.y + 1.45, hunter.z, this.world.getColliders())) {
          const force = weaponCfg.id === 'minigun' ? 0.27 : 0.19;
          hunter.repel(shooter, Math.min(19, totalDamage * force));
        }
        continue;
      }
      const victim = this.players.get(victimId);
      const healthBefore = victim?.health;
      this._hostProcessHit(shooterId, victimId, totalDamage, Boolean(headByVictim.get(victimId)), false, weaponCfg.id);
      if (victim && victim.health < healthBefore) {
        if (weaponCfg.chain) this._hostChainShot(shooterId, victim, weaponCfg, damageByVictim);
        if (weaponCfg.mark && victim.alive) {
          const durationMs = weaponCfg.mark.duration * 1000;
          victim.weaponMark = { attackerId: shooterId, until: this._gameTimeMs + durationMs };
          this._hostWeaponEffect({ kind: 'mark', playerId: victim.id, durationMs, to: this._weaponEffectCenter(victim) });
        }
      }
      const practiceHit = practiceHits?.get(victimId);
      if (victim?.isDummy && victim.health < healthBefore && practiceHit) {
        const movingBot = Boolean(victim.practiceBot) && (Math.hypot(victim.vx, victim.vz) > 0.5 || !victim.grounded);
        const shooter = this.localPlayer;
        const distance = Math.min(practiceHit.distance, Math.hypot(victim.x - shooter.x, victim.y - shooter.y, victim.z - shooter.z));
        for (const id of practice.recordShot({ ...practiceHit, distance, movingBot, weaponId: weaponCfg.id })) {
          this.ui.showPracticeAchievement(id, practice);
        }
      }
      if (weaponCfg.hitEffect && victim?.alive && victim.health < healthBefore) {
        if (weaponCfg.hitEffect === 'reveal') {
          this._emitOddWeaponEffect({ kind: 'reveal', shooterId, targetId: victimId, weaponId: weaponCfg.id });
        } else if (weaponCfg.hitEffect === 'flash') {
          this._emitOddWeaponEffect({ kind: 'flash', shooterId, targetId: victimId, weaponId: weaponCfg.id });
        } else if (weaponCfg.hitEffect === 'levitate') {
          this._emitOddWeaponEffect({
            kind: 'levitate',
            shooterId,
            targetId: victimId,
            weaponId: weaponCfg.id,
            durationMs: (weaponCfg.levitateDuration ?? 5.0) * 1000,
          });
        } else if (weaponCfg.hitEffect === 'rhythm') {
          const shooter = this.players.get(shooterId);
          const beat = shooter?.oddStatus.rhythm;
          const count = beat?.id === victimId && this._gameTimeMs < beat.until ? beat.count + 1 : 1;
          if (shooter) shooter.oddStatus.rhythm = { id: victimId, until: this._gameTimeMs + 700, count: count % 3 };
          if (count === 3) this._emitOddWeaponEffect({ kind: 'rhythm', targetId: victimId, weaponId: weaponCfg.id });
        }
      }
    }

    // Regra Balas Explosivas: cada impacto causa mini-explosão com dano em área!
    if (this._chaosEffects.explosiveShots && !weaponCfg.isFlamethrower && pellets.length > 0) {
      const pt = pellets[0].hitPoint;
      if (pt) {
        const radius = 2.8;
        for (const victim of this.players.values()) {
          if (!victim.alive || victim.id === shooterId) continue;
          const dist = Math.hypot(victim.x - pt.x, victim.y + 0.9 - pt.y, victim.z - pt.z);
          if (dist <= radius) {
            const splash = Math.max(8, Math.round(22 * (1 - dist / radius)));
            this._hostProcessHit(shooterId, victim.id, splash, false, false, weaponCfg.id);
          }
        }
      }
    }
  }

  _weaponEffectCenter(player) {
    return { x: player.x, y: player.y + 0.95, z: player.z };
  }

  _hostChainShot(shooterId, victim, cfg, directHits) {
    const used = new Set([shooterId, ...directHits.keys()]);
    let from = this._weaponEffectCenter(victim);
    for (const damage of cfg.chain.damage) {
      let target = null;
      let best = cfg.chain.range;
      for (const player of this.players.values()) {
        if (!player.alive || player.spawnProtectionTimer > 0 || used.has(player.id)) continue;
        if (areAllies(this.players.get(shooterId), player)) continue;
        const to = this._weaponEffectCenter(player);
        const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
        if (distance >= best || !hasLineOfSight(from.x, from.y, from.z, to.x, to.y, to.z, this.world.getColliders())) continue;
        target = player;
        best = distance;
      }
      if (!target) break;
      const to = this._weaponEffectCenter(target);
      this._hostWeaponEffect({ kind: 'arc', from, to });
      this._hostProcessHit(shooterId, target.id, damage, false, false, cfg.id);
      used.add(target.id);
      from = to;
    }
  }

  _hostWeaponEffect(effect) {
    const msg = { type: MSG.WEAPON_EFFECT, ...effect };
    this._applyWeaponEffect(msg);
    this.net.broadcastEvent(msg);
  }

  _handleWeaponEffect(peerId, msg) {
    if (!this.isHost) {
      // Efeito que chega depois da morte do alvo não deixa marca nem faísca.
      if (this.players.get(msg.playerId)?.alive === false) return;
      if (['arc', 'mark', 'spring', 'skill_cooldown'].includes(msg.kind)) this._applyWeaponEffect(msg);
      else this._applyOddWeaponEffect(msg);
      return;
    }
    // Do convidado, o host só aceita a Camuflagem, e só para quem enviou.
    if (msg.kind !== 'cloak') return;
    const player = this.players.get(peerId);
    if (!player?.alive || player.weaponId !== 'cloak_device' || this._gameTimeMs < (player.cloakReadyAt ?? 0)) return;
    const { cloakCooldown, cloakDuration } = WEAPONS.cloak_device;
    player.cloakReadyAt = this._gameTimeMs + cloakCooldown * 1000;
    this._emitOddWeaponEffect({ kind: 'cloak', targetId: peerId, weaponId: 'cloak_device', durationMs: cloakDuration * 1000 });
  }

  _applyWeaponEffect(msg) {
    if (msg.kind === 'skill_cooldown') {
      if (msg.playerId === this.localPlayer?.id) this._skillCooldowns.set(msg.weaponId, msg.cooldownMs / 1000);
    } else if (msg.kind === 'arc') {
      this.world.addTracer(msg.from, msg.to, WEAPONS.arc_carbine.tracerColor, 0.22, 100);
    } else if (msg.kind === 'mark') {
      const target = this.players.get(msg.playerId);
      if (target) {
        target.oddStatus.reveal = Math.max(target.oddStatus.reveal || 0, this._gameTimeMs + (msg.durationMs ?? 8000));
      }
      this.world.addImpactSparks(msg.to, null, WEAPONS.mark_pistol.tracerColor, 9);
    } else if (msg.kind === 'spring') {
      const target = this.players.get(msg.playerId);
      if (target?.alive && (target === this.localPlayer || target.isDummy)) {
        target.vy = Math.max(target.vy, WEAPONS.spring_staff.skill.lift);
        if (msg.vx || msg.vz) {
          target.vx = (target.vx || 0) + (msg.vx || 0);
          target.vz = (target.vz || 0) + (msg.vz || 0);
        }
        target.grounded = false;
      }
      this.world.addImpactSparks(msg.to, { x: 0, y: 1, z: 0 }, WEAPONS.spring_staff.skill.color, 12);
    }
  }

  _hostProcessHit(attackerId, victimId, damage, isHead = false, allowSelf = false, weaponId = null, weaponNameOverride = null) {
    // Gun Game vencido: nem as outras vítimas do mesmo golpe recebem dano.
    if (!this.isHost || damage <= 0 || this.objectiveRound?.winnerId || this.coup.blocksActions) return;
    if (!allowSelf && attackerId === victimId) return;
    const victim = this.players.get(victimId);
    const attacker = this.players.get(attackerId);
    const crystalHit = attackerId === null && weaponNameOverride === CRYSTAL_BOSS_NAME;
    if (!victim || (!attacker && !crystalHit) || !victim.alive) return;
    if (areAllies(attacker, victim)) return;

    // Respeita proteção temporária de respawn:
    // - Se ainda não andou (parado nos 10s iniciais), permanece invulnerável.
    // - Se já andou, 1 tiro ou dano qualquer destrói o círculo de proteção imediatamente!
    if (victim.spawnProtectionTimer > 0) {
      if (crystalHit) return;
      if (victim.hasMovedSinceSpawn) {
        victim.spawnProtectionTimer = 0;
        this.world.addImpactSparks({ x: victim.x, y: victim.y + 1.1, z: victim.z }, null, 0x38bdf8, 12);
        this.net.broadcastEvent({ type: MSG.SHIELD_BREAK, playerId: victim.id });
        if (victim.id === this.localPlayer?.id) {
          this.ui.setSpawnProtection(false);
        }
      }
      return;
    }

    if (attacker && attacker !== victim && WEAPONS[weaponId] && !WEAPONS[weaponId].melee && victim.oddStatus?.parry > this._gameTimeMs) {
      victim.oddStatus.parry = 0;
      this._emitOddWeaponEffect({ kind: 'parry', targetId: victimId, weaponId: 'cast_iron_pan' });
      return;
    }
    const debtHit = weaponNameOverride === 'Boleto de Sangue';
    if (!debtHit) damage = modifyChaosDamage(damage, this._chaosEffects, attacker, victim);
    if (attackerId !== victimId && victim.guard?.until > this._gameTimeMs) damage *= victim.guard.damageMult;
    if (weaponId !== 'mark_pistol' && victim.weaponMark?.attackerId === attackerId && victim.weaponMark.until > this._gameTimeMs) {
      damage += WEAPONS.mark_pistol.mark.bonusDamage;
      victim.weaponMark = null;
    }
    if (attackerId !== victimId && victim.guardUntil > this._gameTimeMs) damage = Math.max(1, Math.round(damage * WEAPONS.guard_blade.skill.damageMult));
    const prevHealth = victim.health;
    victim.health = Math.max(0, victim.health - damage);
    const savedBySecondChance = Boolean(this._chaosEffects.secondChance && victim.health === 0 && !victim.oddStatus.secondChanceUsed);
    if (savedBySecondChance) {
      victim.oddStatus.secondChanceUsed = true;
      victim.health = 1;
    }
    victim.healthRegenTimer = PLAYER.HEALTH_REGEN_DELAY;
    const actualDamage = Math.round(prevHealth - victim.health);
    if (attacker && attackerId !== victimId && actualDamage > 0) {
      attacker.damageDealt = (attacker.damageDealt || 0) + actualDamage;
      // Regra Modo Vampiro: roubo de vida sobre o dano causado
      if (this._chaosEffects.lifesteal > 0 && attacker.alive) {
        this._hostHeal(attacker, Math.max(1, Math.round(actualDamage * this._chaosEffects.lifesteal)));
      }
    }

    // Regra Troca-Troca: troca posição do atirador com a vítima (cooldown 2.2s)
    let swapPos = null;
    if (this._chaosEffects.swapOnHit && attackerId !== victimId && attacker?.alive && victim.alive) {
      const nowMs = performance.now();
      const lastSwap = this._swapCooldowns.get(attackerId) || 0;
      if (nowMs - lastSwap > 2200) {
        this._swapCooldowns.set(attackerId, nowMs);
        swapPos = {
          ax: victim.x, ay: victim.y + 0.1, az: victim.z,
          vx: attacker.x, vy: attacker.y + 0.1, vz: attacker.z,
        };
      }
    }

    const resolvedWeaponId = weaponId || attacker?.weaponId || '';
    const resolvedWeaponName = weaponNameOverride || WEAPONS[resolvedWeaponId]?.name || 'Arma';

    const damageEvent = {
      type: MSG.DAMAGE,
      attackerId,
      victimId,
      damage,
      health: victim.health,
      attackerDamageDealt: attacker?.damageDealt || 0,
      isHead,
      weaponId: resolvedWeaponId,
      weaponName: resolvedWeaponName,
      swapPos,
      ...(savedBySecondChance ? { savedBySecondChance } : {}),
    };
    this._applyDamageEvent(damageEvent);
    this.net.broadcastEvent(damageEvent);

    if (victim.health <= 0) {
      // Regra Presente de Despedida: derruba uma granada armada no corpo ao morrer!
      if (this._chaosEffects.deathBomb) {
        const gCfg = GRENADES.frag;
        const gId = `martyr-${victim.id}-${++this._grenadeSeq}`;
        const gOrigin = { x: victim.x, y: victim.y + 0.85, z: victim.z };
        const gVel = { x: (Math.random() - 0.5) * 1.5, y: 2.8, z: (Math.random() - 0.5) * 1.5 };
        this.world.spawnGrenade({
          id: gId,
          shooterId: victim.id,
          grenadeType: 'frag',
          origin: gOrigin,
          velocity: gVel,
          fuse: 1.25,
          color: gCfg.color,
        });
        this.net.broadcastEvent({
          type: MSG.GRENADE_THROW,
          id: gId,
          shooterId: victim.id,
          grenadeType: 'frag',
          origin: gOrigin,
          velocity: gVel,
        });
      }
      this._hostKillPlayer(victim, attacker, { isHead, weaponId: resolvedWeaponId, weaponName: resolvedWeaponName,
        cause: crystalHit ? 'crystal_boss' : undefined }, { weaponId });
    }
    if (this._chaosEffects.bloodDebt && attacker?.alive && attacker !== victim && actualDamage > 0) {
      this._hostProcessHit(attackerId, attackerId, actualDamage * 0.25, false, true, null, 'Boleto de Sangue');
    }
    return true;
  }

  _hostCheckVoidFall(player, y) {
    if (!this.isHost || !player?.alive || !Number.isFinite(y)) return;
    if (this._isTestMode && player === this.localPlayer && y <= -4) {
      const spawn = this.practiceChallenges?.retryFromCheckpoint();
      if (spawn) {
        this._applyRespawnEvent({ playerId: player.id, spawn, practiceRetry: true });
        return;
      }
    }
    if (y > PLAYER.VOID_DEATH_Y) return;
    this._hostKillPlayer(player, null, { cause: 'void' });
  }

  _hostKillPlayer(victim, attacker, details, killSource = {}) {
    if (this.coup.blocksActions) return;
    this._dropFlag(victim);
    if (attacker && attacker !== victim) {
      attacker.kills += 1;
      attacker.killStreak = (attacker.killStreak || 0) + 1;
      if (this._chaosEffects.fullHealOnKill && attacker.alive) this._hostHeal(attacker, PLAYER.MAX_HEALTH);
    }
    this._hostAmmo.delete(victim.id);
    const deathEvent = {
      type: MSG.DEATH,
      attackerId: attacker?.id ?? null,
      victimId: victim.id,
      attackerKills: attacker?.kills,
      attackerStreak: attacker?.killStreak || 0,
      victimDeaths: victim.deaths + 1,
      respawnTime: this.coup.active ? 0 : PLAYER.RESPAWN_TIME,
      ...details,
    };
    this._applyDeathEvent(deathEvent);
    this.coup.playerDied(victim);
    this.net.broadcastEvent(deathEvent);
    this.teams.recordKill(attacker, victim);
    this.objective.recordKill({ attackerId: deathEvent.attackerId, victimId: victim.id, ...killSource });
    this._hostCurseKiller(victim, attacker);
    this.party.playerDied(victim.id, attacker?.id);
  }

  _hostCurseKiller(victim, killer) {
    if (!this._chaosEffects.deadCurse || !killer?.alive || killer === victim || areAllies(killer, victim)) return;
    const kind = DEAD_CURSES[Math.floor(Math.random() * DEAD_CURSES.length)];
    this._emitOddWeaponEffect({ kind, targetId: killer.id, curseFrom: victim.id });
  }

  _showCurseNotice(deadId) {
    const text = `🪦 Praga de ${this.players.get(deadId)?.name ?? 'um defunto'}!`;
    this.ui.setNetworkStatus(text);
    this._teamNoticeUntil = this._gameTimeMs + CURSE_NOTICE_MS;
    this._curseNotice = { text, until: this._teamNoticeUntil };
  }

  _clearCurseNotice() {
    const notice = this._curseNotice;
    if (!notice || this._gameTimeMs < notice.until) return;
    this._curseNotice = null;
    // Um aviso mais novo muda o prazo ou o texto; nesse caso a linha já não é da praga.
    const shown = this.ui.el?.hudNetStatus?.textContent;
    if (this._teamNoticeUntil === notice.until && (shown === undefined || shown === notice.text)) this.ui.setNetworkStatus('');
  }

  _applyHealthUpdate({ playerId, health }) {
    const player = this.players.get(playerId);
    if (!player?.alive) return;
    player.health = health;
    if (player === this.localPlayer) this.ui.updateHealth(health, PLAYER.MAX_HEALTH);
  }

  _hostHeal(player, amount) {
    const health = Math.min(PLAYER.MAX_HEALTH, player.health + amount);
    if (health <= player.health) return;
    const event = { type: MSG.HEALTH_UPDATE, playerId: player.id, health };
    this._applyHealthUpdate(event);
    this.net.broadcastEvent(event);
  }

  _hostStepHealthRegen(player, dt) {
    if (this._chaosEffects.disableRegen || !player.alive || player.health >= PLAYER.MAX_HEALTH) return;
    player.healthRegenTimer -= dt;
    if (player.healthRegenTimer > 1e-9) return;
    player.healthRegenTimer += PLAYER.HEALTH_REGEN_INTERVAL;
    this._hostHeal(player, PLAYER.HEALTH_REGEN_AMOUNT);
  }

  _applyDamageEvent(msg) {
    const victim = this.players.get(msg.victimId);
    if (!victim) return;
    victim.health = msg.health;
    this._revealBlinking(victim);
    this.party.shoved(victim.id);
    if (msg.savedBySecondChance) {
      this.world.addWindBurst({ x: victim.x, y: victim.y + 0.9, z: victim.z }, 1.3, 0x86efac);
    }

    const attacker = this.players.get(msg.attackerId);
    if (attacker && msg.attackerDamageDealt !== undefined) {
      attacker.damageDealt = msg.attackerDamageDealt;
    }
    this._refreshScoreboard();

    if (msg.attackerId === this.localPlayer?.id && msg.victimId !== this.localPlayer?.id) {
      this.ui.showHitmarker(Boolean(msg.isHead));
      this.audio.playHitmarker(Boolean(msg.isHead));
      if (this._isTestMode) {
        this.ui.addDamageFeed(victim.name, msg.damage, victim.health, Boolean(msg.isHead));
      }
    }

    // Knockback horizontal extremo de armas como a Placa de Trânsito PARE
    const weaponKb = WEAPONS[msg.weaponId]?.horizontalKnockback || 0;
    if (weaponKb > 0 && attacker && attacker.id !== victim.id) {
      let dx = victim.x - attacker.x;
      let dz = victim.z - attacker.z;
      let len = Math.hypot(dx, dz);
      if (len < 0.05) {
        dx = -Math.sin(attacker.yaw || 0);
        dz = -Math.cos(attacker.yaw || 0);
        len = 1;
      }
      if (victim === this.localPlayer || victim.isDummy) {
        victim.vx += (dx / len) * weaponKb;
        victim.vz += (dz / len) * weaponKb;
        victim.vy = Math.max(victim.vy, WEAPONS[msg.weaponId]?.knockbackUp ?? 8.5);
        victim.grounded = false;
        if (victim === this.localPlayer) this._addScreenShake(0.38);
      }
      this.world.addWindBurst?.({ x: victim.x, y: victim.y + 1.0, z: victim.z }, 2.6, 0xf87171);
    }

    if (msg.victimId === this.localPlayer?.id) {
      this.ui.updateHealth(victim.health, PLAYER.MAX_HEALTH);
      this.ui.showDamageFlash();
      this._addScreenShake(0.05);
      // Regra Soco no Espaço: cada tiro arremessa a vítima longe!
      if (this._chaosEffects.hitKnockback > 0 && attacker && attacker.id !== victim.id) {
        const dx = victim.x - attacker.x;
        const dz = victim.z - attacker.z;
        const len = Math.hypot(dx, dz) || 1;
        const kb = this._chaosEffects.hitKnockback;
        victim.vx += (dx / len) * kb;
        victim.vz += (dz / len) * kb;
        victim.vy = Math.min(16, victim.vy + 6.5);
        victim.grounded = false;
      }
    } else {
      victim.triggerHitFlash();
      // Faíscas vermelhas visíveis no adversário para deixar claro que o hit acertou!
      this.world.addImpactSparks(
        { x: victim.x, y: victim.y + (msg.isHead ? 1.6 : 1.1), z: victim.z },
        null,
        0xff2a2a,
        msg.isHead ? 10 : 5
      );
    }

    // Regra Troca-Troca: troca as posições sincronizadas
    if (msg.swapPos && attacker && victim) {
      attacker.x = msg.swapPos.ax;
      attacker.y = msg.swapPos.ay;
      attacker.z = msg.swapPos.az;
      victim.x = msg.swapPos.vx;
      victim.y = msg.swapPos.vy;
      victim.z = msg.swapPos.vz;
      this.interpolator.clearPlayer(attacker.id);
      this.interpolator.clearPlayer(victim.id);
      this.party.teleported(attacker.id);
      this.party.teleported(victim.id);
    }
  }

  _applyDeathEvent(msg) {
    const attacker = this.players.get(msg.attackerId);
    const victim = this.players.get(msg.victimId);
    if (!victim) return;

    if (attacker && msg.attackerKills !== undefined) {
      attacker.kills = msg.attackerKills;
    }
    if (attacker && msg.attackerStreak !== undefined) {
      attacker.killStreak = msg.attackerStreak;
    }
    if (msg.victimDeaths !== undefined) {
      victim.deaths = msg.victimDeaths;
    }
    victim.killStreak = 0;

    victim.health = 0;
    victim.spawnProtectionTimer = 0;
    victim.weaponSwitchReadyAt = 0;
    victim.cloakUntil = 0;
    victim.cloakInvisible = false;
    victim.cloakReadyAt = 0;
    victim.abilityReadyAt?.clear?.();
    victim.oddSkillReady?.clear?.();
    victim.setAlive(false);
    victim.respawnTimer = msg.respawnTime ?? PLAYER.RESPAWN_TIME;
    this.party.showDeath(msg, victim);

    // Direção e força do empurrão para o ragdoll mole e zuado!
    const pushDir = attacker && attacker.id !== victim.id
      ? { x: victim.x - attacker.x, z: victim.z - attacker.z }
      : { x: Math.sin(victim.yaw), z: Math.cos(victim.yaw) };
    const wepCfg = WEAPONS[msg.weaponId];
    let ragdollPower = 1.0;
    if (msg.isHead) ragdollPower = 1.35;
    if (wepCfg?.isRocket || msg.weaponName === 'Granada' || msg.weaponName === 'Bomba de Recursão') {
      ragdollPower = 1.85;
    } else if (msg.weaponId === 'shotgun' || msg.weaponId === 'sledgehammer' || msg.weaponId === 'railgun') {
      ragdollPower = 1.5;
    }

    const fellIntoVoid = msg.cause === 'void';
    if (!fellIntoVoid) {
      const isIce = Boolean(this.mapData?.icePhysics || this._chaosEffects.ice);
      if (victim.id !== this.localPlayer?.id) {
        victim.startRagdoll(pushDir, ragdollPower, isIce);
      } else {
        this._spawnLocalDeathRagdoll(victim, pushDir, ragdollPower, isIce);
      }
    }

    if (
      attacker &&
      attacker.id === this.localPlayer?.id &&
      victim.id !== this.localPlayer?.id
    ) {
      if ((attacker.killStreak || 0) > 1) {
        this.ui.showCombo(attacker.killStreak);
      }
      // Regra Roleta de Armas: troca imediatamente para uma arma aleatória ao eliminar alguém!
      if (this._chaosEffects.randomWeaponOnKill && !this._chaosEffects.forcedWeapon && this.localPlayer?.alive) {
        const pool = WEAPON_LIST
          .map((w) => w.id)
          .filter((id) => id !== this.weapon.config.id && !this._bannedWeapons.has(id));
        if (pool.length > 0) {
          const nextId = pool[Math.floor(Math.random() * pool.length)];
          this._switchLocalWeapon(nextId);
        }
      }
    }

    const weaponName = fellIntoVoid ? '' : msg.weaponName || WEAPONS[msg.weaponId]?.name || 'Arma';
    const monsterName = msg.cause === 'hunter' ? HUNTER_NAME : msg.cause === 'crystal_boss' ? CRYSTAL_BOSS_NAME : null;
    const killerName = attacker?.name || monsterName || 'Jogador';
    this.ui.addKillFeed(killerName, victim.name, Boolean(msg.isHead), weaponName, fellIntoVoid,
      { killer: attacker?.teamId, victim: victim.teamId });
    this._refreshScoreboard();

    if (victim.id === this.localPlayer?.id) {
      this._setScoped(false);
      this.input.resetCrouch();
      this._deathCamRise = 0;
      this._pendingBurst = null;
      this._grenadeCooldowns = this._createEmptyUtilityCooldowns();
      this._lastUtilityThrowAt.clear();
      this._skillCooldowns.clear();
      this._cloakReadyAt = 0;
      this.ui.updateGrenadeCooldowns(this._grenadeCooldowns, Boolean(this._chaosEffects.infiniteAmmo), this.equippedUtilities);
      this._updateWeaponSwitchHud();
      this.ui.updateHealth(0, PLAYER.MAX_HEALTH);
      this.ui.setSpawnProtection(false);
      this.ui.setDeathState(
        true,
        monsterName || attacker?.name || '',
        victim.respawnTimer,
        weaponName,
        msg.weaponId || '',
        Boolean(msg.isHead),
        fellIntoVoid
      );
      this.ui.setRoundWait?.(this.coup.active);
      this.audio.playDeath();
    }
  }

  _applyRespawnEvent(msg) {
    const player = this.players.get(msg.playerId);
    if (!player) return;

    player.spawnAt(msg.spawn);
    if (player === this.localPlayer && this._isTestMode && !msg.practiceRetry) this.practiceChallenges?.resetCourse();
    player.practiceBot?.reset();
    player.setAlive(true);
    this.party.teleported(player.id);
    this.interpolator.clearPlayer(player.id);
    this._refreshScoreboard();

    if (player.id === this.localPlayer?.id) {
      this._clearLocalDeathRagdoll();
      this._deathCamRise = 0;
      this.weapon.reset();
      this.ui.updateHealth(player.health, PLAYER.MAX_HEALTH);
      this.ui.updateWeapon(this.weapon.hudAmmo, false, 0, this.weapon.hudReserve);
      this.ui.setSpawnProtection(true, player.spawnProtectionTimer);
      this._updateWeaponSwitchHud();
      this.ui.setDeathState(false);
      this.audio.playRespawn();
    }
    this.objective.equip(player);
  }

  // Todo quadro: os marcadores seguem os jogadores; o resto só se refaz quando o time muda.
  _syncTeamViews() {
    const teamState = this.inMatch ? this.teamState ?? null : null;
    const localTeam = this.inMatch ? this.localPlayer?.teamId ?? null : null;
    this.world?.updateTeamMarkers?.(this.players, this._isTestMode ? null : this.localPlayer, teamState);
    this._announceTeamChange(localTeam);
    if (teamState === (this._shownTeamState ?? null) && localTeam === (this._shownLocalTeam ?? null)) return;
    this._shownTeamState = teamState;
    this._shownLocalTeam = localTeam;
    this._refreshScoreboard();
    if (this.objectiveState) this.objective.updateHud();
    if (this.flagState) this._updateFlagDisplay();
  }

  // O aviso de troca de time usa o mesmo lugar: ping e nome do mapa esperam ele acabar.
  _setPassiveStatus(text) {
    if (!(this._gameTimeMs < this._teamNoticeUntil)) this.ui.setNetworkStatus(text);
  }

  _announceTeamChange(localTeam) {
    if (!this.teamState) this._announcedTeam = null;
    if (!this.teamState || localTeam === null) return;
    if ((this._announcedTeam ?? localTeam) !== localTeam) {
      this.ui.setNetworkStatus(`Você mudou para o time ${teamName(this.teamState, localTeam)}`);
      this._teamNoticeUntil = this._gameTimeMs + TEAM_NOTICE_MS;
    }
    this._announcedTeam = localTeam;
  }

  _refreshScoreboard() {
    this.ui.updateTeams?.(this.teamState, this.localPlayer?.id, Boolean(this.inMatch));
    this.ui.updateScoreboard(this.players.values(), this.localPlayer?.id, this.flagState?.scores, this.objectiveState);
  }

  // ---- Loop Principal (Render na taxa do monitor, Simulação a 60 Hz, Rede a 30 Hz) ----

  _startLoop() {
    this.running = true;
    const tick = (now) => {
      if (!this.running) return;
      requestAnimationFrame(tick);

      const frameDt = Math.min(SIMULATION.MAX_FRAME_DT, (now - this._lastTime) / 1000);
      this._lastTime = now;

      const wasVoting = this._ruleVoteOpen;
      if (this.inMatch && !this._matchEnded) this._stepRuleVote(now);
      if (this.inMatch && !this._ruleVoteOpen && !wasVoting && !this._matchEnded &&
          !(this._isTestMode && this.ui.isRulesCatalogOpen())) {
        if (!this._isTestMode && !this.coup.active && this._matchRemainingSec > 0) {
          this._matchRemainingSec = Math.max(0, this._matchRemainingSec - frameDt);
          this.ui.updateMatchTimer(this._matchRemainingSec, true);
          this.teams.stepClock();
          if (this.isHost && this._matchRemainingSec <= 0) {
            this._hostEndMatch();
          }
        }
        if (this._matchEnded) {
          this._syncTeamViews();
          this.renderer.render(this.scene, this.camera);

      // Auto-FPS (Resolução Dinâmica): reduz escala suavemente se cair abaixo de 45 FPS e restaura acima de 56 FPS
      if (this.inMatch && this.settings.autoFps !== false && this._basePixelRatio > 0.55) {
        this._autoFpsFrames = (this._autoFpsFrames || 0) + 1;
        this._autoFpsElapsed = (this._autoFpsElapsed || 0) + frameDt;
        if (this._autoFpsElapsed >= 1.2) {
          const avgFps = this._autoFpsFrames / this._autoFpsElapsed;
          const cur = this._dynamicPixelRatio || this._basePixelRatio;
          let next = cur;
          if (avgFps < 44 && cur > 0.55) {
            next = Math.max(0.55, Number((cur - 0.12).toFixed(2)));
          } else if (avgFps > 56 && cur < this._basePixelRatio) {
            next = Math.min(this._basePixelRatio, Number((cur + 0.08).toFixed(2)));
          }
          if (next !== cur) {
            this._dynamicPixelRatio = next;
            this.renderer.setPixelRatio(next);
            this.renderer.setSize(window.innerWidth, window.innerHeight);
          }
          this._autoFpsFrames = 0;
          this._autoFpsElapsed = 0;
        }
      }
          return;
        }
        this._updateLook(frameDt);

        this._accumulator += frameDt;
        let substeps = 0;
        while (this._accumulator >= SIMULATION.FIXED_DT && !this._ruleVoteOpen && substeps < MAX_PHYSICS_SUBSTEPS) {
          this._accumulator -= SIMULATION.FIXED_DT;
          this._fixedUpdate(SIMULATION.FIXED_DT);
          substeps++;
        }
        // Proteção contra espiral da morte: descarta excesso após um pico de lag
        if (substeps >= MAX_PHYSICS_SUBSTEPS && this._accumulator > SIMULATION.FIXED_DT) {
          this._accumulator = 0;
        }

        if (!this._ruleVoteOpen) {
          this._cameraKick = Math.max(0, this._cameraKick - frameDt * 0.28);
          this._screenShake = Math.max(0, this._screenShake - frameDt * 2.4);
          if (this._flashBlind > 0) {
            this._flashBlind = Math.max(0, this._flashBlind - frameDt / GRENADES.flash.blindDuration);
            this.ui.setFlashBlind(this._flashBlind);
          }
          if (this.localPlayer && !this.localPlayer.alive) {
            this._deathCamRise = Math.min(7.5, this._deathCamRise + frameDt * 2.2);
          }
          this._updateScopeFov(frameDt);
          this._syncCamera();
          this._updateRemotePlayers(now, frameDt);
          if (this.flagState) this._updateFlagDisplay();
          this.world.updateConfettiMarkers(this.players, this._gameTimeMs, this._chaosEffects.traceShooter, this.localPlayer?.id);
          this.objective.updateLeaderMarker();
          this.objective.zone.updateView();
          this.world.playerShadows.update(this.players, this.world.findGroundBelow);
          this.world.updateLanterns?.(this.camera, this.players.values());
          this.world.updateWater?.(this.camera);
          this._updateFirstPersonWeaponSprite(frameDt);
          this.world.updateEffects(frameDt, (shot, weaponId) => this._playGhostShot(shot, weaponId), this.camera.quaternion);
          this._updateCompanyBossHud();
        }
      }

      if (!this.inMatch && this._customizeOpen && this._previewRenderer && this._previewScene && this._previewCamera) {
        if (this._previewPlayer?.meshGroup && this._previewAutoSpin) {
          this._previewYaw += frameDt * 0.75;
          this._previewPlayer.meshGroup.rotation.y = this._previewYaw;
        }
        this._animatePreviewHair(frameDt);
        this._previewRenderer.render(this._previewScene, this._previewCamera);
      }

      if (!this.inMatch && this._lobbyPhase === 'voting' && this._mapVoteActive) {
        this._mapVoteTimer = Math.max(0, this._mapVoteTimer - frameDt);
        this.ui.updateMapVoteTimer(this._mapVoteTimer);
        if (this.isHost && this._mapVoteTimer <= 0) {
          this._hostFinishMapVote();
        }
      }

      if (this.mapData?.practiceCourses && this.world?.skyDome) {
        this.world.skyDome.position.copy(this.camera.position);
        this.world.skyDome.updateMatrix();
      }
      this.audio.updateHurricane(this.inMatch ? this.world.hurricane : null, this.camera.position, frameDt);
      this._syncTeamViews();
      if (this.inMatch) this.renderer.render(this.scene, this.camera);

      // Auto-FPS (Resolução Dinâmica): reduz escala suavemente se cair abaixo de 45 FPS e restaura acima de 56 FPS
      if (this.inMatch && this.settings.autoFps !== false && this._basePixelRatio > 0.55) {
        this._autoFpsFrames = (this._autoFpsFrames || 0) + 1;
        this._autoFpsElapsed = (this._autoFpsElapsed || 0) + frameDt;
        if (this._autoFpsElapsed >= 1.2) {
          const avgFps = this._autoFpsFrames / this._autoFpsElapsed;
          const cur = this._dynamicPixelRatio || this._basePixelRatio;
          let next = cur;
          if (avgFps < 44 && cur > 0.55) {
            next = Math.max(0.55, Number((cur - 0.12).toFixed(2)));
          } else if (avgFps > 56 && cur < this._basePixelRatio) {
            next = Math.min(this._basePixelRatio, Number((cur + 0.08).toFixed(2)));
          }
          if (next !== cur) {
            this._dynamicPixelRatio = next;
            this.renderer.setPixelRatio(next);
            this.renderer.setSize(window.innerWidth, window.innerHeight);
          }
          this._autoFpsFrames = 0;
          this._autoFpsElapsed = 0;
        }
      }

      // Diagnóstico F3 atualizado a cada 250ms (sem impacto no frame)
      if (this.settings.debug) {
        this._dbgFrames += 1;
        this._dbgElapsed += frameDt;
        if (this._dbgElapsed >= 0.25) {
          const fps = Math.round(this._dbgFrames / this._dbgElapsed);
          this.ui.updateDiagnostics({
            fps,
            calls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
            pingMs: this._lastPingMs,
          });
          this._dbgFrames = 0;
          this._dbgElapsed = 0;
        }
      }
    };

    requestAnimationFrame(tick);
  }

  _updateScopeFov(dt) {
    const targetFov = this._isAiming
      ? (this.weapon.config.adsFov || this.weapon.config.scopeFov || 58)
      : BASE_FOV;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 16);
      this.camera.updateProjectionMatrix();
    } else if (this.camera.fov !== targetFov) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  _updateLook(dt) {
    if (!this.localPlayer?.alive) {
      this.input.consumeLookDelta();
      return;
    }

    const { dx, dy } = this.input.consumeLookDelta();
    const adsMult = this.settings.adsSensitivity || 1;
    const aimMult = !this._isAiming ? 1 : (this.weapon.config.aimSensitivity ?? (this.weapon.config.hasScope ? 0.35 : 0.62)) * adsMult;
    const sens = PLAYER.MOUSE_SENSITIVITY * (this.settings.sensitivity || 1) * aimMult;

    if (dx !== 0 || dy !== 0) {
      this.localPlayer.yaw -= dx * sens;
      this.localPlayer.pitch -= dy * sens;
      const maxPitch = Math.PI / 2 - 0.02;
      this.localPlayer.pitch = Math.max(-maxPitch, Math.min(maxPitch, this.localPlayer.pitch));

      // Sway suave da arma 2.5D ao movimentar a câmera
      this._fpSwayX = Math.max(-4.5, Math.min(4.5, this._fpSwayX - dx * 0.04));
      this._fpSwayY = Math.max(-14, Math.min(14, this._fpSwayY - dy * 0.14));
    }

    const damp = Math.min(1, dt * 10);
    this._fpSwayX *= 1 - damp;
    this._fpSwayY *= 1 - damp;
  }

  _updateFirstPersonWeaponSprite(dt) {
    const local = this.localPlayer;
    if (!local) return;

    const horizSpeed = Math.hypot(local.vx, local.vz);
    if (local.alive && local.grounded && horizSpeed > 0.4) {
      this._fpBobPhase += dt * Math.min(13, horizSpeed * 1.45);
    }

    const bobScale = local.grounded ? Math.min(1, horizSpeed / PLAYER.MOVE_SPEED) : 0;
    const bobX = Math.cos(this._fpBobPhase) * 0.012 * bobScale;
    const bobY = Math.abs(Math.sin(this._fpBobPhase)) * 0.016 * bobScale;

    this.ui.updateWeaponSprite();
    if (this.weapon.config.hasScope) this.ui.setScoped(this._isAiming && !this.weapon.reloading);
    local.updateVisuals(dt, this.weapon.reloading, {
      reloadProgress: this.weapon.reloading ? 1 - this.weapon.reloadTimer / this.weapon.reloadDuration : 0,
      knifeThrowElapsed: local.knifeThrowStarted == null ? Infinity : (this._gameTimeMs - local.knifeThrowStarted) / 1000,
      scoped: this._isAiming && !this.weapon.reloading && Boolean(this.weapon.config.hasScope),
      transparentSight: this._isAiming && Boolean(this.weapon.config.transparentSight),
      aiming: this._isAiming && !this.weapon.reloading,
      bobX,
      bobY,
      swayX: this._fpSwayX * 0.004,
      swayY: this._fpSwayY * 0.002,
    });
  }

  _fixedUpdate(dt) {
    const local = this.localPlayer;
    if (!local || this._ruleVoteOpen) return;
    this._gameTimeMs += dt * 1000;
    this._clearCurseNotice();
    this.world.stepHurricane(dt);
    // Na luz vermelha da Batatinha o jogador precisa conseguir parar: sem gelo, vento ou puxão.
    const redLight = this.party?.state?.light?.phase === 'red';
    const lovePull = this._chaosEffects.loveMagnet && !redLight;
    const slipFriction = redLight ? 1 : 0.07;
    const surfaceOpts = {
      applyWind: this.world.hurricane && !redLight ? (body, step) => this.world.applyPlayerWind(body, step) : null,
      friction: redLight ? 1 : Math.min(this.mapData.groundFriction ?? 1, this._chaosEffects.friction ?? 1),
      arenaHalfSize: this.mapData.size / 2,
      groundHoles: this.mapData.groundHoles,
      waterZones: this.mapData.waterZones,
      // Regra de votação com atrito próprio vale também nas faixas.
      gripZones: this._chaosEffects.friction ? null : this.mapData.gripZones,
      stickyWalls: this._chaosEffects.stickyWalls,
    };

    // Decrementa cooldowns de habilidades de armas brancas e granadas
    for (const [wId, rem] of this._skillCooldowns.entries()) {
      if (rem > 0) {
        this._skillCooldowns.set(wId, Math.max(0, rem - dt));
      }
    }
    for (const key of Object.keys(this._grenadeCooldowns)) {
      if (this._grenadeCooldowns[key] > 0) {
        this._grenadeCooldowns[key] = Math.max(0, this._grenadeCooldowns[key] - dt);
      }
    }
    this.ui.updateGrenadeCooldowns(this._grenadeCooldowns, Boolean(this._chaosEffects.infiniteAmmo));

    this._updateWeaponSwitchHud();

    // Decrementa proteção de respawn para todos os jogadores
    for (const p of this.players.values()) {
      if (p.spawnProtectionTimer > 0) {
        // Detecta movimento em jogadores remotos para reduzir proteção para 2s
        if (!p.isLocal && !p.hasMovedSinceSpawn && Math.hypot(p.vx, p.vz) > 0.35) {
          p.hasMovedSinceSpawn = true;
          p.spawnProtectionTimer = Math.min(p.spawnProtectionTimer, PLAYER.RESPAWN_MOVE_PROTECTION_TIME);
        }
        p.spawnProtectionTimer = Math.max(0, p.spawnProtectionTimer - dt);
      }
    }
    this.ui.setSpawnProtection(local.alive && local.spawnProtectionTimer > 0, local.spawnProtectionTimer);
    const localGlued = local.alive && local.gluedUntil > this._gameTimeMs;
    this.ui.setGlued(localGlued);
    const overdriveMs = local.alive ? Math.max(0, (local.oddStatus.overdrive?.until ?? 0) - this._gameTimeMs) : 0;
    this.ui.setOverdrive(overdriveMs);

    if (local.alive) {
      const moveInput = this.input.getMoveInput();
      if (this.coup.blocksMovement) Object.assign(moveInput, { moveX: 0, moveZ: 0, jump: false, sprint: false });
      if (this.coup.blocksActions) moveInput.fire = false;
      moveInput.manualJump = moveInput.jump;
      if (this._chaosEffects.autoJump) moveInput.jump = true;
      if (local.oddStatus.mustard > this._gameTimeMs) moveInput.jump = moveInput.manualJump = moveInput.sprint = false;
      if (local.oddStatus.startle > this._gameTimeMs) moveInput.fire = false;
      local.foamBounce = local.oddStatus.foam > this._gameTimeMs;
      if (this._chaosEffects.invertMovement) {
        moveInput.moveX *= -1;
        moveInput.moveZ *= -1;
      }
      moveInput.speedMult = this.weapon.config.moveSpeedMult ?? 1;
      if (localGlued) moveInput.speedMult *= local.glueSpeedMult;
      if (overdriveMs > 0) moveInput.speedMult *= local.oddStatus.overdrive.speedBoost;
      moveInput.speedMult *= this.party.speedFactor(local.id);
      adjustChaosMovement(moveInput, this._chaosEffects, this._gameTimeMs);
      if (lovePull) Object.assign(moveInput, getLovePull(local, this.players.values(), this.world.getColliders()));
      this._stepGravityPull(local, dt);

      // Assim que o jogador anda pela primeira vez após nascer, a proteção cai para 2s (e quebra com 1 dano)
      if (!local.hasMovedSinceSpawn && (moveInput.moveX !== 0 || moveInput.moveZ !== 0 || moveInput.jump)) {
        local.hasMovedSinceSpawn = true;
        if (local.spawnProtectionTimer > PLAYER.RESPAWN_MOVE_PROTECTION_TIME) {
          local.spawnProtectionTimer = PLAYER.RESPAWN_MOVE_PROTECTION_TIME;
        }
      }
      local.crouching = Boolean(moveInput.crouch);
      const targetEye = local.crouching ? this._chaosPhysics.CROUCH_EYE_HEIGHT : this._chaosPhysics.EYE_HEIGHT;
      local.currentEyeHeight += (targetEye - local.currentEyeHeight) * Math.min(1, dt * 14);
      stepPlayerPhysics(
        local,
        moveInput,
        this.world.getColliders(),
        dt,
        this._chaosPhysics,
        this.world.getRamps(),
        (local.oddStatus.slip > this._gameTimeMs || local.oddStatus.float > this._gameTimeMs || local.oddStatus.levitate > this._gameTimeMs)
          ? {
            ...surfaceOpts,
            friction: local.oddStatus.slip > this._gameTimeMs ? Math.min(slipFriction, surfaceOpts.friction) : surfaceOpts.friction,
            gripZones: local.oddStatus.slip > this._gameTimeMs ? null : surfaceOpts.gripZones,
            gravityMult: local.oddStatus.float > this._gameTimeMs ? 0.18 : 1,
            levitating: local.oddStatus.levitate > this._gameTimeMs,
          }
          : surfaceOpts
      );
      if (!local.foamBounce) local.oddStatus.foam = 0;
      if (this._isTestMode && this.practiceChallenges) {
        const id = this.practiceChallenges.step(local, this.weapon.config.id);
        if (id) this.ui.showPracticeAchievement(id, this.practiceChallenges);
        this.ui.updatePracticeCourse(this.practiceChallenges.courseHint);
      }

      // Mola bouncy na câmera em 1ª pessoa (afunda e quica ao aterrissar + balanço leve ao correr/strafe)
      if (local.landImpact > 0) {
        this._camBounceVel -= local.landImpact * 2.9;
      }
      this._camBounceVel += (0 - this._camBounceY) * 115 * dt;
      this._camBounceVel *= Math.max(0, 1 - dt * 8.0);
      this._camBounceY = Math.max(-0.24, Math.min(0.16, this._camBounceY + this._camBounceVel * dt));

      const horizSpd = Math.hypot(local.vx, local.vz);
      if (local.grounded && horizSpd > 0.6) {
        this._camRunPhase += dt * Math.min(14, horizSpd * 1.45);
      } else {
        this._camRunPhase *= Math.max(0, 1 - dt * 6);
      }
      const targetRoll = -moveInput.moveX * 0.032;
      this._camStrafeRoll += (targetRoll - this._camStrafeRoll) * Math.min(1, dt * 10);

      // Passagens subterrâneas / alçapões secretos no chão
      if (this._secretPortalCooldown > 0) {
        this._secretPortalCooldown = Math.max(0, this._secretPortalCooldown - dt);
      } else if (this.mapData?.secretPortals?.length) {
        for (const sp of this.mapData.secretPortals) {
          const rad = sp.radius || 0.95;
          const dA = Math.hypot(local.x - sp.ax, local.z - sp.az);
          const dB = Math.hypot(local.x - sp.bx, local.z - sp.bz);
          if (dA <= rad && Math.abs(local.y - (sp.ay || 0)) < 1.1) {
            local.x = sp.bx;
            local.y = (sp.by || 0) + 0.15;
            local.z = sp.bz;
            local.vy = 1.5;
            this._secretPortalCooldown = 2.0;
            this.audio.playTeleport(true);
            break;
          } else if (dB <= rad && Math.abs(local.y - (sp.by || 0)) < 1.1) {
            local.x = sp.ax;
            local.y = (sp.ay || 0) + 0.15;
            local.z = sp.az;
            local.vy = 1.5;
            this._secretPortalCooldown = 2.0;
            this.audio.playTeleport(true);
            break;
          }
        }
      }

      const { reloadFinished } = this.weapon.update(dt);
      if (reloadFinished) {
        this.audio.playReload();
      }

      const fireResult = this.weapon.tryFire(moveInput.fire);
      if (fireResult.fired) {
        if (this.weapon.config.isThrowingKnife) {
          local.knifeThrowStarted = this._gameTimeMs;
          local.knifeThrowRelease = this._gameTimeMs + 140;
        } else {
          this._performLocalShot();
          if (this.weapon.config.burstCount > 1) {
            const delay = this.weapon.config.burstDelay || 0.065;
            this._pendingBurst = {
              remaining: this.weapon.config.burstCount - 1,
              timer: delay,
              delay,
              weaponId: this.weapon.config.id,
            };
          }
        }
        if (fireResult.autoReload) {
          this.audio.playReload();
        }
      } else if (fireResult.empty && (fireResult.startedReload || this.weapon.remainingAmmo === 0)) {
        this.audio.playEmptyClick();
      }
      if (this._pendingBurst) {
        if (this.weapon.config.id !== this._pendingBurst.weaponId || this.weapon.reloading || local.oddStatus.startle > this._gameTimeMs) {
          this._pendingBurst = null;
        } else {
          this._pendingBurst.timer -= dt;
          if (this._pendingBurst.timer <= 0) {
            if (this.weapon.hasInfiniteAmmo || this.weapon.ammo > 0) {
              if (!this.weapon.hasInfiniteAmmo) {
                this.weapon.ammo -= 1;
                this.weapon.ammoByWeapon.set(this.weapon.config.id, this.weapon.ammo);
              }
              this._performLocalShot();
              this._pendingBurst.remaining -= 1;
              if (this.weapon.ammo === 0 && !this.weapon.hasInfiniteAmmo) {
                this._pendingBurst = null;
                if (this.weapon.startReload()) this.audio.playReload();
              } else if (this._pendingBurst.remaining <= 0) {
                this._pendingBurst = null;
              } else {
                this._pendingBurst.timer = this._pendingBurst.delay;
              }
            } else {
              this._pendingBurst = null;
            }
          }
        }
      }
      if (local.knifeThrowRelease != null && this._gameTimeMs >= local.knifeThrowRelease) {
        local.knifeThrowRelease = null;
        if (this.weapon.config.isThrowingKnife && !(local.oddStatus.startle > this._gameTimeMs)) this._performLocalShot();
      }

      if (this.weapon.config.isCloak) {
        const invisRem = Math.max(0, ((local.cloakUntil || 0) - this._gameTimeMs) / 1000);
        const cdRem = Math.max(0, (this._cloakReadyAt - this._gameTimeMs) / 1000);
        const label = invisRem > 0.05 ? `INVIS ${Math.ceil(invisRem)}s` : cdRem > 0.05 ? `${Math.ceil(cdRem)}s` : 'PRONTO';
        const sub = invisRem > 0.05 ? 'INVISÍVEL' : cdRem > 0.05 ? 'COOLDOWN' : '10s';
        this.ui.updateWeapon(label, false, 0, sub);
      } else if (this.weapon.config.melee) {
        const sk = this.weapon.config.skill;
        const rem = this._skillCooldowns.get(this.weapon.config.id) || 0;
        const battery = this.weapon.config.usesBattery ? {
          ammo: this.weapon.ammo,
          magSize: this.weapon.config.magSize,
          reloading: this.weapon.reloading,
          reloadProgress: this.weapon.reloading ? 1 - this.weapon.reloadTimer / this.weapon.reloadDuration : 0,
          infinite: this.weapon.hasInfiniteAmmo,
        } : null;
        this.ui.updateMeleeHud(rem, sk?.cooldown || 1, battery);
      } else {
        const reloadProgress = this.weapon.reloading
          ? 1 - this.weapon.reloadTimer / this.weapon.reloadDuration
          : 0;
        this.ui.updateWeapon(this.weapon.hudAmmo, this.weapon.reloading, reloadProgress, this.weapon.hudReserve);
      }
    } else if (!this.isHost && local.respawnTimer > 0) {
      local.respawnTimer = Math.max(0, local.respawnTimer - dt);
      this.ui.updateRespawnCountdown(local.respawnTimer);
    }

    if (this._mapVoteActive) {
      this._mapVoteTimer = Math.max(0, this._mapVoteTimer - dt);
      this.ui.updateMapVoteTimer(this._mapVoteTimer);
      if (this.isHost && this._mapVoteTimer <= 0) {
        this._hostFinishMapVote();
        if (this._ruleVoteOpen) return;
      }
    }

    if (this.isHost) {
      for (const player of this.players.values()) {
        if (player.isDummy && player.alive) {
          this._stepGravityPull(player, dt);
          const levitating = player.oddStatus.levitate > this._gameTimeMs;
          if (player.practiceBot || this.world.hurricane || !player.grounded || levitating || Math.hypot(player.vx, player.vz) > 0.01) {
            const slip = player.oddStatus.slip > this._gameTimeMs;
            const floating = player.oddStatus.float > this._gameTimeMs;
            const opts = slip || floating || levitating ? {
              ...surfaceOpts,
              friction: slip ? Math.min(slipFriction, surfaceOpts.friction) : surfaceOpts.friction,
              gripZones: slip ? null : surfaceOpts.gripZones,
              gravityMult: floating ? 0.18 : 1,
              levitating,
            } : surfaceOpts;
            const input = player.practiceBot?.step(player, dt, {
              autoJump: this._chaosEffects.autoJump,
              noJump: player.oddStatus.mustard > this._gameTimeMs,
              speedMult: (player.gluedUntil > this._gameTimeMs ? player.glueSpeedMult : 1) *
                (player.oddStatus.overdrive?.until > this._gameTimeMs ? player.oddStatus.overdrive.speedBoost : 1) *
                this.party.speedFactor(player.id),
            }) ?? { moveX: 0, moveZ: 0 };
            if (lovePull && player.practiceBot) {
              Object.assign(input, getLovePull(player, this.players.values(), this.world.getColliders()));
            }
            stepPlayerPhysics(player, input, this.world.getColliders(), dt, this._chaosPhysics, this.world.getRamps(), opts);
          }
        }
        if (player.alive) {
          const cut = player.oddStatus.slice;
          if (cut && cut.next <= this._gameTimeMs) {
            cut.next += 450;
            if (--cut.remaining === 0) delete player.oddStatus.slice;
            this._hostProcessHit(cut.source, player.id, WEAPONS.pizza_cutter.skill.bleedDamage, false, false, 'pizza_cutter');
            if (!player.alive) continue;
          }
          if (player === local || player.isDummy) this._hostCheckVoidFall(player, player.y);
          this._hostStepHealthRegen(player, dt);
          // Regra O Chão é Lava: ficar no piso térreo (y < 0.22) queima a vida!
          if (this._chaosEffects.floorIsLava && player.y < 0.22 && player.spawnProtectionTimer <= 0) {
            player._lavaTimer = (player._lavaTimer || 0) + dt;
            if (player._lavaTimer >= 0.5) {
              player._lavaTimer -= 0.5;
              this.world.addFirePuff(
                { x: player.x, y: 0.2, z: player.z },
                { color: 0xf97316, startScale: 0.45, endScale: 1.1, duration: 0.35, vy: 1.2 }
              );
              this._hostProcessHit(player.id, player.id, 7, false, true, null, 'Chão de Lava');
            }
          } else {
            player._lavaTimer = 0;
          }
          continue;
        }
        if (player.respawnTimer > 0) {
          player.respawnTimer -= dt;
          if (player.id === local.id) {
            this.ui.updateRespawnCountdown(player.respawnTimer);
          }
          if (player.respawnTimer <= 0) {
            this.teams.balance(player.id);
            const spawn = player.isDummy
              ? player.dummySpawn
              : this.world.getRandomSpawnPoint(this.players.values(), player.id);
            const respawnEvent = {
              type: MSG.RESPAWN,
              playerId: player.id,
              spawn,
            };
            this._applyRespawnEvent(respawnEvent);
            if (player.isDummy) {
              player.spawnProtectionTimer = 0;
            }
            this.net.broadcastEvent(respawnEvent);
          }
        }
      }
    }

    if (this.isHost && this.flagRound?.step(this.players, this._gameTimeMs, (p) => this.world.getGroundBelow(p))) {
      this._publishFlag();
    }
    if (this.isHost) this.objective.zone.step();
    if (this.isHost && this.world.hunter) {
      const victim = this.world.hunter.step(dt, this.players, this.mapData.size / 2 - 0.6, this.world.getColliders(), this.world.getRamps(), this.mapData);
      if (victim) this._hostKillPlayer(victim, null, { cause: 'hunter', weaponName: 'Toque do Caçador' });
    }
    if (this.isHost && this.world.company) {
      this.world.company.step(dt, this.world, this.players, (victim, damage) =>
        this._hostProcessHit(null, victim.id, damage, false, false, null, CRYSTAL_BOSS_NAME));
    }
    this.party.step();
    this.coup.step();

    // Atualiza mísseis/RPGs voando no ar (com fumaça na cauda e detecção de impacto)
    this.world.stepRockets(dt, this.players, (rocket, point, directHitPlayerId) => {
      if (this.isHost) {
        this._hostDetonateRocket(rocket, point, directHitPlayerId);
      } else {
        // Cliente remove visualmente ao colidir; confirmação de dano vem do host
        this.world.removeRocket(rocket.id);
        const wCfg = WEAPONS[rocket.weaponId] || WEAPONS.bazooka;
        if (!wCfg.isThrowingKnife && !wCfg.windImpulse && !wCfg.utilityImpact) {
          this.world.addExplosion(point, rocket.splashRadius, wCfg.tracerColor);
          this.audio.playExplosion(true, point);
        }
      }
    });

    // Atualiza invisibilidade da Camuflagem Óptica (expira em 10s ou imediatamente ao trocar de arma)
    for (const p of this.players.values()) {
      const stillCloaked = p.alive && p.weaponId === 'cloak_device' && (p.cloakUntil || 0) > this._gameTimeMs;
      if (!stillCloaked && p.cloakUntil) p.cloakUntil = 0;
      p.cloakInvisible = stillCloaked;
    }

    this._stepFirePatches(dt);
    this._stepSmokeClouds(dt);
    // Atualiza granadas, flash e bombas de recursão em voo (com dano de impacto direto para lançadores!)
    this.world.stepGrenades(
      dt,
      (pos) => this.audio.playBounce(pos),
      (grenade, point) => {
        if (this.isHost) {
          this._hostDetonateGrenade(grenade, point);
        } else {
          this.world.removeGrenade(grenade.id);
        }
      },
      this.players,
      (grenade, victim) => {
        this.world.addImpactSparks({ x: grenade.x, y: grenade.y, z: grenade.z }, null, 0xf97316, 8);
        if (this.isHost && grenade.directImpactDamage > 0) {
          this._hostProcessHit(grenade.shooterId, victim.id, grenade.directImpactDamage, false, false, grenade.weaponId);
        }
      }
    );

    // Processa camadas agendadas da Bomba de Recursão (Grande -> Média -> Pequena)
    if (this.isHost && this._pendingExplosions.length > 0) {
      for (let i = this._pendingExplosions.length - 1; i >= 0; i--) {
        const exp = this._pendingExplosions[i];
        exp.delay -= dt;
        if (exp.delay <= 0) {
          this._pendingExplosions.splice(i, 1);
          this._hostTriggerRecursionStage(exp);
        }
      }
    }

    if (this.syncScheduler.shouldSend(dt) && this.net.hasConnectedPeers()) {
      const stateMsg = createStateMessage(local.id, local.getStateSnapshot());
      stateMsg.ruleVoteId = this._ruleVoteState?.id;
      stateMsg.warpId = local.warpId;
      if (this.isHost && this.world.hurricane) stateMsg.hurricaneTime = this.world.hurricane.travelTime;
      if (this.isHost && this.world.hunter) stateMsg.hunterPose = this.world.hunter.snapshot();
      if (this.isHost && this.world.company) stateMsg.companyPose = this.world.company.snapshot();
      this.net.broadcastState(stateMsg);
    }

    this._pingTimer += dt;
    if (this._pingTimer >= 2) {
      this._pingTimer = 0;
      if (this.net.hasConnectedPeers()) {
        this.net.broadcastEvent({ type: MSG.PING, t: performance.now() });
      }
    }
  }

  // ---- Granada (G), Flashbang (F), Bomba de Recursão (Q) e Molotov (C) ----

  _throwGrenade(grenadeId) {
    if (this._chaosEffects.forcedWeapon || this.objective.limitsWeapons || this.coup.blocksActions) return;
    const cfg = GRENADES[grenadeId];
    const local = this.localPlayer;
    if (!cfg || !local?.alive) return;

    const infinite = this._chaosEffects.infiniteAmmo;
    const elapsed = this._gameTimeMs - (this._lastUtilityThrowAt.get(grenadeId) ?? -Infinity);
    if (infinite ? elapsed < INFINITE_THROW_INTERVAL * 1000 : (this._grenadeCooldowns[grenadeId] || 0) > 0) {
      this.audio.playEmptyClick();
      return;
    }

    this.coup.playerFired(local.id);
    this._lastUtilityThrowAt.set(grenadeId, this._gameTimeMs);
    if (!infinite) this._grenadeCooldowns[grenadeId] = cfg.cooldown;
    this.ui.updateGrenadeCooldowns(this._grenadeCooldowns, Boolean(infinite));
    local.spawnProtectionTimer = 0;
    this._markChaosShooter(local);

    this._syncCamera(true);
    this.camera.updateMatrixWorld();
    const eye = local.getEyePosition();
    _shotDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    const origin = {
      x: eye.x + _shotDir.x * 0.5,
      y: eye.y + _shotDir.y * 0.5 - 0.1,
      z: eye.z + _shotDir.z * 0.5,
    };
    const velocity = {
      x: _shotDir.x * cfg.throwSpeed + local.vx * 0.35,
      y: _shotDir.y * cfg.throwSpeed + 4.2,
      z: _shotDir.z * cfg.throwSpeed + local.vz * 0.35,
    };
    const id = `gr-${local.id}-${++this._grenadeSeq}`;

    this.audio.playThrow();
    this.world.spawnGrenade({
      id,
      shooterId: local.id,
      grenadeType: cfg.id,
      origin,
      velocity,
      fuse: cfg.fuse,
      color: cfg.color,
    });

    this.net.broadcastEvent({
      type: MSG.GRENADE_THROW,
      id,
      shooterId: local.id,
      grenadeType: cfg.id,
      origin,
      velocity,
    });
  }

  _handleIncomingGrenadeThrow(peerId, msg) {
    if (this._chaosEffects.forcedWeapon) return;
    const shooterId = this.isHost ? peerId : msg.shooterId;
    const cfg = GRENADES[msg.grenadeType];
    if (!cfg) return;
    if (this.isHost && !this.players.get(shooterId)?.alive) return;
    if (this.isHost && this.objective.limitsWeapons && cfg.id !== 'mgl') return;
    if (cfg.id === 'mgl' && (!this._allowsChaosWeapon('grenade_launcher', shooterId) ||
      (this.isHost && this.players.get(shooterId)?.weaponId !== 'grenade_launcher'))) return;
    if (cfg.id !== 'mgl') {
      const shooter = this.players.get(shooterId);
      if (!shooter?.alive) return;
      if (this.isHost) {
        const now = this._gameTimeMs;
        if (this._chaosEffects.infiniteAmmo) {
          const last = shooter.lastUtilityThrowAt.get(cfg.id) ?? -Infinity;
          if (now - last < INFINITE_THROW_INTERVAL * 900) return;
          shooter.lastUtilityThrowAt.set(cfg.id, now);
        } else if (cfg.id === 'molotov') {
          if (now < (shooter.nextMolotovAt ?? 0)) return;
          shooter.nextMolotovAt = now + cfg.cooldown * 1000;
        }
      }
      shooter.spawnProtectionTimer = 0;
    }

    if (this.isHost) this.coup.playerFired(shooterId);
    this._markChaosShooter(this.players.get(shooterId));
    this.audio.playThrow(msg.origin);
    const launcherWeapon = msg.weaponId && WEAPONS[msg.weaponId]?.isGrenadeLauncher ? WEAPONS[msg.weaponId] : null;
    this.world.spawnGrenade({
      id: msg.id,
      shooterId,
      grenadeType: cfg.id,
      origin: msg.origin,
      velocity: msg.velocity,
      fuse: cfg.fuse,
      color: cfg.color,
      directImpactDamage: launcherWeapon?.directImpactDamage || 0,
      weaponId: launcherWeapon?.id || null,
    });

    if (this.isHost) {
      this.net.broadcastEvent({ ...msg, shooterId }, peerId);
    }
  }

  _hostDetonateGrenade(grenade, point) {
    const cfg = GRENADES[grenade.grenadeType];
    if (!cfg) return;
    this.world.removeGrenade(grenade.id);

    if (cfg.id === 'flash') {
      const ev = {
        type: MSG.GRENADE_EXPLODE,
        id: grenade.id,
        grenadeType: 'flash',
        point,
        radius: cfg.radius,
        color: cfg.explosionColor,
      };
      this._applyGrenadeExplode(ev);
      this.net.broadcastEvent(ev);
      return;
    }

    if (cfg.id === 'recursion') {
      // Agenda as 3 camadas: Grande (0s) -> Média (+0.42s) -> Pequena (+0.84s)
      for (const stage of cfg.stages) {
        if (stage.delay === 0) {
          this._hostTriggerRecursionStage({
            id: grenade.id,
            shooterId: grenade.shooterId,
            center: point,
            stage,
          });
        } else {
          this._pendingExplosions.push({
            delay: stage.delay,
            id: grenade.id,
            shooterId: grenade.shooterId,
            center: point,
            stage,
          });
        }
      }
      return;
    }

    // A Molotov espalha fogo no chão abaixo do impacto.
    if (cfg.id === 'molotov') {
      const ev = {
        type: MSG.GRENADE_EXPLODE,
        id: grenade.id,
        grenadeType: cfg.id,
        shooterId: grenade.shooterId,
        point: this.world.getGroundBelow(point),
        duration: grenade.extinguished ? 0 : cfg.duration,
      };
      this._applyGrenadeExplode(ev);
      this.net.broadcastEvent(ev);
      return;
    }

    // Granada de Fumaça: nuvem densa que bloqueia visão por 7s
    if (cfg.id === 'smoke') {
      const ev = {
        type: MSG.GRENADE_EXPLODE,
        id: grenade.id,
        grenadeType: 'smoke',
        point: this.world.getGroundBelow(point),
        radius: cfg.radius,
        duration: cfg.duration,
        color: cfg.explosionColor,
      };
      this._applyGrenadeExplode(ev);
      this.net.broadcastEvent(ev);
      return;
    }

    // Granada de Impulso: arremessa jogadores para longe/cima sem dar dano
    if (cfg.id === 'impulse') {
      const impulses = [];
      for (const player of this.players.values()) {
        if (!player.alive) continue;
        const dx = player.x - point.x;
        const dy = player.y + 0.9 - point.y;
        const dz = player.z - point.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > cfg.radius) continue;
        const factor = Math.max(0.45, 1 - dist / cfg.radius);
        const hLen = Math.hypot(dx, dz) || 1;
        const strength = cfg.impulseStrength * factor;
        impulses.push({
          playerId: player.id,
          x: (dx / hLen) * strength * 0.92,
          y: Math.max(8.5, strength * 0.72),
          z: (dz / hLen) * strength * 0.92,
        });
      }
      const ev = {
        type: MSG.GRENADE_EXPLODE,
        id: grenade.id,
        grenadeType: 'impulse',
        point,
        radius: cfg.radius,
        color: cfg.explosionColor,
        impulses,
        grenadeImpulses: this._grenadeBlastImpulses(point, cfg.radius),
      };
      this._applyGrenadeExplode(ev);
      this.net.broadcastEvent(ev);
      return;
    }

    // Granada de Cura: recupera +45 HP para todos no raio (incluindo o atirador)
    if (cfg.id === 'heal') {
      for (const player of this.players.values()) {
        if (!player.alive) continue;
        const dist = Math.hypot(player.x - point.x, player.y + 0.9 - point.y, player.z - point.z);
        if (dist <= cfg.radius) {
          this._hostHeal(player, cfg.healAmount);
        }
      }
      const ev = {
        type: MSG.GRENADE_EXPLODE,
        id: grenade.id,
        grenadeType: 'heal',
        point,
        radius: cfg.radius,
        color: cfg.explosionColor,
      };
      this._applyGrenadeExplode(ev);
      this.net.broadcastEvent(ev);
      return;
    }

    // Granada Gravitacional: puxa jogadores no raio para o centro e aplica pequeno dano
    if (cfg.id === 'vortex') {
      const impulses = [];
      for (const player of this.players.values()) {
        if (!player.alive) continue;
        const dx = point.x - player.x;
        const dy = point.y + 0.5 - (player.y + 0.9);
        const dz = point.z - player.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > cfg.radius) continue;
        const factor = Math.max(0.4, 1 - dist / cfg.radius);
        const len = Math.max(0.5, dist);
        const strength = cfg.pullStrength * factor;
        impulses.push({
          playerId: player.id,
          x: (dx / len) * strength,
          y: Math.max(2.6, (dy / len) * strength + 3.2),
          z: (dz / len) * strength,
        });
        if (player.id !== grenade.shooterId && cfg.damage > 0) {
          this._hostProcessHit(grenade.shooterId, player.id, cfg.damage, false, true, null, cfg.name);
        }
      }
      const ev = {
        type: MSG.GRENADE_EXPLODE,
        id: grenade.id,
        grenadeType: 'vortex',
        point,
        radius: cfg.radius,
        color: cfg.explosionColor,
        impulses,
      };
      this._applyGrenadeExplode(ev);
      this.net.broadcastEvent(ev);
      return;
    }

    // Granada Frag padrão ou Lança-Granadas MGL
    const isMgl = cfg.id === 'mgl';
    const ev = {
      type: MSG.GRENADE_EXPLODE,
      id: grenade.id,
      grenadeType: cfg.id,
      point,
      radius: cfg.radius,
      color: cfg.explosionColor,
      grenadeImpulses: this._grenadeBlastImpulses(point, cfg.radius),
    };
    this._applyGrenadeExplode(ev);
    this.net.broadcastEvent(ev);

    for (const victim of this.players.values()) {
      if (!victim.alive) continue;
      const dist = Math.hypot(victim.x - point.x, victim.y + 0.9 - point.y, victim.z - point.z);
      if (dist <= cfg.radius) {
        const selfFactor = victim.id === grenade.shooterId ? 0.55 : 1;
        let dmg = 0;
        if (isMgl) {
          // MGL: só mata hitkill (100 HP) se a explosão pegar 100% no epicentro!
          if (dist <= cfg.directRadius) {
            dmg = Math.round(cfg.damage * selfFactor);
          } else {
            const t = (dist - cfg.directRadius) / Math.max(0.1, cfg.radius - cfg.directRadius);
            const splash = Math.max(18, cfg.maxSplashDamage * (1 - t * 0.78));
            dmg = Math.round(splash * selfFactor);
          }
        } else {
          const falloff = Math.max(0.2, 1 - (dist / cfg.radius) * 0.8);
          dmg = Math.round(cfg.damage * falloff * selfFactor);
        }
        if (dmg > 0) {
          this._hostProcessHit(
            grenade.shooterId,
            victim.id,
            dmg,
            false,
            true,
            isMgl ? 'grenade_launcher' : null,
            isMgl ? 'Lança-Granadas MGL' : 'Granada'
          );
        }
      }
    }
  }

  _grenadeBlastImpulses(point, radius) {
    const impulses = [];
    const colliders = this.world.getColliders();
    for (const grenade of this.world.grenades.values()) {
      const dx = grenade.x - point.x;
      const dy = grenade.y - point.y;
      const dz = grenade.z - point.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance >= radius || !hasLineOfSight(point.x, point.y, point.z, grenade.x, grenade.y, grenade.z, colliders)) continue;
      const strength = 14 * (1 - distance / radius);
      const scale = distance > 0.001 ? 1 / distance : 0;
      impulses.push({ id: grenade.id, x: grenade.x, y: grenade.y, z: grenade.z,
        vx: grenade.vx + dx * scale * strength, vy: grenade.vy + Math.max(0.35, dy * scale) * strength,
        vz: grenade.vz + dz * scale * strength });
    }
    return impulses;
  }

  _hostTriggerRecursionStage({ id, shooterId, center, stage }) {
    const cfg = GRENADES.recursion;
    const maxBound = this.mapData.size / 2 - 1;

    for (let i = 0; i < stage.count; i++) {
      const ang = (i / stage.count) * Math.PI * 2 + (stage.name === 'small' ? 0.5 : 0);
      const pt = {
        x: Math.max(-maxBound, Math.min(maxBound, center.x + Math.cos(ang) * stage.spread)),
        y: Math.max(0.25, center.y),
        z: Math.max(-maxBound, Math.min(maxBound, center.z + Math.sin(ang) * stage.spread)),
      };

      const ev = {
        type: MSG.GRENADE_EXPLODE,
        id: `${id}-${stage.name}-${i}`,
        grenadeType: 'recursion',
        stage: stage.name,
        point: pt,
        radius: stage.radius,
        color: stage.color,
        grenadeImpulses: this._grenadeBlastImpulses(pt, stage.radius),
      };
      this._applyGrenadeExplode(ev);
      this.net.broadcastEvent(ev);

      for (const victim of this.players.values()) {
        if (!victim.alive) continue;
        const dist = Math.hypot(victim.x - pt.x, victim.y + 0.9 - pt.y, victim.z - pt.z);
        if (dist > stage.radius) continue;

        let dmg;
        // Só mata em 100 HP se pegar exatamente no alvo (centro da bomba)
        if (stage.name === 'large' && dist <= cfg.directRadius) {
          dmg = cfg.directDamage;
        } else {
          const falloff = Math.max(0.25, 1 - (dist / stage.radius) * 0.75);
          dmg = Math.round(stage.splashDamage * falloff);
        }
        const selfFactor = victim.id === shooterId ? 0.5 : 1;
        const finalDmg = Math.round(dmg * selfFactor);
        if (finalDmg > 0) {
          this._hostProcessHit(shooterId, victim.id, finalDmg, stage.name === 'large' && dist <= cfg.directRadius, true, null, 'Bomba de Recursão');
        }
      }
    }
  }

  _addFirePatch({ id, point, duration, shooterId }) {
    if (this._chaosEffects.hurricane || duration <= 0 || this._firePatches.has(id)) return;
    const { radius } = GRENADES.molotov;
    const flames = [point];
    const colliders = this.world.getColliders();
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const r = radius * (i % 2 === 0 ? 0.73 : 0.5);
      const floor = this.world.getGroundBelow({
        x: point.x + Math.cos(angle) * r,
        y: point.y + 0.6,
        z: point.z + Math.sin(angle) * r,
      });
      if (Math.abs(floor.y - point.y) > 0.8) continue;
      if (hasLineOfSight(point.x, point.y + 0.3, point.z, floor.x, floor.y + 0.3, floor.z, colliders)) flames.push(floor);
    }
    this._firePatches.set(id, { point, remaining: duration, shooterId, flames, nextFlame: 0, nextDamage: 0.25 });
  }

  _stepFirePatches(dt) {
    const cfg = GRENADES.molotov;
    for (const [id, patch] of this._firePatches) {
      patch.remaining -= dt;
      if (patch.remaining <= 0) {
        this._firePatches.delete(id);
        continue;
      }
      patch.nextFlame -= dt;
      if (patch.nextFlame <= 0) {
        patch.nextFlame += 0.25;
        for (const [i, p] of patch.flames.entries()) {
          this.world.addFirePuff({ x: p.x, y: p.y + 0.6, z: p.z }, {
            color: i % 2 === 0 ? 0xff7a18 : 0xffb735,
            startScale: 1.45,
            endScale: 2.5 + Math.random() * 0.9,
            duration: Math.min(0.42, patch.remaining),
            vy: 2.4,
            molotov: true,
          });
        }
      }
      if (!this.isHost) continue;
      patch.nextDamage -= dt;
      if (patch.nextDamage > 0) continue;
      patch.nextDamage += cfg.damageInterval;
      const { point, shooterId } = patch;
      const colliders = this.world.getColliders();
      for (const player of this.players.values()) {
        if (!player.alive || player.y < point.y - 0.8 || player.y > point.y + 1.7) continue;
        if (Math.hypot(player.x - point.x, player.z - point.z) > cfg.radius) continue;
        if (!hasLineOfSight(point.x, point.y + 0.35, point.z, player.x, player.y + 0.6, player.z, colliders)) continue;
        this._hostProcessHit(shooterId, player.id, cfg.damage, false, true, cfg.id, cfg.name);
      }
    }
  }

  _addSmokeCloud({ id, point, duration = 7, radius = 6.2 }) {
    if (!this._smokeClouds) this._smokeClouds = new Map();
    if (this._chaosEffects?.hurricane || duration <= 0 || this._smokeClouds.has(id)) return;
    this._smokeClouds.set(id, { point, remaining: duration, radius, nextPuff: 0 });
  }

  _stepSmokeClouds(dt) {
    if (!this._smokeClouds || this._smokeClouds.size === 0) return;
    for (const [id, cloud] of this._smokeClouds) {
      cloud.remaining -= dt;
      if (cloud.remaining <= 0) {
        this._smokeClouds.delete(id);
        continue;
      }
      cloud.nextPuff -= dt;
      if (cloud.nextPuff <= 0) {
        cloud.nextPuff += 0.28;
        const count = 7;
        for (let i = 0; i < count; i++) {
          const isCore = i === 0;
          const ang = (i / Math.max(1, count - 1)) * Math.PI * 2 + Math.random() * 0.6;
          const r = isCore ? Math.random() * 0.8 : (0.28 + Math.random() * 0.44) * cloud.radius;
          this.world.addSmokePuff({
            x: cloud.point.x + Math.cos(ang) * r,
            y: cloud.point.y + (isCore ? 1.6 : 0.9 + Math.random() * 2.1),
            z: cloud.point.z + Math.sin(ang) * r,
          }, {
            color: i % 3 === 0 ? 0xdbe3ec : i % 3 === 1 ? 0xb6c2cf : 0x94a3b8,
            startScale: isCore ? 4.4 : 3.2,
            endScale: isCore ? 6.2 : 5.4,
            duration: Math.min(2.4, cloud.remaining + 0.35),
            maxOpacity: 1.0,
            vy: 0.14,
          });
        }
      }
    }
  }

  _applyGrenadeExplode(msg) {
    this.world.removeGrenade(msg.id);
    for (const impulse of msg.grenadeImpulses || []) {
      const grenade = this.world.grenades.get(impulse.id);
      if (!grenade) continue;
      grenade.x = impulse.x;
      grenade.y = impulse.y;
      grenade.z = impulse.z;
      grenade.vx = impulse.vx;
      grenade.vy = impulse.vy;
      grenade.vz = impulse.vz;
      grenade.group.position.set(impulse.x, impulse.y, impulse.z);
    }
    const local = this.localPlayer;
    const dist = local
      ? Math.hypot(local.x - msg.point.x, local.y + 1.2 - msg.point.y, local.z - msg.point.z)
      : 99;

    if (msg.grenadeType === 'molotov') {
      if (this._chaosEffects.hurricane || msg.duration <= 0) {
        this.world.addSmokePuff(msg.point, { color: 0xa1a1aa, startScale: 0.45, endScale: 1.2, duration: 0.45 });
      } else {
        this._addFirePatch(msg);
      }
      this.audio.playWindBurst(dist < 22, true, msg.point);
      if (dist < 14) this._addScreenShake((1 - dist / 14) * 0.65);
      return;
    }

    if (msg.grenadeType === 'smoke') {
      this._addSmokeCloud(msg);
      const rad = msg.radius || 6.2;
      for (let i = 0; i < 16; i++) {
        const isCore = i < 4;
        const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
        const r = isCore ? Math.random() * 1.1 : (0.35 + Math.random() * 0.38) * rad;
        this.world.addSmokePuff({
          x: msg.point.x + Math.cos(ang) * r,
          y: msg.point.y + (isCore ? 1.4 + Math.random() * 1.3 : 0.8 + Math.random() * 2.2),
          z: msg.point.z + Math.sin(ang) * r,
        }, {
          color: i % 3 === 0 ? 0xdbe3ec : i % 3 === 1 ? 0xb6c2cf : 0x94a3b8,
          startScale: isCore ? 4.2 : 3.2,
          endScale: isCore ? 6.4 : 5.5,
          duration: 2.5,
          maxOpacity: 1.0,
          vy: 0.14,
        });
      }
      this.audio.playWindBurst(dist < 22, false, msg.point);
      return;
    }

    if (msg.grenadeType === 'impulse' || msg.grenadeType === 'vortex') {
      this.world.addWindBurst?.(msg.point, msg.radius || 6.5, msg.color || 0x38bdf8);
      this.world.addSmokePuff(msg.point, { color: msg.color || 0x38bdf8, startScale: 1.2, endScale: 4.2, duration: 0.45, maxOpacity: 0.8, vy: 0.5 });
      this.audio.playWindBurst(dist < 22, true, msg.point);
      for (const impulse of msg.impulses || []) {
        this.party.shoved(impulse.playerId);
        const target = this.players.get(impulse.playerId);
        if (!target?.alive || (target !== local && !target.isDummy)) continue;
        target.vx += impulse.x;
        target.vy += impulse.y;
        target.vz += impulse.z;
        if (target.vy > 0) target.grounded = false;
      }
      if (dist < 16) this._addScreenShake((1 - dist / 16) * 0.6);
      return;
    }

    if (msg.grenadeType === 'heal') {
      this.world.addSmokePuff(msg.point, { color: 0x4ade80, startScale: 1.4, endScale: 4.6, duration: 0.9, maxOpacity: 0.78, vy: 1.1 });
      this.audio.playWindBurst(dist < 22, false, msg.point);
      return;
    }

    if (msg.grenadeType === 'flash') {
      // Clarão brilhante no ponto da flash
      this.world.addFirePuff(msg.point, {
        color: 0xffffff,
        startScale: 1.5,
        endScale: 5.5,
        duration: 0.25,
        vy: 0,
      });

      if (local?.alive && dist <= msg.radius) {
        // Verifica se o jogador está olhando na direção da flash
        const toFlashX = msg.point.x - local.x;
        const toFlashZ = msg.point.z - local.z;
        const len = Math.hypot(toFlashX, toFlashZ) || 1;
        const fwdX = -Math.sin(local.yaw);
        const fwdZ = -Math.cos(local.yaw);
        const lookDot = (toFlashX / len) * fwdX + (toFlashZ / len) * fwdZ;

        const distFactor = 1 - dist / msg.radius;
        // > 1.0 mantém a tela 100% branca por ~1.5s antes de começar a voltar a visão
        const blindStrength = lookDot > 0.1 ? 1.55 : (0.85 + distFactor * 0.55);
        this._flashBlind = Math.max(this._flashBlind, blindStrength);
        this.ui.setFlashBlind(Math.min(1, this._flashBlind));
        this.audio.playFlashbang(1);
      } else {
        this.audio.playFlashbang(0.7, msg.point);
      }
      return;
    }

    // Granada Frag ou camada da Bomba de Recursão (grande / média / pequena)
    this.world.addExplosion(msg.point, msg.radius || 5.0, msg.color || 0xf97316);
    if (msg.grenadeType === 'frag') this.world.addFragDebris(msg.point);
    this.audio.playExplosion(dist < 22, msg.point);
    if (dist < 24) {
      const stageMult = msg.stage === 'large' ? 1.15 : msg.stage === 'small' ? 0.45 : 0.85;
      this._addScreenShake(Math.max(0.12, (1 - dist / 24) * stageMult));
    }
  }

  _performMeleeSkill() {
    const cfg = this.weapon.config;
    if (!cfg?.melee || !cfg.skill || this.coup.blocksActions) return;
    if (this.localPlayer.oddStatus.startle > this._gameTimeMs || (cfg.skill.type === 'foam' && this.localPlayer.grounded)) {
      this.audio.playEmptyClick();
      return;
    }
    const rem = this._skillCooldowns.get(cfg.id) || 0;
    if (rem > 0 || (cfg.skill.type === 'umbrella' && this.localPlayer.umbrellaOpen)) {
      this.audio.playEmptyClick();
      return;
    }
    if (cfg.usesBattery && !this.weapon.hasInfiniteAmmo) {
      if (this.weapon.reloading || this.weapon.ammo <= 0) {
        this.audio.playEmptyClick();
        if (this.weapon.ammo <= 0 && !this.weapon.reloading && this.weapon.startReload()) {
          this.audio.playReload();
        }
        return;
      }
      const cost = cfg.skill.batteryCost || 0;
      this.weapon.ammo = Math.max(0, this.weapon.ammo - cost);
      this.weapon.ammoByWeapon.set(cfg.id, this.weapon.ammo);
      if (this.weapon.ammo === 0 && this.weapon.startReload()) {
        this.audio.playReload();
      }
    }
    this._skillCooldowns.set(cfg.id, cfg.skill.cooldown);
    this._performLocalMelee(true);
  }

  _performLocalMelee(isSkill) {
    const local = this.localPlayer;
    const cfg = this.weapon.config;
    const skill = cfg.skill;
    if (!local || !cfg?.melee || this.coup.blocksActions) return;
    this.coup.playerFired(local.id);

    // Atacar encerra proteção de respawn
    local.spawnProtectionTimer = 0;

    const isHeavy = cfg.swingType === 'heavy';
    local.triggerMeleeSwing((isSkill && skill.swingType) || cfg.swingType, isSkill);
    this._revealBlinking(local);
    this._cameraKick = Math.min(0.1, this._cameraKick + (cfg.cameraKick || 0.02) * (isSkill ? 1.5 : 1));

    if (cfg.soundProfile === 'chainsaw') {
      this.audio.playChainsaw(isSkill);
      if (isSkill && skill.shake) this._addScreenShake(skill.shake);
      else if (cfg.fireShake) this._addScreenShake(cfg.fireShake);
    } else if (isSkill) {
      this.audio.playMeleeSkill();
      if (skill.shake) this._addScreenShake(skill.shake);
    } else {
      this.audio.playMeleeSwing(isHeavy);
      if (cfg.fireShake) this._addScreenShake(cfg.fireShake);
    }

    this._syncCamera(true);
    this.camera.updateMatrixWorld();
    const origin = local.getEyePosition();
    _shotDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    // Movimento de Dash / Investida da Skill (Faca, Katana, Lança)
    let grappleAnchored = false;
    let springSelfLaunched = false;
    if (isSkill && skill.type === 'foam') local.oddStatus.foam = this._gameTimeMs + 3500;
    if (isSkill && skill.type === 'grapple') {
      _meleeRay.set(origin, _shotDir);
      _meleeRay.near = 1.8;
      _meleeRay.far = skill.range;
      const [anchor] = _meleeRay.intersectObjects(
        this.world.getSolidMeshesForRay ? this.world.getSolidMeshesForRay(origin, _shotDir, skill.range) : this.world.getSolidMeshes(),
        false
      );
      if (anchor) {
        grappleAnchored = true;
        const pullSpeed = skill.pullSpeed ?? 27;
        local.grapple = {
          x: anchor.point.x,
          y: anchor.point.y,
          z: anchor.point.z,
          speed: pullSpeed,
          ttl: 1.4,
        };
        local.vx = _shotDir.x * pullSpeed;
        local.vz = _shotDir.z * pullSpeed;
        local.vy = Math.max(2.5, _shotDir.y * pullSpeed);
        local.grounded = false;
      }
    }
    if (isSkill && skill.dashSpeed) {
      const fwdX = -Math.sin(local.yaw);
      const fwdZ = -Math.cos(local.yaw);
      local.vx = fwdX * skill.dashSpeed;
      local.vz = fwdZ * skill.dashSpeed;
    }
    if (isSkill && skill.type === 'umbrella') {
      local.umbrellaOpen = true;
      local.vy = Math.max(local.vy, skill.liftSpeed);
      local.grounded = false;
    } else if (isSkill && (local.grounded || skill.type === 'pierce_lunge') && (skill.liftSpeed || skill.type === 'pierce_lunge')) {
      local.vy = Math.max(local.vy, skill.liftSpeed ?? 3.4);
      local.grounded = false;
    }

    // Efeitos visuais da Skill
    if (isSkill) {
      this._spawnMeleeSkillVfx(local, cfg, origin, _shotDir);
    }
    const utilityOnly = isSkill && skill.damage === 0 && !skill.hitEffect;

    // Detecção de alvos atingidos (cone frontal ou 360° em área)
    const isAoE = isSkill && (skill.type === 'ground_slam' || skill.type === 'reap_spin');
    // O poder da Lasca acha os alvos com a mesma conta do host.
    const isBurst = isSkill && skill.type === 'golden_burst';
    const maxRange = isSkill ? (skill.radius || skill.range || cfg.range) : cfg.range;
    const hits = isBurst ? findGoldenBurstHits(skill, local, this.players, this.world.getColliders()) : [];

    for (const target of (utilityOnly || isBurst || (isSkill && skill.type === 'guard') ? [] : this.players.values())) {
      if (target.isLocal || !target.alive) continue;

      const dx = target.x - local.x;
      const dy = (target.y + 1.0) - (local.y + 1.0);
      const dz = target.z - local.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxRange + 0.35) continue;
      if (cfg.hostChecksReach && areAllies(local, target)) continue;
      if ((cfg.category || cfg.hostChecksReach || (isSkill && skill.type === 'spring_launch')) && !hasLineOfSight(local.x, local.y + 0.85, local.z,
        target.x, target.y + 0.85, target.z, this.world.getColliders())) continue;

      if (!isAoE) {
        // Verifica se está dentro do cone frontal da câmera
        const inv = dist > 0.001 ? 1 / dist : 1;
        const dot = (dx * _shotDir.x + dy * _shotDir.y + dz * _shotDir.z) * inv;
        const minDot = cfg.swingType === 'thrust' ? 0.72 : 0.42;
        if (dot < minDot) continue;
      }

      // Verifica Backstab (atacante atrás da vítima, olhando na mesma direção)
      const targetFwdX = -Math.sin(target.yaw);
      const targetFwdZ = -Math.cos(target.yaw);
      const toTargetLen = Math.hypot(dx, dz) || 1;
      const backDot = (dx / toTargetLen) * targetFwdX + (dz / toTargetLen) * targetFwdZ;
      const isBackstab = backDot > 0.45;

      // Headshot corpo a corpo (qualquer arma branca na cabeça é Hitkill!)
      const aimYAtTarget = origin.y + _shotDir.y * dist;
      const isHead = !isAoE && !(isSkill && skill.type === 'spring_launch') && Math.abs(aimYAtTarget - (target.y + 1.6)) < 0.36;

      hits.push({
        victimId: target.id,
        isBackstab,
        isHead,
        point: { x: target.x, y: target.y + 1.1, z: target.z },
      });
    }

    // Detecção de corte ou amasso em paredes / obstáculos / chão
    let wallImpact = null;
    const markType = cfg.meleeMark ?? (cfg.id === 'sledgehammer' ? 'dent' : cfg.id === 'spear' ? 'pierce' : 'slash');
    if (isSkill && (skill.type === 'ground_slam' || skill.type === 'golden_burst')) {
      wallImpact = {
        point: { x: local.x, y: local.y + 0.02, z: local.z },
        normal: { x: 0, y: 1, z: 0 },
        markType: 'dent',
      };
      this.world.addMeleeMark(wallImpact.point, wallImpact.normal, 'dent');
    } else if (!utilityOnly && hits.length === 0 && !(isSkill && skill.type === 'guard')) {
      _meleeRay.set(origin, _shotDir);
      _meleeRay.near = 0.05;
      _meleeRay.far = maxRange;
      const wallHits = _meleeRay.intersectObjects(
        this.world.getSolidMeshesForRay ? this.world.getSolidMeshesForRay(origin, _shotDir, maxRange) : this.world.getSolidMeshes(),
        false
      );
      if (wallHits.length > 0 && wallHits[0].face) {
        _tmpMat3.getNormalMatrix(wallHits[0].object.matrixWorld);
        const wNorm = _tmpVecA.copy(wallHits[0].face.normal).applyMatrix3(_tmpMat3).normalize();
        wallImpact = {
          point: { x: wallHits[0].point.x, y: wallHits[0].point.y, z: wallHits[0].point.z },
          normal: { x: wNorm.x, y: wNorm.y, z: wNorm.z },
          markType,
        };
        this.world.addMeleeMark(wallImpact.point, wallImpact.normal, markType);
        this.world.addImpactSparks(wallImpact.point, wallImpact.normal, 0xfde047, markType === 'dent' ? 8 : 4);
        this.audio.playMeleeHit(isHeavy || isSkill);
        if (isSkill && skill.type === 'spring_launch' && (wNorm.y > 0.45 || _shotDir.y < -0.35)) {
          springSelfLaunched = true;
          local.vy = Math.max(local.vy, skill.selfLift ?? 13.5);
          local.vx += -Math.sin(local.yaw) * 6.5;
          local.vz += -Math.cos(local.yaw) * 6.5;
          local.grounded = false;
        }
      }
    }

    // Se a habilidade de efeito/alvo não acertou nada (ex.: desentupidor sem puxar), cooldown cai para 2s!
    if (isSkill && skill && skill.cooldown > 2) {
      let connected = true;
      if (skill.type === 'grapple') {
        connected = grappleAnchored;
      } else if (skill.type === 'spring_launch') {
        connected = hits.length > 0 || springSelfLaunched;
      } else if (skill.type === 'sonic') {
        connected = false;
        for (const projectiles of [this.world.rockets, this.world.grenades]) {
          for (const p of projectiles.values()) {
            if (Math.hypot(p.x - local.x, p.y - local.y - 0.95, p.z - local.z) <= skill.radius &&
                hasLineOfSight(local.x, local.y + 0.95, local.z, p.x, p.y, p.z, this.world.getColliders())) {
              connected = true;
              break;
            }
          }
          if (connected) break;
        }
      } else if (isBurst) {
        connected = hits.some((hit) => countsAsHit(this.players.get(hit.victimId)));
      } else if (['reap_spin', 'execute_cleave', 'ground_slam'].includes(skill.type)) {
        connected = hits.length > 0;
      }
      if (!connected) {
        this._skillCooldowns.set(cfg.id, 2.0);
      }
    }

    if (hits.length > 0) {
      this.audio.playMeleeHit(isHeavy || isSkill);
      for (const h of hits) {
        this.world.addImpactSparks(h.point, null, isSkill ? skill.color : 0xef4444, isSkill ? 8 : 4);
      }
    }

    const meleeMsg = {
      type: MSG.MELEE_ATTACK,
      attackerId: local.id,
      weaponId: cfg.id,
      isSkill,
      origin: { x: origin.x, y: origin.y, z: origin.z },
      dir: { x: _shotDir.x, y: _shotDir.y, z: _shotDir.z },
      hits,
      wallImpact,
    };
    this.net.broadcastEvent(meleeMsg);

    if (this.isHost) {
      this._hostResolveMelee(local.id, cfg, isSkill, hits);
    }
  }

  _spawnMeleeSkillVfx(attacker, cfg, origin, dir) {
    const skill = cfg.skill;
    if (!skill) return;

    if (skill.type === 'grapple') {
      _tmpVecA.set(origin.x, origin.y, origin.z);
      _tmpVecB.set(dir.x, dir.y, dir.z);
      _meleeRay.set(_tmpVecA, _tmpVecB);
      _meleeRay.near = 1.8;
      _meleeRay.far = skill.range;
      const [anchor] = _meleeRay.intersectObjects(
        this.world.getSolidMeshesForRay ? this.world.getSolidMeshesForRay(_tmpVecA, _tmpVecB, skill.range) : this.world.getSolidMeshes(),
        false
      );
      if (anchor) this.world.addTracer(origin, anchor.point, skill.color, 0.2, 95);
    } else if (skill.type === 'sonic') {
      this.world.addWindBurst({ x: attacker.x, y: attacker.y + 0.95, z: attacker.z }, skill.radius, skill.color);
    } else if (skill.type === 'guard' && cfg.id === 'guard_blade') {
      this.world.addSmokePuff(this._weaponEffectCenter(attacker), {
        color: skill.color, startScale: 1.5, endScale: 2.15, duration: skill.duration, maxOpacity: 0.75, vy: 0,
      });
    } else if (['guard', 'recover', 'mobility', 'umbrella', 'foam', 'parry'].includes(skill.type)) {
      this.world.addWindBurst({ x: attacker.x, y: attacker.y + 0.8, z: attacker.z }, 1.25, skill.color);
    } else if (skill.type === 'golden_burst') {
      spawnGoldenBurst(this.world, attacker, skill);
    } else if (skill.type === 'ground_slam') {
      // Onda de choque da Marreta: fumaça suave + faíscas em anel no chão
      const center = { x: attacker.x, y: attacker.y + 0.15, z: attacker.z };
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        this.world.addSmokePuff(
          { x: center.x + Math.cos(ang) * 1.1, y: center.y + 0.2, z: center.z + Math.sin(ang) * 1.1 },
          {
            color: 0x9ca3af,
            startScale: 0.6,
            endScale: 2.2,
            duration: 0.9,
            maxOpacity: 0.6,
            vx: Math.cos(ang) * 2.5,
            vy: 0.9,
            vz: Math.sin(ang) * 2.5,
          }
        );
      }
      this.world.addImpactSparks(center, { x: 0, y: 1, z: 0 }, skill.color, 18);
    } else if (skill.type === 'reap_spin') {
      // Anel roxo da Ceifa Sombria da Foice
      const radius = skill.radius ?? 2.2;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const p1 = { x: attacker.x + Math.cos(ang) * radius, y: attacker.y + 1.1, z: attacker.z + Math.sin(ang) * radius };
        const p2 = { x: attacker.x + Math.cos(ang + 1.0) * radius, y: attacker.y + 1.1, z: attacker.z + Math.sin(ang + 1.0) * radius };
        this.world.addTracer(p1, p2, skill.color, 0.14, 60);
      }
    } else {
      // Rastro de corte / investida frontal (Katana, Faca, Machado, Lança)
      const end = {
        x: origin.x + dir.x * (skill.range || 3.5),
        y: origin.y + dir.y * (skill.range || 3.5),
        z: origin.z + dir.z * (skill.range || 3.5),
      };
      this.world.addTracer(origin, end, skill.color, 0.14, 80);
    }
  }

  _handleIncomingMelee(peerId, msg) {
    const attackerId = this.isHost ? peerId : msg.attackerId;
    const attacker = this.players.get(attackerId);
    if (!attacker || !attacker.alive) return;

    const cfg = WEAPONS[msg.weaponId];
    if (!cfg?.melee || !this._allowsChaosWeapon(cfg.id, attackerId) || (this.isHost && attacker.weaponId !== cfg.id)) return;

    // Golpe recusado pelo host não vale nem aparece para os outros.
    if (this.isHost && cfg.hostChecksReach && !admitGoldenStrike(this, attacker, cfg, Boolean(msg.isSkill))) return;

    attacker.spawnProtectionTimer = 0;
    attacker.triggerMeleeSwing((msg.isSkill && cfg.skill?.swingType) || cfg.swingType, Boolean(msg.isSkill));
    this._revealBlinking(attacker);

    if (cfg.soundProfile === 'chainsaw') {
      this.audio.playChainsaw(Boolean(msg.isSkill), msg.origin || attacker);
      if (msg.isSkill) this._spawnMeleeSkillVfx(attacker, cfg, msg.origin, msg.dir);
    } else if (msg.isSkill) {
      this.audio.playMeleeSkill(msg.origin || attacker);
      this._spawnMeleeSkillVfx(attacker, cfg, msg.origin, msg.dir);
    } else {
      this.audio.playMeleeSwing(cfg.swingType === 'heavy', msg.origin || attacker);
    }

    if (msg.wallImpact) {
      this.world.addMeleeMark(msg.wallImpact.point, msg.wallImpact.normal, msg.wallImpact.markType);
      this.world.addImpactSparks(msg.wallImpact.point, msg.wallImpact.normal, 0xfde047, 4);
    }

    if (this.isHost) {
      this.net.broadcastEvent({ ...msg, attackerId }, peerId);
      this._hostResolveMelee(attackerId, cfg, Boolean(msg.isSkill), msg.hits || []);
    }
  }

  _hostResolveMelee(attackerId, cfg, isSkill, hits) {
    if (!this.isHost) return;
    const attacker = this.players.get(attackerId);
    if (!attacker || !attacker.alive || attacker.oddStatus.startle > this._gameTimeMs) return;
    const skill = cfg.skill;
    if (isSkill && !skill) return;
    if (isSkill && skill.type === 'golden_burst') {
      resolveGoldenBurst(this, attacker, cfg);
      return;
    }
    if (isSkill && (cfg.id === 'guard_blade' || skill.type === 'spring_launch')) {
      if ((attacker.abilityReadyAt.get(cfg.id) ?? 0) > this._gameTimeMs) return;
      attacker.abilityReadyAt.set(cfg.id, this._gameTimeMs + skill.cooldown * 1000);
      if (skill.type === 'guard') {
        attacker.guardUntil = this._gameTimeMs + skill.duration * 1000;
        return;
      }
      const from = this._weaponEffectCenter(attacker);
      let target = null;
      let best = skill.range + 0.35;
      for (const hit of hits) {
        const candidate = this.players.get(hit.victimId);
        if (!candidate?.alive || candidate === attacker || areAllies(attacker, candidate)) continue;
        const to = this._weaponEffectCenter(candidate);
        const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
        if (distance >= best || !hasLineOfSight(from.x, from.y, from.z, to.x, to.y, to.z, this.world.getColliders())) continue;
        best = distance;
        target = candidate;
      }
      if (target && this._hostProcessHit(attackerId, target.id, skill.damage, false, false, cfg.id) && target.alive) {
        const dx = target.x - attacker.x;
        const dz = target.z - attacker.z;
        const hDist = Math.hypot(dx, dz) || 1;
        const push = skill.push ?? 22;
        this._hostWeaponEffect({
          kind: 'spring',
          playerId: target.id,
          vx: (dx / hDist) * push,
          vz: (dz / hDist) * push,
          to: this._weaponEffectCenter(target),
        });
      } else if (!target) {
        attacker.abilityReadyAt.set(cfg.id, this._gameTimeMs + Math.min(skill.cooldown, 2) * 1000);
      }
      return;
    }

    if (isSkill && cfg.category) {
      if (this._gameTimeMs < (attacker.oddSkillReady.get(cfg.id) ?? 0)) return;
      attacker.oddSkillReady.set(cfg.id, this._gameTimeMs + skill.cooldown * 1000);
      if (skill.guardDuration) attacker.guard = { until: this._gameTimeMs + skill.guardDuration * 1000, damageMult: skill.guardDamageMult };
      if (skill.healAmount) this._hostHeal(attacker, skill.healAmount);
      if (skill.type === 'parry') attacker.oddStatus.parry = this._gameTimeMs + 800;
      if (skill.type === 'sonic') {
        const removed = [];
        for (const [group, projectiles] of [['rocket', this.world.rockets], ['grenade', this.world.grenades]]) {
          for (const p of projectiles.values()) {
            if (Math.hypot(p.x - attacker.x, p.y - attacker.y - 0.95, p.z - attacker.z) <= skill.radius &&
                hasLineOfSight(attacker.x, attacker.y + 0.95, attacker.z, p.x, p.y, p.z, this.world.getColliders())) {
              removed.push({ id: p.id, group, point: { x: p.x, y: p.y, z: p.z } });
            }
          }
        }
        if (removed.length) this._emitOddWeaponEffect({ kind: 'sonic', removed, weaponId: cfg.id });
        else attacker.oddSkillReady.set(cfg.id, this._gameTimeMs + Math.min(skill.cooldown, 2) * 1000);
      }
      if (skill.type === 'reap_spin' && hits.length === 0) {
        attacker.oddSkillReady.set(cfg.id, this._gameTimeMs + Math.min(skill.cooldown, 2) * 1000);
      }
      if (!skill.damage && !skill.hitEffect) return;
    }
    const maxRange = isSkill ? (skill.radius || skill.range || cfg.range) : cfg.range;
    const seen = new Set();
    let totalHeal = 0;
    for (const h of hits) {
      const victim = this.players.get(h.victimId);
      if (!victim || !victim.alive || victim.id === attackerId || areAllies(attacker, victim)) continue;
      if (cfg.category || cfg.hostChecksReach) {
        if (seen.has(victim.id) || Math.hypot(attacker.x - victim.x, attacker.y - victim.y, attacker.z - victim.z) > maxRange + 0.75 ||
          !hasLineOfSight(attacker.x, attacker.y + 0.85, attacker.z, victim.x, victim.y + 0.85, victim.z, this.world.getColliders())) continue;
        seen.add(victim.id);
      }

      let dmg = isSkill ? skill.damage : cfg.damage;
      let isSpecial = Boolean(h.isHead);

      // Qualquer arma branca na cabeça é HITKILL!
      if (h.isHead && cfg.lethalMeleeHeadshot !== false) {
        dmg = Math.max(dmg, PLAYER.MAX_HEALTH);
        isSpecial = true;
      }
      // Faca: Hitkill pelas costas (Backstab)
      else if (h.isBackstab && (isSkill ? skill.backstabDamage : cfg.backstabDamage)) {
        dmg = isSkill ? skill.backstabDamage : cfg.backstabDamage;
        isSpecial = true;
      }
      // Machado (Skill Executor): executa alvos com <= 50 HP
      else if (isSkill && skill.executeDamage && victim.health <= skill.executeThreshold) {
        dmg = skill.executeDamage;
        isSpecial = true;
      }

      const healthBefore = victim.health;
      this._hostProcessHit(attackerId, victim.id, dmg, isSpecial, false, cfg.id);
      if (isSkill && skill.hitEffect && victim.alive && !(victim.spawnProtectionTimer > 0) &&
          (dmg === 0 || victim.health < healthBefore)) {
        if (skill.hitEffect === 'slice') {
          victim.oddStatus.slice = { source: attackerId, next: this._gameTimeMs + 450, remaining: 3 };
        } else {
          const impulse = skill.hitEffect === 'peel' ? { x: Math.cos(attacker.yaw) * 13, y: 3.2, z: -Math.sin(attacker.yaw) * 13 } : null;
          this._emitOddWeaponEffect({ kind: skill.hitEffect, targetId: victim.id, weaponId: cfg.id, impulse });
        }
      }

      // Foice: Roubo de vida (Lifesteal)
      const healAmount = isSkill ? (skill.lifesteal || 0) : (cfg.lifesteal || 0);
      if (healAmount > 0 && (!cfg.category || victim.health < healthBefore)) {
        totalHeal = cfg.category ? healAmount : totalHeal + healAmount;
      }
    }

    if (totalHeal > 0 && attacker.alive) {
      this._hostHeal(attacker, totalHeal);
    }
  }

  _performLocalShot() {
    const local = this.localPlayer;
    const cfg = this.weapon.config;
    if (this.coup.blocksActions) return;
    this.coup.playerFired(local.id);

    if (cfg.melee) {
      this._performLocalMelee(false);
      return;
    }

    // Camuflagem Óptica: fica invisível por 10s (30s cooldown) enquanto segurar a arma
    if (cfg.isCloak) {
      if (this._gameTimeMs < this._cloakReadyAt) {
        this.audio.playEmptyClick();
        return;
      }
      this._cloakReadyAt = this._gameTimeMs + (cfg.cloakCooldown || 30) * 1000;
      const durationMs = (cfg.cloakDuration || 10) * 1000;
      local.cloakUntil = this._gameTimeMs + durationMs;
      local.cloakInvisible = true;
      local.cloakReadyAt = this._cloakReadyAt;
      if (this.isHost) {
        this._emitOddWeaponEffect({ kind: 'cloak', targetId: local.id, weaponId: cfg.id, durationMs });
      } else {
        this._applyOddWeaponEffect({ kind: 'cloak', targetId: local.id, weaponId: cfg.id, durationMs });
        this.net.broadcastEvent({ type: MSG.WEAPON_EFFECT, kind: 'cloak', targetId: local.id, weaponId: cfg.id, durationMs });
      }
      return;
    }

    // Disparar encerra imediatamente a proteção de respawn
    local.spawnProtectionTimer = 0;
    this._markChaosShooter(local);

    this.audio.playShoot(true, cfg.soundProfile);
    if (cfg.isThrowingKnife) local.triggerMeleeSwing('throw', false);
    else local.triggerRecoil(cfg.recoilKick);

    // Calcula a mira ANTES de aplicar o cameraKick/shake para o tiro ir exatamente no centro da mira!
    this._syncCamera(true);
    this.camera.updateMatrixWorld();
    const origin = local.getEyePosition();
    _shotDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _muzzleOffset.set(this._isAiming ? 0 : 0.18, -0.13, -0.55).applyQuaternion(this.camera.quaternion);
    _tracerStart.copy(origin).add(_muzzleOffset);

    // Aplica kick visual e screen shake (forte na Bazuca e RPG!) somente após o disparo sair
    this._cameraKick = Math.min(0.14, this._cameraKick + (cfg.cameraKick ?? 0.012));
    if (cfg.fireShake) {
      this._addScreenShake(cfg.fireShake);
    }

    // Impulso físico das armas pesadas (dá pra voar com a Minigun mirando pro chão e dar saltões com Bazuca/RPG!)
    const imp = this._recoilImpulse(cfg);
    if (imp > 0) {
      this.party.shoved(local.id);
      local.vx -= _shotDir.x * imp;
      local.vy -= _shotDir.y * imp;
      local.vz -= _shotDir.z * imp;
      // Limite suave de velocidade para manter o voo divertido e controlável
      const hSpd = Math.hypot(local.vx, local.vz);
      if (hSpd > 24) {
        const s = 24 / hSpd;
        local.vx *= s;
        local.vz *= s;
      }
      if (local.vy > 18) local.vy = 18;
      if (local.vy > 0.55) {
        local.grounded = false;
      }
    }

    // Lança-Granadas MGL: lança granada física parabólica forte (quica e explode por pavio)
    if (cfg.isGrenadeLauncher) {
      const gCfg = GRENADES[cfg.grenadeType || 'mgl'];
      if (gCfg) {
        const gId = `${local.id}-mgl-${++this._grenadeSeq}`;
        const gOrigin = {
          x: _tracerStart.x + _shotDir.x * 0.35,
          y: _tracerStart.y + _shotDir.y * 0.35,
          z: _tracerStart.z + _shotDir.z * 0.35,
        };
        const gVel = {
          x: _shotDir.x * gCfg.throwSpeed,
          y: _shotDir.y * gCfg.throwSpeed + 4.2, // Parábola bem marcada
          z: _shotDir.z * gCfg.throwSpeed,
        };
        this.world.spawnGrenade({
          id: gId,
          shooterId: local.id,
          grenadeType: gCfg.id,
          origin: gOrigin,
          velocity: gVel,
          fuse: gCfg.fuse,
          color: gCfg.color,
          directImpactDamage: cfg.directImpactDamage || 0,
          weaponId: cfg.id,
        });
        this.net.broadcastEvent({
          type: MSG.GRENADE_THROW,
          id: gId,
          shooterId: local.id,
          grenadeType: gCfg.id,
          weaponId: cfg.id,
          origin: gOrigin,
          velocity: gVel,
        });
      }
      return;
    }

    // Bazuca e RPG lançam míssil físico voando com fumaça na cauda!
    if (cfg.explosive || cfg.isThrowingKnife) {
      const rocketId = `${local.id}-${++this._rocketSeq}`;
      const rocketOrigin = { x: _tracerStart.x, y: _tracerStart.y, z: _tracerStart.z };
      const rocketDir = { x: _shotDir.x, y: _shotDir.y, z: _shotDir.z };

      this.world.spawnRocket({
        id: rocketId,
        shooterId: local.id,
        ownerDeaths: local.deaths,
        weaponId: cfg.id,
        origin: rocketOrigin,
        direction: rocketDir,
        speed: cfg.projectileSpeed || 24,
        splashRadius: cfg.splashRadius || 4.5,
        damage: cfg.damage ?? 120,
        gravity: cfg.projectileGravity || 0,
      });

      this.net.broadcastEvent({
        type: MSG.ROCKET_SPAWN,
        id: rocketId,
        shooterId: local.id,
        weaponId: cfg.id,
        origin: rocketOrigin,
        direction: rocketDir,
      });
      return;
    }

    const targetMeshes = [];
    if (this.world.hunter) targetMeshes.push(this.world.hunter.hitMesh);
    this.world.company?.getHitMeshes(targetMeshes);
    for (const p of this.players.values()) {
      if (!p.isLocal && p.alive) {
        p.getHitMeshes(targetMeshes);
      }
    }
    const rocketMeshes = this.world.getRocketHitMeshes();

    const pellets = this.weapon.performHitscan(
      origin,
      _shotDir,
      this.world.spatialGrid || this.world.getSolidMeshes(),
      targetMeshes,
      this._isAiming,
      rocketMeshes,
      null,
      getRicochetLimit(cfg, this._chaosEffects)
    ).map((pellet) => applyNearMiss(pellet, {
      origin, shooter: local, players: this.players,
      colliders: this.world.getColliders(), nearMissRadius: cfg.nearMissRadius,
    }));

    const sparkPerPellet = cfg.pellets > 1 ? 1 : 3;
    for (const p of pellets) {
      if (cfg.isFlamethrower) {
        this.world.addFlameStream(_tracerStart, p.hitPoint);
      } else {
        this._drawWeaponTracer(_tracerStart, p, cfg);
      }
      if (this._chaosEffects.explosiveShots && !cfg.isFlamethrower && p.hitPoint) {
        this.world.addExplosion(p.hitPoint, 2.2, 0xf97316);
      }
      if (p.hitNormal && !cfg.noBulletHole) {
        this.world.addBulletHole(p.hitPoint, p.hitNormal);
        this.world.addImpactSparks(p.hitPoint, p.hitNormal, 0xfde047, sparkPerPellet);
      } else if (p.hitPlayerId) {
        this.world.addImpactSparks(p.hitPoint, null, 0xef4444, sparkPerPellet);
      }
    }

    const shotMsg = createShotMessage(local.id, cfg.id, _tracerStart, pellets);
    this.net.broadcastEvent(shotMsg);

    if (this.isHost) {
      this._hostResolveShotDamage(local.id, cfg, pellets);
    }
  }

  _updateCompanyBossHud() {
    const company = this.world?.company;
    this.ui.setCompanyBossHealth(company?.bossEnabled ? company.hp : 0, CRYSTAL_BOSS_HEALTH);
  }

  _recoilImpulse(cfg) {
    return Math.max(cfg.recoilImpulse ?? 0, this._chaosEffects.recoil && !cfg.isThrowingKnife ? 8 : 0);
  }

  // O recuo do convidado é calculado na máquina dele: o host só renova a tolerância.
  _forgiveRecoil(shooterId, cfg) {
    if (this._recoilImpulse(cfg) > 0) this.party.shoved(shooterId);
  }

  _markChaosShooter(shooter) {
    this._revealBlinking(shooter);
    if (this._chaosEffects.traceShooter && shooter?.alive) shooter.oddStatus.shotTrace = this._gameTimeMs + 3000;
  }

  _drawWeaponTracer(from, pellet, cfg) {
    let start = from;
    const bounceLimit = getRicochetLimit(cfg, this._chaosEffects);
    if (bounceLimit && Array.isArray(pellet.bouncePoints)) {
      for (const bounce of pellet.bouncePoints.slice(0, bounceLimit)) {
        if (!bounce || !Number.isFinite(bounce.x) || !Number.isFinite(bounce.y) || !Number.isFinite(bounce.z)) continue;
        this.world.addTracer(start, bounce, cfg.tracerColor, cfg.tracerDuration, cfg.tracerSpeed);
        this.world.addImpactSparks(bounce, null, cfg.tracerColor, 4);
        start = bounce;
      }
    }
    this.world.addTracer(start, pellet.hitPoint, cfg.tracerColor, cfg.tracerDuration, cfg.tracerSpeed);
  }

  _playGhostShot({ from, to }, weaponId) {
    this.world.addTracer(from, to, 0xbfc8ff, 0.18, 95);
    this.audio.playShoot(false, WEAPONS[weaponId]?.soundProfile || 'smg', from);
  }

  _spawnLocalDeathRagdoll(local, pushDir, power, isIce = false) {
    this._clearLocalDeathRagdoll();
    const clone = new Player({
      id: 'local-ragdoll',
      name: local.name,
      isLocal: false,
      skinId: local.skinId,
      appearance: local.appearance,
      weaponId: local.weaponId,
    });
    clone.x = local.x;
    clone.y = local.y;
    clone.z = local.z;
    clone.yaw = local.yaw;
    clone.startRagdoll(pushDir, power, isIce);
    this.scene.add(clone.meshGroup);
    this._localDeathRagdoll = clone;
  }

  _clearLocalDeathRagdoll() {
    if (this._localDeathRagdoll?.meshGroup) {
      this._localDeathRagdoll.disposeVisuals();
    }
    this._localDeathRagdoll = null;
  }

  _updateRemotePlayers(nowMs, dt) {
    if (this._localDeathRagdoll) {
      this._localDeathRagdoll.updateVisuals(dt, false);
    }
    const camPos = this.camera.position;
    const colliders = this.world.getColliders();
    this.camera.updateMatrixWorld();
    markerFrustum.setFromProjectionMatrix(markerProjection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const fovFactor = Math.tan(THREE.MathUtils.degToRad((this.camera.fov || 75) * 0.5));

    for (const p of this.players.values()) {
      if (p.isLocal) continue;
      const sampled = this.interpolator.sample(p.id, nowMs);
      if (sampled) {
        p.x = sampled.x;
        p.y = sampled.y;
        p.z = sampled.z;
        p.vx = sampled.vx ?? 0;
        p.vz = sampled.vz ?? 0;
        p.airborne = Math.abs(sampled.vy ?? 0) > AIRBORNE_MIN_SPEED;
        p.yaw = sampled.yaw;
        p.pitch = sampled.pitch;
        p.crouching = Boolean(sampled.crouching);
        p.umbrellaOpen = p.alive && p.weaponId === 'spring_umbrella' && sampled.umbrellaOpen;
        p.isAiming = Boolean(sampled.aiming);
      }
      p.setGlueVisual(p.alive && p.gluedUntil > this._gameTimeMs);
      this._updateBlink(p);
      this._leaveBlinkDust(p);
      p.updateVisuals(dt, false, null, camPos);

      if (p.nameTag || p.spotMarker) {
        markerBounds.center.set(p.x, p.y + 2.3, p.z);
        markerBounds.radius = 3.4 + (p.chaosBodyScale ?? 1);
        if (!p.alive || p.chaosInvisible || p.cloakInvisible || !markerFrustum.intersectsSphere(markerBounds)) {
          if (p.nameTag) p.nameTag.visible = false;
          if (p.spotMarker) p.spotMarker.visible = false;
        } else {
          const headY = p.y + (p.crouching ? 1.08 : 1.56);
          const chestY = p.y + (p.crouching ? 0.72 : 1.05);
          const inSight =
            hasLineOfSight(camPos.x, camPos.y, camPos.z, p.x, headY, p.z, colliders) ||
            hasLineOfSight(camPos.x, camPos.y, camPos.z, p.x, chestY, p.z, colliders);
          p.inSight = inSight;
          if (p.nameTag) p.nameTag.visible = inSight;
          if (p.spotMarker) {
            // Em partida de times, só o marcador do time vale.
            p.spotMarker.visible = inSight && p.teamId == null;
            if (inSight) {
              const dist = Math.hypot(p.x - camPos.x, headY - camPos.y, p.z - camPos.z);
              const parentScale = Math.max(0.35, p.meshGroup?.scale.y || 1);
              const worldSize = Math.max(0.38, Math.min(4.2, dist * fovFactor * 0.055));
              const s = worldSize / parentScale;
              p.spotMarker.scale.set(s, s, 1);
              const baseY = (p.crouching ? 1.85 : 2.38) / parentScale;
              p.spotMarker.position.y = baseY + Math.min(1.8, (worldSize * 0.55) / parentScale);
            }
          }
        }
      }
    }
  }

  _syncCamera(ignoreEffects = false) {
    const local = this.localPlayer;
    if (!local) return;

    if (this.coup.watchAlly()) return;

    // Ao morrer, a câmera sobe suavemente durante os 3 segundos olhando para baixo
    if (!local.alive) {
      this.camera.position.set(local.x, local.y + this._chaosPhysics.EYE_HEIGHT + this._deathCamRise, local.z);
      this.camera.rotation.y = local.yaw;
      this.camera.rotation.x = Math.max(-1.25, local.pitch - this._deathCamRise * 0.14);
      this.camera.rotation.z = 0;
      this.audio?.setListener?.(this.camera.position, local.yaw);
      return;
    }

    const shake = !ignoreEffects && this._screenShake > 0.005 ? this._screenShake : 0;
    const shakeX = shake ? (Math.random() - 0.5) * shake * 0.055 : 0;
    const shakeY = shake ? (Math.random() - 0.5) * shake * 0.045 : 0;
    const shakeRoll = shake ? (Math.random() - 0.5) * shake * 0.08 : 0;
    const kick = ignoreEffects ? 0 : this._cameraKick;
    const bounceY = ignoreEffects ? 0 : this._camBounceY + (local.grounded ? Math.abs(Math.sin(this._camRunPhase)) * 0.045 : 0);
    const strafeRoll = ignoreEffects ? 0 : this._camStrafeRoll;

    this.camera.position.set(local.x, local.y + local.currentEyeHeight + bounceY, local.z);
    this.camera.rotation.y = local.yaw + shakeY;
    this.camera.rotation.x = Math.min(Math.PI / 2 - 0.02, local.pitch + kick + shakeX);
    this.camera.rotation.z = shakeRoll + strafeRoll;
    this.audio?.setListener?.(this.camera.position, local.yaw);
  }
}
