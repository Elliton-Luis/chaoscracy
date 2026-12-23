// Normalização única da aparência: o que vem da rede ou do perfil salvo vira um valor do catálogo.

import { COSMETICS, DEFAULT_APPEARANCE } from './config.js';
import { resolvePantsId } from './leg_wear.js';
import { isCatalogKey, normalizePieceColors, pieceHex } from './piece_colors.js';

const CHICKEN_SKIN_HEX = '#facc15';

// A pele que o boneco mostra: a fantasia de frango cobre o tom e a cor escolhida.
export function skinInUseHex({ outfit, skinTone, colors }) {
  if (COSMETICS.outfits[outfit]?.isChicken) return CHICKEN_SKIN_HEX;
  const tone = COSMETICS.skinTones[skinTone] ?? COSMETICS.skinTones[DEFAULT_APPEARANCE.skinTone];
  return pieceHex(colors, 'skin', tone.hex);
}

export function normalizeAppearance(raw, fallbacks = DEFAULT_APPEARANCE) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const pick = (catalog, field) => (
    isCatalogKey(catalog, source[field]) ? source[field] : fallbacks[field]
  );
  return {
    outfit: pick(COSMETICS.outfits, 'outfit'),
    headgear: pick(COSMETICS.headgears, 'headgear'),
    vest: pick(COSMETICS.vests, 'vest'),
    face: pick(COSMETICS.faces, 'face'),
    pants: resolvePantsId(source.pants),
    hairstyle: pick(COSMETICS.hairstyles, 'hairstyle'),
    skinTone: pick(COSMETICS.skinTones, 'skinTone'),
    colors: normalizePieceColors(source.colors),
  };
}
