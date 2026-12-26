// Estruturas arquitetônicas avançadas (túneis subterrâneos, torres altas com parkour puro,
// casas de vários andares com cômodos só com portas, pilares, caixas empilhadas e pirâmides)
// construídas sem sobreposição de geometria (zero Z-fighting).

export function makeUndergroundTunnel({
  x = 0,
  z = 0,
  axis = 'z',
  chamberLen = 18,
  rampLen = 7.5,
  width = 4.6,
  depth = 3.6,
  mat = 'concrete',
  floorMat = 'brick',
  coverMat = 'crate',
}) {
  const halfW = width / 2;
  const halfC = chamberLen / 2;
  const totalLen = chamberLen + rampLen * 2;
  const wallT = 0.6;
  const topGap = 0.05; // Evita Z-fighting com o plano do chão em y = 0
  const wallH = depth - topGap;
  const wallCy = -depth + wallH / 2;
  const ceilH = 0.32;
  const ceilCy = -topGap - ceilH / 2;
  const obstacles = [];
  const ramps = [];
  const groundHoles = [];

  if (axis === 'z') {
    // Piso subterrâneo (estritamente abaixo de y = -depth)
    obstacles.push({ x, y: -depth - 0.3, z, w: width + wallT * 2, h: 0.6, d: totalLen + 0.8, mat: floorMat });
    // Teto da câmara central (estritamente entre as paredes laterais e abaixo de y = 0)
    obstacles.push({ x, y: ceilCy, z, w: width, h: ceilH, d: chamberLen, mat });
    // Paredes laterais do túnel (estritamente acima do piso e abaixo de y = 0, com folga lateral de 0.09m p/ rampa)
    obstacles.push({ x: x - halfW - 0.09 - wallT / 2, y: wallCy, z, w: wallT, h: wallH, d: totalLen, mat });
    obstacles.push({ x: x + halfW + 0.09 + wallT / 2, y: wallCy, z, w: wallT, h: wallH, d: totalLen, mat });
    // Muretas baixas na superfície sinalizando as entradas
    for (const sign of [-1, 1]) {
      const rz = z + sign * (halfC + rampLen / 2);
      obstacles.push({ x: x - halfW - 0.38, y: 0.32, z: rz, w: 0.52, h: 0.64, d: rampLen, mat: 'rust' });
      obstacles.push({ x: x + halfW + 0.38, y: 0.32, z: rz, w: 0.52, h: 0.64, d: rampLen, mat: 'rust' });
    }
    // Cobertura tática dentro do túnel
    obstacles.push({ x: x - 0.8, y: -depth + 0.6, z: z - 2.8, w: 1.4, h: 1.2, d: 1.4, mat: coverMat });
    obstacles.push({ x: x + 0.8, y: -depth + 0.6, z: z + 2.8, w: 1.4, h: 1.2, d: 1.4, mat: coverMat });

    groundHoles.push(
      { minX: x - halfW, maxX: x + halfW, minZ: z - halfC - rampLen, maxZ: z - halfC },
      { minX: x - halfW, maxX: x + halfW, minZ: z + halfC, maxZ: z + halfC + rampLen },
    );
    ramps.push(
      { minX: x - halfW, maxX: x + halfW, minZ: z - halfC - rampLen, maxZ: z - halfC, yLow: -depth, yHigh: 0, dir: '-z', mat: floorMat },
      { minX: x - halfW, maxX: x + halfW, minZ: z + halfC, maxZ: z + halfC + rampLen, yLow: -depth, yHigh: 0, dir: '+z', mat: floorMat },
    );
  } else {
    obstacles.push({ x, y: -depth - 0.3, z, w: totalLen + 0.8, h: 0.6, d: width + wallT * 2, mat: floorMat });
    obstacles.push({ x, y: ceilCy, z, w: chamberLen, h: ceilH, d: width, mat });
    obstacles.push({ x, y: wallCy, z: z - halfW - 0.09 - wallT / 2, w: totalLen, h: wallH, d: wallT, mat });
    obstacles.push({ x, y: wallCy, z: z + halfW + 0.09 + wallT / 2, w: totalLen, h: wallH, d: wallT, mat });
    for (const sign of [-1, 1]) {
      const rx = x + sign * (halfC + rampLen / 2);
      obstacles.push({ x: rx, y: 0.32, z: z - halfW - 0.38, w: rampLen, h: 0.64, d: 0.52, mat: 'rust' });
      obstacles.push({ x: rx, y: 0.32, z: z + halfW + 0.38, w: rampLen, h: 0.64, d: 0.52, mat: 'rust' });
    }
    obstacles.push({ x: x - 2.8, y: -depth + 0.6, z: z - 0.8, w: 1.4, h: 1.2, d: 1.4, mat: coverMat });
    obstacles.push({ x: x + 2.8, y: -depth + 0.6, z: z + 0.8, w: 1.4, h: 1.2, d: 1.4, mat: coverMat });

    groundHoles.push(
      { minX: x - halfC - rampLen, maxX: x - halfC, minZ: z - halfW, maxZ: z + halfW },
      { minX: x + halfC, maxX: x + halfC + rampLen, minZ: z - halfW, maxZ: z + halfW },
    );
    ramps.push(
      { minX: x - halfC - rampLen, maxX: x - halfC, minZ: z - halfW, maxZ: z + halfW, yLow: -depth, yHigh: 0, dir: '-x', mat: floorMat },
      { minX: x + halfC, maxX: x + halfC + rampLen, minZ: z - halfW, maxZ: z + halfW, yLow: -depth, yHigh: 0, dir: '+x', mat: floorMat },
    );
  }

  return { obstacles, ramps, groundHoles };
}

// Parede com porta (sem janelas): pilares laterais + viga superior, sem sobreposição
export function makeDoorWall({ x, yBase = 0, z, length, height = 3.2, thickness = 0.45, axis = 'x', doorWidth = 2.3, doorHeight = 2.55, doorOffset = 0, mat = 'brick' }) {
  const parts = [];
  const half = length / 2;
  const dStart = Math.max(-half + 0.4, doorOffset - doorWidth / 2);
  const dEnd = Math.min(half - 0.4, doorOffset + doorWidth / 2);
  const leftLen = dStart - (-half);
  const rightLen = half - dEnd;
  const actualDoorH = Math.min(doorHeight, height - 0.35);
  const lintelH = Math.max(0.35, height - actualDoorH);
  const actualDoorW = dEnd - dStart;
  const doorMid = (dStart + dEnd) / 2;

  if (axis === 'x') {
    if (leftLen > 0.1) parts.push({ x: x - half + leftLen / 2, y: yBase + height / 2, z, w: leftLen, h: height, d: thickness, mat });
    if (rightLen > 0.1) parts.push({ x: x + half - rightLen / 2, y: yBase + height / 2, z, w: rightLen, h: height, d: thickness, mat });
    parts.push({ x: x + doorMid, y: yBase + actualDoorH + lintelH / 2, z, w: actualDoorW, h: lintelH, d: thickness, mat });
  } else {
    if (leftLen > 0.1) parts.push({ x, y: yBase + height / 2, z: z - half + leftLen / 2, w: thickness, h: height, d: leftLen, mat });
    if (rightLen > 0.1) parts.push({ x, y: yBase + height / 2, z: z + half - rightLen / 2, w: thickness, h: height, d: rightLen, mat });
    parts.push({ x, y: yBase + actualDoorH + lintelH / 2, z: z + doorMid, w: thickness, h: lintelH, d: actualDoorW, mat });
  }
  return parts;
}

// Casa de múltiplos andares com vários cômodos internos conectados SÓ por portas (zero sobreposição!)
export function makeMultiStoryHouse({
  x,
  z,
  w = 13.0,
  d = 12.0,
  floors = 2,
  floorHeight = 3.6,
  wallMat = 'brick',
  interiorMat = 'concrete',
  floorMat = 'wood',
  roofMat = 'rust',
}) {
  const obstacles = [];
  const ramps = [];
  const halfW = w / 2;
  const halfD = d / 2;
  const t = 0.46;
  const slabH = 0.36;
  const innerW = w - t * 2;
  const innerD = d - t * 2;
  const divT = 0.36;

  for (let f = 0; f < floors; f++) {
    const yBase = f * floorHeight;
    const isTopFloor = f === floors - 1;
    const wallH = isTopFloor ? floorHeight : floorHeight - slabH;

    // Paredes externas: N/S com largura w; L/O com profundidade innerD (zero sobreposição nos cantos!)
    if (f === 0) {
      obstacles.push(
        ...makeDoorWall({ x, yBase, z: z - halfD + t / 2, length: w, height: wallH, thickness: t, axis: 'x', doorWidth: 2.4, doorOffset: -2.6, mat: wallMat }),
        ...makeDoorWall({ x, yBase, z: z + halfD - t / 2, length: w, height: wallH, thickness: t, axis: 'x', doorWidth: 2.4, doorOffset: 2.6, mat: wallMat }),
        ...makeDoorWall({ x: x - halfW + t / 2, yBase, z, length: innerD, height: wallH, thickness: t, axis: 'z', doorWidth: 2.4, doorOffset: 2.2, mat: wallMat }),
        ...makeDoorWall({ x: x + halfW - t / 2, yBase, z, length: innerD, height: wallH, thickness: t, axis: 'z', doorWidth: 2.4, doorOffset: -2.2, mat: wallMat }),
      );
    } else {
      obstacles.push(
        ...makeDoorWall({ x, yBase, z: z - halfD + t / 2, length: w, height: wallH, thickness: t, axis: 'x', doorWidth: 2.4, doorOffset: 2.8, mat: wallMat }),
        ...makeDoorWall({ x, yBase, z: z + halfD - t / 2, length: w, height: wallH, thickness: t, axis: 'x', doorWidth: 2.4, doorOffset: -2.8, mat: wallMat }),
        { x: x - halfW + t / 2, y: yBase + wallH / 2, z, w: t, h: wallH, d: innerD, mat: wallMat },
        { x: x + halfW - t / 2, y: yBase + wallH / 2, z, w: t, h: wallH, d: innerD, mat: wallMat },
      );
      // Varandas externas coladas por fora (sem invadir a parede)
      obstacles.push(
        { x: x + 2.8, y: yBase - slabH / 2, z: z - halfD - 1.1, w: 4.2, h: slabH, d: 2.2, mat: floorMat },
        { x: x - 2.8, y: yBase - slabH / 2, z: z + halfD + 1.1, w: 4.2, h: slabH, d: 2.2, mat: floorMat },
      );
    }

    // Divisórias internas (4 cômodos separados só com portas, sem cruzar no centro!)
    const segZLen = innerD / 2 - divT / 2;
    obstacles.push(
      ...makeDoorWall({ x: x - innerW / 4, yBase, z, length: innerW / 2, height: wallH, thickness: divT, axis: 'x', doorWidth: 2.1, doorOffset: 0, mat: interiorMat }),
      ...makeDoorWall({ x: x + innerW / 4, yBase, z, length: innerW / 2, height: wallH, thickness: divT, axis: 'x', doorWidth: 2.1, doorOffset: 0, mat: interiorMat }),
      ...makeDoorWall({ x, yBase, z: z - divT / 2 - segZLen / 2, length: segZLen, height: wallH, thickness: divT, axis: 'z', doorWidth: 2.0, doorOffset: 0, mat: interiorMat }),
      ...makeDoorWall({ x, yBase, z: z + divT / 2 + segZLen / 2, length: segZLen, height: wallH, thickness: divT, axis: 'z', doorWidth: 2.0, doorOffset: 0, mat: interiorMat }),
    );

    const nextY = (f + 1) * floorHeight;
    if (!isTopFloor) {
      const openSW = f % 2 === 0;
      if (openSW) {
        // Laje entre andares: 2 blocos justapostos cobrindo Leste e NW (deixando o cômodo SW aberto p/ escada!)
        obstacles.push(
          { x: x + halfW / 2, y: nextY - slabH / 2, z, w: halfW, h: slabH, d, mat: floorMat },
          { x: x - halfW / 2, y: nextY - slabH / 2, z: z - halfD / 2, w: halfW, h: slabH, d: halfD, mat: floorMat },
        );
        // Rampa interna estritamente dentro do cômodo SW (sem encostar nas paredes)
        ramps.push({
          minX: x - innerW / 2 + 0.15,
          maxX: x - divT / 2 - 0.15,
          minZ: z + divT / 2 + 0.15,
          maxZ: z + innerD / 2 - 0.15,
          yLow: yBase,
          yHigh: nextY,
          dir: '-z',
          mat: floorMat,
        });
      } else {
        // Andar ímpar: cobre Leste e SW, deixando o cômodo NW aberto p/ escada até o próximo andar!
        obstacles.push(
          { x: x + halfW / 2, y: nextY - slabH / 2, z, w: halfW, h: slabH, d, mat: floorMat },
          { x: x - halfW / 2, y: nextY - slabH / 2, z: z + halfD / 2, w: halfW, h: slabH, d: halfD, mat: floorMat },
        );
        ramps.push({
          minX: x - innerW / 2 + 0.15,
          maxX: x - divT / 2 - 0.15,
          minZ: z - innerD / 2 + 0.15,
          maxZ: z - divT / 2 - 0.15,
          yLow: yBase,
          yHigh: nextY,
          dir: '+z',
          mat: floorMat,
        });
      }
    } else {
      // Telhado estritamente acima das paredes do último andar + parapeitos separados
      obstacles.push(
        { x, y: nextY + 0.18, z, w: w + 0.5, h: 0.36, d: d + 0.5, mat: roofMat },
        { x, y: nextY + 0.36 + 0.45, z: z - halfD + 0.2, w: w * 0.6, h: 0.9, d: 0.36, mat: wallMat },
        { x, y: nextY + 0.36 + 0.45, z: z + halfD - 0.2, w: w * 0.6, h: 0.9, d: 0.36, mat: wallMat },
      );
    }
  }

  return { obstacles, ramps };
}

// Galpão / Fábrica Industrial com portões largos, mezanino interno, rampa e chaminés no teto (zero sobreposição!)
export function makeIndustrialBuilding({
  x,
  z,
  w = 14.0,
  d = 11.5,
  height = 6.8,
  wallMat = 'concrete',
  trimMat = 'rust',
  floorMat = 'concrete',
  roofMat = 'rust',
}) {
  const obstacles = [];
  const ramps = [];
  const halfW = w / 2;
  const halfD = d / 2;
  const t = 0.5;
  const innerD = d - t * 2;
  const mezY = 3.2;
  const mezH = 0.36;

  // Paredes externas com portões industriais largos nos 4 lados
  obstacles.push(
    ...makeDoorWall({ x, yBase: 0, z: z - halfD + t / 2, length: w, height, thickness: t, axis: 'x', doorWidth: 3.6, doorHeight: 3.2, doorOffset: 0, mat: wallMat }),
    ...makeDoorWall({ x, yBase: 0, z: z + halfD - t / 2, length: w, height, thickness: t, axis: 'x', doorWidth: 3.6, doorHeight: 3.2, doorOffset: 0, mat: wallMat }),
    ...makeDoorWall({ x: x - halfW + t / 2, yBase: 0, z, length: innerD, height, thickness: t, axis: 'z', doorWidth: 3.2, doorHeight: 3.0, doorOffset: 0, mat: wallMat }),
    ...makeDoorWall({ x: x + halfW - t / 2, yBase: 0, z, length: innerD, height, thickness: t, axis: 'z', doorWidth: 3.2, doorHeight: 3.0, doorOffset: 0, mat: wallMat }),
  );

  // Mezanino metálico na metade Leste (sem encostar nas paredes)
  const mezW = w * 0.38;
  const mezX = x + halfW - t - mezW / 2 - 0.1;
  obstacles.push(
    { x: mezX, y: mezY - mezH / 2, z, w: mezW, h: mezH, d: innerD - 0.3, mat: trimMat },
    // Pilares de sustentação do mezanino
    { x: mezX - mezW / 2 + 0.35, y: (mezY - mezH) / 2, z: z - innerD / 2 + 0.8, w: 0.6, h: mezY - mezH, d: 0.6, mat: trimMat },
    { x: mezX - mezW / 2 + 0.35, y: (mezY - mezH) / 2, z: z + innerD / 2 - 0.8, w: 0.6, h: mezY - mezH, d: 0.6, mat: trimMat },
    // Coberturas internas no térreo e mezanino
    { x: x - halfW * 0.35, y: 0.75, z: z - 2.2, w: 1.6, h: 1.5, d: 1.6, mat: 'crate' },
    { x: mezX, y: mezY + 0.6, z: z - 2.2, w: 1.5, h: 1.2, d: 1.5, mat: 'crate' },
  );

  // Rampa de acesso ao mezanino (paralela ao eixo Z, lado Oeste do mezanino)
  ramps.push({
    minX: mezX - mezW / 2 - 2.0,
    maxX: mezX - mezW / 2 - 0.1,
    minZ: z + 0.4,
    maxZ: z + innerD / 2 - 0.5,
    yLow: 0,
    yHigh: mezY,
    dir: '-z',
    mat: floorMat,
  });

  // Telhado industrial + 2 chaminés escalonadas + parapeitos (estritamente acima das paredes)
  const roofH = 0.4;
  obstacles.push(
    { x, y: height + roofH / 2, z, w: w + 0.6, h: roofH, d: d + 0.6, mat: roofMat },
    { x: x - w * 0.25, y: height + roofH + 1.4, z: z - d * 0.2, w: 1.7, h: 2.8, d: 1.7, mat: trimMat },
    { x: x - w * 0.25, y: height + roofH + 3.05, z: z - d * 0.2, w: 2.1, h: 0.5, d: 2.1, mat: wallMat },
    { x: x + w * 0.22, y: height + roofH + 1.1, z: z + d * 0.2, w: 1.5, h: 2.2, d: 1.5, mat: trimMat },
    { x, y: height + roofH + 0.45, z: z - halfD + 0.2, w: w * 0.7, h: 0.9, d: 0.35, mat: trimMat },
    { x, y: height + roofH + 0.45, z: z + halfD - 0.2, w: w * 0.7, h: 0.9, d: 0.35, mat: trimMat },
  );

  return { obstacles, ramps };
}

// Complexo de Silos / Tanques Industriais ligados por passarela aérea (zero sobreposição!)
export function makeIndustrialSilos({
  x,
  z,
  mat = 'rust',
  trimMat = 'concrete',
  padMat = 'crate',
}) {
  const obstacles = [];
  const ramps = [];
  const dx = 4.2;

  // Dois silos escalonados (Oeste: 7.4m, Leste: 8.6m) sobre bases de concreto
  for (const [ox, h] of [[-dx, 7.4], [dx, 8.6]]) {
    obstacles.push(
      { x: x + ox, y: 0.35, z, w: 4.8, h: 0.7, d: 4.8, mat: trimMat },
      { x: x + ox, y: 0.7 + (h - 1.3) / 2, z, w: 4.0, h: h - 1.3, d: 4.0, mat },
      { x: x + ox, y: h - 0.3, z, w: 4.4, h: 0.6, d: 4.4, mat: trimMat },
    );
  }

  // Passarela aérea ligando os dois silos em y = 4.8m (estritamente entre x-dx+2.05 e x+dx-2.05)
  const bridgeW = (dx - 2.05) * 2;
  obstacles.push(
    { x, y: 4.6, z, w: bridgeW, h: 0.4, d: 2.6, mat: trimMat },
    { x, y: 5.3, z: z - 1.1, w: bridgeW - 0.4, h: 1.0, d: 0.3, mat },
    { x, y: 5.3, z: z + 1.1, w: bridgeW - 0.4, h: 1.0, d: 0.3, mat },
    // Tubulação industrial baixa atrás dos silos (longe da rampa sul)
    { x, y: 0.55, z: z - 3.2, w: 6.4, h: 1.1, d: 1.1, mat },
    { x: x - dx, y: 0.65, z: z - 4.8, w: 1.6, h: 1.3, d: 1.6, mat: padMat },
  );

  // Rampa de acesso à passarela pelo Sul
  ramps.push({
    minX: x - 1.25,
    maxX: x + 1.25,
    minZ: z + 1.4,
    maxZ: z + 8.6,
    yLow: 0,
    yHigh: 4.8,
    dir: '-z',
    mat,
  });

  return { obstacles, ramps };
}

// Casa de Gelo escura com pedra e neve (2 andares, cômodos com portas e cobertura de neve!)
export function makeIceHouse({
  x,
  z,
  w = 11.5,
  d = 10.5,
  floors = 2,
}) {
  const house = makeMultiStoryHouse({
    x,
    z,
    w,
    d,
    floors,
    floorHeight: 3.6,
    wallMat: 'darkStone',
    interiorMat: 'brick',
    floorMat: 'ice',
    roofMat: 'snow',
  });
  const topY = floors * 3.6 + 0.36;
  // Camada extra de neve e gelo no topo + blocos de cobertura ao redor
  house.obstacles.push(
    { x, y: topY + 0.25, z, w: w * 0.55, h: 0.5, d: d * 0.55, mat: 'snow' },
    { x: x - w / 2 - 1.2, y: 0.7, z, w: 1.6, h: 1.4, d: 2.2, mat: 'darkStone' },
    { x: x - w / 2 - 1.2, y: 1.55, z, w: 1.7, h: 0.3, d: 2.3, mat: 'snow' },
  );
  return house;
}

// Iglu entrável em cúpula escalonada de neve e gelo (zero sobreposição!)
export function makeIgloo({
  x,
  z,
  radius = 4.8,
  wallMat = 'snow',
  trimMat = 'ice',
  doorDir = '+z',
}) {
  const obstacles = [];
  const s1 = radius * 2;
  const t1 = 0.75;
  const h1 = 2.3;
  const inner1 = s1 - t1 * 2;
  const half1 = s1 / 2;

  // Nível 1 (y = 0 .. 2.3): anel com entrada alta (1.95m) para o jogador entrar andando
  const doorAxis = doorDir === '+z' || doorDir === '-z' ? 'x' : 'z';
  const doorSign = doorDir === '+z' || doorDir === '+x' ? 1 : -1;

  if (doorAxis === 'x') {
    if (doorSign > 0) {
      obstacles.push(
        { x, y: h1 / 2, z: z - half1 + t1 / 2, w: s1, h: h1, d: t1, mat: wallMat },
        ...makeDoorWall({ x, yBase: 0, z: z + half1 - t1 / 2, length: s1, height: h1, thickness: t1, axis: 'x', doorWidth: 2.2, doorHeight: 1.95, doorOffset: 0, mat: wallMat }),
      );
    } else {
      obstacles.push(
        ...makeDoorWall({ x, yBase: 0, z: z - half1 + t1 / 2, length: s1, height: h1, thickness: t1, axis: 'x', doorWidth: 2.2, doorHeight: 1.95, doorOffset: 0, mat: wallMat }),
        { x, y: h1 / 2, z: z + half1 - t1 / 2, w: s1, h: h1, d: t1, mat: wallMat },
      );
    }
    obstacles.push(
      { x: x - half1 + t1 / 2, y: h1 / 2, z, w: t1, h: h1, d: inner1, mat: wallMat },
      { x: x + half1 - t1 / 2, y: h1 / 2, z, w: t1, h: h1, d: inner1, mat: wallMat },
    );
  } else {
    obstacles.push(
      { x, y: h1 / 2, z: z - half1 + t1 / 2, w: s1, h: h1, d: t1, mat: wallMat },
      { x, y: h1 / 2, z: z + half1 - t1 / 2, w: s1, h: h1, d: t1, mat: wallMat },
    );
    if (doorSign > 0) {
      obstacles.push(
        { x: x - half1 + t1 / 2, y: h1 / 2, z, w: t1, h: h1, d: inner1, mat: wallMat },
        ...makeDoorWall({ x: x + half1 - t1 / 2, yBase: 0, z, length: inner1, height: h1, thickness: t1, axis: 'z', doorWidth: 2.2, doorHeight: 1.95, doorOffset: 0, mat: wallMat }),
      );
    } else {
      obstacles.push(
        ...makeDoorWall({ x: x - half1 + t1 / 2, yBase: 0, z, length: inner1, height: h1, thickness: t1, axis: 'z', doorWidth: 2.2, doorHeight: 1.95, doorOffset: 0, mat: wallMat }),
        { x: x + half1 - t1 / 2, y: h1 / 2, z, w: t1, h: h1, d: inner1, mat: wallMat },
      );
    }
  }

  // Túnel de entrada característico do iglu (colado por fora, sem sobreposição)
  const tunLen = 2.1;
  const tunH = 1.95;
  const tunRoofH = 0.35;
  const tunW = 3.0;
  const tunWallT = 0.45;
  if (doorAxis === 'x') {
    const tz = z + doorSign * (half1 + tunLen / 2);
    obstacles.push(
      { x: x - tunW / 2 + tunWallT / 2, y: tunH / 2, z: tz, w: tunWallT, h: tunH, d: tunLen, mat: wallMat },
      { x: x + tunW / 2 - tunWallT / 2, y: tunH / 2, z: tz, w: tunWallT, h: tunH, d: tunLen, mat: wallMat },
      { x, y: tunH + tunRoofH / 2, z: tz, w: tunW, h: tunRoofH, d: tunLen, mat: trimMat },
    );
  } else {
    const tx = x + doorSign * (half1 + tunLen / 2);
    obstacles.push(
      { x: tx, y: tunH / 2, z: z - tunW / 2 + tunWallT / 2, w: tunLen, h: tunH, d: tunWallT, mat: wallMat },
      { x: tx, y: tunH / 2, z: z + tunW / 2 - tunWallT / 2, w: tunLen, h: tunH, d: tunWallT, mat: wallMat },
      { x: tx, y: tunH + tunRoofH / 2, z, w: tunLen, h: tunRoofH, d: tunW, mat: trimMat },
    );
  }

  // Níveis 2 e 3: anéis escalonados formando a cúpula oca por dentro
  const addHollowTier = (yBase, h, s, t, mat) => {
    const half = s / 2;
    const inner = s - t * 2;
    obstacles.push(
      { x, y: yBase + h / 2, z: z - half + t / 2, w: s, h, d: t, mat },
      { x, y: yBase + h / 2, z: z + half - t / 2, w: s, h, d: t, mat },
      { x: x - half + t / 2, y: yBase + h / 2, z, w: t, h, d: inner, mat },
      { x: x + half - t / 2, y: yBase + h / 2, z, w: t, h, d: inner, mat },
    );
  };
  const s2 = Math.max(4.4, s1 - 1.5);
  const s3 = Math.max(3.0, s2 - 1.5);
  const s4 = Math.max(1.8, s3 - 1.2);
  addHollowTier(h1, 1.05, s2, 0.7, trimMat);
  addHollowTier(h1 + 1.05, 0.9, s3, 0.65, wallMat);

  // Topo da cúpula (bloco sólido + coroa de gelo)
  obstacles.push(
    { x, y: h1 + 1.95 + 0.35, z, w: s4, h: 0.7, d: s4, mat: wallMat },
    { x, y: h1 + 2.65 + 0.2, z, w: s4 * 0.55, h: 0.4, d: s4 * 0.55, mat: trimMat },
  );

  return { obstacles, ramps: [] };
}

// Pilha tática de caixas empilhadas (3 níveis, zero sobreposição!)
export function makeStackedCrates({ x, z, mat = 'crate', altMat = 'wood', variant = 0 }) {
  const s = variant % 2 === 0 ? 1 : -1;
  return [
    // Nível 1 (base y = 0..1.5, separados sem interseção)
    { x: x - 1.15 * s, y: 0.75, z: z - 0.6, w: 2.2, h: 1.5, d: 2.0, mat },
    { x: x + 1.15 * s, y: 0.75, z: z - 0.6, w: 2.2, h: 1.5, d: 2.0, mat: altMat },
    { x: x - 0.2 * s, y: 0.75, z: z + 1.5, w: 2.4, h: 1.5, d: 2.0, mat },
    // Nível 2 (estritamente apoiado em y = 1.5..2.8)
    { x: x - 1.0 * s, y: 2.15, z: z - 0.5, w: 1.8, h: 1.3, d: 1.8, mat: altMat },
    { x: x + 1.05 * s, y: 2.1, z: z - 0.5, w: 1.7, h: 1.2, d: 1.7, mat },
    // Nível 3 (topo apoiado em y = 2.8..3.9)
    { x: x - 0.95 * s, y: 3.35, z: z - 0.5, w: 1.4, h: 1.1, d: 1.4, mat },
  ];
}

// Colunata / fileira de pilares (base, fuste, capitel e viga estritamente empilhados, zero sobreposição!)
export function makePillarColonnade({ x, z, count = 5, spacing = 4.6, axis = 'x', height = 6.8, width = 1.15, mat = 'concrete', withBeam = true }) {
  const parts = [];
  const totalSpan = (count - 1) * spacing;
  const start = -totalSpan / 2;
  const baseH = 0.56;
  const capH = 0.5;
  const shaftH = Math.max(0.5, height - baseH - capH);

  for (let i = 0; i < count; i++) {
    const off = start + i * spacing;
    const px = axis === 'x' ? x + off : x;
    const pz = axis === 'z' ? z + off : z;
    parts.push({ x: px, y: baseH / 2, z: pz, w: width + 0.4, h: baseH, d: width + 0.4, mat });
    parts.push({ x: px, y: baseH + shaftH / 2, z: pz, w: width, h: shaftH, d: width, mat });
    parts.push({ x: px, y: baseH + shaftH + capH / 2, z: pz, w: width + 0.45, h: capH, d: width + 0.45, mat });
  }

  if (withBeam && count > 1) {
    if (axis === 'x') {
      parts.push({ x, y: height + 0.38, z, w: totalSpan + width + 0.5, h: 0.76, d: width + 0.3, mat });
    } else {
      parts.push({ x, y: height + 0.38, z, w: width + 0.3, h: 0.76, d: totalSpan + width + 0.5, mat });
    }
  }

  return parts;
}

// Helper interno: pilares segmentados para torres (param exatamente nas lajes, zero Z-fighting!)
function addSegmentedTowerPillars(obstacles, x, z, half, slabTops, slabH, mat) {
  let prevTop = 0;
  for (const top of slabTops) {
    const segH = top - slabH - prevTop;
    if (segH > 0.1) {
      const cy = prevTop + segH / 2;
      obstacles.push(
        { x: x - half + 0.45, y: cy, z: z - half + 0.45, w: 0.9, h: segH, d: 0.9, mat },
        { x: x + half - 0.45, y: cy, z: z - half + 0.45, w: 0.9, h: segH, d: 0.9, mat },
        { x: x - half + 0.45, y: cy, z: z + half - 0.45, w: 0.9, h: segH, d: 0.9, mat },
        { x: x + half - 0.45, y: cy, z: z + half - 0.45, w: 0.9, h: segH, d: 0.9, mat },
      );
    }
    prevTop = top;
  }
}

// Torre MUITO ALTA (18m a 24m) que SÓ se chega por PARKOUR (sem escada nem rampa, zero sobreposição!)
export function makePureParkourTower({
  x,
  z,
  height = 22,
  size = 5.8,
  mat = 'concrete',
  trimMat = 'rust',
  padMat = 'wood',
}) {
  const half = size / 2;
  const slabH = 0.5;
  const restLevels = [];
  for (let restY = 8; restY < height - 3; restY += 8) restLevels.push(restY);
  const allLevels = [...restLevels, height];

  const obstacles = [];
  addSegmentedTowerPillars(obstacles, x, z, half, allLevels, slabH, trimMat);

  // Patamares de descanso + plataforma do topo
  for (const restY of restLevels) {
    obstacles.push({ x, y: restY - slabH / 2, z, w: size, h: slabH, d: size, mat });
  }
  obstacles.push(
    { x, y: height - slabH / 2, z, w: size + 0.6, h: slabH, d: size + 0.6, mat },
    // Parapeitos táticos no topo (separados nos cantos, zero sobreposição)
    { x, y: height + 0.55, z: z - half - 0.1, w: size * 0.62, h: 1.1, d: 0.4, mat: trimMat },
    { x, y: height + 0.55, z: z + half + 0.1, w: size * 0.62, h: 1.1, d: 0.4, mat: trimMat },
    { x: x - half - 0.1, y: height + 0.55, z, w: 0.4, h: 1.1, d: size * 0.62, mat: trimMat },
    { x: x - 0.8, y: height + 0.6, z: z - 0.8, w: 1.4, h: 1.2, d: 1.4, mat: 'crate' },
  );

  // Espiral de plataformas de PARKOUR PURO do chão até o topo (fora da torre, zero sobreposição!)
  const steps = Math.ceil(height / 1.25);
  const dy = height / steps;
  const padDist = half + 1.85;
  const ringOffsets = [
    [padDist, 0],
    [padDist - 0.05, -half - 1.35],
    [0, -padDist],
    [-padDist + 0.05, -half - 1.35],
    [-padDist, 0],
    [-padDist + 0.05, half + 1.35],
    [0, padDist],
    [padDist - 0.05, half + 1.35],
  ];
  const parkourPads = [];
  for (let i = 0; i < steps; i++) {
    const [ox, oz] = ringOffsets[i % ringOffsets.length];
    const top = (i + 1) * dy;
    const padSize = 2.2;
    obstacles.push({
      x: x + ox,
      y: top - 0.2,
      z: z + oz,
      w: padSize,
      h: 0.4,
      d: padSize,
      mat: i % 2 === 0 ? padMat : trimMat,
    });
    parkourPads.push({ x: x + ox, top, z: z + oz, size: padSize });
  }

  return { obstacles, ramps: [], parkourPads };
}

export function makeSteppedPyramid({
  x = 0,
  z = 0,
  baseSize = 26,
  tiers = 7,
  tierHeight = 2.0,
  mat = 'brick',
  stairMat = 'wood',
  hollowCenter = true,
  withStairs = true,
}) {
  const obstacles = [];
  const ramps = [];
  const totalHeight = tiers * tierHeight;
  const topSize = 5.2;
  const shrinkPerTier = (baseSize - topSize) / Math.max(1, tiers - 1);

  for (let i = 0; i < tiers; i++) {
    const s = baseSize - i * shrinkPerTier;
    const yBase = i * tierHeight;
    const cy = yBase + tierHeight / 2;

    if (hollowCenter && i < 2) {
      const corridorW = 4.6;
      const wingD = (s - corridorW) / 2;
      obstacles.push(
        { x, y: cy, z: z - (corridorW / 2 + wingD / 2), w: s, h: tierHeight, d: wingD, mat },
        { x, y: cy, z: z + (corridorW / 2 + wingD / 2), w: s, h: tierHeight, d: wingD, mat },
      );
    } else {
      obstacles.push({ x, y: cy, z, w: s, h: tierHeight, d: s, mat });
    }
  }

  // Rampas alinhadas exatamente pela hipotenusa externa dos degraus (zero Z-fighting com os blocos!)
  if (withStairs) {
    const stepOut = shrinkPerTier / 2;
    const outerZ = baseSize / 2 + stepOut + 0.08;
    const innerZ = topSize / 2 + 0.08;
    ramps.push(
      { minX: x - 2.1, maxX: x + 2.1, minZ: z - outerZ, maxZ: z - innerZ, yLow: 0, yHigh: totalHeight, dir: '+z', mat: stairMat },
      { minX: x - 2.1, maxX: x + 2.1, minZ: z + innerZ, maxZ: z + outerZ, yLow: 0, yHigh: totalHeight, dir: '-z', mat: stairMat },
    );
  }

  obstacles.push(
    { x: x - 2.1, y: totalHeight + 0.65, z: z - 2.1, w: 0.8, h: 1.3, d: 0.8, mat: 'concrete' },
    { x: x + 2.1, y: totalHeight + 0.65, z: z - 2.1, w: 0.8, h: 1.3, d: 0.8, mat: 'concrete' },
    { x: x - 2.1, y: totalHeight + 0.65, z: z + 2.1, w: 0.8, h: 1.3, d: 0.8, mat: 'concrete' },
    { x: x + 2.1, y: totalHeight + 0.65, z: z + 2.1, w: 0.8, h: 1.3, d: 0.8, mat: 'concrete' },
  );

  return { obstacles, ramps, totalHeight };
}

// Aplica melhorias nos mapas clássicos em zonas livres das bordas expandidas (zero sobreposição!)
export function enhanceClassicMaps(maps) {
  const boxesOverlap = (a, b) =>
    Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2) > 0.05 &&
    Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2) > 0.05 &&
    Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2) > 0.05;

  const applyStructure = (map, struct) => {
    if (!map) return;
    const incoming = struct.obstacles || [];
    // Remove caixas genéricas de borda que ficariam sobrepostas à nova estrutura
    const edge = map.size / 2 - 6;
    map.obstacles = map.obstacles.filter((o) => {
      const isEdgeCrate = o.mat === 'crate' && o.h === 2 && (Math.abs(Math.abs(o.x) - edge) < 0.5 || Math.abs(Math.abs(o.z) - edge) < 0.5);
      return !isEdgeCrate || !incoming.some((n) => boxesOverlap(o, n));
    });
    map.obstacles.push(...incoming);
    map.ramps = [...(map.ramps || []), ...(struct.ramps || [])];
    if (struct.groundHoles?.length) {
      map.groundHoles = [...(map.groundHoles || []), ...struct.groundHoles];
    }
  };
  const addTrees = (map, trees) => {
    if (!map) return;
    map.trees = [...(map.trees || []), ...trees];
  };

  // arena_01: size 108 (half = 54), obstáculos originais até ~40 -> faixa 42..51 totalmente livre!
  if (maps.arena_01) {
    applyStructure(maps.arena_01, makeUndergroundTunnel({ x: 0, z: 45, axis: 'x', chamberLen: 18, rampLen: 7.2, width: 4.4, depth: 3.6, mat: 'concrete', floorMat: 'rust' }));
    applyStructure(maps.arena_01, makePureParkourTower({ x: 46, z: -20, height: 22, size: 5.4, mat: 'concrete', trimMat: 'rust', padMat: 'wood' }));
    applyStructure(maps.arena_01, makeMultiStoryHouse({ x: -45, z: 22, w: 11.5, d: 11.0, floors: 2, wallMat: 'brick', interiorMat: 'concrete', floorMat: 'wood', roofMat: 'rust' }));
    applyStructure(maps.arena_01, makeIndustrialBuilding({ x: 28, z: -45, w: 13.0, d: 10.0, height: 6.8, wallMat: 'concrete', trimMat: 'rust', floorMat: 'concrete', roofMat: 'rust' }));
    applyStructure(maps.arena_01, makeIndustrialSilos({ x: -24, z: -45, mat: 'rust', trimMat: 'concrete', padMat: 'crate' }));
    maps.arena_01.obstacles.push(
      ...makePillarColonnade({ x: 46, z: 6, count: 4, spacing: 4.5, axis: 'z', height: 6.5, mat: 'concrete', withBeam: true }),
      ...makeStackedCrates({ x: -13, z: -20, mat: 'crate', altMat: 'wood', variant: 0 }),
      ...makeStackedCrates({ x: 16, z: 16, mat: 'wood', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: -45, z: -10, mat: 'crate', altMat: 'rust', variant: 0 }),
      ...makeStackedCrates({ x: 42, z: 42, mat: 'rust', altMat: 'crate', variant: 1 }),
    );
    addTrees(maps.arena_01, [
      { x: -50, z: -48, scale: 1.15 }, { x: 50, z: -48, scale: 1.1 },
      { x: -50, z: 48, scale: 1.2 }, { x: 50, z: 48, scale: 1.15 },
      { x: 50, z: -36, scale: 1.05 }, { x: -50, z: -6, scale: 1.05 },
      { x: -50, z: 36, scale: 1.1 }, { x: 50, z: 24, scale: 1.1 },
      { x: 14, z: -49, scale: 1.0 }, { x: -14, z: 49, scale: 1.05 },
    ]);
    maps.arena_01.summary = `${maps.arena_01.size}×${maps.arena_01.size} · Fábrica, silos, túnel, casa 2 andares e torre 22m`;
  }

  // forest_camp: size 96 (half = 48), obstáculos originais até ~33 -> faixa 36..46 livre!
  if (maps.forest_camp) {
    applyStructure(maps.forest_camp, makeUndergroundTunnel({ x: 0, z: 39, axis: 'x', chamberLen: 18, rampLen: 7.2, width: 4.4, depth: 3.5, mat: 'wood', floorMat: 'brick' }));
    applyStructure(maps.forest_camp, makePureParkourTower({ x: 39, z: 18, height: 20, size: 5.4, mat: 'wood', trimMat: 'rust', padMat: 'wood' }));
    applyStructure(maps.forest_camp, makeMultiStoryHouse({ x: -39, z: -18, w: 11.5, d: 11.0, floors: 2, wallMat: 'wood', interiorMat: 'wood', floorMat: 'wood', roofMat: 'rust' }));
    applyStructure(maps.forest_camp, makeMultiStoryHouse({ x: 38, z: -36, w: 10.5, d: 10.0, floors: 2, wallMat: 'wood', interiorMat: 'brick', floorMat: 'wood', roofMat: 'rust' }));
    maps.forest_camp.obstacles.push(
      ...makePillarColonnade({ x: 0, z: -39, count: 5, spacing: 4.4, axis: 'x', height: 6.0, mat: 'wood', withBeam: true }),
      ...makeStackedCrates({ x: 13, z: 26, mat: 'crate', altMat: 'wood', variant: 0 }),
      ...makeStackedCrates({ x: -13, z: -31, mat: 'wood', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: -38, z: 36, mat: 'wood', altMat: 'crate', variant: 0 }),
      ...makeStackedCrates({ x: 38, z: 36, mat: 'crate', altMat: 'wood', variant: 1 }),
    );
    addTrees(maps.forest_camp, [
      { x: -44, z: -40, scale: 1.25 }, { x: -44, z: -30, scale: 1.1 },
      { x: -44, z: 14, scale: 1.2 }, { x: -44, z: 38, scale: 1.25 },
      { x: 44, z: -44, scale: 1.2 }, { x: 44, z: -24, scale: 1.15 },
      { x: 44, z: -4, scale: 1.1 }, { x: 44, z: 42, scale: 1.25 },
      { x: -24, z: 42, scale: 1.15 }, { x: 24, z: 42, scale: 1.15 },
      { x: -22, z: -42, scale: 1.1 }, { x: 22, z: -42, scale: 1.1 },
      { x: -44, z: 0, scale: 1.15 }, { x: -34, z: -44, scale: 1.2 },
      { x: -14, z: 44, scale: 1.1 }, { x: 14, z: 44, scale: 1.1 },
      { x: -38, z: 24, scale: 1.05 }, { x: 38, z: -18, scale: 1.1 },
    ]);
    maps.forest_camp.summary = `${maps.forest_camp.size}×${maps.forest_camp.size} · Floresta densa, chalés 2 andares, túnel e torre 20m`;
  }

  // desert_town: size 100 (half = 50), obstáculos originais até ~31 -> faixa 36..47 livre!
  if (maps.desert_town) {
    applyStructure(maps.desert_town, makeMultiStoryHouse({ x: -41, z: 0, w: 11.5, d: 11.0, floors: 2, wallMat: 'brick', interiorMat: 'concrete', floorMat: 'wood', roofMat: 'concrete' }));
    applyStructure(maps.desert_town, makeMultiStoryHouse({ x: 0, z: -41, w: 12.0, d: 10.5, floors: 3, wallMat: 'brick', interiorMat: 'concrete', floorMat: 'wood', roofMat: 'concrete' }));
    applyStructure(maps.desert_town, makeMultiStoryHouse({ x: -38, z: 38, w: 11.0, d: 10.0, floors: 2, wallMat: 'concrete', interiorMat: 'brick', floorMat: 'wood', roofMat: 'wood' }));
    applyStructure(maps.desert_town, makePureParkourTower({ x: 41, z: -18, height: 20, size: 5.4, mat: 'brick', trimMat: 'concrete', padMat: 'wood' }));
    maps.desert_town.obstacles.push(
      ...makePillarColonnade({ x: 0, z: 40, count: 5, spacing: 4.6, axis: 'x', height: 6.5, mat: 'brick', withBeam: true }),
      ...makeStackedCrates({ x: 38, z: 14, mat: 'crate', altMat: 'wood', variant: 0 }),
      ...makeStackedCrates({ x: 38, z: -38, mat: 'wood', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: -38, z: -38, mat: 'crate', altMat: 'wood', variant: 0 }),
    );
    addTrees(maps.desert_town, [
      { x: -46, z: -44, scale: 1.05 }, { x: 46, z: 42, scale: 1.1 },
      { x: -46, z: 44, scale: 1.0 }, { x: 46, z: -44, scale: 1.05 },
      { x: -46, z: -20, scale: 1.05 }, { x: 46, z: 24, scale: 1.0 },
      { x: -22, z: -45, scale: 1.05 }, { x: 22, z: 45, scale: 1.05 },
    ]);
    maps.desert_town.summary = `${maps.desert_town.size}×${maps.desert_town.size} · Prédio 3 andares, casas, pilares e torre 20m`;
  }

  // cargo_dock: size 102 (half = 51), obstáculos originais até ~36 -> faixa 40..48 livre! (sem árvores, muitas caixas e estruturas industriais)
  if (maps.cargo_dock) {
    applyStructure(maps.cargo_dock, makeUndergroundTunnel({ x: 0, z: -41, axis: 'x', chamberLen: 18, rampLen: 7.2, width: 4.6, depth: 3.6, mat: 'concrete', floorMat: 'rust' }));
    applyStructure(maps.cargo_dock, makePureParkourTower({ x: -43, z: 14, height: 22, size: 5.4, mat: 'rust', trimMat: 'concrete', padMat: 'crate' }));
    applyStructure(maps.cargo_dock, makeIndustrialBuilding({ x: 0, z: 42, w: 13.5, d: 10.5, height: 6.8, wallMat: 'concrete', trimMat: 'rust', floorMat: 'concrete', roofMat: 'rust' }));
    applyStructure(maps.cargo_dock, makeIndustrialSilos({ x: 41, z: -38, mat: 'rust', trimMat: 'concrete', padMat: 'crate' }));
    maps.cargo_dock.obstacles.push(
      ...makePillarColonnade({ x: 42, z: -6, count: 5, spacing: 4.6, axis: 'z', height: 7.0, mat: 'rust', withBeam: true }),
      ...makeStackedCrates({ x: 16, z: 38, mat: 'crate', altMat: 'rust', variant: 0 }),
      ...makeStackedCrates({ x: -16, z: 38, mat: 'wood', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: -42, z: 40, mat: 'crate', altMat: 'wood', variant: 0 }),
      ...makeStackedCrates({ x: 42, z: 16, mat: 'rust', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: -22, z: -41, mat: 'crate', altMat: 'wood', variant: 0 }),
      ...makeStackedCrates({ x: 22, z: -41, mat: 'wood', altMat: 'crate', variant: 1 }),
    );
    maps.cargo_dock.summary = `${maps.cargo_dock.size}×${maps.cargo_dock.size} · Galpão industrial, silos, contêineres, caixas e torre 22m`;
  }

  // snow_fort: size 98 (half = 49), obstáculos originais até ~34 -> faixa 38..46 livre! Com iglus!
  if (maps.snow_fort) {
    applyStructure(maps.snow_fort, makeUndergroundTunnel({ x: 0, z: 40, axis: 'x', chamberLen: 18, rampLen: 7.2, width: 4.4, depth: 3.5, mat: 'concrete', floorMat: 'brick' }));
    applyStructure(maps.snow_fort, makeMultiStoryHouse({ x: 41, z: 0, w: 11.5, d: 11.0, floors: 2, wallMat: 'concrete', interiorMat: 'wood', floorMat: 'wood', roofMat: 'rust' }));
    applyStructure(maps.snow_fort, makePureParkourTower({ x: -41, z: 0, height: 20, size: 5.4, mat: 'concrete', trimMat: 'rust', padMat: 'wood' }));
    applyStructure(maps.snow_fort, makeIgloo({ x: 36, z: 36, radius: 5.0, wallMat: 'snow', trimMat: 'ice', doorDir: '-x' }));
    applyStructure(maps.snow_fort, makeIgloo({ x: -39, z: -39, radius: 4.5, wallMat: 'snow', trimMat: 'ice', doorDir: '+x' }));
    applyStructure(maps.snow_fort, makeIgloo({ x: 39, z: -39, radius: 4.5, wallMat: 'snow', trimMat: 'ice', doorDir: '-x' }));
    maps.snow_fort.obstacles.push(
      ...makeStackedCrates({ x: 0, z: -38, mat: 'crate', altMat: 'wood', variant: 0 }),
      ...makeStackedCrates({ x: -20, z: -40, mat: 'wood', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: 20, z: -40, mat: 'crate', altMat: 'snow', variant: 0 }),
    );
    addTrees(maps.snow_fort, [
      { x: -44, z: -26, scale: 1.2 }, { x: 44, z: -26, scale: 1.2 },
      { x: -44, z: 26, scale: 1.15 }, { x: 44, z: 26, scale: 1.15 },
      { x: -24, z: -44, scale: 1.1 }, { x: 24, z: -44, scale: 1.1 },
      { x: -44, z: 14, scale: 1.15 }, { x: 44, z: -14, scale: 1.15 },
      { x: -24, z: 44, scale: 1.1 }, { x: 24, z: 44, scale: 1.1 },
    ]);
    maps.snow_fort.summary = `${maps.snow_fort.size}×${maps.snow_fort.size} · Iglus, forte, casa 2 andares, túnel ártico e torre 20m`;
  }

  // ice_rink: size 100 (half = 50), casa de gelo escura com pedra e neve + torre de vigia + túnel sob o lago + colunatas!
  if (maps.ice_rink) {
    applyStructure(maps.ice_rink, makeIceHouse({ x: -38, z: 38, w: 11.5, d: 10.5, floors: 2 }));
    applyStructure(maps.ice_rink, makeIceHouse({ x: 38, z: -38, w: 11.0, d: 10.0, floors: 2 }));
    applyStructure(maps.ice_rink, makePureParkourTower({ x: -39, z: -18, height: 18, size: 5.4, mat: 'darkStone', trimMat: 'snow', padMat: 'wood' }));
    applyStructure(maps.ice_rink, makeUndergroundTunnel({ x: 0, z: 39, axis: 'x', chamberLen: 18, rampLen: 7.2, width: 4.4, depth: 3.5, mat: 'darkStone', floorMat: 'concrete' }));
    maps.ice_rink.obstacles.push(
      ...makePillarColonnade({ x: 39, z: 0, count: 4, spacing: 4.6, axis: 'z', height: 6.2, mat: 'darkStone', withBeam: true }),
      ...makeStackedCrates({ x: 38, z: 38, mat: 'darkStone', altMat: 'snow', variant: 0 }),
      ...makeStackedCrates({ x: -38, z: -38, mat: 'crate', altMat: 'ice', variant: 1 }),
    );
    addTrees(maps.ice_rink, [
      { x: -45, z: -30, scale: 1.15 }, { x: 45, z: 20, scale: 1.15 },
      { x: -45, z: 16, scale: 1.1 }, { x: 45, z: -16, scale: 1.1 },
      { x: -22, z: -44, scale: 1.1 }, { x: 22, z: 44, scale: 1.1 },
    ]);
    maps.ice_rink.summary = `${maps.ice_rink.size}×${maps.ice_rink.size} · Lago congelado, casas de pedra, túnel e torre 18m`;
  }
}

// Popula os mapas celestes (sem árvores) com prédios, estruturas industriais e pilhas de caixas
export function enhanceSkyMaps(maps) {
  if (maps.sky_foundry) {
    const m = maps.sky_foundry;
    const structs = [
      makeIndustrialBuilding({ x: -52, z: -50, w: 14.5, d: 12.0, height: 7.2, wallMat: 'concrete', trimMat: 'rust', floorMat: 'concrete', roofMat: 'rust' }),
      makeIndustrialBuilding({ x: 52, z: 50, w: 14.5, d: 12.0, height: 7.2, wallMat: 'concrete', trimMat: 'rust', floorMat: 'concrete', roofMat: 'rust' }),
      makeIndustrialSilos({ x: 52, z: -50, mat: 'rust', trimMat: 'concrete', padMat: 'crate' }),
      makeIndustrialSilos({ x: -50, z: 50, mat: 'rust', trimMat: 'concrete', padMat: 'crate' }),
      makeMultiStoryHouse({ x: -56, z: -18, w: 12.0, d: 11.0, floors: 3, wallMat: 'concrete', interiorMat: 'rust', floorMat: 'rust', roofMat: 'rust' }),
      makeMultiStoryHouse({ x: 56, z: -18, w: 11.5, d: 10.5, floors: 2, wallMat: 'rust', interiorMat: 'concrete', floorMat: 'concrete', roofMat: 'rust' }),
    ];
    for (const s of structs) {
      m.obstacles.push(...s.obstacles);
      m.ramps.push(...s.ramps);
    }
    m.obstacles.push(
      ...makeStackedCrates({ x: -24, z: -56, mat: 'crate', altMat: 'rust', variant: 0 }),
      ...makeStackedCrates({ x: 24, z: -56, mat: 'rust', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: -24, z: 56, mat: 'crate', altMat: 'wood', variant: 0 }),
      ...makeStackedCrates({ x: 24, z: 56, mat: 'wood', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: -34, z: -56, mat: 'crate', altMat: 'rust', variant: 1 }),
    );
    m.summary = '144×144 · Complexo de fundição, silos, muralha sul, túnel e torres 24m';
  }

  if (maps.sky_citadel) {
    const m = maps.sky_citadel;
    const structs = [
      makeMultiStoryHouse({ x: -52, z: -50, w: 13.0, d: 12.0, floors: 3, wallMat: 'brick', interiorMat: 'concrete', floorMat: 'wood', roofMat: 'concrete' }),
      makeMultiStoryHouse({ x: 52, z: -50, w: 12.0, d: 11.0, floors: 2, wallMat: 'brick', interiorMat: 'concrete', floorMat: 'wood', roofMat: 'concrete' }),
      makeMultiStoryHouse({ x: -50, z: 50, w: 12.0, d: 11.0, floors: 2, wallMat: 'concrete', interiorMat: 'brick', floorMat: 'wood', roofMat: 'brick' }),
      makeMultiStoryHouse({ x: 50, z: 50, w: 13.0, d: 12.0, floors: 3, wallMat: 'brick', interiorMat: 'concrete', floorMat: 'wood', roofMat: 'concrete' }),
    ];
    for (const s of structs) {
      m.obstacles.push(...s.obstacles);
      m.ramps.push(...s.ramps);
    }
    m.obstacles.push(
      ...makePillarColonnade({ x: -56, z: -18, count: 4, spacing: 4.8, axis: 'z', height: 7.5, width: 1.2, mat: 'brick', withBeam: true }),
      ...makePillarColonnade({ x: 56, z: -18, count: 4, spacing: 4.8, axis: 'z', height: 7.5, width: 1.2, mat: 'brick', withBeam: true }),
      ...makeStackedCrates({ x: -24, z: -56, mat: 'crate', altMat: 'wood', variant: 0 }),
      ...makeStackedCrates({ x: 24, z: -56, mat: 'wood', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: -24, z: 56, mat: 'crate', altMat: 'wood', variant: 0 }),
      ...makeStackedCrates({ x: 24, z: 56, mat: 'wood', altMat: 'crate', variant: 1 }),
      ...makeStackedCrates({ x: 34, z: -56, mat: 'wood', altMat: 'crate', variant: 1 }),
    );
    m.summary = '144×144 · Fortaleza, muralha sul, colunatas, catacumbas e torres 24m';
  }
}

// Verifica se há obstáculos a até `margin` (~5px = 0.08m) da superfície transitável de uma rampa, exceto na traseira (conexão superior)
export function findRampProximityOverlaps(map, margin = 0.08) {
  const hits = [];
  const rearInset = 0.18;
  const slopeAt = (r, px, pz) => {
    let t = 0;
    if (r.dir === '+z') t = (pz - r.minZ) / Math.max(0.001, r.maxZ - r.minZ);
    else if (r.dir === '-z') t = (r.maxZ - pz) / Math.max(0.001, r.maxZ - r.minZ);
    else if (r.dir === '+x') t = (px - r.minX) / Math.max(0.001, r.maxX - r.minX);
    else t = (r.maxX - px) / Math.max(0.001, r.maxX - r.minX);
    t = Math.max(0, Math.min(1, t));
    return r.yLow + (r.yHigh - r.yLow) * t;
  };
  for (const r of map?.ramps || []) {
    const minX = r.dir === '-x' ? r.minX + rearInset : r.minX - margin;
    const maxX = r.dir === '+x' ? r.maxX - rearInset : r.maxX + margin;
    const minZ = r.dir === '-z' ? r.minZ + rearInset : r.minZ - margin;
    const maxZ = r.dir === '+z' ? r.maxZ - rearInset : r.maxZ + margin;
    for (const o of map?.obstacles || []) {
      if (o.noCollision) continue;
      const ox = Math.min(maxX, o.x + o.w / 2) - Math.max(minX, o.x - o.w / 2);
      const oz = Math.min(maxZ, o.z + o.d / 2) - Math.max(minZ, o.z - o.d / 2);
      if (ox <= 0 || oz <= 0) continue;
      const cx = Math.max(r.minX, Math.min(r.maxX, o.x));
      const cz = Math.max(r.minZ, Math.min(r.maxZ, o.z));
      const sy = slopeAt(r, cx, cz);
      const oy = Math.min(sy + 1.8, o.y + o.h / 2) - Math.max(sy + 0.05, o.y - o.h / 2);
      if (oy > 0) {
        hits.push({ ramp: r, obstacle: o });
      }
    }
  }
  return hits;
}

function getRampFrontZone(r, clearance = 2.0) {
  const minY = r.yLow + 0.05;
  const maxY = r.yLow + 2.2;
  if (r.dir === '+z') return { minX: r.minX, maxX: r.maxX, minZ: r.minZ - clearance, maxZ: r.minZ, minY, maxY };
  if (r.dir === '-z') return { minX: r.minX, maxX: r.maxX, minZ: r.maxZ, maxZ: r.maxZ + clearance, minY, maxY };
  if (r.dir === '+x') return { minX: r.minX - clearance, maxX: r.minX, minZ: r.minZ, maxZ: r.maxZ, minY, maxY };
  return { minX: r.maxX, maxX: r.maxX + clearance, minZ: r.minZ, maxZ: r.maxZ, minY, maxY };
}

// Verifica se há obstáculos bloqueando a frente (entrada) de alguma rampa
export function findBlockedRampFronts(map, clearance = 2.0) {
  const blocked = [];
  for (const r of map?.ramps || []) {
    const z = getRampFrontZone(r, clearance);
    for (const o of map?.obstacles || []) {
      if (o.noCollision) continue;
      const ox = Math.min(z.maxX, o.x + o.w / 2) - Math.max(z.minX, o.x - o.w / 2);
      const oy = Math.min(z.maxY, o.y + o.h / 2) - Math.max(z.minY, o.y - o.h / 2);
      const oz = Math.min(z.maxZ, o.z + o.d / 2) - Math.max(z.minZ, o.z - o.d / 2);
      if (ox > 0.02 && oy > 0.02 && oz > 0.02) {
        blocked.push({ ramp: r, obstacle: o });
      }
    }
  }
  return blocked;
}

// Garante que na frente de toda rampa sempre exista um espaço vazio livre de obstáculos
export function ensureRampFrontClearance(map, clearance = 2.0) {
  if (!map?.ramps?.length || !map?.obstacles?.length) return 0;
  const blocked = new Set(findBlockedRampFronts(map, clearance).map((b) => b.obstacle));
  if (blocked.size === 0) return 0;
  const before = map.obstacles.length;
  map.obstacles = map.obstacles.filter((o) => !blocked.has(o));
  return before - map.obstacles.length;
}
