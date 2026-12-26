// Centralização de todos os atributos modificáveis do jogo.
// Estruturado para facilitar balanceamento e futuras expansões (novas armas, skins, mapas, modos).

import { BASE_WEAPONS } from './base_weapons.js';
import { addCoupCover } from './coup_cover.js';
import { HAIRSTYLES } from './hairstyles.js';
import { ODD_WEAPONS } from './odd_weapons.js';
import { PRACTICE_COURSES, PRACTICE_VOID, practiceCourseObstacles } from './practice_challenges.js';
import { SKY_MAPS } from './sky_maps.js';
import { EXTRA_MAPS } from './extra_maps.js';
import { enhanceClassicMaps, enhanceSkyMaps, ensureRampFrontClearance } from './map_structures.js';

export const SIMULATION = {
  FIXED_DT: 1 / 60,
  MAX_FRAME_DT: 0.1,
};

export const NETWORK = {
  SYNC_RATE_HZ: 30,
  INTERPOLATION_DELAY_MS: 80,
  MAX_SNAPSHOT_BUFFER: 20,
  ROOM_PREFIX: 'fps-p2p-',
  CODE_LENGTH: 6,
  // Servidores STUN públicos para descoberta de IP.
  // Para redes com NAT restrito, adicione servidores TURN aqui.
  ICE_SERVERS: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const PLAYER = {
  MAX_HEALTH: 100,
  HEALTH_REGEN_DELAY: 4,
  HEALTH_REGEN_INTERVAL: 0.25,
  HEALTH_REGEN_AMOUNT: 3,
  MOVE_SPEED: 6.4, // m/s
  SPRINT_MULTIPLIER: 1.32, // correr (Shift)
  CROUCH_MULTIPLIER: 0.55, // agachar (C/Ctrl toggle)
  JUMP_SPEED: 7.2, // m/s (pulo mais controlado)
  JUMP_SPEED_BOOST: 1.10, // ganho suave de velocidade ao pular
  GRAVITY: 16.2, // m/s² (queda mais firme e menos flutuante)
  VOID_DEATH_Y: -12,
  HEIGHT: 1.8, // m
  DIAMETER: 0.6, // m
  RADIUS: 0.3, // m
  EYE_HEIGHT: 1.6, // m
  CROUCH_EYE_HEIGHT: 1.05, // m (abaixa atrás de coberturas baixas)
  RESPAWN_TIME: 3, // segundos
  RESPAWN_PROTECTION_TIME: 10.0, // 10s de invulnerabilidade ao nascer (cai para 2s ao andar)
  RESPAWN_MOVE_PROTECTION_TIME: 2.0, // 2s após começar a andar (quebra com 1 dano)
  WEAPON_SWITCH_COOLDOWN_MS: 30_000,
  MOUSE_SENSITIVITY: 0.0022,
  GROUND_ACCEL: 17,
  AIR_ACCEL: 7.0,
};

export const GRAPHICS_PRESETS = {
  ultra_low: { label: 'Ultra Leve (Máx. FPS)', scale: 0.55, particleScale: 0.45 },
  low: { label: 'Baixa (PS1)', scale: 0.65, particleScale: 0.75 },
  medium: { label: 'Média', scale: 1.0, particleScale: 1.0 },
  high: { label: 'Alta', scale: 1.5, particleScale: 1.0 },
};

// Cosméticos modulares do personagem (Roupas, Máscaras/Chapéus, Coletes/Casacos, Tom de Pele)
export const COSMETICS = {
  outfits: {
    comum_urbano: {
      id: 'comum_urbano',
      name: 'Roupa Comum (Jaqueta)',
      desc: 'Jaqueta jeans e camiseta',
      previewColor: '#2b4c7e',
      torsoColor: 0x2b4c7e,
      shirtColor: 0xcbd5e1,
      sleeveColor: 0x243f6b,
      pantsColor: 0x3b4d63,
      shoeColor: 0xd6d3d1,
      hairColor: 0x2b2118,
      chestIsTrim: true,
    },
    comum_casual: {
      id: 'comum_casual',
      name: 'Roupa Comum (Moletom)',
      desc: 'Moletom vermelho e calça cargo',
      previewColor: '#9b2c2c',
      torsoColor: 0x9b2c2c,
      shirtColor: 0x7f1d1d,
      sleeveColor: 0x8a2626,
      pantsColor: 0x5c5346,
      shoeColor: 0x292524,
      hairColor: 0x1c1917,
      chestIsTrim: true,
    },
    policia: {
      id: 'policia',
      name: 'Polícia',
      desc: 'Farda azul-marinho e distintivo',
      previewColor: '#1e3a8a',
      torsoColor: 0x172554,
      shirtColor: 0x1e3a8a,
      sleeveColor: 0x172554,
      pantsColor: 0x0f172a,
      shoeColor: 0x111827,
      hairColor: 0x1f2937,
      badgeColor: 0xfacc15,
      beltColor: 0x111827,
    },
    exercito: {
      id: 'exercito',
      name: 'Exército',
      desc: 'Farda militar verde-oliva',
      previewColor: '#3f6212',
      torsoColor: 0x3f5327,
      shirtColor: 0x4d6331,
      sleeveColor: 0x374921,
      pantsColor: 0x364324,
      shoeColor: 0x26211c,
      hairColor: 0x1c1917,
      beltColor: 0x292524,
      camoAccent: 0x29361a,
    },
    terno: {
      id: 'terno',
      name: 'Terno Executivo',
      desc: 'Paletó preto, camisa e gravata',
      previewColor: '#18181b',
      torsoColor: 0x18181b,
      shirtColor: 0xf8fafc,
      sleeveColor: 0x18181b,
      pantsColor: 0x18181b,
      shoeColor: 0x09090b,
      hairColor: 0x1c1917,
      tieColor: 0xdc2626,
    },
    frango: {
      id: 'frango',
      name: 'Roupa de Frango',
      desc: 'Fantasia amarela com penas',
      previewColor: '#facc15',
      torsoColor: 0xfacc15,
      shirtColor: 0xfef08a,
      sleeveColor: 0xeab308,
      pantsColor: 0xfacc15,
      shoeColor: 0xf97316,
      hairColor: 0xdc2626,
      isChicken: true,
    },
    casaco_inverno: {
      id: 'casaco_inverno',
      name: 'Casaco Pesado',
      desc: 'Parka marrom com gola de pele',
      previewColor: '#78350f',
      torsoColor: 0x78350f,
      shirtColor: 0xe7e5e4,
      sleeveColor: 0x6b2f0e,
      pantsColor: 0x292524,
      shoeColor: 0x44403c,
      hairColor: 0x2b2118,
      furCollar: 0xd6d3d1,
    },
    tatico_swat: {
      id: 'tatico_swat',
      name: 'Tático Urbano',
      desc: 'Uniforme preto de operações',
      previewColor: '#334155',
      torsoColor: 0x1e293b,
      shirtColor: 0x334155,
      sleeveColor: 0x1e293b,
      pantsColor: 0x0f172a,
      shoeColor: 0x020617,
      hairColor: 0x111827,
      beltColor: 0x09090b,
    },
    jason: {
      id: 'jason',
      name: 'Jason',
      desc: 'Jaqueta surrada de Crystal Lake',
      previewColor: '#2f3b2c',
      torsoColor: 0x2f3b2c,
      shirtColor: 0x5c3a21,
      sleeveColor: 0x283226,
      pantsColor: 0x1f2421,
      shoeColor: 0x111827,
      hairColor: 0x1c1917,
      beltColor: 0x291c10,
      isJason: true,
    },
    breaking_bad: {
      id: 'breaking_bad',
      name: 'Breaking Bad (Hazmat)',
      desc: 'Macacão amarelo de laboratório',
      previewColor: '#facc15',
      torsoColor: 0xfacc15,
      shirtColor: 0xeab308,
      sleeveColor: 0xfacc15,
      pantsColor: 0xeab308,
      shoeColor: 0x1c1917,
      hairColor: 0x2b2118,
      beltColor: 0x334155,
      hazmatHood: true,
    },
    t800: {
      id: 't800',
      name: 'Exterminador T-800',
      desc: 'Jaqueta de couro preta e endoesqueleto',
      previewColor: '#18181b',
      torsoColor: 0x18181b,
      shirtColor: 0x27272a,
      sleeveColor: 0x18181b,
      pantsColor: 0x09090b,
      shoeColor: 0x09090b,
      hairColor: 0x271c15,
      beltColor: 0x71717a,
      isT800: true,
    },
    polo_branca: {
      id: 'polo_branca',
      name: 'Polo Branca',
      desc: 'Polo com gola e listra bordô',
      previewColor: '#f1f5f9',
      torsoColor: 0xf1f5f9,
      shirtColor: 0xf1f5f9,
      sleeveColor: 0xf1f5f9,
      pantsColor: 0x4b5563,
      shoeColor: 0x292524,
      hairColor: 0x2b2118,
      trimColor: 0x7f1d3a,
    },
    polo_lisa: {
      id: 'polo_lisa',
      name: 'Polo Lisa',
      desc: 'Polo de uma cor só, com gola e botões',
      previewColor: '#f1f5f9',
      torsoColor: 0xf1f5f9,
      shirtColor: 0xf1f5f9,
      sleeveColor: 0xf1f5f9,
      pantsColor: 0x4b5563,
      shoeColor: 0x292524,
      hairColor: 0x2b2118,
      trimColor: 0xcdd0d4,
      plainPolo: true,
    },
    polo_bordo: {
      id: 'polo_bordo',
      name: 'Polo Bordô',
      desc: 'Polo bordô com gola e listra creme',
      previewColor: '#7f1d3a',
      torsoColor: 0x7f1d3a,
      shirtColor: 0x7f1d3a,
      sleeveColor: 0x7f1d3a,
      pantsColor: 0x4b5563,
      shoeColor: 0x292524,
      hairColor: 0x2b2118,
      trimColor: 0xeadfc8,
    },
    camisa_lisa: {
      id: 'camisa_lisa',
      name: 'Camisa Lisa',
      desc: 'Camiseta de uma cor só, de manga curta',
      previewColor: '#d4d4d8',
      torsoColor: 0xd4d4d8,
      shirtColor: 0xd4d4d8,
      sleeveColor: 0xd4d4d8,
      pantsColor: 0x4b5563,
      shoeColor: 0x292524,
      hairColor: 0x2b2118,
      plainTee: true,
    },
  },
  headgears: {
    none: { id: 'none', name: 'Sem Acessório', desc: 'Cabelo padrão' },
    cap: { id: 'cap', name: 'Boné Urbano', desc: 'Boné escuro retrô' },
    police_hat: { id: 'police_hat', name: 'Quepe de Polícia', desc: 'Quepe com insígnia dourada' },
    army_helmet: { id: 'army_helmet', name: 'Capacete Militar', desc: 'Capacete do exército' },
    ski_mask: { id: 'ski_mask', name: 'Máscara Balaclava', desc: 'Máscara preta tática' },
    skull_mask: { id: 'skull_mask', name: 'Máscara Caveira', desc: 'Balaclava com estampa caveira' },
    gas_mask: { id: 'gas_mask', name: 'Máscara de Gás', desc: 'Visor escuro e filtros' },
    chicken_head: { id: 'chicken_head', name: 'Cabeça de Frango', desc: 'Crista vermelha e bico' },
    top_hat: { id: 'top_hat', name: 'Cartola Clássica', desc: 'Elegante para usar com terno' },
    jason_mask: { id: 'jason_mask', name: 'Máscara do Jason', desc: 'Máscara de hóquei marcada' },
    heisenberg_hat: { id: 'heisenberg_hat', name: 'Chapéu Heisenberg', desc: 'Chapéu preto clássico' },
    t800_head: { id: 't800_head', name: 'Crânio T-800', desc: 'Metade humano, metade endoesqueleto' },
    headphones: { id: 'headphones', name: 'Fone de Ouvido', desc: 'Arco escuro e conchas laranja' },
    bandana: { id: 'bandana', name: 'Bandana', desc: 'Faixa turquesa com nó atrás' },
    bear_beanie: { id: 'bear_beanie', name: 'Gorro de Ursinho', desc: 'Tricô creme com orelhas e cordões' },
  },
  vests: {
    none: { id: 'none', name: 'Sem Colete/Casaco', desc: 'Apenas a roupa base' },
    kevlar: { id: 'kevlar', name: 'Colete Balístico', desc: 'Kevlar preto · Puramente estético' },
    police_vest: { id: 'police_vest', name: 'Colete Polícia', desc: 'Azul com faixa · Puramente estético' },
    army_vest: { id: 'army_vest', name: 'Colete Militar', desc: 'Tático com bolsos · Puramente estético' },
    trench_coat: { id: 'trench_coat', name: 'Sobretudo / Casaco', desc: 'Casaco longo · Puramente estético' },
    gold_vest: { id: 'gold_vest', name: 'Colete Dourado', desc: 'Blindado dourado · Puramente estético' },
    backpack: { id: 'backpack', name: 'Mochila', desc: 'Nas costas, com duas alças · Puramente estético' },
  },
  faces: {
    none: { id: 'none', name: 'Rosto Limpo', desc: 'Sem barba ou óculos' },
    sunglasses: { id: 'sunglasses', name: 'Óculos Escuros', desc: 'Lentes escuras clássicas' },
    aviator: { id: 'aviator', name: 'Óculos Aviador', desc: 'Armação dourada estilosa' },
    eyepatch: { id: 'eyepatch', name: 'Tapa-Olho', desc: 'Tapa-olho preto com faixa' },
    beard_short: { id: 'beard_short', name: 'Barba Curta', desc: 'Barba aparada e bigode' },
    beard_full: { id: 'beard_full', name: 'Barba Cheia', desc: 'Barba volumosa de lenhador' },
    mustache: { id: 'mustache', name: 'Bigode Clássico', desc: 'Bigode marcante retrô' },
    beard_sunglasses: { id: 'beard_sunglasses', name: 'Barba + Óculos', desc: 'Combo barba cheia e óculos' },
    beard_eyepatch: { id: 'beard_eyepatch', name: 'Barba + Tapa-Olho', desc: 'Combo veterano com tapa-olho' },
    goatee_glasses: { id: 'goatee_glasses', name: 'Cavanhaque + Óculos', desc: 'Estilo Heisenberg: cavanhaque e óculos' },
    round_glasses: { id: 'round_glasses', name: 'Óculos Redondos', desc: 'Armação fina e lentes claras' },
    stubble_full: { id: 'stubble_full', name: 'Barba por Fazer', desc: 'Sombra no queixo, no bigode e nas laterais' },
    stubble_goatee: { id: 'stubble_goatee', name: 'Cavanhaque por Fazer', desc: 'Sombra só no bigode e no queixo' },
    cleft_chin: { id: 'cleft_chin', name: 'Queixo Fendido', desc: 'Covinha no meio do queixo' },
  },
  pants: {
    none: { id: 'none', name: 'Da Roupa', desc: 'Calça e calçado da roupa', previewColor: '#64748b' },
    jeans_azul: {
      id: 'jeans_azul', name: 'Calça Azul', desc: 'Jeans com bolsos e sapato preto', previewColor: '#4a78b0',
      color: 0x4a78b0, detailColor: 0x2c4a74, pattern: 'jeans',
      shoeColor: 0x18181b, soleColor: 0x09090b, footwear: 'social',
    },
    jeans_rasgado: {
      id: 'jeans_rasgado', name: 'Jeans Rasgado', desc: 'Rasgos no joelho e bota marrom', previewColor: '#26364f',
      color: 0x26364f, detailColor: 0xa9bbd6, pattern: 'ripped',
      shoeColor: 0x5b3a21, soleColor: 0x2a1a0e, footwear: 'boot',
    },
    cargo_grafite: {
      id: 'cargo_grafite', name: 'Cargo Grafite', desc: 'Bolsos laterais e bota preta', previewColor: '#3f4247',
      color: 0x3f4247, detailColor: 0x2b2d31, pattern: 'cargo',
      shoeColor: 0x18181b, soleColor: 0x09090b, footwear: 'boot',
    },
    xadrez: {
      id: 'xadrez', name: 'Calça Xadrez', desc: 'Listras cruzadas e tênis branco', previewColor: '#7a2430',
      color: 0x7a2430, detailColor: 0x2f0d13, pattern: 'plaid',
      shoeColor: 0xe7e5e4, soleColor: 0xa8a29e, footwear: 'sneaker',
    },
    short_esportivo: {
      id: 'short_esportivo', name: 'Short Esportivo', desc: 'Listra lateral e tênis branco', previewColor: '#1f7a5c',
      color: 0x1f7a5c, detailColor: 0xf1f5f9, pattern: 'sideStripe',
      shoeColor: 0xe7e5e4, soleColor: 0xa8a29e, footwear: 'sneaker', length: 0.3,
    },
    bermuda_jeans: {
      id: 'bermuda_jeans', name: 'Bermuda Jeans', desc: 'Barra dobrada e tênis preto', previewColor: '#54749c',
      color: 0x54749c, detailColor: 0x93aed0, pattern: 'foldedHem',
      shoeColor: 0x18181b, soleColor: 0xf5f5f4, footwear: 'sneaker', length: 0.38,
    },
    bermuda_florida: {
      id: 'bermuda_florida', name: 'Bermuda Florida', desc: 'Flores claras e chinelo', previewColor: '#d9772b',
      color: 0xd9772b, detailColor: 0xfff1d6, pattern: 'flowers',
      shoeColor: 0x292524, footwear: 'flipFlop', length: 0.38,
    },
  },
  hairstyles: HAIRSTYLES,
  skinTones: {
    claro: { id: 'claro', name: 'Claro', color: 0xe6bc98, hex: '#e6bc98' },
    medio: { id: 'medio', name: 'Médio', color: 0xd9a982, hex: '#d9a982' },
    bronze: { id: 'bronze', name: 'Bronzeado', color: 0xc68b59, hex: '#c68b59' },
    escuro: { id: 'escuro', name: 'Escuro', color: 0x7c4f2b, hex: '#7c4f2b' },
    muito_escuro: { id: 'muito_escuro', name: 'Muito Escuro', color: 0x4a2c17, hex: '#4a2c17' },
    ebano: { id: 'ebano', name: 'Ébano', color: 0x2d1a0e, hex: '#2d1a0e' },
    amarelo_claro: { id: 'amarelo_claro', name: 'Amarelo Claro', color: 0xf5d77f, hex: '#f5d77f' },
    amarelo: { id: 'amarelo', name: 'Amarelo', color: 0xf2c94c, hex: '#f2c94c' },
    vermelho: { id: 'vermelho', name: 'Vermelho', color: 0xd64545, hex: '#d64545' },
    carmesim: { id: 'carmesim', name: 'Carmesim', color: 0xa82828, hex: '#a82828' },
  },
};

export const DEFAULT_APPEARANCE = {
  outfit: 'comum_urbano',
  headgear: 'none',
  vest: 'none',
  face: 'none',
  pants: 'none',
  hairstyle: 'default',
  skinTone: 'medio',
  colors: {
    outfit: 'original', pants: 'original', shoes: 'original', headgear: 'original',
    face: 'original', vest: 'original', hair: 'original', skin: 'original',
    outfitTrim: 'original', pantsTrim: 'original',
  },
};

// Compatibilidade com skins legadas
export const SKINS = {
  urbano: {
    id: 'urbano',
    name: 'Urbano (Jaqueta)',
    previewColor: '#2c5282',
    skinTone: 0xd9a982,
    hairColor: 0x2b2118,
    torsoColor: 0x2b4c7e,
    shirtColor: 0xcbd5e1,
    sleeveColor: 0x243f6b,
    pantsColor: 0x3b4d63,
    shoeColor: 0xd6d3d1,
    hasCap: false,
  },
  casual: {
    id: 'casual',
    name: 'Casual (Moletom)',
    previewColor: '#9b2c2c',
    skinTone: 0xc68b59,
    hairColor: 0x1c1917,
    torsoColor: 0x9b2c2c,
    shirtColor: 0x7f1d1d,
    sleeveColor: 0x8a2626,
    pantsColor: 0x5c5346,
    shoeColor: 0x292524,
    hasCap: true,
    capColor: 0x292524,
  },
};

export const WEAPONS = {
  smg: {
    id: 'smg',
    slot: 1,
    name: 'Metralhadora',
    shortName: 'SMG',
    summary: '460 RPM · 11 dano · 30',
    rpm: 460,
    damage: 11,
    headshotMultiplier: 1.5,
    pellets: 1,
    magSize: 30,
    reloadTime: 1.5,
    maxRange: 110,
    automatic: true,
    spread: 0.008,
    adsSpread: 0.002,
    adsFov: 58,
    tracerDuration: 0.07,
    tracerSpeed: 190,
    tracerColor: 0xfef08a,
    recoilKick: 0.022,
    cameraKick: 0.009,
    soundProfile: 'smg',
  },
  shotgun: {
    id: 'shotgun',
    slot: 2,
    name: 'Escopeta',
    shortName: 'DOZE',
    summary: '8x26 dano · 6',
    rpm: 58,
    damage: 26, // 8 x 26 = 208 HP de perto
    headshotMultiplier: 1.25,
    pellets: 8,
    magSize: 6,
    reloadTime: 2.0,
    maxRange: 42,
    automatic: false,
    spread: 0.079,
    adsSpread: 0.055,
    adsFov: 60,
    tracerDuration: 0.09,
    tracerSpeed: 150,
    tracerColor: 0xfdba74,
    recoilKick: 0.085,
    recoilImpulse: 4.6,
    cameraKick: 0.045,
    soundProfile: 'shotgun',
  },
  sniper: {
    id: 'sniper',
    slot: 3,
    name: 'Sniper',
    shortName: 'SNIPER',
    summary: '41 corpo · 119 HS até 22m (68 longe) · Lenta e pesada',
    rpm: 30, // 2,0s entre tiros (favorece trocação!)
    damage: 41,
    armDamage: 17,
    headshotDamage: 119,
    headshotFalloffStart: 22,
    headshotFarDamage: 68,
    falloffStart: 24,
    falloffEnd: 100,
    minFalloffMult: 0.5,
    penetration: true, // Vara o primeiro jogador e continua até a parede/segundo jogador
    penetrationHeadDamage: 34,
    penetrationBodyDamage: 9,
    penetrationArmDamage: 6,
    hasScope: true,
    scopeFov: 26,
    moveSpeedMult: 0.82, // Arma longa e pesada
    pellets: 1,
    magSize: 4,
    reloadTime: 2.8,
    maxRange: 145,
    automatic: false,
    spread: 0.065, // Muito imprecisa sem mirar (obriga usar luneta com brilho!)
    adsSpread: 0, // 100% de precisão quando mirando
    adsFov: 26,
    tracerDuration: 0.14,
    tracerSpeed: 280,
    tracerColor: 0x93c5fd,
    recoilKick: 0.09,
    recoilImpulse: 3.8,
    cameraKick: 0.048,
    soundProfile: 'rifle',
  },
  ak47: {
    id: 'ak47',
    slot: 4,
    name: 'AK-47',
    shortName: 'AK-47',
    summary: '390 RPM · 34 dano · 30',
    rpm: 390,
    damage: 34,
    headshotMultiplier: 1.6,
    pellets: 1,
    magSize: 30,
    reloadTime: 1.9,
    maxRange: 130,
    automatic: true,
    spread: 0.028,
    adsSpread: 0.011,
    adsFov: 52,
    tracerDuration: 0.08,
    tracerSpeed: 210,
    tracerColor: 0xfbbf24,
    recoilKick: 0.04,
    cameraKick: 0.018,
    soundProfile: 'ak47',
  },
  bazooka: {
    id: 'bazooka',
    slot: 5,
    name: 'Bazuca',
    shortName: 'BAZUCA',
    summary: 'Míssil · Hitkill direto · 4.5m',
    rpm: 24,
    damage: 136, // Hitkill se pegar em cheio
    splashRadius: 4.5,
    explosive: true,
    projectileSpeed: 75.6, // m/s (visível voando e interceptável por balas)
    pellets: 1,
    magSize: 1,
    reloadTime: 2.3,
    maxRange: 120,
    automatic: false,
    spread: 0.004,
    adsSpread: 0,
    adsFov: 58,
    transparentSight: true,
    moveSpeedMult: 0.84, // Arma pesada
    tracerDuration: 0.16,
    tracerSpeed: 95,
    tracerColor: 0xf97316,
    recoilKick: 0.16,
    recoilImpulse: 9.8,
    cameraKick: 0.095,
    fireShake: 0.65,
    soundProfile: 'rocket',
  },
  rpg: {
    id: 'rpg',
    slot: 6,
    name: 'RPG-7',
    shortName: 'RPG',
    summary: 'Foguete · Hitkill direto · 5.5m',
    rpm: 22,
    damage: 147, // Hitkill se pegar em cheio
    splashRadius: 5.5,
    explosive: true,
    projectileSpeed: 75.6, // m/s
    pellets: 1,
    magSize: 1,
    reloadTime: 2.6,
    maxRange: 130,
    automatic: false,
    spread: 0.003,
    adsSpread: 0,
    adsFov: 56,
    transparentSight: true,
    moveSpeedMult: 0.84, // Arma pesada
    tracerDuration: 0.18,
    tracerSpeed: 90,
    tracerColor: 0xef4444,
    recoilKick: 0.18,
    recoilImpulse: 11.2,
    cameraKick: 0.11,
    fireShake: 0.8,
    soundProfile: 'rocket',
  },
  wind_launcher: {
    id: 'wind_launcher',
    slot: 21,
    name: 'Lançador de Vento',
    shortName: 'VENTO',
    summary: 'Impulso forte · Sem dano · 30 tiros por vida',
    rpm: 35,
    damage: 0,
    splashRadius: 6,
    windImpulse: 36,
    totalAmmo: 30,
    explosive: true,
    projectileSpeed: 42,
    projectileLifetime: 2.33,
    pellets: 1,
    magSize: 1,
    reloadTime: 1.35,
    maxRange: 100,
    automatic: false,
    spread: 0,
    adsSpread: 0,
    adsFov: 58,
    transparentSight: true,
    moveSpeedMult: 0.95,
    tracerColor: 0x67e8f9,
    recoilKick: 0.08,
    cameraKick: 0.035,
    fireShake: 0.3,
    soundProfile: 'wind',
  },
  gravity_launcher: {
    id: 'gravity_launcher', slot: 22, name: 'Buraco de Bolso', shortName: 'GRAVIDADE',
    summary: 'Cria uma sucção que arrasta jogadores por 3,4s · Sem dano',
    utilityImpact: 'pull', splashRadius: 8, pullDuration: 3.4, pullAcceleration: 125,
    explosive: true, projectileSpeed: 45, projectileLifetime: 1.2,
    rpm: 24, damage: 0, pellets: 1, magSize: 1, reloadTime: 2,
    spread: 0, adsSpread: 0, adsFov: 60, moveSpeedMult: 0.94,
    tracerColor: 0xc084fc, recoilKick: 0.08, cameraKick: 0.03, soundProfile: 'wind',
  },
  glue_launcher: {
    id: 'glue_launcher', slot: 23, name: 'Cuspidor de Cola', shortName: 'COLA',
    summary: 'Reduz o movimento dos alvos por 2,5s · Sem dano',
    utilityImpact: 'glue', splashRadius: 3.8, glueDuration: 2.5, glueSpeedMult: 0.3,
    explosive: true, projectileSpeed: 48, projectileGravity: 1.2, projectileLifetime: 1.13,
    rpm: 78, damage: 0, pellets: 1, magSize: 3, reloadTime: 1.65,
    spread: 0, adsSpread: 0, adsFov: 63, moveSpeedMult: 0.98,
    tracerColor: 0xa3e635, recoilKick: 0.06, cameraKick: 0.022, soundProfile: 'wind',
  },
  blink_launcher: {
    id: 'blink_launcher', slot: 24, name: 'Atalho de Bolso', shortName: 'ATALHO',
    summary: 'Teleporta você para uma superfície livre perto do impacto · Sem dano',
    utilityImpact: 'blink', splashRadius: 2.2,
    explosive: true, projectileSpeed: 45, projectileGravity: 3.2, projectileLifetime: 1.33,
    rpm: 30, damage: 0, pellets: 1, magSize: 1, reloadTime: 1.65,
    spread: 0, adsSpread: 0, adsFov: 62, moveSpeedMult: 0.98,
    tracerColor: 0xfbbf24, recoilKick: 0.07, cameraKick: 0.025, soundProfile: 'wind',
  },
  arc_carbine: {
    id: 'arc_carbine', slot: 25, name: 'Carabina Relâmpago', shortName: 'RAIO',
    summary: '34 de dano fixo em qualquer distância · Raio salta p/ até 2 alvos',
    noDistanceFalloff: true,
    rpm: 367, damage: 34, headshotMultiplier: 1.55, pellets: 1, magSize: 12, reloadTime: 1.5,
    maxRange: 85, automatic: true, spread: 0.013, adsSpread: 0.003, adsFov: 62,
    moveSpeedMult: 0.96, tracerColor: 0x52ddff, tracerSpeed: 260, tracerDuration: 0.09,
    recoilKick: 0.054, cameraKick: 0.016, soundProfile: 'rifle', chain: { range: 6, damage: [22, 14] },
  },
  mark_pistol: {
    id: 'mark_pistol', slot: 26, name: 'Pistola Carimbo', shortName: 'CARIMBO',
    summary: '10 tiros · Marca o rival por 8s através das paredes (+17 dano no próximo acerto)',
    rpm: 120, damage: 28, headshotMultiplier: 1.6, pellets: 1, magSize: 10, reloadTime: 1.55,
    maxRange: 60, automatic: false, spread: 0.017, adsSpread: 0.007, adsFov: 66,
    moveSpeedMult: 1.05, tracerColor: 0xf472b6, tracerSpeed: 145, tracerDuration: 0.10,
    recoilKick: 0.06, cameraKick: 0.014, soundProfile: 'pistol', mark: { duration: 8, bonusDamage: 17 },
  },
  minigun: {
    id: 'minigun',
    slot: 7,
    name: 'Minigun',
    shortName: 'MINIGUN',
    summary: '1100 RPM · 300 mun. · Recarga 4.5s',
    rpm: 1100, // Muito rápida (~18 tiros/s)
    damage: 10,
    headshotMultiplier: 1.6,
    pellets: 1,
    magSize: 300,
    reloadTime: 4.5, // Lenta ao recarregar
    maxRange: 115,
    automatic: true,
    spread: 0.032,
    adsSpread: 0.015,
    adsFov: 60,
    transparentSight: true,
    moveSpeedMult: 0.78, // Arma muito pesada
    tracerDuration: 0.055,
    tracerSpeed: 210,
    tracerColor: 0xfde047,
    recoilKick: 0.014,
    recoilImpulse: 1.488, // 18.3 tiros/s * 1.488 (~27.3 m/s²) > gravidade (16.2): dá pra VOAR mirando pro chão!
    cameraKick: 0.005,
    soundProfile: 'smg',
  },

  // ---- Pistolas e Secundárias ----
  shorty: {
    id: 'shorty',
    slot: 8,
    name: 'Shorty (Doze Curta)',
    shortName: 'SHORTY',
    summary: '2 tiros · 8x29 perto · Curta',
    rpm: 80,
    damage: 29,
    headshotMultiplier: 1.25,
    pellets: 8,
    magSize: 2,
    reloadTime: 1.35,
    maxRange: 24,
    automatic: false,
    spread: 0.0945,
    adsSpread: 0.0665,
    adsFov: 62,
    tracerDuration: 0.07,
    tracerSpeed: 145,
    tracerColor: 0xfdba74,
    recoilKick: 0.08,
    recoilImpulse: 4.2,
    cameraKick: 0.042,
    soundProfile: 'shotgun',
  },
  revolver: {
    id: 'revolver',
    slot: 9,
    name: 'Revólver .357',
    shortName: 'REVÓLVER',
    summary: '6 balas · 59 corpo · 103 HS',
    rpm: 115,
    damage: 59,
    headshotMultiplier: 1.75,
    pellets: 1,
    magSize: 6,
    reloadTime: 1.85,
    maxRange: 100,
    automatic: false,
    spread: 0.007,
    adsSpread: 0.001,
    adsFov: 56,
    tracerDuration: 0.08,
    tracerSpeed: 220,
    tracerColor: 0xfef08a,
    recoilKick: 0.06,
    cameraKick: 0.032,
    soundProfile: 'rifle',
  },
  deagle: {
    id: 'deagle',
    slot: 10,
    name: 'Desert Eagle',
    shortName: 'DEAGLE',
    summary: '7 balas · 54 corpo · 95 HS',
    rpm: 100, // Cooldown maior entre disparos pesados
    damage: 54,
    headshotMultiplier: 1.75,
    pellets: 1,
    magSize: 7,
    reloadTime: 1.7,
    maxRange: 105,
    automatic: false,
    spread: 0.008,
    adsSpread: 0.0015,
    adsFov: 56,
    tracerDuration: 0.08,
    tracerSpeed: 220,
    tracerColor: 0xfde047,
    recoilKick: 0.065,
    cameraKick: 0.035,
    soundProfile: 'ak47',
  },
  pistol9mm: {
    id: 'pistol9mm',
    slot: 11,
    name: 'Pistola 9mm',
    shortName: '9MM',
    summary: '15 balas · 28 dano · Ágil',
    rpm: 260,
    damage: 28,
    headshotMultiplier: 1.7,
    pellets: 1,
    magSize: 15,
    reloadTime: 1.2,
    maxRange: 85,
    automatic: false,
    spread: 0.009,
    adsSpread: 0.0025,
    adsFov: 60,
    tracerDuration: 0.06,
    tracerSpeed: 200,
    tracerColor: 0xfef08a,
    recoilKick: 0.025,
    cameraKick: 0.011,
    soundProfile: 'smg',
  },
  uzi: {
    id: 'uzi',
    slot: 12,
    name: 'Uzi',
    shortName: 'UZI',
    summary: '680 RPM · 32 balas · 14 dano',
    rpm: 680,
    damage: 14,
    headshotMultiplier: 1.6,
    pellets: 1,
    magSize: 32,
    reloadTime: 1.5,
    maxRange: 75,
    automatic: true,
    spread: 0.022,
    adsSpread: 0.009,
    adsFov: 60,
    tracerDuration: 0.055,
    tracerSpeed: 185,
    tracerColor: 0xfef08a,
    recoilKick: 0.018,
    cameraKick: 0.008,
    soundProfile: 'smg',
  },

  // ---- Armas Brancas (Botão Esq: Ataque | Botão Dir: Skill exclusiva | HS = Hitkill) ----
  chainsaw: {
    id: 'chainsaw',
    slot: 13,
    name: 'Serra Elétrica',
    shortName: 'SERRA',
    summary: 'Corte contínuo · 23/tick · Bateria 1.5x maior (Troque com [R])',
    melee: true,
    usesBattery: true,
    moveSpeedMult: 1.02,
    rpm: 420, // 7 cortes/s
    damage: 23,
    lethalMeleeHeadshot: false,
    range: 2.55,
    swingType: 'chainsaw',
    magSize: 68, // ~7.5s de corte contínuo (1.5x mais bateria)
    reloadTime: 2.2, // tempo de troca de bateria
    automatic: true,
    recoilKick: 0.025,
    cameraKick: 0.008,
    fireShake: 0.06,
    soundProfile: 'chainsaw',
    meleeMark: 'slash',
    skill: {
      name: 'Sobrecarga',
      type: 'dash_strike',
      cooldown: 5.5,
      damage: 73,
      range: 3.1,
      dashSpeed: 13.5,
      batteryCost: 10,
      color: 0xfacc15,
    },
  },
  knife: {
    id: 'knife',
    slot: 14,
    name: 'Faca',
    shortName: 'FACA',
    summary: '34 dano (113 costas) · Skill: Bote',
    melee: true,
    moveSpeedMult: 1.18, // Mais leve e ágil
    rpm: 105, // cooldown ~0.57s
    damage: 34,
    backstabDamage: 113, // Hitkill pelas costas!
    range: 2.1,
    swingType: 'thrust',
    magSize: 1,
    reloadTime: 0,
    automatic: true,
    recoilKick: 0.04,
    cameraKick: 0.012,
    skill: {
      name: 'Bote Rápido',
      type: 'dash_strike',
      cooldown: 4.0,
      damage: 51,
      backstabDamage: 113,
      range: 2.8,
      dashSpeed: 12.5,
      color: 0xe2e8f0,
    },
  },
  katana: {
    id: 'katana',
    slot: 8,
    name: 'Katana',
    shortName: 'KATANA',
    summary: '47 dano · 2.8m · Skill: Corte Relâmpago',
    melee: true,
    moveSpeedMult: 1.14,
    rpm: 80, // cooldown 0.75s
    damage: 47,
    range: 2.8,
    swingType: 'slash',
    magSize: 1,
    reloadTime: 0,
    automatic: true,
    recoilKick: 0.055,
    cameraKick: 0.018,
    skill: {
      name: 'Corte Relâmpago',
      type: 'iaijutsu_dash',
      cooldown: 5.5,
      damage: 77,
      range: 4.5,
      dashSpeed: 17.5,
      color: 0x38bdf8,
    },
  },
  axe: {
    id: 'axe',
    slot: 9,
    name: 'Machado',
    shortName: 'MACHADO',
    summary: '62 dano · 2.5m · Skill: Executor',
    melee: true,
    moveSpeedMult: 1.08,
    rpm: 54, // cooldown ~1.11s
    damage: 62,
    range: 2.5,
    swingType: 'heavy',
    magSize: 1,
    reloadTime: 0,
    automatic: false,
    recoilKick: 0.085,
    cameraKick: 0.032,
    skill: {
      name: 'Golpe Executor',
      type: 'execute_cleave',
      cooldown: 6.5,
      damage: 93,
      executeDamage: 130, // Se alvo <= 50 HP, executa instantaneamente
      executeThreshold: 50,
      range: 3.2,
      shake: 0.45,
      color: 0xf97316,
    },
  },
  sledgehammer: {
    id: 'sledgehammer',
    slot: 10,
    name: 'Marreta',
    shortName: 'MARRETA',
    summary: '70 dano · 2.6m · Skill: Terremoto',
    melee: true,
    moveSpeedMult: 1.06,
    rpm: 46, // cooldown ~1.30s
    damage: 70,
    range: 2.6,
    swingType: 'heavy',
    magSize: 1,
    reloadTime: 0,
    automatic: false,
    recoilKick: 0.11,
    cameraKick: 0.045,
    fireShake: 0.25,
    skill: {
      name: 'Terremoto',
      type: 'ground_slam',
      cooldown: 7.0,
      damage: 81,
      radius: 4.4,
      shake: 0.85,
      color: 0xfacc15,
    },
  },
  golden_sword: {
    id: 'golden_sword',
    slot: 33,
    name: 'Lasca de Ouro',
    shortName: 'LASCA',
    summary: '45 dano · 2.7m · Skill: Estouro Dourado (79 a 40 em área)',
    melee: true,
    // O host confere distância, parede e espera desta arma.
    hostChecksReach: true,
    moveSpeedMult: 1.1,
    rpm: 70,
    damage: 45,
    range: 2.7,
    swingType: 'slash',
    magSize: 1,
    reloadTime: 0,
    automatic: false,
    recoilKick: 0.07,
    cameraKick: 0.028,
    skill: {
      name: 'Estouro Dourado',
      type: 'golden_burst',
      swingType: 'heavy',
      cooldown: 7.0,
      missCooldown: 2.0,
      damage: 79,
      edgeDamage: 40,
      radius: 4.5,
      shake: 0.7,
      color: 0xf2c14e,
    },
  },
  scythe: {
    id: 'scythe',
    slot: 11,
    name: 'Foice',
    shortName: 'FOICE',
    summary: '51 dano (+10 cura) · Cooldown maior · Skill: Ceifa',
    melee: true,
    moveSpeedMult: 1.12,
    rpm: 52, // cooldown ~1.15s
    damage: 51,
    lifesteal: 10, // Cura +10 HP ao acertar
    range: 3.3,
    swingType: 'slash',
    magSize: 1,
    reloadTime: 0,
    automatic: false,
    recoilKick: 0.065,
    cameraKick: 0.022,
    skill: {
      name: 'Ceifa Sombria',
      type: 'reap_spin',
      cooldown: 7.5,
      damage: 68,
      lifesteal: 25, // Cura +25 HP por inimigo atingido
      radius: 3.8,
      color: 0xc084fc,
    },
  },
  spear: {
    id: 'spear',
    slot: 12,
    name: 'Lança',
    shortName: 'LANÇA',
    summary: '54 dano · 3.8m · Skill: Investida',
    melee: true,
    moveSpeedMult: 1.12,
    rpm: 64, // cooldown ~0.94s
    damage: 54,
    headshotMultiplier: 1.5,
    range: 3.8, // Maior alcance corpo a corpo!
    swingType: 'thrust',
    magSize: 1,
    reloadTime: 0,
    automatic: false,
    recoilKick: 0.06,
    cameraKick: 0.02,
    skill: {
      name: 'Investida Perfurante',
      type: 'pierce_lunge',
      cooldown: 5.5,
      damage: 90,
      headshotDamage: 124,
      range: 6.0,
      dashSpeed: 42,
      color: 0x34d399,
    },
  },
  machete: {
    id: 'machete',
    slot: 29,
    name: 'Facão (Machete)',
    shortName: 'FACÃO',
    summary: '66 dano · 2.7m · Skill: Corte Brutal (86 dano)',
    melee: true,
    moveSpeedMult: 1.1,
    rpm: 62, // cooldown ~0.97s
    damage: 66,
    range: 2.7,
    swingType: 'slash',
    magSize: 1,
    reloadTime: 0,
    automatic: false,
    recoilKick: 0.07,
    cameraKick: 0.025,
    meleeMark: 'slash',
    skill: {
      name: 'Corte Brutal',
      type: 'dash_strike',
      cooldown: 5.5,
      damage: 86,
      range: 3.4,
      dashSpeed: 13.5,
      color: 0xef4444,
    },
  },
  baseball_bat: {
    id: 'baseball_bat',
    slot: 30,
    name: 'Taco de Beisebol',
    shortName: 'TACO',
    summary: '61 dano · 2.85m · Skill: Home Run (79 dano + arremesso)',
    melee: true,
    moveSpeedMult: 1.09,
    rpm: 58, // cooldown ~1.03s
    damage: 61,
    range: 2.85,
    swingType: 'heavy',
    magSize: 1,
    reloadTime: 0,
    automatic: false,
    recoilKick: 0.085,
    cameraKick: 0.03,
    meleeMark: 'dent',
    skill: {
      name: 'Home Run',
      type: 'reap_spin',
      cooldown: 6.0,
      damage: 79,
      radius: 3.3,
      hitEffect: 'peel',
      shake: 0.4,
      color: 0xf59e0b,
    },
  },
  crowbar: {
    id: 'crowbar',
    slot: 31,
    name: 'Pé de Cabra',
    shortName: 'PÉ CABRA',
    summary: '57 dano · 2.55m · Skill: Alavanca (executa <= 45 HP)',
    melee: true,
    moveSpeedMult: 1.12,
    rpm: 68, // cooldown ~0.88s
    damage: 57,
    range: 2.55,
    swingType: 'heavy',
    magSize: 1,
    reloadTime: 0,
    automatic: false,
    recoilKick: 0.075,
    cameraKick: 0.026,
    meleeMark: 'dent',
    skill: {
      name: 'Golpe de Alavanca',
      type: 'execute_cleave',
      cooldown: 6.0,
      damage: 81,
      executeDamage: 124,
      executeThreshold: 45,
      range: 3.1,
      shake: 0.35,
      color: 0xdc2626,
    },
  },
  brass_knuckles: {
    id: 'brass_knuckles',
    slot: 32,
    name: 'Soco Inglês',
    shortName: 'SOCO',
    summary: '45 dano · Ágil · Skill: Gancho Nocaute (75 dano)',
    melee: true,
    moveSpeedMult: 1.18,
    rpm: 88, // cooldown ~0.68s
    damage: 45,
    range: 2.15,
    swingType: 'thrust',
    magSize: 1,
    reloadTime: 0,
    automatic: false,
    recoilKick: 0.05,
    cameraKick: 0.018,
    meleeMark: 'dent',
    skill: {
      name: 'Gancho Nocaute',
      type: 'dash_strike',
      cooldown: 4.8,
      damage: 75,
      range: 2.8,
      dashSpeed: 14.0,
      color: 0xfacc15,
    },
  },
  spring_staff: {
    id: 'spring_staff', slot: 28, name: 'Bastão de Mola', shortName: 'MOLA',
    summary: '36 dano · Botão direito: arremessa longe ou impulsiona do chão',
    melee: true, moveSpeedMult: 1.1, rpm: 72, damage: 36, range: 3.05, swingType: 'thrust',
    magSize: 1, reloadTime: 0, automatic: false, cameraKick: 0.024,
    skill: { name: 'Elevador', type: 'spring_launch', cooldown: 5.5, range: 4.0, damage: 25, lift: 14.5, push: 22, selfLift: 13.5, color: 0xfde047 },
  },
  // ---- 6 Novas Armas Famosas & Diferenciadas ----
  flamethrower: {
    id: 'flamethrower',
    slot: 15,
    name: 'Lança-Chamas',
    shortName: 'CHAMAS',
    summary: 'Fogo contínuo em camadas · 12 de dano · 10.5m · 80',
    soundProfile: 'flamethrower',
    isFlamethrower: true,
    moveSpeedMult: 0.90,
    rpm: 560,
    damage: 12,
    headshotMultiplier: 1.25,
    pellets: 1,
    spread: 0.055,
    adsSpread: 0.04,
    adsFov: 68,
    magSize: 80,
    reloadTime: 2.8,
    automatic: true,
    maxRange: 10.5,
    recoilKick: 0.015,
    recoilImpulse: 0.38,
    cameraKick: 0.005,
    tracerColor: 0xff7b1c,
    noBulletHole: true,
  },
  grenade_launcher: {
    id: 'grenade_launcher',
    slot: 16,
    name: 'Lança-Granadas MGL',
    shortName: 'MGL',
    summary: 'Granada parabólica forte · 40 impacto direto + explosão · 6',
    soundProfile: 'grenade_launcher',
    isGrenadeLauncher: true,
    grenadeType: 'mgl',
    directImpactDamage: 40,
    moveSpeedMult: 0.91,
    rpm: 56,
    damage: 113,
    headshotMultiplier: 1.0,
    pellets: 1,
    spread: 0.006,
    adsSpread: 0.002,
    adsFov: 60,
    magSize: 6,
    reloadTime: 2.6,
    automatic: false,
    maxRange: 95,
    recoilKick: 0.14,
    recoilImpulse: 5.2,
    cameraKick: 0.05,
    fireShake: 0.28,
    tracerColor: 0xf97316,
  },
  recursion_launcher: {
    id: 'recursion_launcher',
    slot: 50,
    name: 'Lançador de Recursão',
    shortName: 'RECURSÃO',
    summary: 'Bombas de Recursão (3 estágios) · 34 impacto direto · 2 cargas',
    soundProfile: 'grenade_launcher',
    isGrenadeLauncher: true,
    grenadeType: 'recursion',
    directImpactDamage: 34,
    moveSpeedMult: 0.88,
    rpm: 32,
    damage: 136,
    headshotMultiplier: 1.0,
    pellets: 1,
    spread: 0.006,
    adsSpread: 0.002,
    adsFov: 60,
    magSize: 2,
    reloadTime: 3.1,
    automatic: false,
    maxRange: 95,
    recoilKick: 0.15,
    recoilImpulse: 5.6,
    cameraKick: 0.055,
    fireShake: 0.32,
    tracerColor: 0xa855f7,
  },
  heavy_mortar: {
    id: 'heavy_mortar',
    slot: 52,
    name: 'Morteiro Pesado',
    shortName: 'MORTEIRÃO',
    summary: 'Quica infinito no chão até acertar rival ou parede · Explode perto do rival · Explosão enorme (125 dano) · 1 tiro',
    soundProfile: 'rocket',
    explosive: true,
    infiniteFloorBounce: true,
    bounceRestitution: 0.96,
    minFloorBounceVy: 12.96,
    projectileSpeed: 43.2,
    projectileGravity: 40.5,
    projectileLifetime: 6.67,
    splashRadius: 7.0,
    proximityRadius: 4.5,
    damage: 125,
    moveSpeedMult: 0.84,
    rpm: 28,
    pellets: 1,
    magSize: 1,
    reloadTime: 2.9,
    maxRange: 140,
    automatic: false,
    spread: 0.004,
    adsSpread: 0,
    adsFov: 56,
    transparentSight: true,
    tracerColor: 0xf97316,
    recoilKick: 0.17,
    recoilImpulse: 7.5,
    cameraKick: 0.09,
    fireShake: 0.75,
  },
  crossbow: {
    id: 'crossbow',
    slot: 17,
    name: 'Besta (Crossbow)',
    shortName: 'BESTA',
    summary: 'Silenciosa · 73 corpo · Hitkill na cabeça (147 HS) · acerta de raspão · 1',
    nearMissRadius: 0.5,
    soundProfile: 'crossbow',
    silenced: true,
    noHeadshotFalloff: true,
    moveSpeedMult: 0.98,
    rpm: 70,
    damage: 73,
    headshotDamage: 147,
    pellets: 1,
    spread: 0.005,
    adsSpread: 0.0005,
    adsFov: 50,
    magSize: 1,
    reloadTime: 0.85,
    automatic: false,
    maxRange: 95,
    recoilKick: 0.06,
    cameraKick: 0.018,
    tracerColor: 0xe2e8f0,
  },
  railgun: {
    id: 'railgun',
    slot: 18,
    name: 'Railgun Laser',
    shortName: 'RAILGUN',
    summary: 'Feixe perfurante · 57 corpo (113 HS em qualquer distância) · 4',
    soundProfile: 'railgun',
    piercePlayers: true,
    noHeadshotFalloff: true,
    tracerDuration: 0.26,
    moveSpeedMult: 0.92,
    rpm: 33,
    damage: 57,
    headshotDamage: 113,
    pellets: 1,
    spread: 0.003,
    adsSpread: 0,
    adsFov: 48,
    magSize: 4,
    reloadTime: 0.5,
    automatic: false,
    maxRange: 140,
    recoilKick: 0.14,
    recoilImpulse: 6.2,
    cameraKick: 0.048,
    fireShake: 0.22,
    tracerColor: 0x38bdf8,
  },
  m4a1: {
    id: 'm4a1',
    slot: 19,
    name: 'M4A1 Silenciada',
    shortName: 'M4A1-S',
    summary: '520 RPM · Silenciosa · 26 dano · 30',
    soundProfile: 'silenced',
    silenced: true,
    moveSpeedMult: 0.94,
    rpm: 520,
    damage: 26,
    headshotMultiplier: 1.75,
    pellets: 1,
    spread: 0.009,
    adsSpread: 0.0025,
    adsFov: 58,
    magSize: 30,
    reloadTime: 1.85,
    automatic: true,
    maxRange: 105,
    recoilKick: 0.042,
    cameraKick: 0.012,
    tracerColor: 0xfef08a,
  },
  throwing_knives: {
    id: 'throwing_knives',
    slot: 20,
    name: 'Facas Arremessáveis',
    shortName: 'FACAS',
    summary: '38 de dano · Facas silenciosas e rápidas · 16 facas',
    soundProfile: 'throwing_knives',
    silenced: true,
    isThrowingKnife: true,
    projectileSpeed: 43.5,
    projectileGravity: 4.5,
    projectileLifetime: 1.05,
    moveSpeedMult: 1.12,
    rpm: 145,
    damage: 38,
    headshotMultiplier: 1.6,
    pellets: 1,
    spread: 0.008,
    adsSpread: 0.003,
    adsFov: 68,
    magSize: 16,
    reloadTime: 1.35,
    automatic: false,
    maxRange: 30,
    recoilKick: 0.045,
    cameraKick: 0.01,
    tracerColor: 0xcbd5e1,
  },
  ...Object.fromEntries(ODD_WEAPONS.map((cfg) => [cfg.id, cfg])),
  ...Object.fromEntries(BASE_WEAPONS.map((cfg) => [cfg.id, cfg])),
};

export const WEAPON_LIST = [
  WEAPONS.smg,
  WEAPONS.shotgun,
  WEAPONS.sniper,
  WEAPONS.ak47,
  WEAPONS.m4a1,
  WEAPONS.bazooka,
  WEAPONS.rpg,
  WEAPONS.wind_launcher,
  WEAPONS.gravity_launcher,
  WEAPONS.glue_launcher,
  WEAPONS.blink_launcher,
  WEAPONS.arc_carbine,
  WEAPONS.minigun,
  WEAPONS.flamethrower,
  WEAPONS.grenade_launcher,
  WEAPONS.recursion_launcher,
  WEAPONS.heavy_mortar,
  WEAPONS.crossbow,
  WEAPONS.railgun,
  ...BASE_WEAPONS,
  WEAPONS.shorty,
  WEAPONS.revolver,
  WEAPONS.deagle,
  WEAPONS.pistol9mm,
  WEAPONS.uzi,
  WEAPONS.throwing_knives,
  WEAPONS.mark_pistol,
  WEAPONS.chainsaw,
  WEAPONS.knife,
  WEAPONS.katana,
  WEAPONS.axe,
  WEAPONS.sledgehammer,
  WEAPONS.golden_sword,
  WEAPONS.scythe,
  WEAPONS.spear,
  WEAPONS.machete,
  WEAPONS.baseball_bat,
  WEAPONS.crowbar,
  WEAPONS.brass_knuckles,
  ...ODD_WEAPONS,
  WEAPONS.spring_staff,
];

export const EFFECTS = {
  BULLET_HOLE_LIFETIME: 10, // Marcas de tiro somem em 10 segundos
  BULLET_HOLE_POOL_SIZE: 96,
  TRACER_POOL_SIZE: 64,
  SPARK_POOL_SIZE: 96,
  SMOKE_POOL_SIZE: 220,
  FIRE_POOL_SIZE: 120,
};

// Utilitários arremessáveis (o jogador escolhe 2 para usar nas teclas [Q] e [Z]):
export const UTILITY_IDS = ['frag', 'flash', 'recursion', 'molotov', 'smoke', 'impulse', 'heal', 'vortex'];
export const DEFAULT_UTILITIES = ['frag', 'flash'];

export const GRENADES = {
  frag: {
    id: 'frag',
    name: 'Granada',
    icon: '💣',
    summary: 'Explosão de alto dano (95) em área · 30s recarga',
    cooldown: 30, // 30 segundos
    fuse: 2.0,
    throwSpeed: 17,
    radius: 5.5,
    damage: 95,
    color: 0x4d7c0f,
    explosionColor: 0xf97316,
  },
  molotov: {
    id: 'molotov',
    name: 'Molotov',
    icon: '🔥',
    summary: 'Espalha fogo no chão por 5s causando dano contínuo · 30s recarga',
    cooldown: 30,
    fuse: 3,
    throwSpeed: 16,
    radius: 4.5,
    duration: 5,
    damageInterval: 0.5,
    damage: 20,
    color: 0x3f6212,
    explosionColor: 0xf97316,
  },
  flash: {
    id: 'flash',
    name: 'Flash',
    icon: '⚡',
    summary: 'Clarão que cega quem estiver no raio por 3s · 60s recarga',
    cooldown: 60, // 1 minuto
    fuse: 1.35,
    throwSpeed: 18,
    radius: 18,
    blindDuration: 3.0,
    color: 0xe2e8f0,
    explosionColor: 0xffffff,
  },
  recursion: {
    id: 'recursion',
    name: 'Recursão',
    icon: '🌀',
    summary: '3 ondas de explosões em cascata · 60s recarga',
    cooldown: 60, // 1 minuto
    fuse: 1.9,
    throwSpeed: 16,
    // Área maior; só mata em 100 HP se pegar exatamente no alvo (directRadius <= 1.2m)
    directRadius: 1.2,
    directDamage: 120,
    stages: [
      { name: 'large', delay: 0, radius: 7.5, splashDamage: 34, count: 1, spread: 0, color: 0xa855f7 },
      { name: 'medium', delay: 0.42, radius: 4.6, splashDamage: 22, count: 2, spread: 2.2, color: 0xf97316 },
      { name: 'small', delay: 0.84, radius: 2.8, splashDamage: 14, count: 3, spread: 3.4, color: 0xfacc15 },
    ],
    color: 0x9333ea,
    explosionColor: 0xa855f7,
  },
  smoke: {
    id: 'smoke',
    name: 'Fumaça',
    icon: '💨',
    summary: 'Cria nuvem densa por 7s que bloqueia a visão · 28s recarga',
    cooldown: 28,
    fuse: 1.25,
    throwSpeed: 17.5,
    radius: 6.2,
    duration: 7.0,
    color: 0x94a3b8,
    explosionColor: 0xcbd5e1,
  },
  impulse: {
    id: 'impulse',
    name: 'Impulso',
    icon: '🚀',
    summary: 'Sem dano · Arremessa jogadores para longe/cima (ótimo p/ saltos ou derrubar) · 22s',
    cooldown: 22,
    fuse: 1.05,
    throwSpeed: 18.5,
    radius: 6.5,
    impulseStrength: 18.5,
    color: 0x38bdf8,
    explosionColor: 0x7dd3fc,
  },
  heal: {
    id: 'heal',
    name: 'Cura',
    icon: '💚',
    summary: 'Nuvem médica que recupera +45 de vida na área (inclui você) · 35s recarga',
    cooldown: 35,
    fuse: 1.15,
    throwSpeed: 16,
    radius: 5.2,
    healAmount: 45,
    color: 0x22c55e,
    explosionColor: 0x4ade80,
  },
  vortex: {
    id: 'vortex',
    name: 'Gravitacional',
    icon: '🕳️',
    summary: 'Puxa todos os jogadores no raio para o centro e dá 20 de dano · 38s recarga',
    cooldown: 38,
    fuse: 1.45,
    throwSpeed: 17,
    radius: 7.5,
    pullStrength: 16.5,
    damage: 20,
    color: 0x6366f1,
    explosionColor: 0x818cf8,
  },
  // Granada lançada pelo Lança-Granadas MGL (parábola mais forte, só dá hitkill no centro 100%)
  mgl: {
    id: 'mgl',
    name: 'Lança-Granadas MGL',
    cooldown: 0,
    fuse: 1.55,
    throwSpeed: 24,
    radius: 5.8,
    directRadius: 1.35,
    damage: 113,
    maxSplashDamage: 93,
    color: 0xd97706,
    explosionColor: 0xf97316,
  },
};

// Helpers modulares para construir estruturas táticas (paredes com janelas de tiro, escadas e torres)
function makeHoledWall({ x, yBase = 0, z, length, height = 3.2, thickness = 0.8, axis = 'x', holeWidth = 2.2, holeBottom = 1.15, holeTop = 2.25, mat = 'concrete' }) {
  const parts = [];
  const sideLen = Math.max(0.5, (length - holeWidth) / 2);
  const topH = Math.max(0.3, height - holeTop);

  if (axis === 'x') {
    // Muro inferior abaixo do buraco
    parts.push({ x, y: yBase + holeBottom / 2, z, w: holeWidth, h: holeBottom, d: thickness, mat });
    // Viga superior acima do buraco
    parts.push({ x, y: yBase + holeTop + topH / 2, z, w: holeWidth, h: topH, d: thickness, mat });
    // Pilares esquerdo e direito
    const offset = holeWidth / 2 + sideLen / 2;
    parts.push({ x: x - offset, y: yBase + height / 2, z, w: sideLen, h: height, d: thickness, mat });
    parts.push({ x: x + offset, y: yBase + height / 2, z, w: sideLen, h: height, d: thickness, mat });
  } else {
    parts.push({ x, y: yBase + holeBottom / 2, z, w: thickness, h: holeBottom, d: holeWidth, mat });
    parts.push({ x, y: yBase + holeTop + topH / 2, z, w: thickness, h: topH, d: holeWidth, mat });
    const offset = holeWidth / 2 + sideLen / 2;
    parts.push({ x, y: yBase + height / 2, z: z - offset, w: thickness, h: height, d: sideLen, mat });
    parts.push({ x, y: yBase + height / 2, z: z + offset, w: thickness, h: height, d: sideLen, mat });
  }
  return parts;
}

function makeStairs({ x, z, yLow = 0, yHigh = 3.0, width = 2.4, length = 6.0, steps = 10, dir = '+z', mat = 'rust' }) {
  const parts = [];
  const stepH = (yHigh - yLow) / steps;
  const stepRun = length / steps;

  for (let i = 0; i < steps; i++) {
    const h = (i + 1) * stepH;
    const cy = yLow + h / 2;
    if (dir === '+z') {
      parts.push({ x, y: cy, z: z - length / 2 + (i + 0.5) * stepRun, w: width, h, d: stepRun + 0.04, mat });
    } else if (dir === '-z') {
      parts.push({ x, y: cy, z: z + length / 2 - (i + 0.5) * stepRun, w: width, h, d: stepRun + 0.04, mat });
    } else if (dir === '+x') {
      parts.push({ x: x - length / 2 + (i + 0.5) * stepRun, y: cy, z, w: stepRun + 0.04, h, d: width, mat });
    } else {
      parts.push({ x: x + length / 2 - (i + 0.5) * stepRun, y: cy, z, w: stepRun + 0.04, h, d: width, mat });
    }
  }
  return parts;
}

function makeTower({ x, z, height = 6.0, size = 6.4, stairDir = '+z', openSides = [] }) {
  const half = size / 2;
  const openSet = new Set([stairDir, ...openSides]);
  const pillarH = height - 0.5;
  const parts = [
    // 4 pilares de sustentação (param exatamente abaixo da plataforma, zero Z-fighting)
    { x: x - half + 0.45, y: pillarH / 2, z: z - half + 0.45, w: 0.9, h: pillarH, d: 0.9, mat: 'rust' },
    { x: x + half - 0.45, y: pillarH / 2, z: z - half + 0.45, w: 0.9, h: pillarH, d: 0.9, mat: 'rust' },
    { x: x - half + 0.45, y: pillarH / 2, z: z + half - 0.45, w: 0.9, h: pillarH, d: 0.9, mat: 'rust' },
    { x: x + half - 0.45, y: pillarH / 2, z: z + half - 0.45, w: 0.9, h: pillarH, d: 0.9, mat: 'rust' },
    // Plataforma superior
    { x, y: height - 0.25, z, w: size, h: 0.5, d: size, mat: 'concrete' },
  ];

  // Parapeitos com aberturas de tiro nos lados fechados (lados L/O encurtados p/ não sobrepor cantos)
  if (!openSet.has('-z')) {
    parts.push(...makeHoledWall({ x, yBase: height, z: z - half + 0.25, length: size, height: 1.9, thickness: 0.4, axis: 'x', holeWidth: 2.6, holeBottom: 1.05, holeTop: 1.9, mat: 'rust' }));
  }
  if (!openSet.has('+z')) {
    parts.push(...makeHoledWall({ x, yBase: height, z: z + half - 0.25, length: size, height: 1.9, thickness: 0.4, axis: 'x', holeWidth: 2.6, holeBottom: 1.05, holeTop: 1.9, mat: 'rust' }));
  }
  if (!openSet.has('-x')) {
    parts.push(...makeHoledWall({ x: x - half + 0.25, yBase: height, z, length: size - 0.9, height: 1.9, thickness: 0.4, axis: 'z', holeWidth: 2.6, holeBottom: 1.05, holeTop: 1.9, mat: 'rust' }));
  }
  if (!openSet.has('+x')) {
    parts.push(...makeHoledWall({ x: x + half - 0.25, yBase: height, z, length: size - 0.9, height: 1.9, thickness: 0.4, axis: 'z', holeWidth: 2.6, holeBottom: 1.05, holeTop: 1.9, mat: 'rust' }));
  }

  // Escada de 20 degraus suaves (0.30m cada) conectada ao lado aberto da torre
  const stairLen = 11.0;
  if (stairDir === '+z') {
    parts.push(...makeStairs({ x, z: z + half + stairLen / 2, yLow: 0, yHigh: height, width: 2.8, length: stairLen, steps: 20, dir: '-z', mat: 'rust' }));
  } else if (stairDir === '-z') {
    parts.push(...makeStairs({ x, z: z - half - stairLen / 2, yLow: 0, yHigh: height, width: 2.8, length: stairLen, steps: 20, dir: '+z', mat: 'rust' }));
  } else if (stairDir === '-x') {
    parts.push(...makeStairs({ x: x - half - stairLen / 2, z, yLow: 0, yHigh: height, width: 2.8, length: stairLen, steps: 20, dir: '+x', mat: 'rust' }));
  } else if (stairDir === '+x') {
    parts.push(...makeStairs({ x: x + half + stairLen / 2, z, yLow: 0, yHigh: height, width: 2.8, length: stairLen, steps: 20, dir: '-x', mat: 'rust' }));
  }
  return parts;
}

// Aqueduto Superior em pedra (brick) com arcos abertos embaixo e passarela com janelas de tiro em cima!
function makeAqueduct({ xStart = -20.5, xEnd = 28, z = -26, height = 5.2, width = 4.6, arches = 5 }) {
  const length = xEnd - xStart;
  const cx = (xStart + xEnd) / 2;
  const parts = [
    // Piso elevado contínuo do aqueduto
    { x: cx, y: height - 0.35, z, w: length, h: 0.7, d: width, mat: 'brick' },
  ];

  // Pilares formando arcos grandes embaixo (dá para correr e atirar por baixo!)
  const span = length / arches;
  for (let i = 0; i <= arches; i++) {
    const px = xStart + i * span;
    parts.push({ x: px, y: (height - 0.7) / 2, z: z - width / 2 + 0.65, w: 1.5, h: height - 0.7, d: 1.3, mat: 'brick' });
    parts.push({ x: px, y: (height - 0.7) / 2, z: z + width / 2 - 0.65, w: 1.5, h: height - 0.7, d: 1.3, mat: 'brick' });
  }

  // Mureta Sul com janelas de tiro — deixa vão central (-2.4..+2.4) e vão Leste (+22..+28) livres para as rampas!
  const southSegments = [
    { a: xStart, b: -2.4 },
    { a: 2.4, b: xEnd - 6.0 },
  ];
  for (const seg of southSegments) {
    const segLen = seg.b - seg.a;
    const sx = (seg.a + seg.b) / 2;
    parts.push(...makeHoledWall({
      x: sx,
      yBase: height,
      z: z + width / 2 - 0.25,
      length: segLen,
      height: 1.85,
      thickness: 0.45,
      axis: 'x',
      holeWidth: 4.0,
      holeBottom: 1.0,
      holeTop: 1.85,
      mat: 'brick',
    }));
  }

  // Mureta Norte contínua (proteção traseira)
  parts.push({
    x: cx,
    y: height + 0.55,
    z: z - width / 2 + 0.25,
    w: length,
    h: 1.1,
    d: 0.45,
    mat: 'brick',
  });

  return parts;
}

// Guarita de vigia em madeira para o Acampamento Floresta (com teto, janelas e escada suave)
function makeGuardhouse({ x, z, height = 3.2, size = 4.8, stairDir = '+z' }) {
  const half = size / 2;
  const roofH = height + 2.55;
  const lowPostH = height - 0.4;
  const highPostH = roofH - height;
  const parts = [
    // 4 postes inferiores (param abaixo do piso) e 4 superiores (começam acima do piso, zero sobreposição)
    { x: x - half + 0.25, y: lowPostH / 2, z: z - half + 0.25, w: 0.45, h: lowPostH, d: 0.45, mat: 'wood' },
    { x: x + half - 0.25, y: lowPostH / 2, z: z - half + 0.25, w: 0.45, h: lowPostH, d: 0.45, mat: 'wood' },
    { x: x - half + 0.25, y: lowPostH / 2, z: z + half - 0.25, w: 0.45, h: lowPostH, d: 0.45, mat: 'wood' },
    { x: x + half - 0.25, y: lowPostH / 2, z: z + half - 0.25, w: 0.45, h: lowPostH, d: 0.45, mat: 'wood' },
    { x: x - half + 0.25, y: height + highPostH / 2, z: z - half + 0.25, w: 0.45, h: highPostH, d: 0.45, mat: 'wood' },
    { x: x + half - 0.25, y: height + highPostH / 2, z: z - half + 0.25, w: 0.45, h: highPostH, d: 0.45, mat: 'wood' },
    { x: x - half + 0.25, y: height + highPostH / 2, z: z + half - 0.25, w: 0.45, h: highPostH, d: 0.45, mat: 'wood' },
    { x: x + half - 0.25, y: height + highPostH / 2, z: z + half - 0.25, w: 0.45, h: highPostH, d: 0.45, mat: 'wood' },
    // Piso da guarita
    { x, y: height - 0.2, z, w: size, h: 0.4, d: size, mat: 'wood' },
    // Teto rústico
    { x, y: roofH + 0.15, z, w: size + 0.6, h: 0.3, d: size + 0.6, mat: 'rust' },
  ];

  // Parapeitos de madeira nos 3 lados fechados (estritamente entre os postes, zero sobreposição)
  if (stairDir !== '-z') {
    parts.push({ x, y: height + 0.55, z: z - half + 0.2, w: size - 1.0, h: 1.1, d: 0.3, mat: 'wood' });
  }
  if (stairDir !== '+z') {
    parts.push({ x, y: height + 0.55, z: z + half - 0.2, w: size - 1.0, h: 1.1, d: 0.3, mat: 'wood' });
  }
  if (stairDir !== '-x') {
    parts.push({ x: x - half + 0.2, y: height + 0.55, z, w: 0.3, h: 1.1, d: size - 1.0, mat: 'wood' });
  }
  if (stairDir !== '+x') {
    parts.push({ x: x + half - 0.2, y: height + 0.55, z, w: 0.3, h: 1.1, d: size - 1.0, mat: 'wood' });
  }

  // Escada de madeira de 11 degraus (~0.29m cada)
  const stairLen = 6.2;
  if (stairDir === '+z') {
    parts.push(...makeStairs({ x, z: z + half + stairLen / 2, yLow: 0, yHigh: height, width: 2.2, length: stairLen, steps: 11, dir: '-z', mat: 'wood' }));
  } else if (stairDir === '-z') {
    parts.push(...makeStairs({ x, z: z - half - stairLen / 2, yLow: 0, yHigh: height, width: 2.2, length: stairLen, steps: 11, dir: '+z', mat: 'wood' }));
  } else if (stairDir === '+x') {
    parts.push(...makeStairs({ x: x + half + stairLen / 2, z, yLow: 0, yHigh: height, width: 2.2, length: stairLen, steps: 11, dir: '-x', mat: 'wood' }));
  } else if (stairDir === '-x') {
    parts.push(...makeStairs({ x: x - half - stairLen / 2, z, yLow: 0, yHigh: height, width: 2.2, length: stairLen, steps: 11, dir: '+x', mat: 'wood' }));
  }

  return parts;
}

// Casa / Barraco entrável com portas, janelas de tiro, telhado e cobertura interna
function makeShack({
  x,
  z,
  w = 8.0,
  d = 8.0,
  height = 3.4,
  thickness = 0.55,
  wallMat = 'wood',
  roofMat = 'rust',
  doors = ['+z'],
  windows = [],
  interiorCrate = true,
}) {
  const parts = [];
  const doorSet = new Set(doors);
  const winSet = new Set(windows);
  const halfW = w / 2;
  const halfD = d / 2;
  const doorW = 2.6;
  const doorH = 2.55;

  const addWall = (side) => {
    const isX = side === '-z' || side === '+z';
    const len = isX ? w : Math.max(1, d - thickness * 2);
    const wx = side === '-x' ? x - halfW + thickness / 2 : side === '+x' ? x + halfW - thickness / 2 : x;
    const wz = side === '-z' ? z - halfD + thickness / 2 : side === '+z' ? z + halfD - thickness / 2 : z;

    if (doorSet.has(side)) {
      const sideLen = Math.max(0.5, (len - doorW) / 2);
      const lintelH = Math.max(0.35, height - doorH);
      const offset = doorW / 2 + sideLen / 2;
      if (isX) {
        parts.push({ x: wx - offset, y: height / 2, z: wz, w: sideLen, h: height, d: thickness, mat: wallMat });
        parts.push({ x: wx + offset, y: height / 2, z: wz, w: sideLen, h: height, d: thickness, mat: wallMat });
        parts.push({ x: wx, y: doorH + lintelH / 2, z: wz, w: doorW, h: lintelH, d: thickness, mat: wallMat });
      } else {
        parts.push({ x: wx, y: height / 2, z: wz - offset, w: thickness, h: height, d: sideLen, mat: wallMat });
        parts.push({ x: wx, y: height / 2, z: wz + offset, w: thickness, h: height, d: sideLen, mat: wallMat });
        parts.push({ x: wx, y: doorH + lintelH / 2, z: wz, w: thickness, h: lintelH, d: doorW, mat: wallMat });
      }
    } else if (winSet.has(side)) {
      parts.push(
        ...makeHoledWall({
          x: wx,
          yBase: 0,
          z: wz,
          length: len,
          height,
          thickness,
          axis: isX ? 'x' : 'z',
          holeWidth: Math.min(2.4, len * 0.35),
          holeBottom: 1.1,
          holeTop: 2.2,
          mat: wallMat,
        })
      );
    } else if (isX) {
      parts.push({ x: wx, y: height / 2, z: wz, w: len, h: height, d: thickness, mat: wallMat });
    } else {
      parts.push({ x: wx, y: height / 2, z: wz, w: thickness, h: height, d: len, mat: wallMat });
    }
  };

  addWall('-z');
  addWall('+z');
  addWall('-x');
  addWall('+x');

  // Telhado com leve beiral
  parts.push({ x, y: height + 0.18, z, w: w + 0.7, h: 0.36, d: d + 0.7, mat: roofMat });

  // Caixote/mesa interna para cobertura dentro do barraco
  if (interiorCrate) {
    parts.push({ x: x + 0.9, y: 0.55, z: z - 0.7, w: 1.5, h: 1.1, d: 1.4, mat: 'crate' });
  }

  return parts;
}

export const MAPS = {
  arena_01: {
    id: 'arena_01',
    name: 'Complexo Industrial',
    summary: '84×84 · Aqueduto, torres e barracos',
    size: 84, // Expandido de 40x40 para 84x84 m!
    wallHeight: 7.5,
    wallThickness: 1.2,
    skyColor: 0x8db4d6,
    fogColor: 0xa6c4de,
    floorColor: 0xffffff,
    wallColor: 0xffffff,
    obstacles: [
      // Quadrado central ABAIXADO (antes 3.6m, agora 1.8m!) + caixas laterais
      { x: 0, y: 0.9, z: 0, w: 4.4, h: 1.8, d: 4.4, mat: 'rust' },
      { x: -5.5, y: 0.6, z: 0, w: 2.0, h: 1.2, d: 2.4, mat: 'crate' },
      { x: 5.5, y: 0.6, z: 0, w: 2.0, h: 1.2, d: 2.4, mat: 'crate' },

      // Terreno elevado Oeste (Platô y = 3.0m) + coberturas no topo
      { x: -25, y: 1.5, z: 0, w: 12, h: 3.0, d: 22, mat: 'concrete' },
      { x: -23, y: 3.6, z: -5, w: 2.2, h: 1.2, d: 2.2, mat: 'crate' },
      { x: -23, y: 3.6, z: 5, w: 2.2, h: 1.2, d: 2.2, mat: 'crate' },

      // Terreno elevado Leste (Platô y = 3.0m) + coberturas no topo
      { x: 25, y: 1.5, z: 0, w: 12, h: 3.0, d: 22, mat: 'concrete' },
      { x: 23, y: 3.6, z: -5, w: 2.2, h: 1.2, d: 2.2, mat: 'crate' },
      { x: 23, y: 3.6, z: 5, w: 2.2, h: 1.2, d: 2.2, mat: 'crate' },

      // Paredes com buracos para atirar (janelas) na borda dos platôs elevados!
      ...makeHoledWall({ x: -19.4, yBase: 3.0, z: 0, length: 12, height: 2.6, thickness: 0.7, axis: 'z', holeWidth: 3.2, holeBottom: 1.1, holeTop: 2.1, mat: 'concrete' }),
      ...makeHoledWall({ x: 19.4, yBase: 3.0, z: 0, length: 12, height: 2.6, thickness: 0.7, axis: 'z', holeWidth: 3.2, holeBottom: 1.1, holeTop: 2.1, mat: 'concrete' }),

      // Bunkers táticos com janelas de tiro no Norte e Sul do pátio central
      ...makeHoledWall({ x: 0, yBase: 0, z: -14, length: 14, height: 3.4, thickness: 0.9, axis: 'x', holeWidth: 3.0, holeBottom: 1.15, holeTop: 2.25, mat: 'concrete' }),
      ...makeHoledWall({ x: 0, yBase: 0, z: 14, length: 14, height: 3.4, thickness: 0.9, axis: 'x', holeWidth: 3.0, holeBottom: 1.15, holeTop: 2.25, mat: 'concrete' }),

      // 2 Torres de Vigia / Sniper (altura 6.0m) com acessos livres e escadas largas
      // Torre NW: lado +x aberto conectando direto ao Aqueduto Superior!
      ...makeTower({ x: -24, z: -26, height: 6.0, size: 6.4, stairDir: '+z', openSides: ['+x'] }),
      // Torre SE: escada pelo lado -x (voltada para o centro, sem bater no Platô Leste!)
      ...makeTower({ x: 24, z: 26, height: 6.0, size: 6.4, stairDir: '-x' }),

      // Aqueduto Superior de pedra cruzando toda a parte Norte (y = 5.2m, com arcos embaixo e janelas em cima!)
      ...makeAqueduct({ xStart: -20.8, xEnd: 28, z: -26, height: 5.2, width: 4.6, arches: 5 }),
      // Escadinha suave ligando o Aqueduto (5.2m) à Torre Noroeste (6.0m)
      ...makeStairs({ x: -20.0, z: -26, yLow: 5.2, yHigh: 6.0, width: 3.2, length: 1.8, steps: 3, dir: '-x', mat: 'wood' }),

      // Caixas metálicas (verde-oliva), caixotes de madeira e estruturas preenchendo o mapa
      { x: -7.5, y: 1.0, z: -8, w: 2.8, h: 2.0, d: 2.4, mat: 'crate' },
      { x: 10, y: 1.0, z: -8, w: 2.8, h: 2.0, d: 2.4, mat: 'crate' },
      { x: -10, y: 1.0, z: 8, w: 2.8, h: 2.0, d: 2.4, mat: 'crate' },
      { x: 7.5, y: 1.0, z: 8, w: 2.8, h: 2.0, d: 2.4, mat: 'crate' },

      // Pilhas de caixotes de madeira nos corredores e pátio
      { x: -7, y: 0.75, z: -18, w: 2.0, h: 1.5, d: 2.0, mat: 'wood' },
      { x: -5.4, y: 0.5, z: -18.8, w: 1.4, h: 1.0, d: 1.4, mat: 'wood' },
      { x: 8, y: 0.75, z: 18, w: 2.0, h: 1.5, d: 2.0, mat: 'wood' },
      { x: 6.4, y: 0.5, z: 18.8, w: 1.4, h: 1.0, d: 1.4, mat: 'wood' },
      { x: -14, y: 0.65, z: 22, w: 2.6, h: 1.3, d: 1.8, mat: 'wood' },
      { x: 14, y: 0.65, z: -17, w: 2.6, h: 1.3, d: 1.8, mat: 'wood' },

      // Containers metálicos nos flancos externos
      { x: -34, y: 1.4, z: -8, w: 3.2, h: 2.8, d: 7.5, mat: 'crate' },
      { x: 34, y: 1.4, z: 8, w: 3.2, h: 2.8, d: 7.5, mat: 'crate' },

      // Muretas de proteção perto dos pontos de nascimento
      { x: 0, y: 1.25, z: 29, w: 6.5, h: 2.5, d: 1.0, mat: 'concrete' },
      { x: 0, y: 1.25, z: -29, w: 6.5, h: 2.5, d: 1.0, mat: 'concrete' },

      // ---- Casas e Barracos preenchendo as laterais e cantos do mapa (todos entráveis!) ----
      // Flanco Oeste
      ...makeShack({ x: -36, z: -22, w: 8.0, d: 9.0, wallMat: 'wood', roofMat: 'rust', doors: ['+x', '+z'], windows: ['-z'] }),
      ...makeShack({ x: -36.5, z: 4, w: 7.5, d: 10.0, wallMat: 'brick', roofMat: 'concrete', doors: ['-z', '+z'], windows: ['+x'] }),
      ...makeShack({ x: -33, z: 32, w: 10.0, d: 8.0, wallMat: 'wood', roofMat: 'rust', doors: ['+x', '-z'], windows: ['+z'] }),
      // Flanco Sul-Oeste
      ...makeShack({ x: -15, z: 33, w: 9.0, d: 8.0, wallMat: 'concrete', roofMat: 'rust', doors: ['-z', '+x'], windows: ['-x'] }),
      // Flanco Leste
      ...makeShack({ x: 36, z: 23, w: 8.0, d: 9.0, wallMat: 'brick', roofMat: 'rust', doors: ['-z', '-x'], windows: ['+z'] }),
      ...makeShack({ x: 36.5, z: -5, w: 7.5, d: 10.0, wallMat: 'wood', roofMat: 'rust', doors: ['-z', '+z'], windows: ['-x'] }),
      ...makeShack({ x: 34, z: -34, w: 9.0, d: 8.0, wallMat: 'brick', roofMat: 'concrete', doors: ['-x', '+z'], windows: ['-z'] }),
      // Flanco Norte (Leste e Oeste)
      ...makeShack({ x: 15, z: -35, w: 9.0, d: 7.5, wallMat: 'wood', roofMat: 'rust', doors: ['-x', '+z'], windows: ['+x'] }),
      ...makeShack({ x: -14, z: -35, w: 8.5, d: 7.5, wallMat: 'wood', roofMat: 'rust', doors: ['+x', '+z'], windows: ['-x'] }),

      // Estruturas ocultas (paredes falsas / acessos discretos)
      { x: -37.2, y: 1.7, z: -37.2, w: 5.5, h: 3.4, d: 0.55, mat: 'brick', noCollision: true },
      { x: -39.5, y: 1.7, z: -34.5, w: 0.55, h: 3.4, d: 5.5, mat: 'brick' },
      { x: -37.2, y: 3.55, z: -34.5, w: 5.8, h: 0.35, d: 5.8, mat: 'rust' },
      { x: 38.2, y: 0.6, z: -13.2, w: 1.8, h: 1.2, d: 1.8, mat: 'crate' },
      { x: 38.2, y: 1.35, z: -11.4, w: 1.8, h: 2.7, d: 1.8, mat: 'crate' },
    ],
    secretPortals: [
      { ax: -36.5, ay: 0, az: 5.5, bx: 36.0, by: 0, bz: 24.5, radius: 0.95 },
      { ax: -37.2, ay: 0, az: -35.2, bx: 24.0, by: 5.2, bz: -26.0, radius: 0.95 },
    ],
    // Rampas inclinadas suaves SEM sobreposição: todas as áreas são acessíveis andando!
    ramps: [
      // Platô Oeste (acesso Sul pelo chão + acesso central Leste)
      { minX: -28, maxX: -22, minZ: 11, maxZ: 21, yLow: 0, yHigh: 3.0, dir: '-z', mat: 'wood' },
      { minX: -19, maxX: -11, minZ: -10, maxZ: -6, yLow: 0, yHigh: 3.0, dir: '-x', mat: 'rust' },
      // Platô Leste (acesso Sul pelo chão + acesso central Oeste)
      { minX: 22, maxX: 28, minZ: 11, maxZ: 21, yLow: 0, yHigh: 3.0, dir: '-z', mat: 'wood' },
      { minX: 11, maxX: 19, minZ: 6, maxZ: 10, yLow: 0, yHigh: 3.0, dir: '+x', mat: 'rust' },
      // Rampa livre ligando o Platô Leste (y=3.0) direto ao Aqueduto Superior (y=5.2)!
      { minX: 22.5, maxX: 27.5, minZ: -23.7, maxZ: -11, yLow: 3.0, yHigh: 5.2, dir: '-z', mat: 'brick' },
      // Rampa central ligando o chão Norte (y=0) direto ao Aqueduto (y=5.2) para acesso rápido!
      { minX: -2.2, maxX: 2.2, minZ: -23.7, maxZ: -16.5, yLow: 0, yHigh: 5.2, dir: '-z', mat: 'wood' },
    ],
    // Pontos de nascimento separados e protegidos
    spawns: [
      { x: 0, y: 0, z: 35, yaw: 0 },
      { x: 0, y: 0, z: -35, yaw: Math.PI },
      { x: -35, y: 0, z: 18, yaw: -Math.PI / 2 },
      { x: 35, y: 0, z: -18, yaw: Math.PI / 2 },
    ],
  },

  forest_camp: {
    id: 'forest_camp',
    name: 'Acampamento Floresta',
    summary: '72×72 · Labirinto de madeira e guaritas',
    size: 72,
    wallHeight: 5.2,
    wallThickness: 1.2,
    skyColor: 0x8ec2db,
    fogColor: 0xa8d0c8,
    floorMat: 'grass',
    perimeterMat: 'forestWall',
    obstacles: [
      // ---- Clareira central do acampamento (caixas de suprimentos + fogueira/tronco baixo) ----
      { x: 0, y: 0.7, z: 0, w: 2.8, h: 1.4, d: 2.8, mat: 'crate' },
      { x: -3.4, y: 0.5, z: 1.8, w: 1.6, h: 1.0, d: 1.6, mat: 'wood' },
      { x: 3.4, y: 0.5, z: -1.8, w: 1.6, h: 1.0, d: 1.6, mat: 'wood' },

      // ---- Anel interno do labirinto semi-aberto (paredes de madeira com janelas e passagens) ----
      ...makeHoledWall({ x: 0, yBase: 0, z: -10, length: 12, height: 3.1, thickness: 0.75, axis: 'x', holeWidth: 2.6, holeBottom: 1.1, holeTop: 2.15, mat: 'wood' }),
      ...makeHoledWall({ x: 0, yBase: 0, z: 10, length: 12, height: 3.1, thickness: 0.75, axis: 'x', holeWidth: 2.6, holeBottom: 1.1, holeTop: 2.15, mat: 'wood' }),
      ...makeHoledWall({ x: -10, yBase: 0, z: 0, length: 11, height: 3.1, thickness: 0.75, axis: 'z', holeWidth: 2.6, holeBottom: 1.1, holeTop: 2.15, mat: 'wood' }),
      ...makeHoledWall({ x: 10, yBase: 0, z: 0, length: 11, height: 3.1, thickness: 0.75, axis: 'z', holeWidth: 2.6, holeBottom: 1.1, holeTop: 2.15, mat: 'wood' }),

      // ---- Corredores externos do labirinto semi-aberto (paliçadas de madeira com várias rotas) ----
      // Quadrante Noroeste
      { x: -18, y: 1.5, z: -8, w: 0.8, h: 3.0, d: 10, mat: 'wood' },
      { x: -11, y: 1.5, z: -18, w: 10, h: 3.0, d: 0.8, mat: 'wood' },
      { x: -26, y: 1.5, z: -2, w: 8, h: 3.0, d: 0.8, mat: 'wood' },

      // Quadrante Nordeste
      { x: 18, y: 1.5, z: -8, w: 0.8, h: 3.0, d: 10, mat: 'wood' },
      { x: 11, y: 1.5, z: -18, w: 10, h: 3.0, d: 0.8, mat: 'wood' },
      { x: 26, y: 1.5, z: -2, w: 8, h: 3.0, d: 0.8, mat: 'wood' },

      // Quadrante Sudoeste
      { x: -18, y: 1.5, z: 10, w: 0.8, h: 3.0, d: 10, mat: 'wood' },
      { x: -12, y: 1.5, z: 19, w: 9, h: 3.0, d: 0.8, mat: 'wood' },
      { x: -26, y: 1.5, z: 14, w: 7, h: 3.0, d: 0.8, mat: 'wood' },
      // Plataformas camufladas dentro da copa das árvores + painel falso na paliçada
      { x: -31.8, y: 3.1, z: 6.0, w: 2.6, h: 0.3, d: 2.6, mat: 'wood' },
      { x: 31.8, y: 3.1, z: 6.0, w: 2.6, h: 0.3, d: 2.6, mat: 'wood' },
      { x: 0, y: 1.5, z: -28.5, w: 5.0, h: 3.0, d: 0.65, mat: 'wood', noCollision: true },
      { x: -2.8, y: 1.5, z: -31.5, w: 0.65, h: 3.0, d: 6.0, mat: 'wood' },
      { x: 2.8, y: 1.5, z: -31.5, w: 0.65, h: 3.0, d: 6.0, mat: 'wood' },

      // Quadrante Sudeste
      { x: 18, y: 1.5, z: 10, w: 0.8, h: 3.0, d: 10, mat: 'wood' },
      { x: 12, y: 1.5, z: 19, w: 9, h: 3.0, d: 0.8, mat: 'wood' },
      { x: 26, y: 1.5, z: 14, w: 7, h: 3.0, d: 0.8, mat: 'wood' },

      // Caixotes e suprimentos do acampamento nos corredores
      { x: -14, y: 0.8, z: -13, w: 2.2, h: 1.6, d: 2.0, mat: 'crate' },
      { x: 14, y: 0.8, z: -13, w: 2.2, h: 1.6, d: 2.0, mat: 'crate' },
      { x: -14, y: 0.8, z: 14, w: 2.2, h: 1.6, d: 2.0, mat: 'crate' },
      { x: 14, y: 0.8, z: 14, w: 2.2, h: 1.6, d: 2.0, mat: 'crate' },

      // ---- 3 Guaritas de Vigia de Madeira com escadas ----
      ...makeGuardhouse({ x: -24, z: -24, height: 3.2, size: 4.8, stairDir: '+z' }),
      ...makeGuardhouse({ x: 24, z: -24, height: 3.2, size: 4.8, stairDir: '+z' }),
      ...makeGuardhouse({ x: 0, z: 25, height: 3.2, size: 4.8, stairDir: '-z' }),
    ],
    ramps: [],
    // Pinheiros low-poly espalhados pela floresta e clareiras
    trees: [
      { x: -31, z: -30, scale: 1.15 },
      { x: -12, z: -30, scale: 1.0 },
      { x: 0, z: -27, scale: 1.2 },
      { x: 12, z: -30, scale: 1.05 },
      { x: 31, z: -30, scale: 1.15 },
      { x: -31, z: -14, scale: 1.0 },
      { x: 31, z: -14, scale: 1.1 },
      { x: -32, z: 6, scale: 1.2 },
      { x: 32, z: 6, scale: 1.1 },
      { x: -30, z: 24, scale: 1.15 },
      { x: 30, z: 24, scale: 1.05 },
      { x: -18, z: 30, scale: 1.0 },
      { x: 18, z: 30, scale: 1.15 },
      { x: -24, z: 5, scale: 0.95 },
      { x: 24, z: 5, scale: 0.95 },
      { x: -6, z: -22, scale: 0.9 },
      { x: 6, z: -22, scale: 0.9 },
      { x: -7, z: 26, scale: 0.95 },
      { x: 7, z: 26, scale: 0.95 },
      { x: -29, z: 31, scale: 1.2 },
      { x: 29, z: 31, scale: 1.2 },
    ],
    secretPortals: [
      { ax: -26.5, ay: 0, az: -26.5, bx: 26.5, by: 0, bz: 26.5, radius: 0.95 },
      { ax: -30.5, ay: 0, az: 4.5, bx: -31.8, by: 3.25, bz: 6.0, radius: 0.9 },
      { ax: 30.5, ay: 0, az: 4.5, bx: 31.8, by: 3.25, bz: 6.0, radius: 0.9 },
    ],
    spawns: [
      { x: -28, y: 0, z: 28, yaw: -Math.PI * 0.75 },
      { x: 28, y: 0, z: 28, yaw: Math.PI * 0.75 },
      { x: -28, y: 0, z: -10, yaw: -Math.PI / 2 },
      { x: 28, y: 0, z: -10, yaw: Math.PI / 2 },
    ],
  },
  desert_town: {
    id: 'desert_town',
    name: 'Vila do Deserto',
    summary: '76×76 · Casas de adobe, vielas e terraços',
    size: 76,
    wallHeight: 6.2,
    wallThickness: 1.2,
    skyColor: 0x9ac8eb,
    fogColor: 0xdec9a4,
    floorMat: 'sand',
    perimeterMat: 'sandstoneWall',
    obstacles: [
      // Praça central com fonte/poço de pedra e bancas de mercado
      { x: 0, y: 0.75, z: 0, w: 3.6, h: 1.5, d: 3.6, mat: 'brick' },
      { x: -6.5, y: 0.6, z: -4.5, w: 2.6, h: 1.2, d: 1.6, mat: 'wood' },
      { x: 6.5, y: 0.6, z: 4.5, w: 2.6, h: 1.2, d: 1.6, mat: 'wood' },
      { x: -6.5, y: 0.6, z: 4.5, w: 2.2, h: 1.2, d: 2.2, mat: 'crate' },
      { x: 6.5, y: 0.6, z: -4.5, w: 2.2, h: 1.2, d: 2.2, mat: 'crate' },

      // Muretas táticas com janelas cercando a praça
      ...makeHoledWall({ x: 0, yBase: 0, z: -13, length: 12, height: 3.0, thickness: 0.75, axis: 'x', holeWidth: 2.8, holeBottom: 1.1, holeTop: 2.1, mat: 'brick' }),
      ...makeHoledWall({ x: 0, yBase: 0, z: 13, length: 12, height: 3.0, thickness: 0.75, axis: 'x', holeWidth: 2.8, holeBottom: 1.1, holeTop: 2.1, mat: 'brick' }),

      // 2 Terraços elevados de arenito (y = 3.0m) no Oeste e Leste com parapeitos furados
      { x: -18, y: 1.5, z: 0, w: 9, h: 3.0, d: 14, mat: 'brick' },
      ...makeHoledWall({ x: -13.8, yBase: 3.0, z: 0, length: 11, height: 2.2, thickness: 0.6, axis: 'z', holeWidth: 3.0, holeBottom: 1.05, holeTop: 2.0, mat: 'brick' }),
      { x: 18, y: 1.5, z: 0, w: 9, h: 3.0, d: 14, mat: 'brick' },
      ...makeHoledWall({ x: 13.8, yBase: 3.0, z: 0, length: 11, height: 2.2, thickness: 0.6, axis: 'z', holeWidth: 3.0, holeBottom: 1.05, holeTop: 2.0, mat: 'brick' }),

      // 6 Casas de adobe entráveis formando vielas do deserto
      ...makeShack({ x: -24, z: -22, w: 10.0, d: 9.0, wallMat: 'brick', roofMat: 'concrete', doors: ['+x', '+z'], windows: ['-z'] }),
      ...makeShack({ x: 24, z: -22, w: 10.0, d: 9.0, wallMat: 'brick', roofMat: 'concrete', doors: ['-x', '+z'], windows: ['-z'] }),
      ...makeShack({ x: -24, z: 22, w: 10.0, d: 9.0, wallMat: 'brick', roofMat: 'wood', doors: ['+x', '-z'], windows: ['+z'] }),
      ...makeShack({ x: 24, z: 22, w: 10.0, d: 9.0, wallMat: 'brick', roofMat: 'wood', doors: ['-x', '-z'], windows: ['+z'] }),
      ...makeShack({ x: -12, z: -24, w: 8.0, d: 7.5, wallMat: 'concrete', roofMat: 'wood', doors: ['+z', '-x'], windows: ['+x'] }),
      ...makeShack({ x: 12, z: 24, w: 8.0, d: 7.5, wallMat: 'concrete', roofMat: 'wood', doors: ['-z', '+x'], windows: ['-x'] }),

      // Coberturas extras nos becos
      { x: 0, y: 1.1, z: -26, w: 5.0, h: 2.2, d: 0.9, mat: 'brick' },
      { x: 0, y: 1.1, z: 26, w: 5.0, h: 2.2, d: 0.9, mat: 'brick' },
      { x: -29, y: 0.85, z: -6, w: 2.4, h: 1.7, d: 2.8, mat: 'wood' },
      { x: 29, y: 0.85, z: 6, w: 2.4, h: 1.7, d: 2.8, mat: 'wood' },
      // Passagens falsas nas casas de adobe e degraus discretos para telhado
      { x: -29.2, y: 1.7, z: -22, w: 0.55, h: 3.4, d: 3.0, mat: 'brick', noCollision: true },
      { x: 29.2, y: 1.7, z: 22, w: 0.55, h: 3.4, d: 3.0, mat: 'brick', noCollision: true },
      { x: -30.5, y: 0.65, z: 18.2, w: 1.8, h: 1.3, d: 1.8, mat: 'wood' },
      { x: -30.5, y: 1.45, z: 20.2, w: 1.8, h: 2.9, d: 1.8, mat: 'crate' },
    ],
    secretPortals: [
      { ax: -24.0, ay: 0, az: -23.5, bx: 24.0, by: 0, bz: 23.5, radius: 0.95 },
      { ax: -12.0, ay: 0, az: -25.2, bx: 18.0, by: 3.0, bz: 0, radius: 0.9 },
    ],
    ramps: [
      { minX: -20.5, maxX: -15.5, minZ: 7, maxZ: 15, yLow: 0, yHigh: 3.0, dir: '-z', mat: 'wood' },
      { minX: -20.5, maxX: -15.5, minZ: -15, maxZ: -7, yLow: 0, yHigh: 3.0, dir: '+z', mat: 'wood' },
      { minX: 15.5, maxX: 20.5, minZ: 7, maxZ: 15, yLow: 0, yHigh: 3.0, dir: '-z', mat: 'wood' },
      { minX: 15.5, maxX: 20.5, minZ: -15, maxZ: -7, yLow: 0, yHigh: 3.0, dir: '+z', mat: 'wood' },
    ],
    spawns: [
      { x: 0, y: 0, z: 32, yaw: 0 },
      { x: 0, y: 0, z: -32, yaw: Math.PI },
      { x: -32, y: 0, z: 0, yaw: -Math.PI / 2 },
      { x: 32, y: 0, z: 0, yaw: Math.PI / 2 },
    ],
  },

  cargo_dock: {
    id: 'cargo_dock',
    name: 'Porto de Contêineres',
    summary: '78×78 · Contêineres empilhados e passarela',
    size: 78,
    wallHeight: 6.8,
    wallThickness: 1.2,
    skyColor: 0x86b2d6,
    fogColor: 0xa2c1d9,
    floorMat: 'floor',
    obstacles: [
      // Plataforma central elevada de guindaste (y = 3.6m) com parapeitos vazados
      { x: 0, y: 3.3, z: 0, w: 8.5, h: 0.6, d: 10.0, mat: 'rust' },
      { x: -3.8, y: 1.65, z: -4.5, w: 0.9, h: 3.3, d: 0.9, mat: 'rust' },
      { x: 3.8, y: 1.65, z: -4.5, w: 0.9, h: 3.3, d: 0.9, mat: 'rust' },
      { x: -3.8, y: 1.65, z: 4.5, w: 0.9, h: 3.3, d: 0.9, mat: 'rust' },
      { x: 3.8, y: 1.65, z: 4.5, w: 0.9, h: 3.3, d: 0.9, mat: 'rust' },
      ...makeHoledWall({ x: -4.0, yBase: 3.6, z: 0, length: 9.2, height: 1.9, thickness: 0.4, axis: 'z', holeWidth: 3.4, holeBottom: 1.0, holeTop: 1.9, mat: 'rust' }),
      ...makeHoledWall({ x: 4.0, yBase: 3.6, z: 0, length: 9.2, height: 1.9, thickness: 0.4, axis: 'z', holeWidth: 3.4, holeBottom: 1.0, holeTop: 1.9, mat: 'rust' }),

      // Corredores de contêineres metálicos (simples e empilhados)
      { x: -14, y: 1.4, z: -10, w: 3.4, h: 2.8, d: 9.0, mat: 'crate' },
      { x: -14, y: 4.2, z: -10, w: 3.4, h: 2.8, d: 9.0, mat: 'rust' },
      { x: 14, y: 1.4, z: 10, w: 3.4, h: 2.8, d: 9.0, mat: 'crate' },
      { x: 14, y: 4.2, z: 10, w: 3.4, h: 2.8, d: 9.0, mat: 'rust' },

      { x: -14, y: 1.4, z: 11, w: 3.4, h: 2.8, d: 9.0, mat: 'rust' },
      { x: 14, y: 1.4, z: -11, w: 3.4, h: 2.8, d: 9.0, mat: 'rust' },

      { x: -24, y: 1.4, z: 0, w: 9.0, h: 2.8, d: 3.4, mat: 'brick' },
      { x: 24, y: 1.4, z: 0, w: 9.0, h: 2.8, d: 3.4, mat: 'brick' },

      { x: -25, y: 1.4, z: -18, w: 3.4, h: 2.8, d: 9.5, mat: 'crate' },
      { x: -25, y: 1.4, z: 18, w: 3.4, h: 2.8, d: 9.5, mat: 'rust' },
      { x: 25, y: 1.4, z: -18, w: 3.4, h: 2.8, d: 9.5, mat: 'rust' },
      { x: 25, y: 1.4, z: 18, w: 3.4, h: 2.8, d: 9.5, mat: 'crate' },

      { x: -9, y: 1.4, z: -24, w: 8.5, h: 2.8, d: 3.2, mat: 'crate' },
      { x: 9, y: 1.4, z: 24, w: 8.5, h: 2.8, d: 3.2, mat: 'crate' },
      { x: 11, y: 1.4, z: -24, w: 8.5, h: 2.8, d: 3.2, mat: 'brick' },
      { x: -11, y: 1.4, z: 24, w: 8.5, h: 2.8, d: 3.2, mat: 'brick' },

      // 2 Galpões / escritórios portuários entráveis nos cantos
      ...makeShack({ x: -32, z: -30, w: 9.5, d: 8.0, wallMat: 'concrete', roofMat: 'rust', doors: ['+x', '+z'], windows: ['-z'] }),
      ...makeShack({ x: 32, z: 30, w: 9.5, d: 8.0, wallMat: 'concrete', roofMat: 'rust', doors: ['-x', '-z'], windows: ['+z'] }),

      // 2 Torres de controle nos cantos opostos
      ...makeTower({ x: 28, z: -28, height: 5.4, size: 5.8, stairDir: '-x' }),
      ...makeTower({ x: -28, z: 28, height: 5.4, size: 5.8, stairDir: '+x' }),

      // Pilhas de caixotes portuários
      { x: 0, y: 0.75, z: -27, w: 4.5, h: 1.5, d: 1.6, mat: 'wood' },
      { x: 0, y: 0.75, z: 27, w: 4.5, h: 1.5, d: 1.6, mat: 'wood' },
      { x: -7, y: 0.7, z: 0, w: 2.2, h: 1.4, d: 2.2, mat: 'wood' },
      { x: 7, y: 0.7, z: 0, w: 2.2, h: 1.4, d: 2.2, mat: 'wood' },
      // Contêiner oco com parede falsa + acesso escondido ao topo
      { x: -34.5, y: 1.4, z: -12, w: 3.4, h: 2.8, d: 0.4, mat: 'crate', noCollision: true },
      { x: -34.5, y: 1.4, z: -18, w: 3.4, h: 2.8, d: 0.4, mat: 'crate', noCollision: true },
      { x: -36.1, y: 1.4, z: -15, w: 0.4, h: 2.8, d: 6.0, mat: 'crate' },
      { x: -32.9, y: 1.4, z: -15, w: 0.4, h: 2.8, d: 6.0, mat: 'crate' },
      { x: -34.5, y: 2.8, z: -15, w: 3.6, h: 0.3, d: 6.2, mat: 'rust' },
    ],
    secretPortals: [
      { ax: -32.0, ay: 0, az: -31.5, bx: 32.0, by: 0, bz: 31.5, radius: 0.95 },
      { ax: -34.5, ay: 0, az: -15.0, bx: 0, by: 3.6, bz: 0, radius: 0.9 },
    ],
    ramps: [
      { minX: -2.4, maxX: 2.4, minZ: 5.0, maxZ: 14.5, yLow: 0, yHigh: 3.6, dir: '-z', mat: 'rust' },
      { minX: -2.4, maxX: 2.4, minZ: -14.5, maxZ: -5.0, yLow: 0, yHigh: 3.6, dir: '+z', mat: 'rust' },
    ],
    spawns: [
      { x: 0, y: 0, z: 33, yaw: 0 },
      { x: 0, y: 0, z: -33, yaw: Math.PI },
      { x: -33, y: 0, z: 6, yaw: -Math.PI / 2 },
      { x: 33, y: 0, z: -6, yaw: Math.PI / 2 },
    ],
  },

  snow_fort: {
    id: 'snow_fort',
    name: 'Base na Neve',
    summary: '74×74 · Forte central, trincheiras e cabanas',
    size: 74,
    wallHeight: 5.8,
    wallThickness: 1.2,
    skyColor: 0xb6d6f2,
    fogColor: 0xd0e4f5,
    floorMat: 'snow',
    perimeterMat: 'snowWall',
    obstacles: [
      // Torre / radar central fortificado (acesso pelo Sul, visão 360°)
      ...makeTower({ x: 0, z: 0, height: 4.8, size: 6.2, stairDir: '+z' }),

      // Anel de trincheiras / bunkers com janelas de tiro ao redor do forte
      ...makeHoledWall({ x: 0, yBase: 0, z: -15, length: 14, height: 2.6, thickness: 0.85, axis: 'x', holeWidth: 3.2, holeBottom: 1.05, holeTop: 2.05, mat: 'concrete' }),
      ...makeHoledWall({ x: -15, yBase: 0, z: 0, length: 13, height: 2.6, thickness: 0.85, axis: 'z', holeWidth: 3.0, holeBottom: 1.05, holeTop: 2.05, mat: 'concrete' }),
      ...makeHoledWall({ x: 15, yBase: 0, z: 0, length: 13, height: 2.6, thickness: 0.85, axis: 'z', holeWidth: 3.0, holeBottom: 1.05, holeTop: 2.05, mat: 'concrete' }),
      ...makeHoledWall({ x: 0, yBase: 0, z: 18, length: 12, height: 2.6, thickness: 0.85, axis: 'x', holeWidth: 3.0, holeBottom: 1.05, holeTop: 2.05, mat: 'concrete' }),

      // 2 Platôs nevados nos flancos Norte-Oeste e Norte-Leste (y = 2.6m)
      { x: -22, y: 1.3, z: -12, w: 9, h: 2.6, d: 10, mat: 'concrete' },
      { x: 22, y: 1.3, z: -12, w: 9, h: 2.6, d: 10, mat: 'concrete' },
      { x: -20, y: 3.2, z: -12, w: 2.0, h: 1.2, d: 2.4, mat: 'crate' },
      { x: 20, y: 3.2, z: -12, w: 2.0, h: 1.2, d: 2.4, mat: 'crate' },

      // 4 Cabanas árticas entráveis nos quadrantes externos
      ...makeShack({ x: -24, z: 22, w: 9.0, d: 8.0, wallMat: 'wood', roofMat: 'rust', doors: ['+x', '-z'], windows: ['+z'] }),
      ...makeShack({ x: 24, z: 22, w: 9.0, d: 8.0, wallMat: 'wood', roofMat: 'rust', doors: ['-x', '-z'], windows: ['+z'] }),
      ...makeShack({ x: -24, z: -26, w: 9.0, d: 7.5, wallMat: 'concrete', roofMat: 'rust', doors: ['+x', '+z'], windows: ['-x'] }),
      ...makeShack({ x: 24, z: -26, w: 9.0, d: 7.5, wallMat: 'concrete', roofMat: 'rust', doors: ['-x', '+z'], windows: ['+x'] }),

      // Caixotes de suprimento ártico
      { x: -9, y: 0.8, z: -8, w: 2.2, h: 1.6, d: 2.2, mat: 'crate' },
      { x: 9, y: 0.8, z: -8, w: 2.2, h: 1.6, d: 2.2, mat: 'crate' },
      { x: -10, y: 0.8, z: 12, w: 2.4, h: 1.6, d: 2.0, mat: 'wood' },
      { x: 10, y: 0.8, z: 12, w: 2.4, h: 1.6, d: 2.0, mat: 'wood' },
      // Poleiro camuflado na copa dos pinheiros nevados + abrigo falso na cabana
      { x: -32.0, y: 3.1, z: -12.0, w: 2.5, h: 0.3, d: 2.5, mat: 'wood' },
      { x: 32.0, y: 3.1, z: -12.0, w: 2.5, h: 0.3, d: 2.5, mat: 'wood' },
      { x: -31.2, y: 1.7, z: 26.5, w: 5.5, h: 3.4, d: 0.5, mat: 'concrete', noCollision: true },
      { x: -34.0, y: 1.7, z: 29.2, w: 0.5, h: 3.4, d: 5.5, mat: 'concrete' },
      { x: -31.2, y: 3.55, z: 29.2, w: 5.8, h: 0.35, d: 5.8, mat: 'rust' },
    ],
    secretPortals: [
      { ax: -24.0, ay: 0, az: -27.2, bx: 24.0, by: 0, bz: 23.2, radius: 0.95 },
      { ax: -30.5, ay: 0, az: -10.5, bx: -32.0, by: 3.25, bz: -12.0, radius: 0.9 },
      { ax: 30.5, ay: 0, az: -10.5, bx: 32.0, by: 3.25, bz: -12.0, radius: 0.9 },
    ],
    ramps: [
      { minX: -24.5, maxX: -19.5, minZ: -7, maxZ: 0, yLow: 0, yHigh: 2.6, dir: '-z', mat: 'wood' },
      { minX: 19.5, maxX: 24.5, minZ: -7, maxZ: 0, yLow: 0, yHigh: 2.6, dir: '-z', mat: 'wood' },
    ],
    trees: [
      { x: -32, z: -12, scale: 1.1 },
      { x: 32, z: -12, scale: 1.15 },
      { x: -32, z: 10, scale: 1.05 },
      { x: 32, z: 10, scale: 1.05 },
      { x: -12, z: -28, scale: 1.1 },
      { x: 12, z: -28, scale: 1.1 },
      { x: -12, z: 29, scale: 1.0 },
      { x: 12, z: 29, scale: 1.0 },
      { x: -31, z: -31, scale: 1.2 },
      { x: 31, z: -31, scale: 1.2 },
    ],
    spawns: [
      { x: 0, y: 0, z: 31, yaw: 0 },
      { x: 0, y: 0, z: -31, yaw: Math.PI },
      { x: -31, y: 0, z: 0, yaw: -Math.PI / 2 },
      { x: 31, y: 0, z: 0, yaw: Math.PI / 2 },
    ],
  },

  ice_rink: {
    id: 'ice_rink',
    name: 'Lago Congelado',
    summary: '76×76 · Chão de gelo escorregadio (tudo desliza!)',
    size: 76,
    wallHeight: 5.8,
    wallThickness: 1.2,
    skyColor: 0xaad4f5,
    fogColor: 0xcce8fa,
    floorMat: 'ice',
    perimeterMat: 'snowWall',
    icePhysics: true,
    groundFriction: 0.065,
    obstacles: [
      // Ilha/pavilhão central elevado de concreto/gelo (y = 2.6m) com parapeitos vazados
      { x: 0, y: 1.3, z: 0, w: 10, h: 2.6, d: 10, mat: 'concrete' },
      ...makeHoledWall({ x: 0, yBase: 2.6, z: -4.7, length: 9.4, height: 1.9, thickness: 0.45, axis: 'x', holeWidth: 3.0, holeBottom: 1.0, holeTop: 1.9, mat: 'concrete' }),
      ...makeHoledWall({ x: 0, yBase: 2.6, z: 4.7, length: 9.4, height: 1.9, thickness: 0.45, axis: 'x', holeWidth: 3.0, holeBottom: 1.0, holeTop: 1.9, mat: 'concrete' }),

      // Barreiras de gelo/madeira nas pistas de patinação
      ...makeHoledWall({ x: -16, yBase: 0, z: 0, length: 12, height: 2.5, thickness: 0.75, axis: 'z', holeWidth: 3.2, holeBottom: 1.0, holeTop: 2.0, mat: 'concrete' }),
      ...makeHoledWall({ x: 16, yBase: 0, z: 0, length: 12, height: 2.5, thickness: 0.75, axis: 'z', holeWidth: 3.2, holeBottom: 1.0, holeTop: 2.0, mat: 'concrete' }),
      ...makeHoledWall({ x: 0, yBase: 0, z: -17, length: 13, height: 2.5, thickness: 0.75, axis: 'x', holeWidth: 3.2, holeBottom: 1.0, holeTop: 2.0, mat: 'wood' }),
      ...makeHoledWall({ x: 0, yBase: 0, z: 17, length: 13, height: 2.5, thickness: 0.75, axis: 'x', holeWidth: 3.2, holeBottom: 1.0, holeTop: 2.0, mat: 'wood' }),

      // 4 Cabanas de madeira ao redor do lago congelado (entráveis)
      ...makeShack({ x: -26, z: -24, w: 9.0, d: 8.0, wallMat: 'wood', roofMat: 'rust', doors: ['+x', '+z'], windows: ['-z'] }),
      ...makeShack({ x: 26, z: -24, w: 9.0, d: 8.0, wallMat: 'wood', roofMat: 'rust', doors: ['-x', '+z'], windows: ['-z'] }),
      ...makeShack({ x: -26, z: 24, w: 9.0, d: 8.0, wallMat: 'wood', roofMat: 'rust', doors: ['+x', '-z'], windows: ['+z'] }),
      ...makeShack({ x: 26, z: 24, w: 9.0, d: 8.0, wallMat: 'wood', roofMat: 'rust', doors: ['-x', '-z'], windows: ['+z'] }),

      // Blocos de cobertura deslizando ao redor da pista
      { x: -10, y: 0.85, z: -10, w: 2.4, h: 1.7, d: 2.4, mat: 'crate' },
      { x: 10, y: 0.85, z: -10, w: 2.4, h: 1.7, d: 2.4, mat: 'crate' },
      { x: -10, y: 0.85, z: 10, w: 2.4, h: 1.7, d: 2.4, mat: 'crate' },
      { x: 10, y: 0.85, z: 10, w: 2.4, h: 1.7, d: 2.4, mat: 'crate' },
      { x: -27, y: 0.8, z: 0, w: 2.4, h: 1.6, d: 4.0, mat: 'wood' },
      { x: 27, y: 0.8, z: 0, w: 2.4, h: 1.6, d: 4.0, mat: 'wood' },

      // Passagem discreta
      { x: 0, y: 1.6, z: -34.2, w: 5.4, h: 3.2, d: 0.55, mat: 'concrete', noCollision: true },
      { x: -2.9, y: 1.6, z: -36.2, w: 0.55, h: 3.2, d: 4.0, mat: 'concrete' },
      { x: 2.9, y: 1.6, z: -36.2, w: 0.55, h: 3.2, d: 4.0, mat: 'concrete' },
    ],
    ramps: [
      { minX: -12.5, maxX: -5.0, minZ: -2.4, maxZ: 2.4, yLow: 0, yHigh: 2.6, dir: '+x', mat: 'wood' },
      { minX: 5.0, maxX: 12.5, minZ: -2.4, maxZ: 2.4, yLow: 0, yHigh: 2.6, dir: '-x', mat: 'wood' },
    ],
    trees: [
      { x: -34, z: -10, scale: 1.15 },
      { x: 34, z: -10, scale: 1.15 },
      { x: -34, z: 10, scale: 1.1 },
      { x: 34, z: 10, scale: 1.1 },
      { x: -14, z: -32, scale: 1.05 },
      { x: 14, z: -32, scale: 1.05 },
      { x: -14, z: 32, scale: 1.05 },
      { x: 14, z: 32, scale: 1.05 },
    ],
    secretPortals: [
      { ax: -26.0, ay: 0, az: -25.2, bx: 26.0, by: 0, bz: 25.2, radius: 0.95 },
    ],
    spawns: [
      { x: 0, y: 0, z: 31, yaw: 0 },
      { x: 0, y: 0, z: -29, yaw: Math.PI },
      { x: -32, y: 0, z: 0, yaw: -Math.PI / 2 },
      { x: 32, y: 0, z: 0, yaw: Math.PI / 2 },
    ],
  },

  shooting_range: {
    id: 'shooting_range',
    name: 'Estande de Tiro (Teste)',
    size: 44, // 44 x 44 m (permite testar sniper acima de 32 m)
    wallHeight: 4.4,
    wallThickness: 1,
    skyColor: 0x8fb5d6,
    fogColor: 0xa8c6df,
    floorColor: 0xffffff,
    wallColor: 0xffffff,
    obstacles: [
      // Paredes laterais de proteção do estande + caixas de teste de marcas de tiro
      { x: -12, y: 1.5, z: 6, w: 2.4, h: 3.0, d: 2.4, mat: 'crate' },
      { x: 12, y: 1.5, z: 6, w: 2.4, h: 3.0, d: 2.4, mat: 'crate' },
      { x: -12, y: 1.2, z: -6, w: 3.0, h: 2.4, d: 2.0, mat: 'rust' },
      { x: 12, y: 1.2, z: -6, w: 3.0, h: 2.4, d: 2.0, mat: 'rust' },
      // Parede alvo dedicada ao lado para testar marcas de tiro (10s) e explosões
      { x: -14, y: 1.8, z: 14, w: 1.2, h: 3.6, d: 6.0, mat: 'concrete' },
      ...practiceCourseObstacles(),
    ],
    practiceCourses: PRACTICE_COURSES,
    groundHoles: PRACTICE_VOID,
    spawns: [
      { x: 0, y: 0, z: 18, yaw: 0 },
    ],
    // 3 Dummies em distâncias diferentes (12m, 24m e 36m na outra ponta do mapa)
    dummies: [
      { id: 'dummy-12m', name: 'Dummy 12m', skinId: 'casual', weaponId: 'smg', x: -3.5, y: 0, z: 6, yaw: Math.PI },
      { id: 'dummy-24m', name: 'Dummy 24m', skinId: 'urbano', weaponId: 'ak47', x: 0, y: 0, z: -6, yaw: Math.PI },
      { id: 'dummy-36m', name: 'Dummy 36m (Longe)', skinId: 'casual', weaponId: 'sniper', x: 3.5, y: 0, z: -18, yaw: Math.PI },
    ],
    practiceBots: [
      { id: 'bot-patrulha', name: 'Bot Patrulheiro', skinId: 'urbano', weaponId: 'smg', x: 2, y: 0, z: 10, yaw: 0,
        speed: 0.62, jumpEvery: 4.2, route: [{ x: 8, z: 10 }, { x: -8, z: 10 }] },
      { id: 'bot-salto', name: 'Bot Saltador', skinId: 'casual', weaponId: 'pistol9mm', x: 6, y: 0, z: -2, yaw: 0,
        speed: 0.82, jumpEvery: 1.65, route: [{ x: -7, z: -2 }, { x: -7, z: -8 }, { x: 7, z: -8 }, { x: 7, z: -2 }] },
      { id: 'bot-ziguezague', name: 'Bot Zigue-Zague', skinId: 'urbano', weaponId: 'ak47', x: -6, y: 0, z: -13, yaw: 0,
        speed: 0.98, jumpEvery: 2.7, route: [{ x: -2, z: -17 }, { x: 3, z: -12 }, { x: 8, z: -18 }, { x: -6, z: -16 }] },
    ],
  },
};

export const PLAYABLE_MAP_IDS = ['arena_01', 'pyramid_ruins', 'pyramid_oasis', 'canyon_fortress', 'forest_camp', 'desert_town', 'cargo_dock', 'snow_fort', 'ice_rink', ...Object.keys(SKY_MAPS)];
Object.assign(MAPS, SKY_MAPS, EXTRA_MAPS);

// Expande as arenas existentes e oferece cobertura nas novas bordas.
for (const id of PLAYABLE_MAP_IDS.filter((id) => !SKY_MAPS[id] && !MAPS[id]?.noAutoExpand)) {
  const map = MAPS[id];
  map.size += 24;
  map.summary = `${map.size}×${map.size} · ${map.summary.replace(/^\d+\s*[×x]\s*\d+\s*·\s*/, '')}`;
  const edge = map.size / 2 - 6;
  for (const side of [-1, 1]) for (const offset of [-18, 18]) {
    map.obstacles.push({ x: side * edge, y: 1, z: offset, w: 3, h: 2, d: 5, mat: 'crate' });
    map.obstacles.push({ x: offset, y: 1, z: side * edge, w: 5, h: 2, d: 3, mat: 'crate' });
  }
}

enhanceClassicMaps(MAPS);
enhanceSkyMaps(MAPS);

// Galerias abertas: a rota do chão passa por baixo, duas rampas chegam ao piso
// intermediário e uma rampa menor leva ao mirante, com saída pelas laterais.
const elevatedRoutes = {
  arena_01: { x1: -10, x2: 11, z: 24, north: 3, south: -6, mat: 'rust', cover: 'concrete' },
  forest_camp: { x1: -16, x2: 16, z: -24, north: 9, south: -3.8, mat: 'wood', cover: 'wood' },
  desert_town: { x1: -11, x2: 11, z: 9, north: -10.5, south: 9, mat: 'brick', cover: 'brick' },
  cargo_dock: { x1: -12, x2: 12, z: -18.5, north: -2.0, south: 8, mat: 'rust', cover: 'crate' },
  snow_fort: { x1: -11, x2: 11, z: -21, north: 3, south: 9, mat: 'concrete', cover: 'rust' },
  ice_rink: { x1: -15, x2: 15, z: 24, north: 8, south: -6, mat: 'wood', cover: 'concrete' },
};

for (const [mapId, route] of Object.entries(elevatedRoutes)) {
  const { x1, x2, z, north, south, mat, cover } = route;
  const map = MAPS[mapId];
  const level = 3.1;
  const top = 5.9;
  const halfWidth = 2.2;
  const length = x2 - x1;
  const center = (x1 + x2) / 2;
  const tower = x2 - 2;
  const box = (x, base, z, w, h, d, material) => ({ x, y: base + h / 2, z, w, h, d, mat: material });
  map.obstacles.push(
    box(center, level - 0.35, z, length, 0.35, halfWidth * 2, mat),
    box(tower, top - 0.32, z, 4, 0.32, halfWidth * 2, mat),
    box(x1 + 0.5, 0, z, 0.8, level - 0.35, 0.8, cover),
    box(x2 - 0.5, 0, z, 0.8, top - 0.32, 0.8, cover),
    box(tower, top, z - 1.95, 3.6, 0.95, 0.45, cover),
    box(tower, top, z + 1.95, 3.6, 0.95, 0.45, cover),
    box(x1 + 2, level, z + 1.97, 2.9, 1.2, 0.44, cover),
    box(Math.abs(north - (x2 - 4.8)) < 2.7 ? x1 + 3 : x2 - 4.8, level, z - 1.97, 2.1, 0.95, 0.44, cover),
    // Paredes baixas desencontradas dividem o térreo em caminhos sem fechá-lo.
    box(center - 4, 0, z - 0.9, 3.5, 1.85, 0.65, cover),
    box(center + 3, 0, z + 0.9, 3.0, 1.35, 0.65, cover),
  );
  const northLength = mapId === 'forest_camp' ? 6.4 : 6.8;
  map.ramps.push(
    { minX: north - 1.35, maxX: north + 1.35, minZ: z - halfWidth - northLength, maxZ: z - halfWidth, yLow: 0, yHigh: level, dir: '+z', mat },
    { minX: south - 1.35, maxX: south + 1.35, minZ: z + halfWidth, maxZ: z + halfWidth + 6.8, yLow: 0, yHigh: level, dir: '-z', mat },
    { minX: tower - 7.6, maxX: tower - 2, minZ: z - 1.1, maxZ: z + 1.1, yLow: level, yHigh: top, dir: '+x', mat },
  );
}

for (const id of PLAYABLE_MAP_IDS) {
  ensureRampFrontClearance(MAPS[id], 1.8);
  addCoupCover(MAPS[id]);
}

export const MATCH = {
  DEFAULT_MAP: 'arena_01',
  DEFAULT_WEAPON: 'ak47',
  DEFAULT_LOADOUT: {
    primary: 'ak47',
    secondary: 'pistol9mm',
    melee: 'knife',
  },
  DEFAULT_SKIN: 'urbano',
};

export const WEAPON_CATEGORIES = {
  primary: ['smg', 'shotgun', 'sniper', 'ak47', 'm4a1', 'bazooka', 'rpg', 'wind_launcher', 'gravity_launcher', 'glue_launcher', 'blink_launcher', 'arc_carbine', 'minigun', 'flamethrower', 'grenade_launcher', 'recursion_launcher', 'heavy_mortar', 'crossbow', 'railgun', ...BASE_WEAPONS.map((cfg) => cfg.id)],
  secondary: ['shorty', 'revolver', 'deagle', 'pistol9mm', 'uzi', 'throwing_knives', 'mark_pistol'],
  melee: ['chainsaw', 'knife', 'katana', 'axe', 'sledgehammer', 'golden_sword', 'scythe', 'spear', 'machete', 'baseball_bat', 'crowbar', 'brass_knuckles', 'spring_staff'],
};
for (const weapon of ODD_WEAPONS) WEAPON_CATEGORIES[weapon.category].push(weapon.id);
