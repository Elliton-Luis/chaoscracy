// Normalização única da aparência: o que vem da rede ou do perfil salvo vira um valor do catálogo.

import { COSMETICS, DEFAULT_APPEARANCE } from './config.js';
import { resolvePantsId } from './leg_wear.js';
import { isCatalogKey, normalizePieceColors } from './piece_colors.js';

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
    skinTone: pick(COSMETICS.skinTones, 'skinTone'),
    colors: normalizePieceColors(source.colors),
  };
}
