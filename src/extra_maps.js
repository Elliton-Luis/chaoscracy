// Mapas extras, somados aos mapas de config.js.
import { createCanyonFortressMap } from './castle_map.js';
import { createPyramidOasisMap } from './oasis_map.js';
import { createPyramidRuinsMap } from './pyramid_maps.js';

export const EXTRA_MAPS = {
  pyramid_ruins: createPyramidRuinsMap(),
  pyramid_oasis: createPyramidOasisMap(),
  canyon_fortress: createCanyonFortressMap(),
};
