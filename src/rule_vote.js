import { WEAPON_CATEGORIES } from './config.js';
import { EXTRA_CHAOS_RULES } from './extra_chaos.js';

// Regras de caos e votação autoritativa. O relógio é passado pelo jogo.
export const RULE_VOTE_DURATION_MS = 15_000;
export const RULE_VOTE_INTERVAL_MS = 180_000;
export const PLAYER_RULE_REQUEST_COOLDOWN_MS = 180_000; // 3 minutos individualmente por jogador para pedir nova regra
export const ACCUMULATE_RULE = 'accumulate';
export const ACCUMULATE_RULE_CHANCE = 0.1; // 10% de chance de aparecer na votação
export const REMOVE_RULE = 'remove_rule';
export const BAN_WEAPON = 'ban_weapon';
export const MYSTERY_RULE = 'mystery';
export const CHOOSE_RULE = 'choose_rule';
export const DEFAULT_CHAOS_INTERVAL_SECONDS = 60;
const COMPANY_MONSTERS = ['hunter', 'crystal', 'ghost'];

export function normalizeChaosIntervalSeconds(value) {
  const seconds = Number(value);
  if (value == null || value === '' || !Number.isFinite(seconds)) return DEFAULT_CHAOS_INTERVAL_SECONDS;
  return Math.min(3600, Math.max(1, Math.round(seconds)));
}

export const CHAOS_RULES = {
  company: { icon: '👁️', accent: '#e8799a', tag: 'SECRETA', name: 'Companhia', description: 'Você não vai ficar sozinho.', excludeFromMystery: true, effects: { hunter: true } },
  [MYSTERY_RULE]: { icon: '❔', accent: '#c084fc', tag: 'ESPECIAL', special: true, name: '???', description: 'Sorteia e revela uma regra surpresa.' },
  [CHOOSE_RULE]: { icon: '📜', accent: '#38bdf8', tag: 'ESPECIAL', special: true, name: 'Escolher Qualquer Regra', description: 'Abre o catálogo de regras disponíveis para uma segunda votação.' },
  hurricane: {
    icon: '🌪️', accent: '#7dd3fc', tag: 'FÍSICA', name: 'Furacão na Arena',
    description: 'O furacão percorre a arena, puxa jogadores, desvia projéteis e apaga Molotovs até a próxima regra, mesmo se acumular.',
    effects: { hurricane: true }, expiresOnNextRule: true,
  },
  // ---- Novas Regras Criativas de Caos ----
  big_head: {
    icon: '🎈',
    accent: '#f472b6',
    tag: 'CAOS',
    name: 'Cabeção de Balão',
    description: 'As cabeças (e hitboxes!) inflaram para 2.4x. Festa de headshots!',
    effects: { headScale: 2.35 },
  },
  vampire: {
    icon: '🧛',
    accent: '#e11d48',
    tag: 'COMBATE',
    name: 'Modo Vampiro',
    description: 'Sem cura passiva, mas 65% de todo dano que você causar vira vida!',
    effects: { lifesteal: 0.65, disableRegen: true },
  },
  martyrdom: {
    icon: '💣',
    accent: '#fb923c',
    tag: 'PERIGO',
    name: 'Presente de Despedida',
    description: 'Quem morre derruba uma granada armada no corpo que explode logo depois.',
    effects: { deathBomb: true },
  },
  swap_on_hit: {
    icon: '🌀',
    accent: '#a855f7',
    tag: 'CAOS',
    name: 'Troca-Troca',
    description: 'Acertou alguém? Vocês trocam de lugar no mapa instantaneamente!',
    effects: { swapOnHit: true },
  },
  floor_lava: {
    icon: '🌋',
    accent: '#ef4444',
    tag: 'PERIGO',
    name: 'O Chão é Lava',
    description: 'Ficar no piso térreo queima sua vida! Suba em caixas, telhados ou pule.',
    effects: { floorIsLava: true },
  },
  random_weapon_kill: {
    icon: '🎰',
    accent: '#facc15',
    tag: 'ARMAS',
    name: 'Roleta de Armas',
    description: 'A cada eliminação você recebe na hora uma arma aleatória diferente.',
    effects: { randomWeaponOnKill: true },
  },
  knockback_madness: {
    icon: '🥊',
    accent: '#38bdf8',
    tag: 'FÍSICA',
    name: 'Soco no Espaço',
    description: 'Cada tiro acertado arremessa a vítima longe pelos ares!',
    effects: { hitKnockback: 16 },
  },
  explosive_shots: {
    icon: '💥',
    accent: '#f97316',
    tag: 'COMBATE',
    name: 'Balas Explosivas',
    description: 'TODO disparo de arma cria uma mini-explosão no impacto com dano em área.',
    effects: { explosiveShots: true },
  },
  rocket_fiesta: {
    icon: '🚀',
    accent: '#fb7185',
    tag: 'ARMAS',
    name: 'Chuva de Bazuca',
    description: 'Todo mundo só de Bazuca com munição infinita. Rocket-jump liberado!',
    effects: { forcedWeapon: 'bazooka', infiniteAmmo: true },
  },

  // ---- Regras Clássicas com Ícones & Cores ----
  moon: { icon: '🌙', accent: '#60a5fa', tag: 'FÍSICA', name: 'Gravidade de Lua', description: 'A gravidade cai para 40%. Todo mundo flutua antes de pousar.', effects: { gravity: 0.4 } },
  ice: { icon: '🧊', accent: '#67e8f9', tag: 'FÍSICA', name: 'Sabão Congelado', description: 'O chão vira gelo puro. Boa sorte tentando frear.', effects: { ice: true, friction: 0.065 } },
  sticky: { icon: '🍯', accent: '#fbbf24', tag: 'FÍSICA', name: 'Paredes de Cola', description: 'Encostou numa parede no ar? Você gruda e desliza bem devagar.', effects: { stickyWalls: true } },
  invisible: { icon: '👻', accent: '#c4b5fd', tag: 'CAOS', name: 'Cadê Todo Mundo?', description: 'Jogadores e nomes somem. Só tiros e sons entregam posições.', effects: { invisible: true } },
  infinite_ammo: { icon: '♾️', accent: '#34d399', tag: 'ARMAS', name: 'Carregador Sem Fundo', description: 'Sem recarga e granadas/utilitários liberados quase sem espera.', effects: { infiniteAmmo: true } },
  knives_only: { icon: '🔪', accent: '#f87171', tag: 'ARMAS', name: 'Só na Faca', description: 'Todo mundo só de faca. Armas de fogo e granadas bloqueadas.', effects: { forcedWeapon: 'knife' } },
  pistols_only: { icon: '🔫', accent: '#94a3b8', tag: 'ARMAS', name: 'Só na Pistola', description: 'Todo mundo recebe a 9 mm. Demais armas bloqueadas.', effects: { forcedWeapon: 'pistol9mm' } },
  mirror: { icon: '🔀', accent: '#e879f9', tag: 'CAOS', name: 'Teclado do Avesso', description: 'WASD invertido: frente vira trás e esquerda vira direita.', effects: { invertMovement: true } },
  turbo: { icon: '⚡', accent: '#fde047', tag: 'FÍSICA', name: 'Café Demais', description: 'Todo mundo se move 50% mais rápido pelo mapa.', effects: { speed: 1.5 } },
  glass: { icon: '💎', accent: '#f43f5e', tag: 'COMBATE', name: 'Todo Mundo de Vidro', description: 'Todo dano causado é dobrado (2x).', effects: { damage: 2 } },
  no_regen: { icon: '💔', accent: '#fb7185', tag: 'PERIGO', name: 'Plano de Saúde Cancelado', description: 'A vida para de regenerar sozinha.', effects: { disableRegen: true } },
  trampoline: { icon: '🦘', accent: '#22c55e', tag: 'FÍSICA', name: 'Pernas de Mola', description: 'Pular dá 45% mais impulso vertical.', effects: { jump: 1.45 } },
  popcorn: { icon: '🍿', accent: '#f59e0b', tag: 'FÍSICA', name: 'Chão de Pipoca', description: 'Pisou no chão? Você é lançado para o alto automaticamente sem parar!', effects: { autoJump: true, jump: 1.55 } },
  blackout: { icon: '🌑', accent: '#818cf8', tag: 'PERIGO', name: 'Apagão', description: 'Neblina preta engole o mapa. Só dá para enxergar de perto.', effects: { blackout: true } },
  recoil: { icon: '💨', accent: '#38bdf8', tag: 'FÍSICA', name: 'Patada de Recuo', description: 'Todo disparo de arma joga o atirador com força para trás.', effects: { recoil: true } },
  inverted_mouse: { icon: '🙃', accent: '#c084fc', tag: 'CAOS', name: 'Seu Mouse Te Odeia', description: 'O mouse gira a câmera ao contrário nos dois eixos.', effects: { invertLook: true } },

  ...EXTRA_CHAOS_RULES,

  // ---- Especiais ----
  [ACCUMULATE_RULE]: {
    icon: '📚',
    accent: '#fbbf24',
    tag: 'RARO · 10%',
    special: true,
    name: 'Acumular Regras!',
    description: 'Mantém as regras atuais e acumula cada nova vencedora até o fim do round.',
  },
  [REMOVE_RULE]: {
    icon: '🗑️',
    accent: '#94a3b8',
    tag: 'ESPECIAL',
    name: 'Derrubar uma Regra',
    description: 'Abre votação entre as regras ativas. A mais votada é removida.',
  },
  [BAN_WEAPON]: {
    icon: '🚫',
    accent: '#ef4444',
    tag: 'ESPECIAL',
    name: 'Banir uma Arma',
    description: 'Abre votação entre as armas. A mais votada fica proibida até trocar o mapa.',
  },
};

const MULTIPLIER_LIMITS = {
  playerScale: [0.48, 2], headScale: [0.5, 4], speed: [0.45, 3], gravity: [0.16, 3],
  friction: [0.015, 2], jump: [0.45, 3], damage: [0.25, 5],
  reloadMult: [0.3, 5], reverseBoost: [1, 3], diveGravity: [1, 6], crouchVulnerability: [1, 3],
  closeDamage: [1, 3], highGroundDamage: [1, 3], lastStandDamage: [1, 3],
};
const MAX_RULE_STACKS = 4;

function canStack(id, activeRules) {
  const effects = CHAOS_RULES[id]?.effects;
  return effects && Object.keys(effects).some((key) => Object.hasOwn(MULTIPLIER_LIMITS, key) || key === 'lifesteal') &&
    activeRules.filter((rule) => rule === id).length < MAX_RULE_STACKS;
}

export function getChaosEffects(activeRules, { unrestrictedWeapons = false } = {}) {
  const effects = {};
  const counts = new Map();
  for (const id of activeRules) {
    const rules = CHAOS_RULES[id]?.effects;
    if (!rules) continue;
    const count = counts.get(id) ?? 0;
    if (count >= MAX_RULE_STACKS) continue;
    const weight = 0.5 ** count;
    counts.set(id, count + 1);
    for (const [key, value] of Object.entries(rules)) {
      if (Object.hasOwn(MULTIPLIER_LIMITS, key)) {
        effects[key] = (effects[key] ?? 1) * (1 + (value - 1) * weight);
      } else if (key === 'lifesteal') {
        effects[key] = Math.min(0.95, 1 - (1 - (effects[key] ?? 0)) * (1 - value * weight));
      } else {
        effects[key] = value;
      }
    }
  }
  for (const [key, [min, max]] of Object.entries(MULTIPLIER_LIMITS)) {
    if (effects[key] !== undefined) effects[key] = Math.max(min, Math.min(max, effects[key]));
  }
  if (unrestrictedWeapons) delete effects.forcedWeapon;
  return effects;
}

export const TEST_RULE_IDS = Object.keys(CHAOS_RULES).filter((id) => CHAOS_RULES[id].effects);

function shuffled(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export class RuleVoteRound {
  constructor(random = Math.random) {
    this.random = random;
    this.id = 0;
    this.excludedRules = new Set();
    this.reset();
  }

  reset() {
    this.activeRules = [];
    this.companyMonster = null;
    this.accumulating = false;
    this.bannedWeapons = [];
    this.stage = 'rules';
    this.options = [];
    this.votes = new Map();
    this.deadline = 0;
    this.nextVoteAt = 0;
    this.result = null;
  }

  get open() {
    return this.options.length > 0;
  }

  start(now) {
    if (this.open) return false;
    const pool = [...this.effectCandidates(), MYSTERY_RULE];
    const inactive = shuffled(pool.filter((id) => !this.activeRules.includes(id)), this.random);
    const active = shuffled([...new Set(this.activeRules)], this.random);
    const options = [];
    if (!this.accumulating && this.random() < ACCUMULATE_RULE_CHANCE) {
      options.push(ACCUMULATE_RULE);
    }
    if ((this.activeRules.length || this.accumulating) && this.random() < 0.45) options.push(REMOVE_RULE);
    if (!this.excludedRules.has(BAN_WEAPON) && this.banCandidates().length && this.random() < 0.35) options.push(BAN_WEAPON);
    if (this.random() < 0.35) options.push(CHOOSE_RULE);
    const repeat = this.accumulating && active.find((id) => canStack(id, this.activeRules));
    if (repeat) options.push(repeat);
    // Se restarem poucas regras novas, ainda ofereça quatro opções distintas.
    this.options = shuffled([...new Set([...options, ...inactive, ...active])].slice(0, 4), this.random);
    this.roundDeadline = now + RULE_VOTE_DURATION_MS;
    const hasFollowUp = options.some((id) => id === REMOVE_RULE || id === BAN_WEAPON || id === CHOOSE_RULE);
    this.openStage('rules', this.options, hasFollowUp ? now + RULE_VOTE_DURATION_MS / 2 : this.roundDeadline);
    return true;
  }

  banCandidates() {
    return Object.values(WEAPON_CATEGORIES).flatMap((ids) => {
      const available = ids.filter((id) => !this.bannedWeapons.includes(id));
      return available.length > 1 ? available : [];
    });
  }

  effectCandidates() {
    return Object.keys(CHAOS_RULES).filter((id) => {
      const rule = CHAOS_RULES[id];
      return rule.effects && !this.excludedRules.has(id) && !this.bannedWeapons.includes(rule.effects.forcedWeapon);
    });
  }

  stepAutomatic(now, intervalSeconds = DEFAULT_CHAOS_INTERVAL_SECONDS) {
    const intervalMs = normalizeChaosIntervalSeconds(intervalSeconds) * 1000;
    if (this.nextVoteAt === 0) {
      this.stage = 'automatic';
      this.nextVoteAt = now + intervalMs;
    }
    if (now < this.nextVoteAt) return false;
    const pool = this.effectCandidates().filter((id) => !this.activeRules.includes(id));
    if (!pool.length) return false;
    const winner = pool[Math.floor(this.random() * pool.length)];
    this.id++;
    this.stage = 'automatic';
    this.activeRules = [winner];
    this.syncCompanySelection();
    this.result = { stage: 'automatic', winner };
    this.nextVoteAt = now + intervalMs;
    return true;
  }

  syncCompanySelection() {
    if (!this.activeRules.includes('company')) this.companyMonster = null;
    else this.companyMonster ??= COMPANY_MONSTERS[Math.floor(this.random() * COMPANY_MONSTERS.length)];
  }

  getCompanyRoster() {
    if (!this.companyMonster) return [];
    return this.accumulating ? [...COMPANY_MONSTERS] : [this.companyMonster];
  }

  openStage(stage, options, deadline) {
    this.stage = stage;
    this.options = options;
    this.deadline = deadline;
    this.id += 1;
    this.votes.clear();
    this.result = null;
  }

  cast(id, voterId, choice, now, eligible) {
    if (!this.open || this.id !== id || now >= this.deadline || !eligible.has(voterId)) return false;
    if (!this.options.includes(choice) || this.votes.has(voterId)) return false;
    this.votes.set(voterId, choice);
    return true;
  }

  tally() {
    const counts = new Map(this.options.map((id) => [id, 0]));
    for (const choice of this.votes.values()) counts.set(choice, counts.get(choice) + 1);
    return counts;
  }

  shouldFinish(now, eligible) {
    return this.open && (now >= this.deadline || (eligible.size > 0 && (
      this.votes.size === eligible.size || [...this.tally().values()].some((count) => count > eligible.size / 2)
    )));
  }

  finish(now) {
    if (!this.open) return false;
    const counts = this.tally();
    const top = Math.max(...counts.values());
    const tied = this.options.filter((id) => counts.get(id) === top);
    // Se ninguém votar, sorteia uma das 4 opções aleatoriamente (sempre entra uma regra!)
    const fallbackPool = this.stage === 'rules'
      ? this.options.filter((id) => CHAOS_RULES[id]?.effects || id === MYSTERY_RULE)
      : this.options;
    const pickPool = top > 0 ? tied : (fallbackPool.length ? fallbackPool : this.options);
    let winner = pickPool.length ? pickPool[Math.floor(this.random() * pickPool.length)] : null;
    const tie = top === 0 || tied.length > 1;
    const hasFollowUp = this.stage === 'rules' && (winner === REMOVE_RULE || winner === BAN_WEAPON || winner === CHOOSE_RULE);
    if (hasFollowUp && now < this.roundDeadline) {
      let options;
      if (winner === REMOVE_RULE) options = [...new Set(this.activeRules), ...(this.accumulating ? [ACCUMULATE_RULE] : [])];
      else if (winner === BAN_WEAPON) options = this.banCandidates();
      else options = this.effectCandidates().sort((a, b) => CHAOS_RULES[a].name.localeCompare(CHAOS_RULES[b].name, 'pt-BR'));
      if (options.length) {
        this.openStage(winner, options, this.roundDeadline);
        return true;
      }
    }

    const mystery = this.stage === 'rules' && winner === MYSTERY_RULE;
    if (mystery) {
      const pool = this.effectCandidates().filter((id) => !CHAOS_RULES[id].excludeFromMystery);
      const fresh = pool.filter((id) => !this.activeRules.includes(id));
      const choices = fresh.length ? fresh : pool;
      winner = choices[Math.floor(this.random() * choices.length)] ?? null;
    }
    if (this.stage === BAN_WEAPON && winner) {
      this.bannedWeapons.push(winner);
      this.activeRules = this.activeRules.filter((id) => CHAOS_RULES[id].effects?.forcedWeapon !== winner);
    } else if (this.stage === REMOVE_RULE && winner) {
      if (winner === ACCUMULATE_RULE) {
        this.accumulating = false;
        this.activeRules = this.activeRules.slice(-1);
      } else {
        this.activeRules = this.activeRules.filter((id) => id !== winner);
      }
    } else if (winner === ACCUMULATE_RULE) {
      this.accumulating = true;
      this.activeRules = this.activeRules.filter((id) => !CHAOS_RULES[id].expiresOnNextRule);
    } else if (winner && CHAOS_RULES[winner]?.effects && this.accumulating) {
      this.activeRules = this.activeRules.filter((id) => !CHAOS_RULES[id].expiresOnNextRule || id === winner);
      // Restrições de arma são mutuamente exclusivas; a última vencedora entra no lugar da anterior.
      if (CHAOS_RULES[winner].effects?.forcedWeapon) {
        this.activeRules = this.activeRules.filter((id) => !CHAOS_RULES[id].effects?.forcedWeapon);
      }
      if (!this.activeRules.includes(winner) || canStack(winner, this.activeRules)) this.activeRules.push(winner);
    } else if (winner && CHAOS_RULES[winner]?.effects) {
      this.activeRules = [winner];
    }
    this.syncCompanySelection();
    this.result = { winner: hasFollowUp ? null : winner, tie, mystery, stage: this.stage };
    this.options = [];
    this.votes.clear();
    this.nextVoteAt = now + RULE_VOTE_INTERVAL_MS;
    return true;
  }

  snapshot(now, eligibleCount, viewerId = null) {
    return {
      id: this.id,
      stage: this.stage,
      options: [...this.options],
      votes: this.votes.has(viewerId) ? [[viewerId, this.votes.get(viewerId)]] : [],
      totalVotes: this.votes.size,
      eligibleCount,
      activeRules: [...this.activeRules],
      companyRoster: this.getCompanyRoster(),
      accumulating: this.accumulating,
      bannedWeapons: [...this.bannedWeapons],
      result: this.result,
      remainingMs: Math.max(0, (this.open ? this.deadline : this.nextVoteAt) - now),
    };
  }
}
