// Fundição Celeste: monta o pátio industrial e o andar alto sobre a base comum dos mapas celestes.
import { makeCatwalks } from './foundry_catwalks.js';
import { repaintLargePieces } from './foundry_colors.js';
import { makeFurnacesAndChimneys } from './foundry_furnaces.js';
import { CENTRAL_CLIMB, CLIMBS, PLATEAU_RAMPS } from './foundry_layout.js';
import { makeMachines } from './foundry_machines.js';
import { makeBox } from './map_blocks.js';
import { makeShed } from './foundry_shed.js';
import { addYardWallsAndPipes } from './foundry_yard.js';

const COUP_SITES = [{ x: 0, y: 0, z: -40 }, { x: -1, y: 0, z: 34 }];

// Os murinhos da muralha sul ficariam no meio de duas rampas novas, e o cano baixo atrás de cada par
// de silos fechava um bolsão sem saída.
const isRemoved = (box) => (box.z === 40.1 && Math.abs(box.x) === 29.5) || (box.w === 6.4 && box.h === 1.1);

// No eixo entre os dois nascimentos de time, para nenhum ficar mais perto da bandeira.
const FLAG_SPOT = { x: 0.15, y: 0, z: 0.5 };
const LANDING_LENGTH = 2;
const MEZZANINE_GAP = 0.1;

// A rampa dos galpões de canto sobe ao lado do mezanino: o patamar liga a ponta alta a ele.
const makeMezzanineLandings = (ramps) => ramps.filter((ramp) => ramp.yHigh === 3.2).map((ramp) => makeBox(
  ramp.minX, ramp.maxX + MEZZANINE_GAP, 2.84, ramp.yHigh, ramp.minZ - LANDING_LENGTH, ramp.minZ, 'rust'));

export function buildFoundry(map) {
  map.obstacles = map.obstacles.filter((box) => !isRemoved(box));
  map.coupSites = COUP_SITES;
  map.flagSpot = FLAG_SPOT;
  map.ramps.push(...CLIMBS, CENTRAL_CLIMB, ...PLATEAU_RAMPS);
  map.obstacles.push(...makeFurnacesAndChimneys(), ...makeMachines(), ...makeShed());
  map.obstacles.push(...makeCatwalks(map), ...makeMezzanineLandings(map.ramps));
  addYardWallsAndPipes(map);
  map.obstacles = repaintLargePieces(map.obstacles);
  map.summary = '144×144 · Pátio de fundição, altos-fornos, galpão e passarelas no alto';
}
