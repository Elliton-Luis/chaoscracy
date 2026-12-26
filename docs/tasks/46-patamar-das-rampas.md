# Task 46: patamar na ponta alta das rampas soltas

## Objetivo e porquê
Pedido do usuário, 2026-12-26: "sim, corrige as quatro rampas". Antes: "esse triangulo solto sem conexão tá mt feio".

Quatro rampas acabam no ar: `arena_01` #9, `cargo_dock` #4, `pyramid_oasis` #8 e #9. Elas correm ao lado do piso de destino, a 0,1 m dele, e a ponta alta não toca nada.

## Decisões
1. **Galpão** (`makeIndustrialBuilding`, `src/map_structures.js`): a rampa não muda. Entra um patamar na ponta alta:
   - em x, de `ramp.minX` até a borda oeste do mezanino, encostado nela, sem sobrepor;
   - em z, os 2,2 m logo depois da ponta alta (de `ramp.minZ - 2.2` a `ramp.minZ`);
   - topo em `mezY`, altura `mezH`, material `trimMat`.
   - Um pilar de 0,4 × 0,4 m embaixo do canto oeste mais longe da rampa, do piso até o fundo do patamar, `trimMat`.
   A função serve todos os galpões, inclusive os que não estão na lista.
2. **Casa de barro** (`makeMudHouse`, `src/oasis_buildings.js`): a rampa recua 2 m em z, com o mesmo comprimento e a mesma inclinação. Entra um patamar entre a ponta alta e a linha `z + d / 2` (3 m):
   - em x, de `ramp.minX` até a parede oeste da casa, encostado no teto, sem sobrepor;
   - topo em `roofTop`, altura 0,36, material `wood`.
   - Um pilar de 0,4 × 0,4 m embaixo do canto oeste mais longe da rampa, `wood`.

## Comportamentos
1. Em todo mapa de `MAPS`, a ponta alta de toda rampa toca um piso, uma laje, outra rampa ou o chão na mesma altura (diferença de até 0,3 m, folga de até 0,6 m).
2. Quem sobe reto por cada uma das quatro rampas, sem pular, chega ao patamar e para em pé nele. Dali, anda para o lado e chega ao mezanino ou ao teto, sem pular e sem cair.
3. Quem desce faz o caminho inverso, sem pular.
4. Embaixo do patamar do galpão, um jogador em pé passa.
5. A entrada das quatro rampas fica livre, e as portas do galpão e da casa continuam a dar passagem.

## Nunca
- Nunca uma peça nova sobrepõe outra peça, nem pisca com ela.
- Nunca um obstáculo que já existe some ou muda de lugar.
- Nunca um mapa passa de 200 draw calls ou 20.000 triângulos.
- Nunca um nascimento, bomba, bandeira ou zona fica dentro de uma peça nova.

## Testes
`tests/ramp_landing.test.js` (novo). Se um retrato antigo (`tests/classic_maps_before.json`, `tests/sky_maps_before.json`) acusar só as peças novas, o ajuste é do subagente de testes.

## Acréscimo: a Fundição Celeste já tinha um patamar
`src/foundry_map.js` (`makeMezzanineLandings`) já criava um patamar de 2 × 2 m nos dois galpões de `sky_foundry`. O patamar do galpão cobre esse lugar inteiro.
- O patamar antigo sai, com a função e as constantes que só ela usa. Esta é a única exceção a "nunca um obstáculo que já existe some".
- O caminho do Caçador Imortal e as passarelas da Fundição continuam iguais.
