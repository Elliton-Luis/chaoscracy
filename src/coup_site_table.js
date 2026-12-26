// Seções de cada mapa sem coupSites próprio. Calculadas uma vez com pickCoupPlaces e findZoneSpots,
// no mapa ainda sem os murinhos: calcular ao carregar o jogo custava 1,2 s.
export const COUP_SITE_TABLE = {
  arena_01: [[-2.5, -6.5], [25.5, 49.5]],
  sky_foundry: [[-0.5, -68.5], [-0.5, 67.5]],
  sky_citadel: [[-0.5, -68.5], [-0.5, 67.5]],
};
