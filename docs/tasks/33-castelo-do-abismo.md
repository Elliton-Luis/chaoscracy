# Task 33: a Fortaleza do Abismo vira um castelo

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "fortaleza do absimo tem o mesmo problema, muito aberto, faça uma fortaleza mesmo, como um castelo, varios muros, um foço com agua que se a pessoa cair ela tem que subir por uma rampa". Hoje, 49% das linhas de visão passam de 30 m.

## Decisões
- O mapa é refeito inteiro. O `id` `canyon_fortress`, o nome e o tamanho de 104 m ficam. O `summary` muda.
- O fosso usa a água da task 32. As pontes são chão firme entre os trechos do fosso, porque `findZoneSpots` trata buraco como parede.

## O castelo
- **Fosso:** anel de cerca de 5 m de largura, com o centro a uns 31 m do meio do mapa, em 4 trechos separados por 4 pontes de 5 m (norte, sul, leste e oeste). Superfície a -0,7 m, fundo a -2,8 m, paredes e fundo de pedra.
- **Saídas do fosso:** cada trecho tem 2 rampas ou mais, com 2,2 m ou mais de largura. Sem rampa, não dá para sair.
- **Muralha:** por dentro do fosso, com 7 m ou mais de altura, caminho de ronda com ameias e acesso por rampa por dentro. Portões de 4,5 m ou mais nas 4 pontes.
- **Torres:** uma em cada canto da muralha, com 13 m ou mais, subida por rampa até o topo e janelas de tiro.
- **Torre principal:** no centro, com 3 andares ou mais e 18 m ou mais, entrada em 2 lados e terraço com ameias.
- **Pátio:** muros internos de 3 m ou mais, que dividem o pátio em 4 partes ligadas por portas, mais poço, estábulo, forja, barracas e caixas.
- **Fora do fosso:** muros quebrados, uma vila pequena com 2 casas em que se entra, um acampamento de cerco e pedras. Quem chega à ponte tem cobertura.

## Comportamentos
1. As partes acima existem com as medidas dadas.
2. No máximo 18% das linhas de visão passam de 30 m, e a mediana é de 14 m ou menos, pela medida da seção "Medida".
3. Os 4 nascimentos ficam fora do fosso, ligados a pé entre si e ao pátio.
4. `coupSites` fica no pátio, com um ponto ao norte e outro ao sul da torre principal, a 30 m ou mais entre si, com diferença de até 6 m entre as distâncias aos dois times.
5. De qualquer ponto do fundo do fosso, uma pessoa chega a pé a uma rampa e sai. Só andando contra a parede, ela não sai.
6. A pessoa sobe a pé, do pátio, à muralha, às 4 torres e ao terraço da torre principal.
7. O mapa tem 10 passagens ou mais entre partes diferentes do pátio, da muralha e do exterior: ninguém fica preso num corredor com uma saída só.

## Medida
Ponto a cada 4 m do chão livre, a partir de `-lado/2 + 3`. De cada ponto saem 16 raios a 1,6 m de altura, nos ângulos `(k + 0,5) × 22,5°`. A linha para no primeiro bloco ou no fim do mapa.

## Nunca
- Nunca obstáculos sobrepostos, rampa com obstáculo encostado ou frente bloqueada (`findRampProximityOverlaps`, `findBlockedRampFronts`).
- Nunca mais de 200 draw calls ou 20.000 triângulos.
- Nunca a bandeira do CTF fica sem lugar: `addFlagTower` acha um lugar livre de verdade.
- Nunca menos de 20 pontos em `findZoneSpots`.

## Onde
- `src/castle_map.js` (novo): o mapa. Acima de 200 linhas, divida: `src/castle_parts.js` para muralha, torre e fosso.
- `src/extra_maps.js` (novo): a lista `EXTRA_MAPS`, que sai de `src/map_structures.js`.
- `src/map_structures.js`: sai a função antiga. As peças prontas (`makeMultiStoryHouse`, `makePillarColonnade` e outras) são para reaproveitar.

## Testes
`tests/castle_map.test.js`. A medida fica em `tests/map_sightlines.js`, para as próximas partes.

## Miniatura (acrescentada na conferência)
A miniatura de `canyon_fortress`, em `src/textures.js`, mostra o castelo: muralha com ameias, torres, torre principal e fosso com água. Ela não mostra mais as torres gêmeas.
