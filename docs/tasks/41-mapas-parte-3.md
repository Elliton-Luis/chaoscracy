# Task 41: Fundição Celeste e Cidadela Suspensa

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "fundação celetes é bonito, tem potencial, mas o chão é quase limpo, ponha muros altos, maquinas, torres, encha ele, a ideia dele pe o tiroteio no alto, facilite os players subirem; cidade la suspensa tem o mesmo problema".

Hoje 50% das linhas de visão da Fundição e 51% das da Cidadela passam de 30 m, com mediana de 30 m. As torres de 24 m só têm três rampas compridas, e o platô central (12,4 m) só se alcança por 16 saltos.

## Decisões
- `id`, nome e tamanho (144 m) dos dois mapas não mudam. O `summary` muda.
- A rota de saltos (`skyRoute`), o platô, as duas torres de 24 m e a torre de parkour ficam no lugar. Sai no máximo 10% dos obstáculos de hoje, listados na entrega.
- Os dois mapas deixam de ser parecidos: cada um tem peças, silhueta e andar alto próprios. Nada novo se repete por espelho entre os dois.
- O tiroteio acontece no alto: um **andar alto** contínuo, entre 8 e 13 m, liga as peças principais de cada mapa.
- Cada mapa define os seus `coupSites` e sai de `src/coup_site_table.js`.

## Fundição Celeste (`sky_foundry`)
1. O chão vira um pátio industrial cheio: 2 altos-fornos com 16 m ou mais, 4 máquinas grandes com 5 m ou mais (prensas, caldeiras, turbinas), 2 chaminés com 24 m ou mais e uma esteira transportadora elevada.
2. Muros altos (4 m ou mais) e tubulações formam corredores entre as máquinas.
3. O andar alto é uma rede de passarelas de metal: liga os altos-fornos, o platô central e as duas torres de 24 m, com guarda-corpo de 0,9 a 1,1 m e cobertura a cada 12 m ou menos.
4. Um galpão com ponte rolante, em que se entra pelo chão e pelo andar alto.

## Cidadela Suspensa (`sky_citadel`)
5. O chão vira uma cidade de pedra: um bairro de casas com ruas estreitas, uma praça com monumento, arcos e muros de 4 m ou mais.
6. Uma catedral ou palácio no centro ou ao lado do platô, com nave em que se entra, 18 m ou mais, e galeria alta por dentro.
7. O andar alto é de pedra: adarves, arcobotantes, terraços e pontes em arco ligam a catedral, o platô central e as duas torres de 24 m, com ameias que dão cobertura.
8. 2 torres novas ou mais, com 16 m ou mais, com janelas de tiro e subida por dentro.

## Nos dois
9. **Subir é fácil.** Há 6 subidas por rampa ou mais do chão ao andar alto, espalhadas: de qualquer ponto livre do chão, a base de uma subida fica a 30 m ou menos de caminhada. De cada nascimento, a pessoa chega ao andar alto a pé, sem pulo, em 70 m de caminho ou menos.
10. O platô central (12,4 m) e o piso de 8 m das duas torres de 24 m se alcançam a pé, sem pulo.
11. Do andar alto se desce por rampa ou por salto que não mata, e quem cai no chão volta a subir.
12. No máximo 18% das linhas de visão no chão passam de 30 m, e a mediana é de 14 m ou menos, pela medida da task 33.
13. No andar alto, a pessoa agachada atrás do guarda-corpo ou da ameia fica coberta contra o chão.
14. Os 4 nascimentos se ligam a pé, e cada um tem cobertura a até 8 m.
15. `coupSites`: 30 m ou mais e no máximo 80 m entre si, com diferença de até 6 m entre as distâncias aos dois times, disco de 3,5 m livre e sem linha de visão direta (a 1,6 m) de um nascimento de time.
16. A miniatura em `src/textures.js` mostra a peça principal de cada mapa, e as duas miniaturas são diferentes.
17. Toda rampa nova sobe com `stepPlayerPhysics`, sem pulo. As que já existem continuam a subir.
18. O Caçador Imortal chega ao jogador parado no chão e no andar alto, nos dois mapas, tanto quanto hoje ou melhor. O passo dele fica em 16 ms ou menos em 99% dos casos.

## Nunca
- Nunca obstáculos novos sobrepostos entre si ou com os antigos acima de 0,05 m nos três eixos, rampa com obstáculo encostado ou frente bloqueada.
- Nunca uma peça nova no caminho dos 16 saltos da `skyRoute` ou dos saltos da torre de parkour. Os testes atuais deles continuam a passar.
- Nunca mais de 200 draw calls ou 20.000 triângulos.
- Nunca `ensureRampFrontClearance` apaga uma peça nova.
- Nunca menos de 20 pontos em `findZoneSpots`, nem a bandeira do CTF sem lugar livre.
- Nunca uma área alcançável sem saída a pé.
- Nunca mudança nos outros mapas.

## Onde
- `src/foundry_*.js` e `src/citadel_*.js` (novos), com `src/map_blocks.js` e, se servirem, `src/lookout_tower.js`, `src/zigzag_tower.js` e `makeWallWithOpenings` de `src/castle_geometry.js`.
- `enhanceSkyMaps` em `src/map_structures.js`: só as ligações. `src/sky_maps.js`: só o que é preciso para tirar peças.
- `src/coup_site_table.js` e `src/textures.js`: só os trechos destes dois mapas.

## Testes
`tests/sky_maps.test.js`, com `tests/map_sightlines.js`. Retrato de antes em `tests/sky_maps_before.json`, sem os murinhos das Seções.

## Acréscimo da revisão (2026-12-26)
19. A torre da bandeira fica perto do meio dos dois times: a diferença entre as distâncias a pé dos dois nascimentos de time até ela é de 10 m ou menos, e ela fica a 25 m ou menos do centro. Um mapa pode declarar `flagSpot: { x, y, z }`; `addFlagTower` usa esse ponto se ele estiver livre e, sem ele, faz a busca de hoje. Os outros mapas não mudam.
20. Toda peça nova tem apoio visível até o chão ou até outra peça apoiada. Nada flutua, fora as plataformas de salto antigas.
