// Arsenal alternativo: os mesmos parâmetros das armas normais, com efeitos opcionais.
function sidearm(id, slot, name, shortName, summary, tracerColor, stats) {
  return {
    id, slot, name, shortName, summary, tracerColor, category: 'secondary',
    damage: 0, rpm: 110, pellets: 1, magSize: 3, reloadTime: 1.6,
    maxRange: 34, adsFov: 65, spread: 0.018, adsSpread: 0.005,
    automatic: false, moveSpeedMult: 1, recoilKick: 0.035, cameraKick: 0.012,
    soundProfile: 'wind', noBulletHole: true, ...stats,
  };
}

function orb(utilityImpact, projectileSpeed, projectileGravity, projectileLifetime, splashRadius) {
  return { explosive: true, utilityImpact, projectileSpeed, projectileGravity, projectileLifetime, splashRadius };
}

function melee(id, slot, name, shortName, summary, stats, skill) {
  return {
    id, slot, name, shortName, summary, category: 'melee', melee: true,
    rpm: 68, damage: 30, range: 2.4, automatic: false, moveSpeedMult: 1.06,
    magSize: 1, swingType: 'slash', meleeMark: 'dent', lethalMeleeHeadshot: false,
    ...stats,
    skill: { cooldown: 5, damage: 0, ...skill },
  };
}

export const ODD_WEAPONS = [
  sidearm('slingshot', 25, 'Estilingue de Gude', 'ESTILINGUE', '30 tiros · Quica infinito por 10s aumentando o dano a cada pulo e com a distância!', 0x79e9fe,
    { ...orb('pellet', 34, 12, 10, 0.45), infiniteBounce: true, bounceRestitution: 0.96, minFloorBounceVy: 6.5, bounceDamageBonus: 0.28, rpm: 95, damage: 68, magSize: 30, reloadTime: 1.9, reverseDistanceFalloff: true, falloffStart: 5, falloffEnd: 42, minFalloffMult: 0.65, maxLongRangeMult: 2.2, soundProfile: 'crossbow' }),
  sidearm('espresso_pistol', 28, 'Pistola de Café Expresso', 'EXPRESSO', 'Rápida! Atire aos pés para recuperar até 24 de vida · 2 cargas', 0xfb923c,
    { ...orb('heal', 42, 8, 0.6, 2.8), magSize: 2, rpm: 150, reloadTime: 1.45, healAmount: 24 }),
  sidearm('magnet_pistol', 30, 'Ímã de Geladeira', 'ÍMÃ', 'O impacto atrai granadas e projéteis próximos · Sem dano direto', 0xfa7fa4,
    { ...orb('magnet', 37.5, 3, 0.67, 6.5), magSize: 2, rpm: 48, reloadTime: 1.9 }),
  sidearm('remote_pistol', 31, 'Controle de Atalho', 'CONTROLE', 'Acertou um rival? Troque de lugar com ele. Acerte uma superfície livre para se teleportar', 0x6ee7b7,
    { ...orb('swap', 37.5, 4.5, 1.1, 1.8), magSize: 1, rpm: 32, reloadTime: 1.9 }),
  sidearm('prism_pistol', 33, 'Pistola Prisma', 'PRISMA', 'O feixe rebate até 5 vezes · 36 de dano · 20 tiros', 0x67e8f9,
    { ricochetBounces: 5, ricochetAimAssist: 0.18, rpm: 82, damage: 36, headshotMultiplier: 1.8, spread: 0.024, adsSpread: 0, maxRange: 85, adsFov: 46, magSize: 20, tracerDuration: 0.24, soundProfile: 'railgun' }),
  sidearm('overdrive_pistol', 45, 'Pistola Pé de Chumbo', 'TURBO', 'Um acerto direto triplica a velocidade do rival por 1 a 5s aleatórios · Sem dano', 0xfb923c,
    { ...orb('overdrive', 43.5, 2, 0.87, 1.2), magSize: 1, rpm: 18, reloadTime: 2.4, speedBoost: 3 }),
  sidearm('burst_pistol', 46, 'Pistola Rajada 3x', 'RAJADA', 'Dispara rajada rápida de 3 tiros por clique · 3×26 de dano', 0xfde047,
    { burstCount: 3, burstDelay: 0.065, damage: 26, headshotMultiplier: 1.65, rpm: 92, magSize: 18, reloadTime: 1.6, maxRange: 75, spread: 0.014, adsSpread: 0.004, tracerDuration: 0.07, tracerSpeed: 210, soundProfile: 'smg', noBulletHole: false }),
  sidearm('flare_pistol', 47, 'Pistola Sinalizadora', 'SINALIZADOR', 'Dispara sinalizador que dá 52 de dano direto e cria chama no chão', 0xf97316,
    { ...orb('flare', 54, 4.5, 1.2, 2.6), damage: 52, fireDuration: 3.5, magSize: 2, rpm: 55, reloadTime: 1.85, soundProfile: 'shotgun' }),
  sidearm('plasma_pistol', 48, 'Pistola de Plasma', 'PLASMA', 'Raio perfurante de 41 de dano que ainda salta para 1 alvo próximo (+20)', 0x38bdf8,
    { penetration: true, penetrationBodyDamage: 23, penetrationHeadDamage: 36, chain: { range: 5.2, damage: [20] }, damage: 41, headshotMultiplier: 1.6, rpm: 86, magSize: 8, reloadTime: 1.8, maxRange: 80, spread: 0.01, adsSpread: 0.002, tracerDuration: 0.14, tracerSpeed: 230, soundProfile: 'railgun' }),
  sidearm('mortar_pistol', 49, 'Pistola Morteiro', 'MORTEIRO', '5 tiros · Pulo baixo · Explode no contato ou perto do rival · Alto dano no 1º ou último toque (96), menor no meio', 0xef4444,
    { explosive: true, projectileSpeed: 52, projectileGravity: 54, projectileLifetime: 1.6, projectileBounces: 2, bounceRestitution: 0.74, bounceVerticalMult: 0.52, middleBounceDamageMult: 0.52, splashRadius: 3.6, proximityRadius: 2.2, damage: 96, magSize: 5, rpm: 62, reloadTime: 2.0, recoilKick: 0.08, cameraKick: 0.036, soundProfile: 'grenade_launcher' }),
  sidearm('flash_pistol', 50, 'Pistola Clarão', 'FLASH', 'Acertou um rival? Deixa ele cego por 3s (só se acertar!) · 16 dano', 0xfef9c3,
    { hitEffect: 'flash', blindDuration: 3.0, damage: 16, headshotMultiplier: 1.4, rpm: 48, magSize: 2, reloadTime: 2.1, maxRange: 70, spread: 0.01, adsSpread: 0.002, tracerDuration: 0.14, tracerSpeed: 240, soundProfile: 'railgun' }),
  sidearm('cloak_device', 51, 'Camuflagem Óptica', 'INVISÍVEL', 'Invisível por 10s (30s cooldown) · Aparece na hora se trocar de arma', 0xa5b4fc,
    { isCloak: true, cloakDuration: 10, cloakCooldown: 30, damage: 0, rpm: 60, magSize: 1, reloadTime: 0, soundProfile: 'wind' }),
  sidearm('levitate_pistol', 53, 'Pistola Levitadora', 'LEVITAR', 'Acertou um rival? Faz ele levitar lentamente para cima por 5s · 14 dano', 0xc084fc,
    { hitEffect: 'levitate', levitateDuration: 5.0, damage: 14, headshotMultiplier: 1.4, rpm: 46, magSize: 2, reloadTime: 2.1, maxRange: 75, spread: 0.01, adsSpread: 0.002, tracerDuration: 0.16, tracerSpeed: 230, soundProfile: 'railgun' }),

  melee('stop_sign', 35, 'Placa de Trânsito PARE', 'PARE', 'Pancada pesada que arremessa rivais MUITO longe na horizontal · Escudo reduz dano em 60% por 1,5s',
    { damage: 38, rpm: 50, range: 2.7, swingType: 'heavy', moveSpeedMult: 0.96, horizontalKnockback: 180, knockbackUp: 10 },
    { name: 'PARE!', type: 'guard', guardDuration: 1.5, guardDamageMult: 0.4, cooldown: 7, color: 0xf87171 }),
  melee('spring_umbrella', 36, 'Guarda-Chuva de Mola', 'MOLA', 'Abre para saltar e planar até pousar · O furacão puxa mais forte',
    { damage: 28, rpm: 68, range: 3.1, swingType: 'thrust', moveSpeedMult: 1.25 },
    { name: 'Abrir Guarda-Chuva', type: 'umbrella', liftSpeed: 14, cooldown: 5, color: 0x60a5fa }),
  melee('cast_iron_pan', 38, 'Frigideira de Ferro', 'PANELA', 'Erga a frigideira para anular o próximo tiro recebido em até 0,8s',
    { damage: 50, rpm: 45, range: 2.35, swingType: 'heavy', moveSpeedMult: 0.95 },
    { name: 'Defesa de Ferro', type: 'parry', cooldown: 5, color: 0xfbbf24 }),
  melee('plunger', 39, 'Desentupidor Voador', 'VENTOSA', 'Aponte para uma superfície e puxe-se com força · Solta ao bater',
    { damage: 31, rpm: 78, range: 2.25, swingType: 'thrust' },
    { name: 'Ventosa Voadora', type: 'grapple', range: 39, pullSpeed: 27, cooldown: 9, color: 0xfb7185 }),
  melee('pizza_cutter', 40, 'Cortador de Pizza', 'PIZZA', 'O corte da habilidade deixa um ferimento que causa dano em três pulsos',
    { damage: 25, rpm: 92, range: 2.05, meleeMark: 'slash', moveSpeedMult: 1.1 },
    { name: 'Fatia Caprichada', type: 'reap_spin', radius: 2.2, damage: 20, bleedDamage: 7, hitEffect: 'slice', cooldown: 6, color: 0xfdba74 }),
  melee('broken_keytar', 42, 'Teclado de Palco', 'TECLADO', 'O acorde desmancha mísseis, granadas e outros projéteis próximos',
    { damage: 42, rpm: 58, range: 2.75, swingType: 'heavy' },
    { name: 'Acorde Dissonante', type: 'sonic', radius: 6.5, cooldown: 7, color: 0xe879f9 }),
];
