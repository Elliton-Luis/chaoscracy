// Cores da Fundição: o amarelo listrado (material `rust` neste mapa) fica nas rampas e nas bordas.
const WIDE_FLOOR_AREA = 16;
const SLAB_HEIGHT = 0.6;
const BLOCK_SIDE = 1.2;
const DARK_IRON = 0x565d6e;

// O piso largo continua de metal (`rust`), pintado de ferro escuro; o bloco grande vira tijolo.
function repaint(box) {
  const { w, h, d } = box;
  if (h <= SLAB_HEIGHT && w * d > WIDE_FLOOR_AREA) return { ...box, paint: DARK_IRON };
  if (Math.min(w, h, d) >= BLOCK_SIDE) return { ...box, mat: 'brick' };
  return box;
}

// Peças finas e plataformas de salto continuam amarelas.
export const repaintLargePieces = (obstacles) => obstacles.map((box) => (box.mat === 'rust' && !box.paint
  ? repaint(box) : box));
