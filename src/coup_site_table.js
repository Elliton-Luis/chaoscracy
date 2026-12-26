// Seções de cada mapa sem coupSites próprio. Calculadas uma vez com pickCoupPlaces e findZoneSpots,
// no mapa ainda sem os murinhos: calcular ao carregar o jogo custava 1,2 s.
export const COUP_SITE_TABLE = {
  arena_01: [[-2.5, -6.5], [25.5, 49.5]],
  forest_camp: [[-32.5, -36.5], [-12.5, -8.5]],
  desert_town: [[-46.5, -10.5], [45.5, 1.5]],
  cargo_dock: [[-7.5, -47.5], [8.5, 32.5]],
  snow_fort: [[-25.5, 6.5], [10.5, -1.5]],
  ice_rink: [[1.5, -46.5], [1.5, 45.5]],
  sky_foundry: [[-0.5, -68.5], [-0.5, 67.5]],
  sky_citadel: [[-0.5, -68.5], [-0.5, 67.5]],
};
