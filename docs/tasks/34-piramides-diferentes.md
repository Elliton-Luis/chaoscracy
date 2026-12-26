# Task 34: duas pirâmides com cobertura e com cara própria

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "o das piramides de gize é mt bom, mas para o modo golpe de estado ele é muito aberto"; "templo das piramides tem o mesmo problema, fora que os dois dão quase iguais, coloque mais obstaculos, muros cactos".

## Decisões
- **Pirâmides de Gizé (`pyramid_ruins`):** o usuário gosta. As 3 pirâmides, os túneis, as torres e as casas ficam onde estão. Só entram coisas novas.
- **Templo das Pirâmides (`pyramid_oasis`):** refeito para não parecer com Gizé. Vira um templo murado à beira de um oásis. `id`, nome e tamanho ficam. O `summary` dos dois muda.

## Pirâmides de Gizé
1. Entram muros de ruína de alturas diferentes (de 1,2 a 5 m), quebrados e com passagens, 12 cactos ou mais, colunas caídas, uma esfinge e um acampamento de escavação com tendas, caixas e andaime.
2. Todos os obstáculos antigos continuam, com exceção dos que atrapalham uma peça nova: no máximo 5% deles, listados na entrega.

## Templo das Pirâmides
3. Uma pirâmide só, ao norte. As gêmeas do sul saem.
4. No centro, um lago com água (task 32) de 14×10 m ou mais, fundo a -1,8 m ou menos, 2 rampas ou mais de saída, uma ponte de chão firme no meio e 8 palmeiras ou mais em volta.
5. Ao sul, um templo com muro de 6 m ou mais, portal monumental com 2 torres, pátio, salão de colunas altas com teto e uma sala no fundo. O teto do salão tem acesso por rampa.
6. A leste e a oeste, uma vila de barro com 2 casas em que se entra e um mercado com muros e toldos. Uma avenida com estátuas liga o portal ao lago.
7. O piso ou os muros usam materiais em proporção diferente da de Gizé, e o perfil de `src/map_visuals.js` destaca o verde e a água.

## Nos dois
8. No máximo 18% das linhas de visão passam de 30 m, e a mediana é de 14 m ou menos, pela medida da task 33.
9. Os 4 nascimentos se ligam a pé, e cada um tem cobertura a até 8 m.
10. `coupSites` definido: 30 m ou mais entre si, com diferença de até 6 m entre as distâncias aos dois times, sem linha de visão direta de um nascimento de time (a 1,6 m) até o ponto.

## Nunca
As quatro regras de "Nunca" da task 33 valem para os dois mapas. Nunca muda o túnel sul de Gizé, que um teste antigo percorre.

## Onde
`src/pyramid_maps.js` (novo) recebe os dois mapas, que saem de `src/map_structures.js`. Acima de 200 linhas, divida: `src/oasis_map.js`. A lista fica em `src/extra_maps.js` (task 33).

## Testes
`tests/pyramid_maps.test.js`, com a medida de `tests/map_sightlines.js`.

## Miniatura (acrescentada na conferência)
A miniatura de `pyramid_oasis`, em `src/textures.js`, mostra uma pirâmide só, o lago, palmeiras e o portal do templo. A de Gizé fica como está.
