// Armas primárias convencionais, fora de config.js para ele não crescer mais.
export const BASE_WEAPONS = [
  {
    id: 'p90', slot: 54, name: 'P90', shortName: 'P90', summary: '750 RPM · 12 dano · 50',
    rpm: 750, damage: 12, pellets: 1, headshotMultiplier: 1.5, magSize: 50, reloadTime: 2.1,
    maxRange: 80, automatic: true, spread: 0.018, adsSpread: 0.008, adsFov: 60, moveSpeedMult: 1.03,
    tracerDuration: 0.06, tracerSpeed: 200, tracerColor: 0xfde68a, recoilKick: 0.018, cameraKick: 0.007,
    soundProfile: 'smg',
  },
  {
    id: 'dmr', slot: 55, name: 'Fuzil de Precisão DMR', shortName: 'DMR', summary: 'Semiautomática · 47 corpo · 85 HS · 10',
    rpm: 150, damage: 47, pellets: 1, headshotMultiplier: 1.8, magSize: 10, reloadTime: 2.2,
    maxRange: 140, automatic: false, spread: 0.02, adsSpread: 0.001, adsFov: 40, moveSpeedMult: 0.93,
    hasScope: true, aimSensitivity: 0.62,
    tracerDuration: 0.11, tracerSpeed: 260, tracerColor: 0xbae6fd, recoilKick: 0.065, cameraKick: 0.03,
    soundProfile: 'rifle',
  },
  {
    id: 'lmg', slot: 56, name: 'Metralhadora LMG', shortName: 'LMG', summary: '520 RPM · 19 dano · 100 · Pesada',
    rpm: 520, damage: 19, pellets: 1, headshotMultiplier: 1.5, magSize: 100, reloadTime: 4,
    maxRange: 120, automatic: true, spread: 0.026, adsSpread: 0.01, adsFov: 56, moveSpeedMult: 0.82,
    tracerDuration: 0.08, tracerSpeed: 210, tracerColor: 0xfb923c, recoilKick: 0.036, cameraKick: 0.016,
    soundProfile: 'ak47',
  },
  {
    id: 'auto_shotgun', slot: 57, name: 'Escopeta Automática', shortName: 'DOZE AUTO', summary: 'Automática · 8x12 dano · 10',
    rpm: 170, damage: 12, pellets: 8, headshotMultiplier: 1.25, magSize: 10, reloadTime: 2.6,
    maxRange: 34, automatic: true, spread: 0.095, adsSpread: 0.07, adsFov: 60, moveSpeedMult: 0.9,
    tracerDuration: 0.08, tracerSpeed: 150, tracerColor: 0xfdba74, recoilKick: 0.055, recoilImpulse: 2.2, cameraKick: 0.028,
    soundProfile: 'shotgun',
  },
  {
    id: 'double_barrel', slot: 58, name: 'Espingarda de Dois Canos', shortName: 'DOIS CANOS', summary: '2 tiros seguidos por clique · 8x14 cada · 2',
    rpm: 60, damage: 14, pellets: 8, headshotMultiplier: 1.25, magSize: 2, reloadTime: 2.3,
    maxRange: 38, automatic: false, spread: 0.085, adsSpread: 0.06, adsFov: 60, moveSpeedMult: 0.95,
    burstCount: 2, burstDelay: 0.2,
    tracerDuration: 0.09, tracerSpeed: 150, tracerColor: 0xfca5a5, recoilKick: 0.075, recoilImpulse: 3, cameraKick: 0.038,
    soundProfile: 'shotgun',
  },
  {
    id: 'm4', slot: 59, name: 'M4 Carabina', shortName: 'M4', summary: '460 RPM · 29 dano · Muito precisa · 30',
    rpm: 460, damage: 29, pellets: 1, headshotMultiplier: 1.6, magSize: 30, reloadTime: 1.9,
    maxRange: 125, automatic: true, spread: 0.005, adsSpread: 0.001, adsFov: 52, moveSpeedMult: 0.95,
    tracerDuration: 0.08, tracerSpeed: 220, tracerColor: 0xfef9c3, recoilKick: 0.038, cameraKick: 0.015,
    soundProfile: 'rifle',
  },
];
