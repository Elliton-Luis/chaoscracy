// Controle de Menu, HUD retrô, sprite 2.5D da arma em 1ª pessoa, Configurações e Diagnóstico F3.
// Inclui cache de valores para evitar atualizações redundantes de DOM.

import { COSMETICS, DEFAULT_APPEARANCE, DEFAULT_UTILITIES, GRENADES, MAPS, PLAYABLE_MAP_IDS, SKINS, UTILITY_IDS, WEAPONS, WEAPON_CATEGORIES } from './config.js';
import { ACCUMULATE_RULE, BAN_WEAPON, CHAOS_RULES, CHOOSE_RULE, normalizeChaosIntervalSeconds, REMOVE_RULE } from './rule_vote.js';
import { createRoomInviteUrl, ROOM_MODES } from './network/protocol.js';
import { PRACTICE_ACHIEVEMENTS } from './practice_challenges.js';
import { describeObjectiveStatus, MATCH_OBJECTIVES, rankMatchPlayers } from './match_objectives.js';
import { MenuSteps } from './menu_steps.js';
import { NextMatchView } from './next_match_view.js';
import { applyMenuTextures } from './menu_textures.js';
import { normalizeMenuTheme } from './menu_theme.js';
import { createPixelEmoji } from './pixel_emoji.js';
import { normalizeTeamSettings } from './teams.js';
import { describeTeamResult, groupByTeam, localTeamOf } from './team_view.js';
import { appendLobbyTeams, appendTeamTable, paintTeamText, readTeamChoice, renderHudTeamScore, renderTeamMenu,
  savedTeamChoice } from './team_screens.js';
import { createCosmeticIconDataURL, createMapPreviewDataURL, createWeaponIconDataURL, createWeaponSpriteDataURL } from './textures.js';
import { normalizeAppearance, skinInUseHex } from './appearance.js';
import { renderColorRows } from './color_row.js';
import { pieceHex } from './piece_colors.js';

const PROFILE_KEY = 'arena97_profile_v1';
// Texto original de cada tecla que mostra o aviso de cópia
const copyFeedback = new WeakMap();

const WATCH_DELAY_MS = 1500;

export class UI {
  constructor() {
    this.el = {
      menuScreen: document.getElementById('menu-screen'),
      playerName: document.getElementById('player-name'),
      roomCodeInput: document.getElementById('room-code-input'),
      btnCreate: document.getElementById('btn-create'),
      matchDurationInput: document.getElementById('match-duration-input'),
      chaosIntervalField: document.getElementById('chaos-interval-field'),
      chaosIntervalInput: document.getElementById('chaos-interval-input'),
      btnTestRange: document.getElementById('btn-test-range'),
      btnJoin: document.getElementById('btn-join'),
      btnOpenSettings: document.getElementById('btn-open-settings'),
      btnOpenRulesCatalog: document.getElementById('btn-open-rules-catalog'),
      btnPauseRulesCatalog: document.getElementById('btn-pause-rules-catalog'),
      rulesCatalogOverlay: document.getElementById('rules-catalog-overlay'),
      rulesCatalogCount: document.getElementById('rules-catalog-count'),
      rulesCatalogTabs: document.getElementById('rules-catalog-tabs'),
      rulesCatalogGrid: document.getElementById('rules-catalog-grid'),
      rulesCatalogSubtitle: document.getElementById('rules-catalog-subtitle'),
      testRuleActions: document.getElementById('test-rule-actions'),
      btnTestInfiniteAmmo: document.getElementById('btn-test-infinite-ammo'),
      btnCloseRulesCatalog: document.getElementById('btn-close-rules-catalog'),
      menuStatus: document.getElementById('menu-status'),
      btnMenuBack: document.getElementById('btn-menu-back'),
      btnMenuNext: document.getElementById('btn-menu-next'),
      teamColorField: document.getElementById('team-color-field'),
      teamColorPreview: document.getElementById('team-color-preview'),
      teamSoloNote: document.getElementById('team-solo-note'),
      hudTeamScore: document.getElementById('hud-team-score'),

      settingsOverlay: document.getElementById('settings-overlay'),
      setSensitivity: document.getElementById('set-sensitivity'),
      setSensitivityNum: document.getElementById('set-sensitivity-num'),
      valSensitivity: document.getElementById('val-sensitivity'),
      setAdsSensitivity: document.getElementById('set-ads-sensitivity'),
      valAdsSensitivity: document.getElementById('val-ads-sensitivity'),
      pauseSensitivity: document.getElementById('pause-sensitivity'),
      valPauseSensitivity: document.getElementById('val-pause-sensitivity'),
      setVolume: document.getElementById('set-volume'),
      valVolume: document.getElementById('val-volume'),
      setSfxEnabled: document.getElementById('set-sfx-enabled'),
      setMusicEnabled: document.getElementById('set-music-enabled'),
      setGraphics: document.getElementById('set-graphics'),
      setMenuTheme: document.getElementById('set-menu-theme'),
      setAutoFps: document.getElementById('set-auto-fps'),
      setDebug: document.getElementById('set-debug'),
      btnCloseSettings: document.getElementById('btn-close-settings'),

      debugPanel: document.getElementById('debug-panel'),
      dbgFps: document.getElementById('dbg-fps'),
      dbgCalls: document.getElementById('dbg-calls'),
      dbgTris: document.getElementById('dbg-tris'),
      dbgPing: document.getElementById('dbg-ping'),

      hud: document.getElementById('hud'),
      canvasContainer: document.getElementById('canvas-container'),
      lowHealthOverlay: document.getElementById('low-health-overlay'),
      spawnShieldOverlay: document.getElementById('spawn-shield-overlay'),
      flashbangOverlay: document.getElementById('flashbang-overlay'),
      sniperScope: document.getElementById('sniper-scope'),
      bazookaSight: document.getElementById('bazooka-sight'),
      crosshair: document.getElementById('crosshair'),
      weaponSprite: document.getElementById('weapon-sprite'),
      damageFlash: document.getElementById('damage-flash'),
      utilSlot0: document.getElementById('util-slot-0'),
      utilSlot0Name: document.getElementById('util-slot-0-name'),
      utilSlot0Cd: document.getElementById('util-slot-0-cd'),
      utilSlot1: document.getElementById('util-slot-1'),
      utilSlot1Name: document.getElementById('util-slot-1-name'),
      utilSlot1Cd: document.getElementById('util-slot-1-cd'),
      hudRoomCode: document.getElementById('hud-room-code'),
      flagHud: document.getElementById('hud-flag-state'),
      flagScoreColumn: document.getElementById('scoreboard-flag-column'),
      flagFinalColumn: document.getElementById('match-end-flag-column'),
      practiceHud: document.getElementById('practice-hud'),
      practiceCount: document.getElementById('practice-count'),
      practiceCourseHint: document.getElementById('practice-course-hint'),
      practiceChallengeList: document.getElementById('practice-challenge-list'),
      practiceAchievement: document.getElementById('practice-achievement'),
      practiceAchievementArt: document.getElementById('practice-achievement-art'),
      practiceAchievementTitle: document.getElementById('practice-achievement-title'),
      practiceAchievementText: document.getElementById('practice-achievement-text'),
      companyBossHud: document.getElementById('company-boss-hud'),
      companyBossHealth: document.getElementById('company-boss-health'),
      btnCopyCode: document.getElementById('btn-copy-code'),
      hudNetStatus: document.getElementById('hud-net-status'),
      hudSpawnShield: document.getElementById('hud-spawn-shield'),
      hudLoadoutHint: document.getElementById('hud-loadout-hint'),
      gluedStatus: document.getElementById('hud-glued'),
      overdriveStatus: document.getElementById('hud-overdrive'),
      onlineHeads: document.getElementById('hud-online-heads'),
      onlineCount: document.getElementById('hud-online-count'),
      hudMatchTimer: document.getElementById('hud-match-timer'),
      hudOnFire: document.getElementById('hud-on-fire'),
      hudOnFireName: document.getElementById('hud-on-fire-name'),
      hudComboBanner: document.getElementById('hud-combo-banner'),
      killFeed: document.getElementById('kill-feed'),
      hitmarker: document.getElementById('hitmarker'),
      critIndicator: document.getElementById('crit-indicator'),

      healthVal: document.getElementById('hud-health-val'),
      healthBar: document.getElementById('hud-health-bar'),
      weaponName: document.getElementById('hud-weapon-name'),
      weaponSlots: document.getElementById('hud-weapon-slots'),
      ammo: document.getElementById('hud-ammo'),
      ammoReserve: document.getElementById('hud-ammo-reserve'),
      skillWrap: document.getElementById('hud-skill-wrap'),
      skillName: document.getElementById('hud-skill-name'),
      skillState: document.getElementById('hud-skill-state'),
      skillBar: document.getElementById('hud-skill-bar'),
      reloadWrap: document.getElementById('hud-reload-wrap'),
      reloadBar: document.getElementById('hud-reload-bar'),

      menuSelectedWeaponImg: document.getElementById('menu-selected-weapon-img'),
      menuSelectedWeaponName: document.getElementById('menu-selected-weapon-name'),
      menuSelectedWeaponDesc: document.getElementById('menu-selected-weapon-desc'),
      btnOpenWeaponSelect: document.getElementById('btn-open-weapon-select'),
      weaponSelectOverlay: document.getElementById('weapon-select-overlay'),
      weaponSelectTabs: document.getElementById('weapon-select-tabs'),
      weaponSelectGrid: document.getElementById('weapon-select-grid'),
      menuPickPrimary: document.getElementById('menu-pick-primary'),
      menuPickSecondary: document.getElementById('menu-pick-secondary'),
      menuPickMelee: document.getElementById('menu-pick-melee'),
      menuPickUtil0: document.getElementById('menu-pick-util-0'),
      menuPickUtil1: document.getElementById('menu-pick-util-1'),
      btnCancelWeaponSelect: document.getElementById('btn-cancel-weapon-select'),
      btnCloseWeaponSelect: document.getElementById('btn-close-weapon-select'),
      menuSelectedOutfitImg: document.getElementById('menu-selected-outfit-img'),
      menuSelectedOutfitName: document.getElementById('menu-selected-outfit-name'),
      menuSelectedOutfitDesc: document.getElementById('menu-selected-outfit-desc'),
      btnOpenCustomize: document.getElementById('btn-open-customize'),
      customizeOverlay: document.getElementById('customize-overlay'),
      custPreviewStage: document.getElementById('cust-preview-stage'),
      custCosmeticNote: document.getElementById('cust-cosmetic-note'),
      custColors: document.getElementById('cust-colors'),
      btnPreviewAutoSpin: document.getElementById('btn-preview-autospin'),
      custTabs: document.getElementById('cust-tabs'),
      custGrid: document.getElementById('cust-grid'),
      btnCancelCustomize: document.getElementById('btn-cancel-customize'),
      btnCloseCustomize: document.getElementById('btn-close-customize'),

      lobbyOverlay: document.getElementById('lobby-overlay'),
      lobbyRoomCode: document.getElementById('lobby-room-code'),
      lobbyPlayerCount: document.getElementById('lobby-player-count'),
      lobbyPlayersList: document.getElementById('lobby-players-list'),
      lobbyDurationInput: document.getElementById('lobby-duration-input'),
      lobbyStatus: document.getElementById('lobby-status'),
      btnLobbyCopyCode: document.getElementById('btn-lobby-copy-code'),
      btnLobbyCopyLink: document.getElementById('btn-lobby-copy-link'),
      btnLobbyStartVote: document.getElementById('btn-lobby-start-vote'),
      btnLobbyLeave: document.getElementById('btn-lobby-leave'),

      mapVoteOverlay: document.getElementById('map-vote-overlay'),
      mapVoteGrid: document.getElementById('map-vote-grid'),
      mapVoteTimer: document.getElementById('map-vote-timer'),
      mapVoteStatus: document.getElementById('map-vote-status'),
      ruleVoteOverlay: document.getElementById('rule-vote-overlay'),
      ruleVoteTitle: document.getElementById('rule-vote-title'),
      ruleVoteGrid: document.getElementById('rule-vote-grid'),
      ruleVoteTimer: document.getElementById('rule-vote-timer'),
      ruleVoteStatus: document.getElementById('rule-vote-status'),
      hudRuleState: document.getElementById('hud-rule-state'),
      hudRuleActive: document.getElementById('hud-rule-active'),
      hudRuleResult: document.getElementById('hud-rule-result'),
      hudRuleTimer: document.getElementById('hud-rule-timer'),
      hudRuleTimerLabel: document.getElementById('hud-rule-timer-label'),
      btnPauseRuleVote: document.getElementById('btn-pause-rule-vote'),
      btnCloseMapVote: document.getElementById('btn-close-map-vote'),
      btnVoteLeave: document.getElementById('btn-vote-leave'),

      deathOverlay: document.getElementById('death-overlay'),
      deathBy: document.getElementById('death-by'),
      deathWeaponRow: document.getElementById('death-weapon-row'),
      deathWeaponImg: document.getElementById('death-weapon-img'),
      deathWeaponName: document.getElementById('death-weapon-name'),
      respawnCountdown: document.getElementById('respawn-countdown'),

      arsenalOverlay: document.getElementById('arsenal-overlay'),
      hubTimer: document.getElementById('hub-timer'),
      hubTabs: document.getElementById('hub-tabs'),
      hubWeaponsGrid: document.getElementById('hub-weapons-grid'),
      hubPickPrimary: document.getElementById('hub-pick-primary'),
      hubPickSecondary: document.getElementById('hub-pick-secondary'),
      hubPickMelee: document.getElementById('hub-pick-melee'),
      hubPickUtil0: document.getElementById('hub-pick-util-0'),
      hubPickUtil1: document.getElementById('hub-pick-util-1'),
      btnCloseArsenal: document.getElementById('btn-close-arsenal'),

      pauseOverlay: document.getElementById('pause-overlay'),
      pauseRoomCode: document.getElementById('pause-room-code'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseArsenal: document.getElementById('btn-pause-arsenal'),
      btnPauseMapVote: document.getElementById('btn-pause-map-vote'),
      btnPauseSettings: document.getElementById('btn-pause-settings'),
      btnToggleMusic: document.getElementById('btn-toggle-music'),
      btnCopyLink: document.getElementById('btn-copy-link'),
      btnLeave: document.getElementById('btn-leave'),
      pauseFeedback: document.getElementById('pause-feedback'),

      scoreboard: document.getElementById('scoreboard'),
      scoreboardBody: document.getElementById('scoreboard-body'),
      matchEndOverlay: document.getElementById('match-end-overlay'),
      matchEndWinner: document.getElementById('match-end-winner'),
      matchEndBody: document.getElementById('match-end-body'),
      matchEndStatus: document.getElementById('match-end-status'),
      btnMatchRematch: document.getElementById('btn-match-rematch'),
      btnMatchEndLeave: document.getElementById('btn-match-end-leave'),
      btnMatchPlayAgain: document.getElementById('btn-match-play-again'),
      nextMatchPanel: document.getElementById('next-match-panel'),
    };
    this.nextMatch = new NextMatchView(this.el.nextMatchPanel, this.el.btnMatchPlayAgain);

    this._hitmarkerTimeout = null;
    this._comboTimeout = null;
    this._damageFlashTimeout = null;
    this._currentRoomCode = '';
    const saved = this._loadProfile();
    this.selectedSkin = saved.skinId || 'urbano';
    this.selectedAppearance = normalizeAppearance(saved.appearance);
    this.selectedMap = (saved.mapId === 'random' || MAPS[saved.mapId]) ? saved.mapId : 'arena_01';
    this.selectedWeapon = WEAPON_CATEGORIES.primary.includes(saved.weaponId) ? saved.weaponId : 'ak47';
    this.selectedLoadout = {
      primary: WEAPON_CATEGORIES.primary.includes(saved.loadout?.primary) ? saved.loadout.primary : this.selectedWeapon,
      secondary: WEAPON_CATEGORIES.secondary.includes(saved.loadout?.secondary) ? saved.loadout.secondary : 'pistol9mm',
      melee: WEAPON_CATEGORIES.melee.includes(saved.loadout?.melee) ? saved.loadout.melee : 'knife',
    };
    this.selectedUtilities = this._sanitizeUtilities(saved.utilities);
    this.selectedWeapon = this.selectedLoadout.primary;
    this._weaponSelectCat = 'primary';
    this.matchDurationMin = this._clampMinutes(saved.matchDurationMin ?? 5);
    this.el.chaosIntervalInput.value = String(normalizeChaosIntervalSeconds(saved.chaosIntervalSeconds));
    if (this.el.matchDurationInput) this.el.matchDurationInput.value = String(this.matchDurationMin);
    if (this.el.lobbyDurationInput) this.el.lobbyDurationInput.value = String(this.matchDurationMin);
    this._lastMatchTimerSec = -1;
    if (saved.name && this.el.playerName) {
      this.el.playerName.value = saved.name;
    }
    this._custTab = 'outfit';
    this._rulesCatalogFilter = 'ALL';
    this._hubCategory = 'primary';
    this._hubLoadout = { ...this.selectedLoadout };
    this._hubUtilities = [...this.selectedUtilities];
    this._equippedUtilities = [...this.selectedUtilities];
    this._onSelectLoadoutWeapon = null;

    // Cache de sprites 2.5D (idle e firing) por arma
    this._weaponSprites = {
      smg: {
        idle: createWeaponSpriteDataURL('smg', false),
        fire: createWeaponSpriteDataURL('smg', true),
      },
      shotgun: {
        idle: createWeaponSpriteDataURL('shotgun', false),
        fire: createWeaponSpriteDataURL('shotgun', true),
      },
      sniper: {
        idle: createWeaponSpriteDataURL('sniper', false),
        fire: createWeaponSpriteDataURL('sniper', true),
      },
      ak47: {
        idle: createWeaponSpriteDataURL('ak47', false),
        fire: createWeaponSpriteDataURL('ak47', true),
      },
      bazooka: {
        idle: createWeaponSpriteDataURL('bazooka', false),
        fire: createWeaponSpriteDataURL('bazooka', true),
      },
      rpg: {
        idle: createWeaponSpriteDataURL('rpg', false),
        fire: createWeaponSpriteDataURL('rpg', true),
      },
      wind_launcher: {
        idle: createWeaponSpriteDataURL('wind_launcher', false),
        fire: createWeaponSpriteDataURL('wind_launcher', true),
      },
      ...Object.fromEntries(['gravity_launcher', 'glue_launcher', 'blink_launcher'].map((id) => [id, {
        idle: createWeaponSpriteDataURL(id, false), fire: createWeaponSpriteDataURL(id, true),
      }])),
    };
    this._currentSpriteKey = '';

    // Cache para evitar mutações redundantes no DOM
    this._lastHealth = null;
    this._lastAmmo = null;
    this._lastReloading = null;
    this._lastReloadPct = -1;
    this._lastShield = null;
    this._lastUtilText = {};
    this._killFeedToggle = false;

    this._restoreMatchChoices(saved);
    this._bindSelectors();
    this._bindMenuSteps();
    applyMenuTextures(document.querySelectorAll('.overlay'));
    this._updateMenuAppearanceLabel();
    this._updateMenuSelectedWeaponLabel();
  }

  _loadProfile() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _clampMinutes(val) {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return 5;
    return Math.max(1, Math.min(60, n));
  }

  getMatchDurationMinutes() {
    const raw = this.el.lobbyDurationInput?.value ?? this.matchDurationMin;
    this.matchDurationMin = this._clampMinutes(raw);
    return this.matchDurationMin;
  }

  setMatchDurationMinutes(minutes) {
    this.matchDurationMin = this._clampMinutes(minutes);
    if (this.el.lobbyDurationInput) this.el.lobbyDurationInput.value = String(this.matchDurationMin);
  }

  _saveProfile() {
    try {
      const data = {
        name: this.el.playerName?.value?.trim().slice(0, 16) || '',
        skinId: this.selectedSkin,
        appearance: this.selectedAppearance,
        mapId: this.selectedMap,
        weaponId: this.selectedLoadout.primary,
        loadout: { ...this.selectedLoadout },
        utilities: [...this.selectedUtilities],
        matchDurationMin: this.matchDurationMin,
        chaosIntervalSeconds: this.getChaosIntervalSeconds(),
        roomMode: this.getRoomMode(),
        matchObjective: this.getMatchObjective(),
        teamSize: readTeamChoice(this.el.menuScreen).size,
        teamColor: readTeamChoice(this.el.menuScreen).colorId,
      };
      localStorage.setItem(PROFILE_KEY, JSON.stringify(data));
    } catch {
      // ignora restrições de storage
    }
  }

  _sanitizeUtilities(list) {
    const valid = Array.isArray(list) ? list.filter((id, i, arr) => UTILITY_IDS.includes(id) && arr.indexOf(id) === i) : [];
    for (const def of DEFAULT_UTILITIES) {
      if (valid.length >= 2) break;
      if (!valid.includes(def)) valid.push(def);
    }
    return valid.slice(0, 2);
  }

  _pickUtility(currentList, utilId) {
    const list = this._sanitizeUtilities(currentList);
    if (!UTILITY_IDS.includes(utilId)) return list;
    if (list[0] === utilId || list[1] === utilId) return [list[1], list[0]];
    return [list[1], utilId];
  }

  _updateMenuSelectedWeaponLabel() {
    const p = WEAPONS[this.selectedLoadout.primary] || WEAPONS.ak47;
    const s = WEAPONS[this.selectedLoadout.secondary] || WEAPONS.pistol9mm;
    const m = WEAPONS[this.selectedLoadout.melee] || WEAPONS.knife;
    const u0 = GRENADES[this.selectedUtilities[0]] || GRENADES[DEFAULT_UTILITIES[0]];
    const u1 = GRENADES[this.selectedUtilities[1]] || GRENADES[DEFAULT_UTILITIES[1]];
    if (this.el.menuSelectedWeaponName) this.el.menuSelectedWeaponName.textContent = p.name;
    this._setStepSummary('character', p.name);
    if (this.el.menuSelectedWeaponDesc) this.el.menuSelectedWeaponDesc.textContent = `${s.shortName || s.name} · ${m.shortName || m.name} · ${u0.name}/${u1.name}`;
    if (this.el.menuSelectedWeaponImg) this.el.menuSelectedWeaponImg.src = createWeaponIconDataURL(p.id);
    if (this.el.menuPickPrimary) this.el.menuPickPrimary.textContent = p.name;
    if (this.el.menuPickSecondary) this.el.menuPickSecondary.textContent = s.name;
    if (this.el.menuPickMelee) this.el.menuPickMelee.textContent = m.name;
    if (this.el.menuPickUtil0) this.el.menuPickUtil0.textContent = u0.name;
    if (this.el.menuPickUtil1) this.el.menuPickUtil1.textContent = u1.name;
  }

  _renderWeaponSelectGrid() {
    if (!this.el.weaponSelectGrid) return;
    const cat = this._weaponSelectCat || 'primary';
    this.el.weaponSelectTabs?.querySelectorAll('[data-start-cat]').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.startCat === cat);
    });
    this._updateMenuSelectedWeaponLabel();
    this.el.weaponSelectGrid.innerHTML = '';
    if (cat === 'utility') {
      for (const id of UTILITY_IDS) {
        const u = GRENADES[id];
        if (!u) continue;
        const slotIdx = this.selectedUtilities.indexOf(id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hub-card${slotIdx >= 0 ? ' selected' : ''}`;
        btn.dataset.startWeapon = id;

        const icon = createPixelEmoji(u.icon || '💣', 'util-card-icon');

        const name = document.createElement('span');
        name.className = 'hub-name';
        name.textContent = slotIdx >= 0 ? `[${slotIdx === 0 ? 'Q' : 'Z'}] ${u.name}` : u.name;

        const desc = document.createElement('span');
        desc.className = 'hub-desc';
        desc.textContent = u.summary || `${u.cooldown}s recarga`;

        btn.append(icon, name, desc);
        this.el.weaponSelectGrid.appendChild(btn);
      }
      return;
    }
    const currentId = this.selectedLoadout[cat];
    for (const id of (WEAPON_CATEGORIES[cat] || [])) {
      const w = WEAPONS[id];
      if (!w) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hub-card${currentId === id ? ' selected' : ''}`;
      btn.dataset.startWeapon = id;

      const img = document.createElement('img');
      img.src = createWeaponIconDataURL(id);
      img.alt = w.name;

      const name = document.createElement('span');
      name.className = 'hub-name';
      name.textContent = w.name;

      const desc = document.createElement('span');
      desc.className = 'hub-desc';
      desc.textContent = w.summary || '';

      btn.append(img, name, desc);
      this.el.weaponSelectGrid.appendChild(btn);
    }
  }

  _renderRulesCatalog() {
    if (!this.el.rulesCatalogGrid) return;
    const testRules = this._testRules;
    const entries = Object.entries(CHAOS_RULES).filter(([, rule]) => !testRules || rule.effects);
    if (this.el.rulesCatalogCount) {
      this.el.rulesCatalogCount.textContent = testRules ? `${testRules.size}/${entries.length} ATIVAS` : `${entries.length} REGRAS`;
    }
    this.el.testRuleActions.classList.toggle('hidden', !testRules);
    this.el.rulesCatalogSubtitle.textContent = testRules
      ? 'Clique nas regras para ligar ou desligar. O arsenal fica livre durante o teste.'
      : 'Conheça todas as regras que podem entrar na votação do modo Democracia';
    const filter = this._rulesCatalogFilter || 'ALL';
    const filtered = entries.filter(([, r]) => {
      if (filter === 'ALL') return true;
      return (r.tag || '').startsWith(filter);
    });

    const scroll = this.el.rulesCatalogGrid.scrollTop;
    this.el.rulesCatalogGrid.replaceChildren(...filtered.map(([id, rule]) => {
      const card = document.createElement(testRules ? 'button' : 'div');
      card.className = `rule-vote-card rule-catalog-card${rule.special ? ' is-special' : ''}`;
      if (testRules) {
        const active = testRules.has(id);
        card.type = 'button';
        card.dataset.testRule = id;
        card.classList.add('rule-catalog-toggle');
        card.classList.toggle('selected', active);
        card.setAttribute('aria-pressed', String(active));
      }
      card.style.setProperty('--rule-accent', rule.accent || '#a855f7');

      const iconBox = document.createElement('div');
      iconBox.className = 'rule-icon-box';
      iconBox.appendChild(createPixelEmoji(rule.icon || '⚡', 'rule-icon'));

      const body = document.createElement('div');
      body.className = 'rule-card-body';

      const topRow = document.createElement('div');
      topRow.className = 'rule-card-top';

      const title = document.createElement('strong');
      title.textContent = rule.name;

      const tag = document.createElement('span');
      tag.className = 'rule-tag-pill';
      tag.textContent = rule.tag || 'CAOS';

      topRow.append(title, tag);

      const desc = document.createElement('p');
      desc.className = 'rule-card-desc';
      desc.textContent = rule.description;

      body.append(topRow, desc);
      card.append(iconBox, body);
      return card;
    }));
    this.el.rulesCatalogGrid.scrollTop = scroll;
  }

  setTestRules(activeRules) {
    this._testRules = activeRules ? new Set(activeRules) : null;
    const infinite = this._testRules?.has('infinite_ammo') ?? false;
    if (this.el.btnTestInfiniteAmmo) {
      this.el.btnTestInfiniteAmmo.textContent = `Munição infinita: ${infinite ? 'ligada' : 'desligada'}`;
      this.el.btnTestInfiniteAmmo.setAttribute('aria-pressed', String(infinite));
    }
    // Fechada, a lista é montada na próxima abertura.
    if (this.isRulesCatalogOpen()) this._renderRulesCatalog();
  }

  openRulesCatalog() {
    this._renderRulesCatalog();
    this.el.rulesCatalogOverlay.classList.remove('hidden');
  }

  isRulesCatalogOpen() {
    return !this.el.rulesCatalogOverlay.classList.contains('hidden');
  }

  _updateMenuAppearanceLabel() {
    if (!this.el.menuSelectedOutfitName || !this.el.menuSelectedOutfitDesc) return;
    const outfit = COSMETICS.outfits[this.selectedAppearance.outfit] || COSMETICS.outfits.comum_urbano;
    const head = COSMETICS.headgears[this.selectedAppearance.headgear] || COSMETICS.headgears.none;
    const face = COSMETICS.faces[this.selectedAppearance.face] || COSMETICS.faces.none;
    const vest = COSMETICS.vests[this.selectedAppearance.vest] || COSMETICS.vests.none;
    const pants = COSMETICS.pants[this.selectedAppearance.pants] || COSMETICS.pants.none;
    this.el.menuSelectedOutfitName.textContent = outfit.name;
    const hair = COSMETICS.hairstyles[this.selectedAppearance.hairstyle] || COSMETICS.hairstyles.default;
    const extras = [pants.id !== 'none' ? pants.name : null, hair.id !== 'default' ? hair.name : null, head.id !== 'none' ? head.name : null, face.id !== 'none' ? face.name : null, vest.id !== 'none' ? vest.name : null].filter(Boolean);
    this.el.menuSelectedOutfitDesc.textContent = extras.length > 0 ? extras.join(' · ') : 'Visual padrão';
    if (this.el.menuSelectedOutfitImg) {
      this.el.menuSelectedOutfitImg.src = createCosmeticIconDataURL('outfit', outfit.id, outfit.previewColor, 'transparent',
        this.selectedAppearance.colors, skinInUseHex(this.selectedAppearance));
    }
  }

  _renderCustomizeGrid() {
    if (!this.el.custGrid) return;
    this.el.custGrid.innerHTML = '';
    const tab = this._custTab;
    this.el.custCosmeticNote?.classList.toggle('hidden', tab !== 'vest');
    const mapKey =
      tab === 'outfit' ? 'outfits' :
      tab === 'pants' ? 'pants' :
      tab === 'hairstyle' ? 'hairstyles' :
      tab === 'headgear' ? 'headgears' :
      tab === 'face' ? 'faces' :
      tab === 'vest' ? 'vests' : 'skinTones';
    const items = Object.values(COSMETICS[mapKey] || {});
    if (this.el.custColors) renderColorRows(this.el.custColors, tab, this.selectedAppearance);

    // Os ícones do rosto recebem a pele em uso, para a barba por fazer.
    const faceSkinHex = tab === 'face' ? skinInUseHex(this.selectedAppearance) : null;

    // Os ícones do cabelo partem da cor de cabelo da roupa.
    const outfitHair = COSMETICS.outfits[this.selectedAppearance.outfit]?.hairColor ?? 0x2b2118;
    const hairHex = tab === 'hairstyle' ? `#${outfitHair.toString(16).padStart(6, '0')}` : null;

    for (const item of items) {
      const active = this.selectedAppearance[tab] === item.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cust-card${active ? ' selected' : ''}`;
      btn.dataset.custValue = item.id;

      const iconUrl = createCosmeticIconDataURL(tab, item.id, faceSkinHex || hairHex || item.previewColor || item.hex || '#64748b',
        'transparent', active ? this.selectedAppearance.colors : null,
        skinInUseHex({ ...this.selectedAppearance, outfit: tab === 'outfit' ? item.id : this.selectedAppearance.outfit }));
      if (iconUrl) {
        const img = document.createElement('img');
        img.className = 'cust-icon';
        img.src = iconUrl;
        img.alt = item.name;
        btn.appendChild(img);
      }

      const info = document.createElement('div');
      info.className = 'cust-info';

      const title = document.createElement('strong');
      title.textContent = item.name;
      info.appendChild(title);

      if (item.desc) {
        const desc = document.createElement('small');
        desc.textContent = item.desc;
        info.appendChild(desc);
      }

      btn.appendChild(info);
      this.el.custGrid.appendChild(btn);
    }
  }

  _limitObjectiveOptions() {
    const fpsRoom = this.getRoomMode() === 'normal';
    const ctfRadio = this.el.menuScreen.querySelector('input[name="match-objective"][value="ctf"]');
    ctfRadio.disabled = fpsRoom;
    ctfRadio.closest('label').classList.toggle('hidden', fpsRoom);
    if (fpsRoom && ctfRadio.checked) this._checkRadio('match-objective', 'deathmatch');
  }

  _checkRadio(name, value) {
    for (const radio of this.el.menuScreen.querySelectorAll(`input[name="${name}"]`)) {
      radio.checked = radio.value === value;
    }
  }

  _restoreMatchChoices({ roomMode, matchObjective, teamSize, teamColor }) {
    const teams = savedTeamChoice({ teamSize, teamColor });
    this._checkRadio('team-size', teams.size);
    this._checkRadio('team-color', teams.colorId);
    this._checkRadio('room-mode', Object.hasOwn(ROOM_MODES, roomMode) ? roomMode : 'democracy');
    this._checkRadio('match-objective', Object.hasOwn(MATCH_OBJECTIVES, matchObjective) ? matchObjective : 'deathmatch');
  }

  _setStepSummary(stepId, text) {
    const summary = this.el.menuScreen.querySelector(`[data-step-summary="${stepId}"]`);
    if (summary) summary.textContent = text;
  }

  _updateMatchSummaries() {
    this._setStepSummary('room', ROOM_MODES[this.getRoomMode()].label);
    this._setStepSummary('objective', MATCH_OBJECTIVES[this.getMatchObjective()].label);
    const teamElements = { colorField: this.el.teamColorField, colorPreview: this.el.teamColorPreview,
      soloNote: this.el.teamSoloNote };
    this._setStepSummary('teams', renderTeamMenu(this.el.menuScreen, teamElements, this.getMatchObjective()));
  }

  _bindMenuSteps() {
    this.menuSteps = new MenuSteps({
      tabs: this.el.menuScreen.querySelectorAll('[data-menu-step]'),
      panels: this.el.menuScreen.querySelectorAll('[data-menu-panel]'),
      backButton: this.el.btnMenuBack,
      nextButton: this.el.btnMenuNext,
      finishButton: this.el.btnCreate,
    });
    const rememberChoice = () => {
      this._updateMatchSummaries();
      this._saveProfile();
    };
    for (const radio of this.el.menuScreen.querySelectorAll(
      'input[name="room-mode"], input[name="match-objective"], input[name="team-size"], input[name="team-color"]')) {
      radio.addEventListener('change', rememberChoice);
    }
    this._updateMatchSummaries();
  }

  _applyAppearanceChange() {
    this._saveProfile();
    this._updateMenuAppearanceLabel();
    this._renderCustomizeGrid();
    if (this._onAppearanceChange) this._onAppearanceChange(this.selectedAppearance);
  }

  showCustomize() {
    this._renderCustomizeGrid();
    this.el.menuScreen?.classList.add('hidden');
    this.el.customizeOverlay?.classList.remove('hidden');
    if (this._onCustomizeToggle) this._onCustomizeToggle(true, this.selectedAppearance);
  }

  hideCustomize() {
    this.el.customizeOverlay?.classList.add('hidden');
    this.el.menuScreen?.classList.remove('hidden');
    if (this._onCustomizeToggle) this._onCustomizeToggle(false, this.selectedAppearance);
  }

  joinRoom(code) {
    this._saveProfile();
    this._onJoinRoom({
      name: this.getPlayerName(),
      skinId: this.selectedSkin,
      appearance: { ...this.selectedAppearance },
      weaponId: this.selectedWeapon,
      code,
    });
  }

  _objectiveSuffix(objective) {
    if (objective === 'deathmatch') return '';
    return ` · ${objective === 'ctf' ? 'CTF' : MATCH_OBJECTIVES[objective].label}`;
  }

  _roomTitle(roomCode, modeLabel, objective) {
    const modePart = modeLabel ? ` · ${modeLabel}` : '';
    return `${roomCode}${modePart}${this._objectiveSuffix(objective)}`;
  }

  _bindSelectors() {
    this.el.playerName?.addEventListener('input', () => this._saveProfile());
    const updateChaosIntervalVisibility = () => {
      this.el.chaosIntervalField.classList.toggle('hidden', this.getRoomMode() !== 'chaos');
      this._limitObjectiveOptions();
    };
    for (const radio of this.el.menuScreen.querySelectorAll('input[name="room-mode"]')) {
      radio.addEventListener('change', updateChaosIntervalVisibility);
    }
    updateChaosIntervalVisibility();
    this.el.chaosIntervalInput.addEventListener('change', () => {
      this.el.chaosIntervalInput.value = String(this.getChaosIntervalSeconds());
      this._saveProfile();
    });
    this.el.matchDurationInput?.addEventListener('change', () => {
      this.setMatchDurationMinutes(this.el.matchDurationInput.value);
      this._saveProfile();
    });
    this.el.lobbyDurationInput?.addEventListener('change', () => {
      this.setMatchDurationMinutes(this.el.lobbyDurationInput.value);
      this._saveProfile();
      if (this._onMatchDurationChange) this._onMatchDurationChange(this.matchDurationMin);
    });

    this.el.btnOpenCustomize?.addEventListener('click', () => {
      this._appearanceBackup = { ...this.selectedAppearance };
      this.showCustomize();
    });

    this.el.btnCancelCustomize?.addEventListener('click', () => {
      if (this._appearanceBackup) {
        this.selectedAppearance = { ...this._appearanceBackup };
        this._saveProfile();
        this._updateMenuAppearanceLabel();
      }
      this.hideCustomize();
    });

    this.el.btnCloseCustomize?.addEventListener('click', () => {
      this._appearanceBackup = null;
      this._saveProfile();
      this.hideCustomize();
    });

    this.el.custTabs?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cust-tab]');
      if (!btn) return;
      this._custTab = btn.dataset.custTab;
      for (const t of this.el.custTabs.querySelectorAll('.hub-tab')) {
        t.classList.toggle('active', t === btn);
      }
      this._renderCustomizeGrid();
    });

    this.el.custGrid?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-cust-value]');
      if (!card) return;
      this.selectedAppearance = {
        ...this.selectedAppearance,
        [this._custTab]: card.dataset.custValue,
      };
      this._applyAppearanceChange();
    });

    this.el.custColors?.addEventListener('click', (e) => {
      const swatch = e.target.closest('[data-color-slot]');
      if (!swatch || swatch.disabled) return;
      const { colorSlot, colorValue } = swatch.dataset;
      this.selectedAppearance = {
        ...this.selectedAppearance,
        colors: { ...this.selectedAppearance.colors, [colorSlot]: colorValue },
      };
      this._applyAppearanceChange();
    });

    // Arrastar com mouse/toque ou scroll no palco de preview 3D para girar 360° à vontade
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    this.el.custPreviewStage?.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      this.el.custPreviewStage.setPointerCapture?.(e.pointerId);
    });
    this.el.custPreviewStage?.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (this._onPreviewRotate) this._onPreviewRotate(dx * 0.012, dy * 0.006);
    });
    const endDrag = () => { dragging = false; };
    this.el.custPreviewStage?.addEventListener('pointerup', endDrag);
    this.el.custPreviewStage?.addEventListener('pointercancel', endDrag);
    this.el.custPreviewStage?.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this._onPreviewZoom) this._onPreviewZoom(e.deltaY > 0 ? 0.25 : -0.25);
    }, { passive: false });

    this.el.customizeOverlay?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preview-angle]');
      if (btn && this._onPreviewSetAngle) {
        const a = btn.dataset.previewAngle;
        const yaw = a === 'front' ? Math.PI : a === 'side' ? Math.PI * 0.5 : 0;
        this._onPreviewSetAngle(yaw, false);
      }
    });
    this.el.btnPreviewAutoSpin?.addEventListener('click', () => {
      if (this._onPreviewSetAngle) this._onPreviewSetAngle(null, true);
    });

    // Menu dedicado de Escolha das 3 Armas + 2 Utilitárias Iniciais (Loadout)
    this.el.btnOpenWeaponSelect?.addEventListener('click', () => {
      this._weaponBackup = { ...this.selectedLoadout };
      this._utilitiesBackup = [...this.selectedUtilities];
      this._weaponSelectCat = 'primary';
      this._renderWeaponSelectGrid();
      this.el.weaponSelectOverlay?.classList.remove('hidden');
    });
    this.el.weaponSelectTabs?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-start-cat]');
      if (!tab) return;
      this._weaponSelectCat = tab.dataset.startCat;
      this._renderWeaponSelectGrid();
    });
    this.el.btnCancelWeaponSelect?.addEventListener('click', () => {
      if (this._weaponBackup) {
        this.selectedLoadout = { ...this._weaponBackup };
        this.selectedWeapon = this.selectedLoadout.primary;
      }
      if (this._utilitiesBackup) {
        this.selectedUtilities = [...this._utilitiesBackup];
      }
      this._saveProfile();
      this._updateMenuSelectedWeaponLabel();
      this.el.weaponSelectOverlay?.classList.add('hidden');
    });
    this.el.btnCloseWeaponSelect?.addEventListener('click', () => {
      this._weaponBackup = null;
      this._utilitiesBackup = null;
      this._saveProfile();
      this._updateMenuSelectedWeaponLabel();
      this.el.weaponSelectOverlay?.classList.add('hidden');
    });
    this.el.weaponSelectGrid?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-start-weapon]');
      if (!card) return;
      const cat = this._weaponSelectCat || 'primary';
      if (cat === 'utility') {
        this.selectedUtilities = this._pickUtility(this.selectedUtilities, card.dataset.startWeapon);
      } else {
        this.selectedLoadout[cat] = card.dataset.startWeapon;
        this.selectedWeapon = this.selectedLoadout.primary;
      }
      this._saveProfile();
      this._updateMenuSelectedWeaponLabel();
      this._renderWeaponSelectGrid();
    });

    // Aba dedicada para ver Todas as Regras de Caos
    const openRulesCatalog = () => this.openRulesCatalog();
    this.el.btnOpenRulesCatalog?.addEventListener('click', openRulesCatalog);
    this.el.btnPauseRulesCatalog?.addEventListener('click', openRulesCatalog);
    this.el.btnCloseRulesCatalog?.addEventListener('click', () => {
      this.el.rulesCatalogOverlay?.classList.add('hidden');
    });
    this.el.rulesCatalogTabs?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-rule-filter]');
      if (!tab) return;
      this._rulesCatalogFilter = tab.dataset.ruleFilter;
      this.el.rulesCatalogGrid.scrollTop = 0;
      for (const b of this.el.rulesCatalogTabs.querySelectorAll('.hub-tab')) {
        b.classList.toggle('active', b === tab);
      }
      this._renderRulesCatalog();
    });

    const openSettings = () => this.el.settingsOverlay.classList.remove('hidden');
    const closeSettings = () => this.el.settingsOverlay.classList.add('hidden');
    this.el.btnOpenSettings?.addEventListener('click', openSettings);
    this.el.btnPauseSettings?.addEventListener('click', openSettings);
    this.el.btnCloseSettings?.addEventListener('click', closeSettings);
  }

  bindCallbacks({
    onCreateRoom,
    onJoinRoom,
    onStartTestRange,
    onCustomizeToggle,
    onAppearanceChange,
    onPreviewRotate,
    onPreviewZoom,
    onPreviewSetAngle,
    onLobbyStartVote,
    onLobbyLeave,
    onMatchDurationChange,
    onMatchRematch,
    onCastNextMatch,
    onPlayAgain,
    onResume,
    onLeave,
    onToggleMusic,
    onSettingsChange,
    onSelectArsenalWeapon,
    onOpenArsenal,
    onCloseArsenal,
    onOpenMapVote,
    onCloseMapVote,
    onCastMapVote,
    onRequestRuleVote,
    onCastRuleVote,
    onChangeTestRules,
  }) {
    this._onCustomizeToggle = onCustomizeToggle;
    this._onAppearanceChange = onAppearanceChange;
    this._onPreviewRotate = onPreviewRotate;
    this._onPreviewZoom = onPreviewZoom;
    this._onPreviewSetAngle = onPreviewSetAngle;
    this._onMatchDurationChange = onMatchDurationChange;
    this._onJoinRoom = onJoinRoom;
    this.el.btnCreate.addEventListener('click', () => {
      this._saveProfile();
      onCreateRoom({
        name: this.getPlayerName(),
        skinId: this.selectedSkin,
        appearance: { ...this.selectedAppearance },
        weaponId: this.selectedWeapon,
        mode: this.getRoomMode(),
        objective: this.getMatchObjective(),
        teams: this.getTeamSettings(),
        matchMinutes: this.getMatchDurationMinutes(),
        chaosIntervalSeconds: this.getChaosIntervalSeconds(),
      });
    });

    this.el.btnTestRange?.addEventListener('click', () => {
      this._saveProfile();
      if (onStartTestRange) {
        onStartTestRange({
          name: this.getPlayerName(),
          skinId: this.selectedSkin,
          appearance: { ...this.selectedAppearance },
          weaponId: this.selectedWeapon,
        });
      }
    });

    const joinTypedCode = () => this.joinRoom(this.el.roomCodeInput.value.trim().toUpperCase());
    this.el.btnJoin.addEventListener('click', joinTypedCode);
    this.el.roomCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') joinTypedCode();
    });

    this.el.btnLobbyStartVote?.addEventListener('click', () => onLobbyStartVote && onLobbyStartVote());
    this.el.btnLobbyLeave?.addEventListener('click', () => onLobbyLeave && onLobbyLeave());
    this.el.btnVoteLeave?.addEventListener('click', () => onLobbyLeave && onLobbyLeave());
    this.el.btnMatchRematch?.addEventListener('click', () => onMatchRematch && onMatchRematch());
    this.nextMatch.bind({ onChoose: onCastNextMatch, onPlayAgain });
    this.el.btnMatchEndLeave?.addEventListener('click', () => onLobbyLeave && onLobbyLeave());
    this.el.btnLobbyCopyCode?.addEventListener('click', () => {
      this._copyText(this._currentRoomCode, this.el.lobbyStatus, 'Código copiado!');
    });
    this.el.btnLobbyCopyLink?.addEventListener('click', () => {
      const url = createRoomInviteUrl(window.location, this._currentRoomCode);
      this._copyText(url, this.el.lobbyStatus, 'Link de convite copiado!');
    });

    this.el.btnResume.addEventListener('click', () => onResume());
    this.el.btnLeave.addEventListener('click', () => onLeave());
    this.el.btnToggleMusic?.addEventListener('click', () => onToggleMusic && onToggleMusic());
    this.el.btnPauseArsenal?.addEventListener('click', () => onOpenArsenal && onOpenArsenal());
    this.el.btnCloseArsenal?.addEventListener('click', () => onCloseArsenal && onCloseArsenal());
    this.el.btnPauseMapVote?.addEventListener('click', () => onOpenMapVote && onOpenMapVote());
    this.el.btnPauseRuleVote.addEventListener('click', () => onRequestRuleVote?.());
    this.el.btnTestInfiniteAmmo?.addEventListener('click', () => onChangeTestRules?.('toggle', 'infinite_ammo'));
    this.el.testRuleActions.addEventListener('click', (e) => {
      const action = e.target.closest('[data-test-rule-action]')?.dataset.testRuleAction;
      if (action) onChangeTestRules?.(action);
    });
    this.el.rulesCatalogGrid.addEventListener('click', (e) => {
      const rule = e.target.closest('[data-test-rule]')?.dataset.testRule;
      if (rule) onChangeTestRules?.('toggle', rule);
    });
    this.el.ruleVoteGrid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-rule-slot]');
      if (card) onCastRuleVote?.(Number(card.dataset.ruleSlot));
    });
    this.el.btnCloseMapVote?.addEventListener('click', () => onCloseMapVote && onCloseMapVote());
    this.el.mapVoteGrid?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-vote-map]');
      if (!card || !onCastMapVote) return;
      onCastMapVote(card.dataset.voteMap);
    });

    this._onSelectLoadoutWeapon = onSelectArsenalWeapon;

    this.el.hubTabs?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-cat]');
      if (!tab) return;
      this._hubCategory = tab.dataset.cat;
      for (const btn of this.el.hubTabs.querySelectorAll('.hub-tab')) {
        btn.classList.toggle('active', btn === tab);
      }
      this.renderHubWeapons();
    });

    this.el.hubWeaponsGrid?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-hub-weapon]');
      if (!card) return;
      const cat = card.dataset.hubCat;
      const weaponId = card.dataset.hubWeapon;
      if (this._onSelectLoadoutWeapon) {
        this._onSelectLoadoutWeapon(cat, weaponId);
      }
    });

    this.renderHubWeapons();

    this.el.btnCopyCode.addEventListener('click', () => {
      this._copyText(this._currentRoomCode, this.el.btnCopyCode, 'COPIADO');
    });

    this.el.btnCopyLink.addEventListener('click', () => {
      const url = createRoomInviteUrl(window.location, this._currentRoomCode);
      this._copyText(url, this.el.pauseFeedback, 'Link copiado!');
    });

    // Configurações em tempo real
    const clampSens = (v, min = 0.1, max = 4.0, fallback = 1.0) => {
      const n = parseFloat(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
    };
    const syncSensDisplays = (sens, adsSens) => {
      const s = clampSens(sens, 0.1, 4.0, 1.0);
      const a = clampSens(adsSens, 0.2, 1.8, 1.0);
      if (this.el.setSensitivity) this.el.setSensitivity.value = String(s);
      if (this.el.setSensitivityNum && document.activeElement !== this.el.setSensitivityNum) {
        this.el.setSensitivityNum.value = s.toFixed(2);
      }
      if (this.el.valSensitivity) this.el.valSensitivity.textContent = `${s.toFixed(2)}x`;
      if (this.el.pauseSensitivity) this.el.pauseSensitivity.value = String(s);
      if (this.el.valPauseSensitivity) this.el.valPauseSensitivity.textContent = `${s.toFixed(2)}x`;
      if (this.el.setAdsSensitivity) this.el.setAdsSensitivity.value = String(a);
      if (this.el.valAdsSensitivity) this.el.valAdsSensitivity.textContent = `${a.toFixed(2)}x`;
      return { s, a };
    };
    const emitSettings = (overrideSens = null) => {
      const rawSens = overrideSens ?? this.el.setSensitivity?.value ?? 1.0;
      const rawAds = this.el.setAdsSensitivity?.value ?? 1.0;
      const { s: sens, a: adsSensitivity } = syncSensDisplays(rawSens, rawAds);
      const vol = parseInt(this.el.setVolume.value, 10) / 100;
      const sfxEnabled = this.el.setSfxEnabled ? this.el.setSfxEnabled.checked : true;
      const musicEnabled = this.el.setMusicEnabled ? this.el.setMusicEnabled.checked : true;
      const graphics = this.el.setGraphics.value;
      const autoFps = this.el.setAutoFps ? this.el.setAutoFps.checked : true;
      const debug = this.el.setDebug.checked;
      const menuTheme = normalizeMenuTheme(this.el.setMenuTheme?.value);
      this.el.valVolume.textContent = `${Math.round(vol * 100)}%`;
      if (onSettingsChange) {
        onSettingsChange({ sensitivity: sens, adsSensitivity, volume: vol, sfxEnabled, musicEnabled, graphics, autoFps, debug, menuTheme });
      }
    };

    this.el.setSensitivity?.addEventListener('input', () => emitSettings(this.el.setSensitivity.value));
    this.el.setSensitivityNum?.addEventListener('change', () => emitSettings(this.el.setSensitivityNum.value));
    this.el.pauseSensitivity?.addEventListener('input', () => emitSettings(this.el.pauseSensitivity.value));
    this.el.setAdsSensitivity?.addEventListener('input', () => emitSettings());
    this.el.setVolume?.addEventListener('input', () => emitSettings());
    this.el.setSfxEnabled?.addEventListener('change', () => emitSettings());
    this.el.setMusicEnabled?.addEventListener('change', () => emitSettings());
    this.el.setGraphics?.addEventListener('change', () => emitSettings());
    this.el.setAutoFps?.addEventListener('change', () => emitSettings());
    this.el.setDebug?.addEventListener('change', () => emitSettings());
    this.el.setMenuTheme?.addEventListener('change', () => emitSettings());
  }

  applySettingsToInputs({ sensitivity = 1.0, adsSensitivity = 1.0, volume, sfxEnabled = true, musicEnabled = true, graphics, autoFps = true, debug, menuTheme }) {
    const s = Math.max(0.1, Math.min(4.0, Number(sensitivity) || 1.0));
    const a = Math.max(0.2, Math.min(1.8, Number(adsSensitivity) || 1.0));
    if (this.el.setSensitivity) this.el.setSensitivity.value = String(s);
    if (this.el.setSensitivityNum) this.el.setSensitivityNum.value = s.toFixed(2);
    if (this.el.valSensitivity) this.el.valSensitivity.textContent = `${s.toFixed(2)}x`;
    if (this.el.pauseSensitivity) this.el.pauseSensitivity.value = String(s);
    if (this.el.valPauseSensitivity) this.el.valPauseSensitivity.textContent = `${s.toFixed(2)}x`;
    if (this.el.setAdsSensitivity) this.el.setAdsSensitivity.value = String(a);
    if (this.el.valAdsSensitivity) this.el.valAdsSensitivity.textContent = `${a.toFixed(2)}x`;
    if (this.el.setVolume) {
      this.el.setVolume.value = Math.round(volume * 100);
      this.el.valVolume.textContent = `${Math.round(volume * 100)}%`;
    }
    if (this.el.setSfxEnabled) {
      this.el.setSfxEnabled.checked = Boolean(sfxEnabled);
    }
    if (this.el.setMusicEnabled) {
      this.el.setMusicEnabled.checked = Boolean(musicEnabled);
    }
    this.setMusicEnabled(Boolean(musicEnabled));
    if (this.el.setGraphics) {
      this.el.setGraphics.value = graphics;
    }
    if (this.el.setMenuTheme) {
      this.el.setMenuTheme.value = normalizeMenuTheme(menuTheme);
    }
    if (this.el.setAutoFps) {
      this.el.setAutoFps.checked = Boolean(autoFps);
    }
    if (this.el.setDebug) {
      this.el.setDebug.checked = Boolean(debug);
    }
    this.setDebugVisible(Boolean(debug));
  }

  setDebugVisible(visible) {
    this.el.debugPanel?.classList.toggle('hidden', !visible);
    if (this.el.setDebug) {
      this.el.setDebug.checked = visible;
    }
  }

  updateDiagnostics({ fps, calls, triangles, pingMs }) {
    this.el.dbgFps.textContent = fps;
    this.el.dbgCalls.textContent = calls;
    this.el.dbgTris.textContent = triangles;
    this.el.dbgPing.textContent = pingMs !== null ? `${pingMs} ms` : '--';
  }

  getPlayerName() {
    const raw = this.el.playerName.value.trim();
    return raw || 'Jogador';
  }

  getRoomMode() {
    return this.el.menuScreen.querySelector('input[name="room-mode"]:checked').value;
  }

  getMatchObjective() {
    return this.el.menuScreen.querySelector('input[name="match-objective"]:checked').value;
  }

  getTeamSettings() {
    return normalizeTeamSettings(this.getMatchObjective(), readTeamChoice(this.el.menuScreen));
  }

  // A sala e a tela final usam o estado fora da partida; o placar do topo, não.
  updateTeams(teamState, localId, showScore = true) {
    this.teamState = teamState ?? null;
    renderHudTeamScore(this.el.hudTeamScore, showScore ? this.teamState : null, localId);
  }

  getChaosIntervalSeconds() {
    return normalizeChaosIntervalSeconds(this.el.chaosIntervalInput.value);
  }

  setMenuBusy(busy, message = '', isError = false) {
    if (this.invite?.active) {
      this.invite.setBusy(busy, message, isError);
      return;
    }
    this.el.btnCreate.disabled = busy;
    this.el.btnJoin.disabled = busy;
    this.el.menuStatus.textContent = message;
    this.el.menuStatus.classList.toggle('error', isError);
  }

  showMenu() {
    this._stopWatching();
    this.setPracticeChallenges(null);
    this.setTestRules(null);
    this.el.rulesCatalogOverlay.classList.add('hidden');
    this.el.menuScreen.classList.remove('hidden');
    this.el.lobbyOverlay?.classList.add('hidden');
    this.el.mapVoteOverlay?.classList.add('hidden');
    this.el.matchEndOverlay?.classList.add('hidden');
    this.el.hud.classList.add('hidden');
    this.el.pauseOverlay.classList.add('hidden');
    this.el.deathOverlay.classList.add('hidden');
    this.el.scoreboard.classList.add('hidden');
    this._applyLowHealthVisuals(100, 100);
  }

  showGame(roomCode, weaponConfig, mode = 'democracy', testMode = false, objective = 'deathmatch') {
    this.setPracticeChallenges(null);
    this._currentRoomCode = roomCode;
    this.el.hudRoomCode.textContent = this._roomTitle(roomCode, testMode ? 'Modo livre' : ROOM_MODES[mode]?.label, objective);
    this.el.pauseRoomCode.textContent = this.el.hudRoomCode.textContent;
    this.el.btnPauseRuleVote.classList.toggle('hidden', testMode || mode !== 'democracy' || objective === 'coup');
    this._keyLabel(this.el.btnPauseRulesCatalog).textContent = testMode ? 'Configurar Regras (T)' : 'Todas as Regras';
    this.setActiveWeapon(weaponConfig);
    this.el.menuScreen.classList.add('hidden');
    this.el.lobbyOverlay?.classList.add('hidden');
    this.el.mapVoteOverlay?.classList.add('hidden');
    this.el.matchEndOverlay?.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.el.deathOverlay.classList.add('hidden');
  }

  renderHubWeapons() {
    const grid = this.el.hubWeaponsGrid;
    if (!grid) return;
    const cat = this._hubCategory;
    grid.innerHTML = '';

    if (cat === 'utility') {
      const picks = this._sanitizeUtilities(this._hubUtilities);
      for (const id of UTILITY_IDS) {
        const u = GRENADES[id];
        if (!u) continue;
        const slotIdx = picks.indexOf(id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hub-card' + (slotIdx >= 0 ? ' selected' : '');
        btn.dataset.hubWeapon = id;
        btn.dataset.hubCat = 'utility';

        const icon = createPixelEmoji(u.icon || '💣', 'util-card-icon');

        const nameEl = document.createElement('span');
        nameEl.className = 'hub-name';
        nameEl.textContent = slotIdx >= 0 ? `[${slotIdx === 0 ? 'Q' : 'Z'}] ${u.name}` : u.name;

        const descEl = document.createElement('span');
        descEl.className = 'hub-desc';
        descEl.textContent = u.summary || `${u.cooldown}s recarga`;

        btn.append(icon, nameEl, descEl);
        grid.appendChild(btn);
      }
      return;
    }

    const ids = WEAPON_CATEGORIES[cat] || [];

    for (const id of ids) {
      const cfg = WEAPONS[id];
      if (!cfg) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hub-card' + (this._hubLoadout[cat] === id ? ' selected' : '');
      btn.dataset.hubWeapon = id;
      btn.dataset.hubCat = cat;
      const banned = this._bannedWeapons?.has(id);
      btn.disabled = Boolean(banned);

      const img = document.createElement('img');
      img.src = createWeaponIconDataURL(id);
      img.alt = cfg.name;

      const nameEl = document.createElement('span');
      nameEl.className = 'hub-name';
      nameEl.textContent = cfg.name;

      const descEl = document.createElement('span');
      descEl.className = 'hub-desc';
      descEl.textContent = banned ? 'BANIDA NESTE MAPA' : cfg.summary || '';

      btn.append(img, nameEl, descEl);
      grid.appendChild(btn);
    }
  }

  updateHubDraft(draft, utilities = null) {
    this._hubLoadout = { ...draft };
    if (utilities) this._hubUtilities = this._sanitizeUtilities(utilities);
    const pCfg = WEAPONS[draft.primary];
    const sCfg = WEAPONS[draft.secondary];
    const mCfg = WEAPONS[draft.melee];
    const u0 = GRENADES[this._hubUtilities[0]] || GRENADES[DEFAULT_UTILITIES[0]];
    const u1 = GRENADES[this._hubUtilities[1]] || GRENADES[DEFAULT_UTILITIES[1]];
    if (this.el.hubPickPrimary && pCfg) this.el.hubPickPrimary.textContent = pCfg.name;
    if (this.el.hubPickSecondary && sCfg) this.el.hubPickSecondary.textContent = sCfg.name;
    if (this.el.hubPickMelee && mCfg) this.el.hubPickMelee.textContent = mCfg.name;
    if (this.el.hubPickUtil0 && u0) this.el.hubPickUtil0.textContent = u0.name;
    if (this.el.hubPickUtil1 && u1) this.el.hubPickUtil1.textContent = u1.name;
    this.renderHubWeapons();
  }

  updateLoadoutDisplay(loadout, activeCategory, utilities = null) {
    this._hubLoadout = { ...loadout };
    if (utilities) {
      this._hubUtilities = this._sanitizeUtilities(utilities);
      this._equippedUtilities = [...this._hubUtilities];
    }
    const pCfg = WEAPONS[loadout.primary];
    const sCfg = WEAPONS[loadout.secondary];
    const mCfg = WEAPONS[loadout.melee];
    const u0 = GRENADES[this._equippedUtilities[0]] || GRENADES[DEFAULT_UTILITIES[0]];
    const u1 = GRENADES[this._equippedUtilities[1]] || GRENADES[DEFAULT_UTILITIES[1]];

    if (this.el.hubPickPrimary && pCfg) this.el.hubPickPrimary.textContent = pCfg.name;
    if (this.el.hubPickSecondary && sCfg) this.el.hubPickSecondary.textContent = sCfg.name;
    if (this.el.hubPickMelee && mCfg) this.el.hubPickMelee.textContent = mCfg.name;
    if (this.el.hubPickUtil0 && u0) this.el.hubPickUtil0.textContent = u0.name;
    if (this.el.hubPickUtil1 && u1) this.el.hubPickUtil1.textContent = u1.name;

    if (this.el.weaponSlots) {
      const map = { primary: `1 ${pCfg?.shortName || ''}`, secondary: `2 ${sCfg?.shortName || ''}`, melee: `3 ${mCfg?.shortName || ''}` };
      for (const el of this.el.weaponSlots.querySelectorAll('[data-loadout-slot]')) {
        const slotCat = el.dataset.loadoutSlot;
        el.textContent = map[slotCat] || '';
        el.classList.toggle('active', slotCat === activeCategory);
      }
    }
    this.renderHubWeapons();
  }

  setBannedWeapons(ids) {
    this._bannedWeapons = ids;
    this.renderHubWeapons();
  }

  updateWeaponSwitch(remainingMs, restricted, restrictedLabel = 'Arma imposta pela votação') {
    const seconds = Math.ceil(remainingMs / 1000);
    const label = restricted ? restrictedLabel : seconds ? `[M] Arsenal em ${seconds}s` : '[M] Alterar arsenal';
    if (this.el.hudLoadoutHint.textContent === label) return;
    this.el.hudLoadoutHint.classList.remove('hidden');
    this.el.hudLoadoutHint.textContent = label;
    this.el.hubTimer.textContent = seconds ? `${seconds}s` : 'LIBERADO';
    this.el.btnPauseArsenal.disabled = restricted || seconds > 0;
  }

  setChaosWeaponRestriction(active) {
    this.el.weaponSlots.classList.toggle('hidden', active);
    document.getElementById('hud-util-slots').classList.toggle('hidden', active);
  }

  setActiveWeapon(weaponConfig) {
    this.el.weaponName.textContent = weaponConfig.name;
    const isMelee = Boolean(weaponConfig.melee);
    if (this.el.ammoReserve) {
      this.el.ammoReserve.classList.toggle('hidden', isMelee);
    }
    if (this.el.skillWrap) {
      this.el.skillWrap.classList.toggle('hidden', !isMelee);
      if (isMelee && weaponConfig.skill) {
        this.el.skillName.textContent = `[DIR] ${weaponConfig.skill.name}`;
      }
    }
    this._lastAmmo = null;
    this._setWeaponSpriteState(weaponConfig.id, false);
  }

  updateMeleeHud(skillRemaining = 0, skillCooldown = 1, battery = null) {
    if (battery) {
      const pct = battery.infinite ? '∞' : `${Math.max(0, Math.round((battery.ammo / Math.max(1, battery.magSize)) * 100))}%`;
      const label = `🔋 ${pct}`;
      if (this._lastAmmo !== label) {
        this._lastAmmo = label;
        this.el.ammo.textContent = label;
      }
      const resLabel = battery.reloading ? 'TROCANDO' : 'BATERIA';
      if (this._lastAmmoReserve !== resLabel) {
        this._lastAmmoReserve = resLabel;
        this.el.ammoReserve.textContent = `/ ${resLabel}`;
      }
      if (this._lastReloading !== battery.reloading) {
        this._lastReloading = battery.reloading;
        this.el.reloadWrap.classList.toggle('hidden', !battery.reloading);
      }
      if (battery.reloading) {
        const rPct = Math.min(100, Math.round((battery.reloadProgress || 0) * 100));
        if (rPct !== this._lastReloadPct) {
          this._lastReloadPct = rPct;
          this.el.reloadBar.style.width = `${rPct}%`;
        }
      }
    } else {
      if (this._lastAmmo !== 'MELEE') {
        this._lastAmmo = 'MELEE';
        this.el.ammo.textContent = 'MELEE';
      }
      if (this._lastReloading !== false) {
        this._lastReloading = false;
        this.el.reloadWrap.classList.add('hidden');
      }
    }
    if (!this.el.skillState || !this.el.skillBar) return;
    const ready = skillRemaining <= 0.01;
    this.el.skillState.textContent = ready ? 'PRONTA' : `${skillRemaining.toFixed(1)}s`;
    const pct = ready ? 100 : Math.max(0, Math.min(100, (1 - skillRemaining / skillCooldown) * 100));
    this.el.skillBar.style.width = `${pct.toFixed(0)}%`;
    this.el.skillBar.style.background = ready ? '#38bdf8' : '#64748b';
  }

  setScoped(scoped) {
    this.el.sniperScope?.classList.toggle('hidden', !scoped);
    this.el.crosshair?.classList.toggle('hidden', scoped);
  }

  setBazookaSight(visible) {
    this.el.bazookaSight?.classList.toggle('hidden', !visible);
  }

  setArsenalVisible(visible) {
    this.el.arsenalOverlay?.classList.toggle('hidden', !visible);
  }

  showLobby(roomCode, isHost, mode = 'democracy', matchMinutes = null, objective = 'deathmatch') {
    this.invite?.close();
    this._currentRoomCode = roomCode;
    this.el.menuScreen.classList.add('hidden');
    this.el.customizeOverlay?.classList.add('hidden');
    this.el.matchEndOverlay?.classList.add('hidden');
    this.el.hud.classList.add('hidden');
    this.el.pauseOverlay.classList.add('hidden');
    this.el.deathOverlay.classList.add('hidden');
    this.el.mapVoteOverlay?.classList.add('hidden');
    this.el.lobbyOverlay?.classList.remove('hidden');
    this._lobbyTitle = this._roomTitle(roomCode, ROOM_MODES[mode]?.label, objective);
    if (this.el.lobbyRoomCode) this.el.lobbyRoomCode.textContent = this._lobbyTitle;
    if (matchMinutes != null) this.setMatchDurationMinutes(matchMinutes);
    if (this.el.lobbyDurationInput) this.el.lobbyDurationInput.disabled = !isHost;
    if (this.el.btnLobbyStartVote) {
      this.el.btnLobbyStartVote.classList.toggle('hidden', !isHost);
    }
    if (this.el.lobbyStatus) {
      this.el.lobbyStatus.textContent = isHost
        ? 'Você é o Host. Quando todos entrarem, clique para iniciar a votação de mapa.'
        : 'Conectado! Aguardando o Host iniciar a votação de mapa...';
    }
  }

  hideLobby() {
    this.el.lobbyOverlay?.classList.add('hidden');
  }

  updateLobbyPlayers(players, localId, hostId) {
    if (!this.el.lobbyPlayersList) return;
    const list = [...players];
    if (this.el.lobbyPlayerCount) {
      this.el.lobbyPlayerCount.textContent = String(list.length);
    }
    this.el.lobbyPlayersList.innerHTML = '';

    const createRow = (p) => this._createLobbyRow(p, localId, hostId);
    const teams = this.teamState;
    if (!teams) {
      for (const p of list) this.el.lobbyPlayersList.appendChild(createRow(p));
      return;
    }
    if (this.el.lobbyRoomCode) this.el.lobbyRoomCode.textContent = `${this._lobbyTitle} · ${teams.size} x ${teams.size}`;
    appendLobbyTeams(this.el.lobbyPlayersList, groupByTeam(list, teams, localId), teams, createRow);
  }

  _createLobbyRow(p, localId, hostId) {
    const app = normalizeAppearance(p.appearance);
    const outfit = COSMETICS.outfits[app.outfit];

    const row = document.createElement('div');
    row.className = `lobby-player-row${p.id === localId ? ' is-local' : ''}`;

    const icon = document.createElement('img');
    icon.className = 'lobby-player-icon';
    icon.src = createCosmeticIconDataURL('outfit', outfit.id, outfit.previewColor, 'transparent', app.colors, skinInUseHex(app));
    icon.alt = p.name;

    const name = document.createElement('strong');
    name.textContent = p.name;

    const tags = document.createElement('div');
    tags.className = 'lobby-player-tags';
    if (p.id === hostId) {
      const b = document.createElement('span');
      b.className = 'lobby-tag lobby-tag-host';
      b.textContent = 'HOST';
      tags.appendChild(b);
    }
    if (p.id === localId) {
      const b = document.createElement('span');
      b.className = 'lobby-tag lobby-tag-you';
      b.textContent = 'VOCÊ';
      tags.appendChild(b);
    }

    row.append(icon, name, tags);
    return row;
  }

  setMapVoteVisible(visible, allowClose = true) {
    this.el.mapVoteOverlay?.classList.toggle('hidden', !visible);
    if (this.el.btnCloseMapVote) {
      this.el.btnCloseMapVote.classList.toggle('hidden', !allowClose);
    }
    if (this.el.btnVoteLeave) {
      this.el.btnVoteLeave.classList.toggle('hidden', allowClose);
    }
  }

  _getMapOptions() {
    const opts = PLAYABLE_MAP_IDS.map((id) => {
      const m = MAPS[id];
      return {
        id,
        name: m.name,
        summary: m.summary || `${m.size}×${m.size}`,
        accent: `#${(m.skyColor ?? 0x3b4248).toString(16).padStart(6, '0')}`,
      };
    });
    opts.push({
      id: 'random',
      name: '🎲 Aleatório (Random)',
      summary: `Sorteia entre os ${PLAYABLE_MAP_IDS.length} mapas`,
      accent: '#f59e0b',
    });
    return opts;
  }

  _updateMenuSelectedMapLabel() {
    if (!this.el.menuSelectedMapName || !this.el.menuSelectedMapDesc) return;
    if (this.el.menuSelectedMapImg) {
      this.el.menuSelectedMapImg.src = createMapPreviewDataURL(this.selectedMap);
    }
    if (this.selectedMap === 'random') {
      this.el.menuSelectedMapName.textContent = '🎲 Aleatório (Random)';
      this.el.menuSelectedMapDesc.textContent = `Sorteia entre os ${PLAYABLE_MAP_IDS.length} mapas`;
      return;
    }
    const m = MAPS[this.selectedMap] || MAPS.arena_01;
    this.el.menuSelectedMapName.textContent = m.name;
    this.el.menuSelectedMapDesc.textContent = m.summary || `${m.size}×${m.size}`;
  }

  _renderMapSelectGrid() {
    if (!this.el.mapSelectGrid) return;
    this._updateMenuSelectedMapLabel();
    this.el.mapSelectGrid.innerHTML = '';

    for (const opt of this._getMapOptions()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-card${this.selectedMap === opt.id ? ' selected' : ''}`;
      btn.dataset.mapOption = opt.id;

      const thumb = document.createElement('img');
      thumb.className = 'map-card-thumb';
      thumb.src = createMapPreviewDataURL(opt.id);
      thumb.alt = opt.name;

      const title = document.createElement('strong');
      title.textContent = opt.name;

      const desc = document.createElement('small');
      desc.textContent = opt.summary;

      btn.append(thumb, title, desc);
      this.el.mapSelectGrid.appendChild(btn);
    }
  }

  updateMapVoteTimer(remaining) {
    if (this.el.mapVoteTimer) {
      this.el.mapVoteTimer.textContent = `${Math.max(0, remaining).toFixed(1)}s`;
    }
  }

  updateMapVote(counts, myVote, remaining, currentMapId, totalPlayers, secret = false, voteTotal = 0) {
    this.updateMapVoteTimer(remaining);
    if (!this.el.mapVoteGrid) return;

    const totalVotes = Object.values(counts || {}).reduce((acc, v) => acc + v, 0);
    this.el.mapVoteGrid.innerHTML = '';

    for (const opt of this._getMapOptions()) {
      const votes = counts?.[opt.id] || 0;
      const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-card map-vote-card';
      if (myVote === opt.id) btn.classList.add('selected');
      if (opt.id === currentMapId) btn.classList.add('current-map');
      btn.dataset.voteMap = opt.id;

      const thumb = document.createElement('img');
      thumb.className = 'map-card-thumb';
      thumb.src = createMapPreviewDataURL(opt.id);
      thumb.alt = opt.name;

      const head = document.createElement('div');
      head.className = 'map-card-head';

      const title = document.createElement('strong');
      title.textContent = opt.name;

      const badge = document.createElement('span');
      badge.className = 'map-vote-count';
      badge.textContent = `${votes} ${votes === 1 ? 'voto' : 'votos'}`;

      head.append(title);

      const mine = document.createElement('span');
      mine.className = 'my-vote';
      mine.textContent = 'SEU VOTO';

      const desc = document.createElement('small');
      desc.textContent = opt.id === currentMapId ? `${opt.summary} · Atual` : opt.summary;

      const barBg = document.createElement('div');
      barBg.className = 'map-vote-bar-bg';
      const barFill = document.createElement('div');
      barFill.className = 'map-vote-bar-fill';
      barFill.style.width = `${pct}%`;
      barBg.appendChild(barFill);

      btn.append(thumb, head, desc);
      if (myVote === opt.id) btn.append(mine);
      if (!secret) {
        const voteRow = document.createElement('div');
        voteRow.className = 'map-vote-row';
        voteRow.append(barBg, badge);
        btn.append(voteRow);
      }
      this.el.mapVoteGrid.appendChild(btn);
    }

    if (this.el.mapVoteStatus) {
      this.el.mapVoteStatus.textContent = `${secret ? voteTotal : totalVotes} / ${Math.max(1, totalPlayers)} jogadores votaram`;
    }
  }

  _setWeaponSpriteState(weaponId, firing) {
    const key = `${weaponId}:${firing ? '1' : '0'}`;
    if (key === this._currentSpriteKey) return;
    this._currentSpriteKey = key;
    const set = this._weaponSprites[weaponId] || this._weaponSprites.smg;
    if (this.el.weaponSprite) {
      this.el.weaponSprite.src = firing ? set.fire : set.idle;
    }
  }

  updateWeaponSprite() {
    // Agora a arma em 1ª pessoa é renderizada como pixel-art 64px extrudada em 3D (estilo Minecraft) na câmera.
    if (this.el.weaponSprite) {
      this.el.weaponSprite.style.visibility = 'hidden';
    }
  }

  setMusicEnabled(enabled) {
    if (this.el.btnToggleMusic) {
      this._keyLabel(this.el.btnToggleMusic).textContent = enabled ? 'Música: Ligada (N)' : 'Música: Desligada (N)';
    }
    if (this.el.setMusicEnabled) {
      this.el.setMusicEnabled.checked = Boolean(enabled);
    }
  }

  setSpawnProtection(active, remainingSec = 0) {
    this.el.hudSpawnShield?.classList.toggle('hidden', !active);
    this.el.spawnShieldOverlay?.classList.toggle('hidden', !active);
    if (active && this.el.hudSpawnShield) {
      this.el.hudSpawnShield.textContent = `ESCUDO DE PROTEÇÃO · ${Math.max(0, remainingSec).toFixed(1)}s`;
    }
  }

  setFlashBlind(opacity) {
    if (this.el.flashbangOverlay) {
      this.el.flashbangOverlay.style.opacity = Math.max(0, Math.min(1, opacity)).toFixed(3);
    }
  }

  updateGrenadeCooldowns(cooldowns, infinite = false, equippedUtilities = null) {
    if (equippedUtilities) {
      this._equippedUtilities = this._sanitizeUtilities(equippedUtilities);
    }
    const keys = ['Q', 'Z'];
    const slots = [
      { idx: 0, slot: this.el.utilSlot0, nameEl: this.el.utilSlot0Name, label: this.el.utilSlot0Cd },
      { idx: 1, slot: this.el.utilSlot1, nameEl: this.el.utilSlot1Name, label: this.el.utilSlot1Cd },
    ];
    for (const item of slots) {
      if (!item.slot || !item.label) continue;
      const utilId = this._equippedUtilities[item.idx] || DEFAULT_UTILITIES[item.idx];
      const cfg = GRENADES[utilId];
      const title = `[${keys[item.idx]}] ${(cfg?.name || utilId).toUpperCase()}`;
      if (item.nameEl && item.nameEl.textContent !== title) {
        item.nameEl.textContent = title;
      }
      const rem = cooldowns[utilId] || 0;
      const ready = infinite || rem <= 0.05;
      const text = infinite ? '∞' : ready ? 'PRONTA' : `${Math.ceil(rem)}s`;
      const cacheKey = `${item.idx}:${utilId}`;
      if (this._lastUtilText[cacheKey] !== text) {
        this._lastUtilText[cacheKey] = text;
        item.label.textContent = text;
        item.slot.classList.toggle('ready', ready);
      }
    }
  }

  setGlued(active) {
    if (this._lastGlued === active) return;
    this._lastGlued = active;
    this.el.gluedStatus.classList.toggle('hidden', !active);
  }

  setOverdrive(remainingMs) {
    const seconds = Math.ceil(remainingMs / 1000);
    if (this._lastOverdrive === seconds) return;
    this._lastOverdrive = seconds;
    this.el.overdriveStatus.classList.toggle('hidden', seconds === 0);
    if (seconds) this.el.overdriveStatus.textContent = `⚡ TURBO FORÇADO · ${seconds}s`;
  }

  setRuleVoteState(state, localId) {
    const open = Boolean(state?.options.length);
    this.el.ruleVoteOverlay.classList.toggle('hidden', !open);
    this.el.hudRuleState.classList.toggle('hidden', !state);
    this._ruleVoteClockKey = null;
    if (!state) return;
    this.el.hudRuleTimerLabel.textContent = state.stage === 'automatic' ? 'Próxima regra em' : '[T] Chamar votação · Próxima em';

    // HUD de regras ativas com ícones e pílulas coloridas bem visíveis
    this.el.hudRuleActive.innerHTML = '';
    if (state.accumulating) {
      const accPill = document.createElement('span');
      accPill.className = 'rule-hud-pill is-special';
      accPill.textContent = '📚 ACÚMULO ATIVO';
      this.el.hudRuleActive.appendChild(accPill);
    }
    if (state.activeRules.length === 0 && !state.accumulating) {
      const empty = document.createElement('span');
      empty.className = 'rule-hud-empty';
      empty.textContent = '⚖️ Sem regra de caos ativa';
      this.el.hudRuleActive.appendChild(empty);
    } else {
      for (const id of new Set(state.activeRules)) {
        const r = CHAOS_RULES[id];
        if (!r) continue;
        const pill = document.createElement('span');
        pill.className = 'rule-hud-pill';
        pill.style.borderColor = r.accent || '#c084fc';
        const stacks = state.activeRules.filter((active) => active === id).length;
        pill.textContent = `${r.icon || '⚡'} ${r.name}${stacks > 1 ? ` ×${stacks}` : ''}`;
        this.el.hudRuleActive.appendChild(pill);
      }
    }

    const result = state.result;
    const bans = state.bannedWeapons.map((id) => WEAPONS[id].name);
    let resultText = '';
    if (result) {
      const { stage, winner, tie, mystery } = result;
      if (!winner) resultText = 'Sem decisão · Tudo mantido';
      else if (stage === BAN_WEAPON || CHAOS_RULES[winner]) {
        const label = stage === BAN_WEAPON ? '🚫 Banida' : stage === REMOVE_RULE ? '🗑️ Removida'
          : mystery ? '❔ Sorteada' : stage === 'automatic' ? '⚡ Nova regra' : '🏆 Ativada';
        const rObj = stage === BAN_WEAPON ? WEAPONS[winner] : CHAOS_RULES[winner];
        const name = stage === BAN_WEAPON ? rObj.name : `${rObj.icon || ''} ${rObj.name}`.trim();
        resultText = `${label}: ${name}${tie ? ' (sorteio)' : ''}`;
      }
    }
    this.el.hudRuleResult.textContent = [resultText, bans.length ? `🚫 Banidas: ${bans.join(', ')}` : ''].filter(Boolean).join(' · ');
    if (!open) return;

    const votes = new Map(state.votes);
    const banStage = state.stage === BAN_WEAPON;
    const catalogStage = state.stage === CHOOSE_RULE;
    this.el.ruleVoteTitle.textContent = banStage
      ? '🚫 QUAL ARMA VAI SER BANIDA?'
      : state.stage === REMOVE_RULE
        ? '🗑️ QUAL REGRA VAI CAIR?'
        : catalogStage ? '📜 ESCOLHER QUALQUER REGRA' : '⚖️ VOTAÇÃO DE CAOS';
    const previousScroll = this._lastRuleBallotId === state.id ? this.el.ruleVoteGrid.scrollTop : 0;
    this._lastRuleBallotId = state.id;
    const picked = votes.get(localId);
    const totalVotes = state.totalVotes ?? votes.size;
    const hint = catalogStage ? ' · Role o catálogo e clique em uma regra' : ' · Clique ou aperte 1–4 para votar';
    this.el.ruleVoteStatus.textContent = `${totalVotes}/${state.eligibleCount} votaram${picked ? ' · Seu voto foi registrado' : hint}`;
    this.el.ruleVoteGrid.replaceChildren(...state.options.map((id, index) => {
      const rule = banStage ? WEAPONS[id] : CHAOS_RULES[id];
      // Id de outra versão do jogo: sem cartão, mas os outros mantêm o número da tecla.
      if (!rule) return null;
      const accent = banStage ? '#ef4444' : (rule.accent || '#a855f7');

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rule-vote-card';
      if (id === picked) button.classList.add('selected');
      if (rule.special) button.classList.add('is-special');
      button.style.setProperty('--rule-accent', accent);
      button.dataset.ruleSlot = index;
      button.disabled = Boolean(picked);

      // Ícone grande em destaque à esquerda (ou imagem da arma no estágio de banimento)
      const iconBox = document.createElement('div');
      iconBox.className = 'rule-icon-box';
      if (banStage) {
        const img = document.createElement('img');
        img.className = 'rule-weapon-thumb';
        img.src = createWeaponIconDataURL(id);
        img.alt = rule.name;
        iconBox.appendChild(img);
      } else {
        iconBox.appendChild(createPixelEmoji(rule.icon || '⚡', 'rule-icon'));
      }

      const body = document.createElement('div');
      body.className = 'rule-card-body';

      const topRow = document.createElement('div');
      topRow.className = 'rule-card-top';

      const keyBadge = document.createElement('span');
      keyBadge.className = 'rule-key-badge';
      keyBadge.textContent = index < 4 ? String(index + 1) : '';

      const title = document.createElement('strong');
      title.textContent = rule.name;

      const tag = document.createElement('span');
      tag.className = 'rule-tag-pill';
      tag.textContent = banStage ? 'BANIR' : (rule.tag || 'CAOS');

      topRow.append(title, tag);

      const description = document.createElement('p');
      description.className = 'rule-card-desc';
      description.textContent = banStage ? rule.summary : rule.description;

      const foot = document.createElement('div');
      foot.className = 'rule-card-foot';

      const votesLabel = document.createElement('small');
      votesLabel.textContent = id === picked ? 'SEU VOTO' : state.activeRules.includes(id) ? 'Já ativa' : 'Votos ocultos';
      votesLabel.classList.toggle('my-vote', id === picked);
      foot.append(votesLabel);
      body.append(topRow, description, foot);
      if (index < 4) button.append(keyBadge);
      button.append(iconBox, body);
      return button;
    }).filter(Boolean));
    this.el.ruleVoteGrid.scrollTop = previousScroll;
  }

  updateRuleVoteClock(remainingMs) {
    const seconds = Math.ceil(remainingMs / 1000);
    if (this._ruleVoteClockKey === seconds) return;
    this._ruleVoteClockKey = seconds;
    this.el.ruleVoteTimer.textContent = `${seconds}s`;
    this.el.hudRuleTimer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  updateMatchTimer(remainingSec, visible = true) {
    const el = this.el.hudMatchTimer;
    if (!el) return;
    el.classList.toggle('hidden', !visible);
    if (!visible) return;
    const secs = Math.max(0, Math.ceil(remainingSec));
    if (this._lastMatchTimerSec === secs) return;
    this._lastMatchTimerSec = secs;
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    el.textContent = `${mm}:${ss}`;
    el.classList.toggle('is-warn', secs <= 60 && secs > 15);
    el.classList.toggle('is-urgent', secs <= 15);
  }

  showMatchEnd(rankings, localId, isHost, objective = 'deathmatch', winnerId = null, teamResult = null) {
    if (!this.el.matchEndOverlay) return;
    this.el.pauseOverlay?.classList.add('hidden');
    this.el.deathOverlay?.classList.add('hidden');
    this.el.arsenalOverlay?.classList.add('hidden');
    this.el.ruleVoteOverlay?.classList.add('hidden');
    this.el.mapVoteOverlay?.classList.add('hidden');
    this.el.rulesCatalogOverlay?.classList.add('hidden');
    this.el.weaponSelectOverlay?.classList.add('hidden');
    this.el.settingsOverlay?.classList.add('hidden');
    this.el.scoreboardOverlay?.classList.add('hidden');
    this.el.matchEndOverlay.classList.remove('hidden');

    const list = Array.isArray(rankings) ? rankings : [];
    const top = list[0];
    const second = list[1];
    const ctf = objective === 'ctf';
    const { scoreLabel: column } = MATCH_OBJECTIVES[objective];
    const scoreKey = ctf ? 'flagPoints' : 'objectiveScore';
    this.el.flagFinalColumn.classList.toggle('hidden', !column);
    if (column) this.el.flagFinalColumn.textContent = column;
    const isTie = top && second && (!column || top[scoreKey] === second[scoreKey]) &&
      top.kills === second.kills && top.deaths === second.deaths && (top.damageDealt || 0) === (second.damageDealt || 0);
    const scoreLabel = (p) => {
      if (ctf) return `${p.flagPoints ?? 0} pontos de bandeira · ${p.kills} kills`;
      if (column) return `${p.objectiveScore ?? 0} ${column.toLowerCase()} · ${p.kills} kills`;
      return `${p.kills} kills · ${Math.round(p.damageDealt || 0)} dano`;
    };
    if (this.el.matchEndWinner) {
      this.el.matchEndWinner.textContent = !top
        ? 'Partida encerrada'
        : isTie
          ? `🤝 Empate! (${scoreLabel(top)})`
          : `🏆 Vencedor: ${top.name} (${scoreLabel(top)})`;
    }
    const teams = teamResult && this.teamState;
    if (teams && this.el.matchEndWinner) this.el.matchEndWinner.textContent = describeTeamResult(teams, teamResult);

    if (this.el.matchEndBody) {
      this.el.matchEndBody.innerHTML = '';
      const createRow = (p) => {
        const idx = list.indexOf(p);
        const tr = document.createElement('tr');
        if (p.id === localId) tr.className = 'local-row';
        const tdRank = document.createElement('td');
        tdRank.textContent = `#${idx + 1}`;
        const tdName = document.createElement('td');
        tdName.textContent = p.id === localId ? `${p.name} (você)` : p.name;
        const tdKills = document.createElement('td');
        tdKills.textContent = p.kills;
        const tdDmg = document.createElement('td');
        tdDmg.textContent = Math.round(p.damageDealt || 0);
        const tdDeaths = document.createElement('td');
        tdDeaths.textContent = p.deaths;
        tr.append(tdRank, tdName);
        if (column) {
          const tdFlag = document.createElement('td');
          tdFlag.textContent = p[scoreKey] ?? 0;
          tr.append(tdFlag);
        }
        tr.append(tdKills, tdDmg, tdDeaths);
        return tr;
      };
      if (teams) this._appendMatchEndTeams(list, teamResult, localId, column ? 6 : 5, createRow);
      else for (const p of list) this.el.matchEndBody.appendChild(createRow(p));
    }

    if (this.el.btnMatchRematch) {
      this.el.btnMatchRematch.classList.toggle('hidden', !isHost);
    }
    if (this.el.matchEndStatus) {
      let reason = winnerId ? 'Gun Game concluído!' : 'Tempo esgotado!';
      if (objective === 'coup') reason = 'Golpe de Estado concluído!';
      this.el.matchEndStatus.textContent = isHost
        ? `${reason} Vote na próxima partida. Começar agora encerra a votação.`
        : `${reason} Vote na próxima partida.`;
    }
  }

  _appendMatchEndTeams(list, teamResult, localId, columnCount, createRow) {
    const groups = groupByTeam(list, this.teamState, localId)
      .map((group) => ({ ...group, points: teamResult.points[group.team] }));
    groups.sort((a, b) => Number(b.team === teamResult.winnerTeam) - Number(a.team === teamResult.winnerTeam));
    appendTeamTable(this.el.matchEndBody, list, groups, this.teamState, columnCount, createRow);
  }

  showHostLeft() {
    if (this.el.matchEndStatus) this.el.matchEndStatus.textContent = 'O host saiu.';
  }

  hideMatchEnd() {
    this.el.matchEndOverlay?.classList.add('hidden');
  }

  setRuleRequestCooldown(remainingMs) {
    if (!this.el.btnPauseRuleVote) return;
    const secs = Math.max(0, Math.ceil(remainingMs / 1000));
    if (this._lastRuleReqCooldownSecs === secs) return;
    this._lastRuleReqCooldownSecs = secs;
    if (secs > 0) {
      const label = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      this._keyLabel(this.el.btnPauseRuleVote).textContent = `Pedir Nova Regra (${label})`;
      this.el.btnPauseRuleVote.disabled = true;
    } else {
      this._keyLabel(this.el.btnPauseRuleVote).textContent = 'Chamar Votação de Regras (T)';
      this.el.btnPauseRuleVote.disabled = false;
    }
  }

  setPaused(paused) {
    this.el.pauseOverlay.classList.toggle('hidden', !paused);
    if (!paused) {
      this.el.settingsOverlay.classList.add('hidden');
      this.el.rulesCatalogOverlay?.classList.add('hidden');
      this.el.pauseFeedback.textContent = '';
    }
  }

  setNetworkStatus(text) {
    this.el.hudNetStatus.textContent = text;
  }

  updateHealth(health, maxHealth = 100) {
    const clamped = Math.max(0, Math.round(health));
    if (clamped === this._lastHealth) return;
    this._lastHealth = clamped;

    const pct = (clamped / maxHealth) * 100;
    this.el.healthVal.textContent = clamped;
    this.el.healthBar.style.width = `${pct}%`;

    if (pct > 50) {
      this.el.healthBar.style.background = '#22c55e';
    } else if (pct > 25) {
      this.el.healthBar.style.background = '#f59e0b';
    } else {
      this.el.healthBar.style.background = '#ef4444';
    }

    this._applyLowHealthVisuals(clamped, maxHealth);
  }

  _applyLowHealthVisuals(health, maxHealth, isDead = false) {
    if (this._watching) [health, isDead] = [maxHealth, false];
    const ratio = Math.max(0, Math.min(1, health / maxHealth));
    // Começa a ficar cinza e vermelho abaixo de 75% de vida, ficando mais intenso até 0 HP
    const severity = isDead ? 1 : (ratio >= 0.75 ? 0 : (0.75 - ratio) / 0.75);

    if (this.el.lowHealthOverlay) {
      this.el.lowHealthOverlay.style.opacity = (severity * 0.85).toFixed(2);
    }
    if (this.el.canvasContainer) {
      if (isDead) {
        this.el.canvasContainer.style.filter = 'grayscale(95%) blur(6px)';
      } else if (severity > 0.01) {
        this.el.canvasContainer.style.filter = `grayscale(${(severity * 95).toFixed(0)}%)`;
      } else {
        this.el.canvasContainer.style.filter = '';
      }
    }
  }

  updateWeapon(ammo, reloading, reloadProgress = 0, reserve = '∞') {
    if (ammo !== this._lastAmmo) {
      this._lastAmmo = ammo;
      this.el.ammo.textContent = ammo;
    }
    if (reserve !== this._lastAmmoReserve) {
      this._lastAmmoReserve = reserve;
      this.el.ammoReserve.textContent = `/ ${reserve}`;
    }
    if (reloading !== this._lastReloading) {
      this._lastReloading = reloading;
      this.el.reloadWrap.classList.toggle('hidden', !reloading);
    }
    if (reloading) {
      const pct = Math.min(100, Math.round(reloadProgress * 100));
      if (pct !== this._lastReloadPct) {
        this._lastReloadPct = pct;
        this.el.reloadBar.style.width = `${pct}%`;
      }
    }
  }

  setCompanyBossHealth(health, maxHealth) {
    this.el.companyBossHud.classList.toggle('hidden', health <= 0);
    const bar = this.el.companyBossHealth;
    if (bar.max !== maxHealth) bar.max = maxHealth;
    if (bar.value !== health) bar.value = health;
  }

  setPracticeChallenges(progress) {
    clearTimeout(this._practiceToastTimer);
    this._practiceToastTimer = null;
    this._practiceToastQueue = [];
    this.el.practiceAchievement.classList.add('hidden');
    this.el.practiceHud.classList.toggle('hidden', !progress);
    if (!progress) return;
    this._renderPracticeChallenges(progress);
    this.updatePracticeCourse(progress.courseHint);
  }

  _renderPracticeChallenges(progress) {
    const entries = Object.entries(PRACTICE_ACHIEVEMENTS);
    this.el.practiceCount.textContent = `${progress.unlocked.size}/${entries.length}`;
    this.el.practiceChallengeList.replaceChildren(...entries.map(([id, badge]) => {
      const item = document.createElement('li');
      const earned = progress.unlocked.has(id);
      item.classList.toggle('earned', earned);
      item.textContent = earned ? badge.title : badge.hint;
      return item;
    }));
  }

  updatePracticeCourse(hint) {
    if (this.el.practiceCourseHint.textContent !== hint) this.el.practiceCourseHint.textContent = hint;
  }

  showPracticeAchievement(id, progress) {
    this._renderPracticeChallenges(progress);
    this._practiceToastQueue.push(PRACTICE_ACHIEVEMENTS[id]);
    if (!this._practiceToastTimer) this._playPracticeToast();
  }

  _playPracticeToast() {
    const badge = this._practiceToastQueue.shift();
    if (!badge) {
      this.el.practiceAchievement.classList.add('hidden');
      return;
    }
    this.el.practiceAchievement.style.setProperty('--badge-color', badge.color);
    this.el.practiceAchievementArt.src = `${import.meta.env.BASE_URL}badges/${badge.art}.svg`;
    this.el.practiceAchievementTitle.textContent = badge.title;
    this.el.practiceAchievementText.textContent = badge.text;
    this.el.practiceAchievement.classList.remove('hidden');
    this._practiceToastTimer = setTimeout(() => {
      this._practiceToastTimer = null;
      this._playPracticeToast();
    }, 4800);
  }

  showHitmarker(isHead = false) {
    const hm = this.el.hitmarker;
    hm.classList.remove('hidden', 'headshot', 'anim-normal', 'anim-crit');
    void hm.offsetWidth; // Reinicia animação em acertos consecutivos
    hm.classList.toggle('headshot', Boolean(isHead));
    hm.classList.add(isHead ? 'anim-crit' : 'anim-normal');
    if (this.el.critIndicator) {
      this.el.critIndicator.classList.toggle('hidden', !isHead);
    }
    clearTimeout(this._hitmarkerTimeout);
    this._hitmarkerTimeout = setTimeout(() => {
      hm.classList.add('hidden');
      hm.classList.remove('headshot', 'anim-normal', 'anim-crit');
      this.el.critIndicator?.classList.add('hidden');
    }, isHead ? 390 : 200);
  }

  showCombo(streak) {
    const el = this.el.hudComboBanner;
    if (!el || streak < 2) return;
    el.classList.remove('hidden', 'anim-combo', 'is-fire');
    void el.offsetWidth;
    if (streak > 5) {
      el.classList.add('is-fire');
      el.textContent = `🔥 ON FIRE · COMBO x${streak}`;
    } else {
      el.textContent = `COMBO x${streak}`;
    }
    el.classList.add('anim-combo');
    clearTimeout(this._comboTimeout);
    this._comboTimeout = setTimeout(() => {
      el.classList.add('hidden');
      el.classList.remove('anim-combo', 'is-fire');
    }, 1600);
  }

  updateOnFire(players) {
    if (!this.el.hudOnFire || !this.el.hudOnFireName) return;
    let topPlayer = null;
    for (const p of players) {
      if (p.alive && (p.killStreak || 0) > 5) {
        if (!topPlayer || p.killStreak > topPlayer.killStreak) {
          topPlayer = p;
        }
      }
    }
    if (topPlayer) {
      this.el.hudOnFireName.textContent = `${topPlayer.name} (${topPlayer.killStreak}x)`;
      this.el.hudOnFire.classList.remove('hidden');
    } else {
      this.el.hudOnFire.classList.add('hidden');
    }
  }

  showDamageFlash() {
    this.el.damageFlash.classList.add('active');
    clearTimeout(this._damageFlashTimeout);
    this._damageFlashTimeout = setTimeout(() => {
      this.el.damageFlash.classList.remove('active');
    }, 150);
  }

  setDeathState(dead, killerName = '', countdown = 0, weaponName = '', weaponId = '', isHead = false, fellIntoVoid = false) {
    this._stopWatching();
    this.el.deathOverlay.classList.toggle('hidden', !dead);
    if (dead) {
      this.el.deathBy.textContent = fellIntoVoid ? 'Você caiu no vazio' : killerName ? `Eliminado por ${killerName}` : 'Você foi eliminado';
      if (this.el.deathWeaponRow) {
        const showWep = Boolean(weaponName);
        this.el.deathWeaponRow.classList.toggle('hidden', !showWep);
        if (showWep) {
          this.el.deathWeaponName.textContent = isHead ? `${weaponName} [HEADSHOT]` : weaponName;
          const icon = weaponId && WEAPONS[weaponId] ? createWeaponIconDataURL(weaponId) : '';
          if (this.el.deathWeaponImg) {
            this.el.deathWeaponImg.style.display = icon ? 'block' : 'none';
            if (icon) this.el.deathWeaponImg.src = icon;
          }
        }
      }
      this.el.respawnCountdown.textContent = Math.max(0, countdown).toFixed(1);
      this._applyLowHealthVisuals(0, 100, true);
    } else {
      this._applyLowHealthVisuals(100, 100, false);
    }
  }

  // No Golpe de Estado ninguém renasce no meio da rodada, e a tela fica livre para assistir.
  setRoundWait(waiting) {
    this.el.deathOverlay.classList.toggle('is-spectating', waiting);
    this._stopWatching();
    if (waiting) this._watchTimer = setTimeout(() => this._startWatching(), WATCH_DELAY_MS);
  }

  // Passado o susto da morte, a cena fica limpa para assistir ao aliado.
  _startWatching() {
    this._watching = true;
    this.el.deathOverlay.classList.add('is-watching');
    this._applyLowHealthVisuals(100, 100);
  }

  _stopWatching() {
    clearTimeout(this._watchTimer);
    this._watching = false;
    this.el.deathOverlay.classList.remove('is-watching');
  }

  updateRespawnCountdown(countdown) {
    this.el.respawnCountdown.textContent = Math.max(0, countdown).toFixed(1);
  }

  addDamageFeed(targetName, damage, remainingHp, isHead = false) {
    const item = document.createElement('div');
    item.className = 'kill-item';
    const tag = isHead ? ' [HS]' : '';
    item.textContent = `${targetName}: -${damage} HP${tag} (${remainingHp} HP)`;
    this.el.killFeed.prepend(item);

    setTimeout(() => {
      item.remove();
    }, 2800);
  }

  addPlayerPresenceCard(playerName, joined = true, appearance = null) {
    if (!this.el.killFeed) return;
    const item = document.createElement('div');
    item.className = `kill-item ${joined ? 'kill-join' : 'kill-leave'}`;

    const app = normalizeAppearance(appearance);
    const outfit = COSMETICS.outfits[app.outfit];
    const img = document.createElement('img');
    img.className = 'kill-join-icon';
    img.src = createCosmeticIconDataURL('outfit', outfit.id, outfit.previewColor, undefined, app.colors, skinInUseHex(app));
    img.alt = playerName;

    const strong = document.createElement('strong');
    strong.textContent = playerName || 'Jogador';

    const text = document.createElement('span');
    text.textContent = joined ? 'entrou na partida' : 'saiu da partida';

    item.append(img, strong, text);
    this.el.killFeed.prepend(item);

    setTimeout(() => {
      item.remove();
    }, 5500);
  }

  addKillFeed(killerName, victimName, isHead = false, weaponName = '', fellIntoVoid = false, teamIds = {}) {
    this._killFeedToggle = !this._killFeedToggle;
    const item = document.createElement('div');
    item.className = `kill-item ${this._killFeedToggle ? 'kill-blue' : 'kill-red'}`;

    if (this.teamState) item.classList.add('kill-team');
    if (fellIntoVoid) {
      item.textContent = `${victimName} caiu no vazio`;
      paintTeamText(item, this.teamState, teamIds.victim);
      this.el.killFeed.prepend(item);
      setTimeout(() => item.remove(), 5500);
      return;
    }

    const killerSpan = document.createElement('strong');
    killerSpan.textContent = killerName;

    const wepSpan = document.createElement('span');
    wepSpan.className = 'kill-weapon-tag';
    wepSpan.textContent = weaponName || 'Arma';

    const victimSpan = document.createElement('span');
    victimSpan.textContent = victimName;
    paintTeamText(killerSpan, this.teamState, teamIds.killer);
    paintTeamText(victimSpan, this.teamState, teamIds.victim);

    item.append(killerSpan, wepSpan);
    if (isHead) {
      const hsSpan = document.createElement('span');
      hsSpan.className = 'kill-hs-tag';
      hsSpan.textContent = '[HS]';
      item.append(hsSpan);
    }
    item.append(victimSpan);
    this.el.killFeed.prepend(item);

    setTimeout(() => {
      item.remove();
    }, 5500);
  }

  setScoreboardVisible(visible) {
    this.el.scoreboard.classList.toggle('hidden', !visible);
  }

  updateFlagHud(state, carrier, localId, teamState = null) {
    this.el.flagHud.classList.toggle('hidden', !state);
    if (!state) return;
    const team = localTeamOf(teamState, localId);
    const score = teamState ? teamState.points[team] ?? 0 : state.scores.find(([id]) => id === localId)?.[1] ?? 0;
    const status = carrier?.id === localId ? 'Você carrega a bandeira +1/s'
      : carrier ? `${carrier.name} carrega a bandeira` : state.dropped ? 'Bandeira no chão' : 'Bandeira no topo da torre';
    const text = `🚩 ${status} · ${score} pts`;
    if (this.el.flagHud.textContent !== text) this.el.flagHud.textContent = text;
  }

  updateObjectiveHud(state, players, localId, teamState = null) {
    this.el.flagHud.classList.toggle('hidden', !state);
    if (!state) return;
    const text = describeObjectiveStatus(state, players, localId, teamState);
    if (this.el.flagHud.textContent !== text) this.el.flagHud.textContent = text;
  }

  updateScoreboard(players, localId, flagScores, objectiveState = null) {
    const list = [...players];
    this.updateOnlinePlayers(list, localId);
    this.updateOnFire(list);

    const objective = objectiveState?.objective ?? (flagScores ? 'ctf' : 'deathmatch');
    const column = MATCH_OBJECTIVES[objective].scoreLabel;
    const scores = new Map(objectiveState?.scores ?? flagScores);
    this.el.flagScoreColumn.classList.toggle('hidden', !column);
    if (column) this.el.flagScoreColumn.textContent = column;
    const sorted = rankMatchPlayers(list.map((p) => ({ id: p.id, name: p.name, kills: p.kills, deaths: p.deaths,
      damageDealt: p.damageDealt || 0, flagPoints: scores.get(p.id) ?? 0, objectiveScore: scores.get(p.id) ?? 0 })), objective);
    this.el.scoreboardBody.innerHTML = '';

    const createRow = (p) => {
      const tr = document.createElement('tr');
      if (p.id === localId) tr.className = 'local-row';

      const tdName = document.createElement('td');
      tdName.textContent = p.id === localId ? `${p.name} (você)` : p.name;

      const tdKills = document.createElement('td');
      tdKills.textContent = p.kills;

      const tdDamage = document.createElement('td');
      tdDamage.textContent = Math.round(p.damageDealt || 0);

      const tdDeaths = document.createElement('td');
      tdDeaths.textContent = p.deaths;

      tr.append(tdName);
      if (column) {
        const tdFlag = document.createElement('td');
        tdFlag.textContent = p.objectiveScore;
        tr.append(tdFlag);
      }
      tr.append(tdKills, tdDamage, tdDeaths);
      return tr;
    };
    if (!this.teamState) {
      for (const p of sorted) this.el.scoreboardBody.appendChild(createRow(p));
      return;
    }
    const groups = groupByTeam(sorted, this.teamState, localId);
    appendTeamTable(this.el.scoreboardBody, sorted, groups, this.teamState, column ? 5 : 4, createRow);
  }

  updateOnlinePlayers(players, localId) {
    if (!this.el.onlineHeads || !this.el.onlineCount) return;
    const list = [...players];
    this.el.onlineHeads.innerHTML = '';

    for (const p of list) {
      const app = p.appearance || DEFAULT_APPEARANCE;
      const outfit = COSMETICS.outfits[app.outfit] || COSMETICS.outfits.comum_urbano;
      const toHex = (c) => `#${(c >>> 0).toString(16).padStart(6, '0')}`;
      const headId = app.headgear || 'none';
      const headHex = (original) => pieceHex(app.colors, 'headgear', original);
      const skinHex =
        headId === 'ski_mask' || headId === 'skull_mask' || headId === 'gas_mask'
          ? headHex('#111827')
          : headId === 'jason_mask'
            ? headHex('#e7e5e4')
            : headId === 't800_head'
              ? headHex('#94a3b8')
              : headId === 'chicken_head'
                ? headHex('#facc15')
                : skinInUseHex(app);
      const topHex =
        headId === 'chicken_head' || headId === 'jason_mask' || headId === 't800_head'
          ? '#dc2626'
          : headId === 'police_hat'
            ? headHex('#172554')
            : headId === 'army_helmet'
              ? headHex('#3f5327')
              : headId === 'top_hat' || headId === 'cap' || headId === 'heisenberg_hat'
                ? headHex('#09090b')
                : headId === 'bandana'
                  ? headHex('#14b8a6')
                  : headId === 'headphones'
                    ? headHex('#f97316')
                    : headId === 'bear_beanie'
                      ? headHex('#eadfc8')
                      : COSMETICS.hairstyles[app.hairstyle]?.bald
                        ? skinHex
                        : pieceHex(app.colors, 'hair', toHex(outfit.hairColor ?? 0x2b2118));
      const accentHex = pieceHex(app.colors, 'outfit', outfit.previewColor || '#64748b');

      const head = document.createElement('div');
      head.className = 'online-head';
      if (p.id === localId) head.classList.add('is-local');
      if (!p.alive) head.classList.add('is-dead');
      head.title = p.id === localId ? `${p.name} (você)` : p.name;
      head.style.backgroundColor = skinHex;
      head.style.borderColor = p.id === localId ? '#f59e0b' : accentHex;

      const hair = document.createElement('span');
      hair.className = 'head-hair';
      hair.style.backgroundColor = topHex;

      const eyes = document.createElement('span');
      eyes.className = 'head-eyes';

      head.append(hair, eyes);
      this.el.onlineHeads.appendChild(head);
    }

    this.el.onlineCount.textContent = `${list.length} ONLINE`;
  }

  // A tecla tem um ícone: só o texto muda.
  _keyLabel(button) {
    return button.querySelector('span') ?? button;
  }

  _copyText(text, targetEl, feedback) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      const label = this._keyLabel(targetEl);
      const pending = copyFeedback.get(label);
      clearTimeout(pending?.timer);
      const original = pending ? pending.original : label.textContent;
      label.textContent = feedback;
      const timer = setTimeout(() => {
        copyFeedback.delete(label);
        label.textContent = original;
      }, 1500);
      copyFeedback.set(label, { original, timer });
    }).catch(() => {});
  }
}
