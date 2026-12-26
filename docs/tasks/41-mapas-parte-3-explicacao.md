# Task 41: explicação do código

## O que mudou no jogo
- **Fundição Celeste:** o chão virou um pátio industrial, com 2 altos-fornos, 2 chaminés, 4 máquinas, esteira, muros altos e um galpão. No alto, a 8 m, passarelas ligam os fornos, o platô e as torres.
- **Cidadela Suspensa:** o chão ganhou casas, uma praça com monumento e muros com arcos. Há uma catedral de 18 m, caminhos altos com proteção e 2 torres novas.
- Os dois mapas têm mais de 20 rampas do chão ao andar alto. De qualquer ponto livre, a subida fica a 30 m de caminho ou menos.

## 1. Ligação: `src/map_structures.js` e `src/coup_site_table.js`
- `enhanceSkyMaps` monta a base comum e chama `buildFoundry` ou `addCitadelStructures`.
- Cada mapa define as suas Seções do Golpe de Estado, por isso saiu da tabela.

## 2. Fundição: `src/foundry_*.js`
- `foundry_layout.js`: a planta. `CATWALKS` são os pisos altos, e `CLIMBS` são as rampas até eles.
- `foundry_catwalks.js` e `foundry_rails.js`: o piso das passarelas, os pilares, o guarda-corpo e os caixotes.
- `foundry_furnaces.js`, `foundry_machines.js` e `foundry_shed.js`: fornos, chaminés, máquinas e galpão.
- `foundry_yard.js` e `foundry_placement.js`: os muros e os tubos. Um painel que bateria em outra peça não entra, e o lugar vira passagem.
- `foundry_colors.js`: o amarelo fica nas rampas e nas bordas. O piso largo vira ferro escuro, e o bloco grande vira tijolo.
- `foundry_map.js`: monta tudo. `isRemoved` tira 4 peças antigas; duas delas prendiam o jogador perto dos silos.

## 3. Cidadela: `src/citadel_*.js`
- `citadel_city.js`: `createCityPlan` guarda o que já ocupa o chão. `fillBlocks` põe casas encostadas nos lugares livres, sem sorteio. A cada 11 casas, uma é aberta, até 6. `fillStreetWalls` põe muros onde não cabe casa.
- `citadel_cathedral.js`: a nave, a galeria a 8 m e os pináculos.
- `citadel_ramparts.js`: os caminhos altos, as ameias, as pontes e as rampas.
- `citadel_map.js`: a praça, as torres e as áreas que ficam sem casa.

## 4. Miniaturas: `src/textures.js`
`drawFoundryPreview` e `drawCitadelPreview` trocam o desenho antigo, que era o mesmo para os dois mapas.

## 5. Torre da bandeira: `src/flag_mode.js`
- As peças novas empurravam a torre para longe do centro, e um time ficava mais perto que o outro.
- Um mapa pode declarar `flagSpot`. `addFlagTower` usa esse ponto se ele estiver livre, e `y` diz a altura do piso.
- Sem `flagSpot`, a busca é a de antes. Os outros mapas não mudam.
- Na Fundição, os times andam 58 e 56 m até a torre. Na Cidadela, 62 e 64 m.

## 6. Testes
- `tests/sky_maps*.test.js` e `tests/sky_maps_checks.js`: subidas, lugares sem saída, linhas de visão, Seções, nascimentos, peso e Caçador Imortal.
- `tests/practice_range.test.js`: um mapa pode usar tinta nos blocos, mas não as cores do mapa de teste.
- `tests/sky_maps_before.json`: o retrato dos mapas de antes, para provar que a rota de saltos e as torres continuam no lugar.

## 7. O que ficou abaixo do ideal
- A Cidadela ainda não parece uma cidade densa: as casas ficam em grupos de 1 a 4. As rampas e os pilares ocupam o espaço das ruas.
- O piso escuro das passarelas da Fundição é liso, sem textura.
