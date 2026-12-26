# Task 31: murinho para instalar o Interferidor

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "em todos os mapas coloque um lugar protegido levemente para plantar a bomba, não uma fortaleza, um murinho, algo assim". A "bomba" é o Interferidor do modo Golpe de Estado, e o lugar é a Seção A ou B.

## Plano dos mapas (decisões do usuário em 2026-12-25)
Quatro partes, com um push em cada: (1) murinhos, água, castelo e pirâmides; (2) floresta, vila, porto, neve e gelo; (3) Fundição e Cidadela; (4) um labirinto com uma cidade em cima dos muros. O usuário disse que o Complexo Industrial é o melhor mapa. Por isso ele é a régua: só 18% das linhas de visão dele passam de 30 m.

## Decisões
- Cada mapa ganha `coupSites: [A, B]`, com `{ x, y: 0, z }`. Um mapa pode definir os seus. Se não define, vale `pickCoupPlaces(spawns, findZoneSpots(mapa))`, calculado uma vez, antes dos murinhos.
- Os murinhos existem em todos os modos, para o mapa ser um só.

## Onde
- `src/coup_cover.js` (novo): `addCoupCover(map)`, que grava `coupSites` e acrescenta os murinhos.
- `src/config.js`: chama `addCoupCover` em cada mapa de `PLAYABLE_MAP_IDS`, no fim, depois de todas as outras mudanças.
- `src/coup_controller.js`: usa `mapData.coupSites` como Seções. `attack` e `defense` continuam vindo de `pickCoupPlaces`.

## Comportamentos
1. Todos os mapas de `PLAYABLE_MAP_IDS` têm `coupSites` com 2 pontos a 30 m ou mais entre si, no chão.
2. Cada Seção tem de 3 a 5 blocos de murinho, todos com o centro a até 3,3 m do ponto e inteiros dentro do raio de 3,5 m.
3. O murinho tem de 1,0 a 1,2 m de altura: protege quem agacha e deixa em pé ver e atirar por cima. No máximo 1 bloco por Seção chega a 1,9 m.
4. Os murinhos ficam entre o ponto e os dois lados de onde os times vêm. Eles cobrem de 40% a 65% da volta, vista do ponto a 0,8 m de altura.
5. Sobram no mínimo 2 passagens de 1,2 m ou mais, em lados diferentes, e o ponto fica livre num raio de 1,2 m.
6. O material combina com o mapa: um material que o mapa já usa.
7. Na CTF e no host e no convidado, os pontos são os mesmos.

## Nunca
- Nunca um murinho encosta em obstáculo, rampa, buraco, árvore ou nascimento que já existe.
- Nunca as Seções mudam por causa dos murinhos.
- Nunca a Zona Móvel fica sem lugar: `findZoneSpots` continua com 20 pontos ou mais por mapa.

## Testes
`tests/coup_cover.test.js`.
