// As 20 cores que o jogador escolhe para cada peça do personagem.
// Só aparência: a cor nunca muda as malhas de acerto.

const ORIGINAL_COLOR = 'original';
const PLAIN_TRIM_SHADE = 0.85;
const PANTS_DETAIL_SHADE = 0.7;

const color = (id, name, hex) => [id, { id, name, hex, color: Number.parseInt(hex.slice(1), 16) }];

export const PIECE_COLORS = Object.fromEntries([
  color('white_light', 'Branco claro', '#f8fafc'),
  color('white_dark', 'Branco escuro', '#d6d3c8'),
  color('red_light', 'Vermelho claro', '#ef5350'),
  color('red_dark', 'Vermelho escuro', '#8e1b1b'),
  color('green_light', 'Verde claro', '#66bb6a'),
  color('green_dark', 'Verde escuro', '#1f5a2c'),
  color('blue_light', 'Azul claro', '#64a8f0'),
  color('blue_dark', 'Azul escuro', '#1e3a78'),
  color('yellow_light', 'Amarelo claro', '#ffe066'),
  color('yellow_dark', 'Amarelo escuro', '#b8860b'),
  color('orange_light', 'Laranja claro', '#ffa552'),
  color('orange_dark', 'Laranja escuro', '#b4500f'),
  color('purple_light', 'Roxo claro', '#b07ce8'),
  color('purple_dark', 'Roxo escuro', '#4f2683'),
  color('pink_light', 'Rosa claro', '#f8a5c8'),
  color('pink_dark', 'Rosa escuro', '#b02a68'),
  color('black_light', 'Preto claro', '#3a3a40'),
  color('black_dark', 'Preto escuro', '#1c1c21'),
  color('gray_light', 'Cinza claro', '#b4b8be'),
  color('gray_dark', 'Cinza escuro', '#5f646c'),
]);

export const COLOR_SLOTS = [
  'outfit', 'pants', 'shoes', 'headgear', 'face', 'vest', 'hair', 'skin', 'outfitTrim', 'pantsTrim',
];

// Os valores vêm da rede e do perfil salvo: só um texto que é chave própria do catálogo vale.
export function isCatalogKey(catalog, value) {
  return typeof value === 'string' && Object.hasOwn(catalog, value);
}

export function normalizePieceColors(raw) {
  return Object.fromEntries(COLOR_SLOTS.map((slot) => {
    const value = raw?.[slot];
    return [slot, isCatalogKey(PIECE_COLORS, value) ? value : ORIGINAL_COLOR];
  }));
}

function chosenColor(colors, slot) {
  const value = colors?.[slot];
  return isCatalogKey(PIECE_COLORS, value) ? PIECE_COLORS[value] : null;
}

export function pieceColor(colors, slot, original) {
  return chosenColor(colors, slot)?.color ?? original;
}

export function pieceHex(colors, slot, original) {
  return chosenColor(colors, slot)?.hex ?? original;
}

function shade(colorNumber, factor) {
  const channel = (shift) => Math.round(((colorNumber >> shift) & 0xff) * factor) << shift;
  return channel(16) | channel(8) | channel(0);
}

export function hasOutfitTrim(outfit) {
  return Boolean(outfit.trimColor || outfit.chestIsTrim);
}

// Na polo a faixa do peito é o próprio tecido; na jaqueta e no moletom o painel do peito é o detalhe.
export function paintOutfit(outfit, colors) {
  const body = pieceColor(colors, 'outfit', null);
  const trim = hasOutfitTrim(outfit) ? pieceColor(colors, 'outfitTrim', null) : null;
  if (body === null && trim === null) return outfit;
  const torsoColor = body ?? outfit.torsoColor;
  const painted = { ...outfit, torsoColor, sleeveColor: body ?? outfit.sleeveColor };
  if (outfit.chestIsTrim) painted.shirtColor = trim ?? outfit.shirtColor;
  if (outfit.trimColor) {
    const plainTrim = outfit.plainPolo && body !== null ? shade(body, PLAIN_TRIM_SHADE) : outfit.trimColor;
    painted.shirtColor = torsoColor;
    painted.trimColor = trim ?? plainTrim;
  }
  return painted;
}

export function pantsDetailColor(colors, original) {
  if (original === undefined) return undefined;
  const cloth = pieceColor(colors, 'pants', null);
  const fallback = cloth === null ? original : shade(cloth, PANTS_DETAIL_SHADE);
  return pieceColor(colors, 'pantsTrim', fallback);
}
