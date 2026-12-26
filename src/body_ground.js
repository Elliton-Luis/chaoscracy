// O corpo de quem morre não conhece o mundo: o mundo ativo diz aqui como achar o chão.
let findGroundBelow = null;

export function setBodyGroundFinder(finder) {
  findGroundBelow = finder;
}

// Um mundo descartado depois do seguinte não apaga o que o seguinte registrou.
export function clearBodyGroundFinder(finder) {
  if (findGroundBelow === finder) findGroundBelow = null;
}

export const findBodyGroundBelow = (point) => findGroundBelow?.(point) ?? null;
