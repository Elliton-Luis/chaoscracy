# Task 37: floresta, vila, porto, neve e gelo

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "acampamento floresta é incrivel mais poderia ter uma torre no meio e as paredes serem mais altas; vila do deserto muito boa, mas poderia ter mais estruturas mais altas e muros mais altos para cover, areas de tiro; porto de containers a mesma coisa, masi paredes e mais contruções muito altas; base de neve a mesma coisa, muito aberto e falta construções altas; lago congelado a mesma coisa e falta mais personalidade, é igual os outros só que com gelo".

## Decisões
- **Floresta, vila, porto e neve:** o usuário gosta deles. O desenho atual fica, e entram peças novas. Sai no máximo 10% dos obstáculos de hoje, listados na entrega.
- **Lago Congelado:** refeito, com identidade própria. `id`, nome, tamanho, `icePhysics` e `groundFriction` ficam.
- `id`, nome e tamanho dos cinco mapas não mudam. O `summary` muda.
- Cada mapa define os seus `coupSites` e sai de `src/coup_site_table.js`.

## Floresta (`forest_camp`)
1. Uma torre de vigia de madeira no centro, com 14 m ou mais, 3 plataformas ou mais, subida por rampa até o topo e janelas de tiro nos quatro lados.
2. As paredes de madeira do acampamento passam a ter 3,5 m ou mais, com janelas de tiro em metade delas ou mais. O muro do mapa passa a ter 9 m ou mais.
3. 2 pontes de madeira ou mais, a 4 m ou mais de altura, ligam a torre às guaritas ou ao caminho elevado.

## Vila (`desert_town`)
4. 4 construções novas ou elevadas com 9 m ou mais, entre elas uma torre de sino ou minarete com 16 m ou mais e subida por rampa.
5. Muros de 3 m ou mais formam vielas, com 6 janelas de tiro ou mais.
6. 3 terraços ou mais, ligados por passarelas, com parapeito para atirar agachado.

## Porto (`cargo_dock`)
7. 2 guindastes de pórtico com 18 m ou mais e pilhas de contêineres de 3 e 4 andares, com 10 m ou mais. Uma cabine de guindaste ou mais tem subida por rampa.
8. Paredes de contêiner formam corredores. Entre 3 e 5 contêineres são abertos nas duas pontas, e a pessoa passa por dentro.

## Neve (`snow_fort`)
9. O forte central cresce: muralha de pedra e gelo com 6 m ou mais, 4 portões e uma torre de radar com 16 m ou mais e subida por rampa.
10. Um hangar com 9 m ou mais em que se entra, e trincheiras de muros de neve com 1,2 a 2,5 m ligando o forte aos cantos.

## Lago (`ice_rink`)
11. No centro, um navio quebra-gelo preso no gelo, com 28 m ou mais de comprimento, porão em que se entra, convés, ponte de comando com 11 m ou mais e mastro. Rampas levam ao convés e à ponte de comando.
12. Icebergs de degraus com 6 a 14 m, uma vila de pesca com cabanas e um arco de gelo.
13. 3 buracos ou mais no gelo com água (task 32), cada um com rampa de saída. Eles ficam longe dos nascimentos e das Seções.
14. 25% ou mais da área livre tem chão que não escorrega (tábuas, convés, pedra), em faixas que ligam os lados do mapa. Se a física não aceita atrito por zona, a faixa vem de `gripZones: [{ minX, maxX, minZ, maxZ }]`, lida onde `friction` entra em `surfaceOpts`. A altura também conta: em cima de um obstáculo que não é `ice` nem `snow`, a pessoa não escorrega.

## Nos cinco
15. No máximo 15% das linhas de visão passam de 30 m, e a mediana é de 13 m ou menos, pela medida da task 33.
16. Os 4 nascimentos se ligam a pé, e cada um tem cobertura a até 8 m.
17. `coupSites`: 30 m ou mais entre si, com diferença de até 6 m entre as distâncias aos dois times, disco de 3,5 m livre e sem linha de visão direta (a 1,6 m) de um nascimento de time.
18. A miniatura em `src/textures.js` mostra a peça principal nova de cada mapa.
19. Toda rampa nova sobe de verdade com `stepPlayerPhysics`, sem pulo.

## Nunca
- Nunca obstáculos novos sobrepostos entre si ou com os antigos acima de 0,05 m nos três eixos, rampa com obstáculo encostado ou frente bloqueada.
- Nunca mais de 200 draw calls ou 20.000 triângulos.
- Nunca `ensureRampFrontClearance` apaga uma peça nova.
- Nunca menos de 20 pontos em `findZoneSpots`, nem a bandeira do CTF sem lugar livre.
- Nunca uma área alcançável sem saída a pé.
- Nunca árvore no porto. O gelo continua com `darkStone` e `snow`, e a neve com `snow` e `ice`.

## Onde
- `src/forest_map.js`, `src/town_map.js`, `src/dock_map.js`, `src/snow_map.js`, `src/ice_map.js` (novos). Cada um recebe as peças novas do seu mapa; o do gelo recebe o mapa inteiro. Acima de 200 linhas, divida.
- `src/map_blocks.js` (novo): as peças comuns. Junta `makeBlock` (`pyramid_parts.js`), `makeBox` (`castle_geometry.js`) e os dois `makeTent`, que a revisão achou repetidos.
- `src/config.js` e `enhanceClassicMaps`: só as ligações, e sai o que o gelo não usa mais.

## Testes
`tests/classic_maps.test.js`, com `tests/map_sightlines.js`.
