# Task 01: visual colorido dos mapas

## Objetivo e porquê
Deixar os 11 mapas de `PLAYABLE_MAP_IDS` coloridos, com luz própria, sombra no chão e horizonte. Pedido do usuário: "o visual menos feio". Estilo decidido: colorido e exagerado, com textura pixelada (`00-plano-e-decisoes.md`).

## Decisões da task
- Tudo é procedural. Nenhum arquivo de imagem entra nesta task.
- A mudança é só visual. Colisão, física, rede e raycast ficam iguais.
- O material `rust` vira metal pintado neutro. Cada mapa o tinge com a sua cor de destaque.

## Reaproveitar
- `mulberry32`, `createCanvas` e `configureRetroTexture` em `src/textures.js`: exporte-os se precisar.
- `DenseInstances` em `src/render_optimization.js` para a sombra dos jogadores.
- `World.getGroundBelow` em `src/world.js` para achar o chão sob quem está no ar.
- O padrão de `updateConfettiMarkers` em `src/world.js` e o ponto de `src/game.js` que o chama por quadro.

## Onde cada peça vai
- `src/map_visuals.js`: os perfis visuais e `getMapVisual(mapId)`.
- `src/ground_shadows.js`: `computeGroundShadows(mapData, sunDirection)` (cálculo puro) e a textura do chão.
- `src/map_horizon.js`: `createHorizon(visual, mapSize)`, com nuvens e silhuetas.
- `src/player_shadows.js`: classe `PlayerShadows`.
- `src/world.js` e `src/game.js`: só as ligações com essas peças. O corpo novo não entra neles.
- `src/textures.js`: só ajuste das texturas existentes.

## Interface fixa
```js
getMapVisual(mapId) // => { sky: { top, horizon }, fog, sun: { color, intensity, direction: {x,y,z} },
                    //      hemisphere: { sky, ground, intensity }, fill: { color, intensity },
                    //      accent, clouds, silhouette }
computeGroundShadows(mapData, sunDirection) // => [{ points: [{x,z}, ...] }]
```
As cores são números hexadecimais. `silhouette` é `'mountains'`, `'dunes'`, `'forest'`, `'city'` ou `'harbor'`. `World` expõe `visual`, `floorMesh`, `groundDetailMesh`, `horizon` e `playerShadows`.

## Comportamentos
1. `getMapVisual` devolve todos os campos da interface para cada um dos 11 mapas. `sun.direction.y` é maior que 0.
2. Mapa sem perfil próprio (exemplo: `shooting_range`) ou id desconhecido recebe o perfil da `arena_01`.
3. Os 11 mapas têm 11 pares distintos de (`sky.top`, `accent`).
4. `World` usa o perfil: a luz direcional principal e a hemisférica de `mapLights` têm a cor e a intensidade do perfil, e o material `rust` tem a cor `accent`.
5. O piso desenhado é uma malha só, `floorMesh`, com vértices compartilhados. A área dela é `size²` menos a área de `groundHoles`. Os ladrilhos de `World.floors` continuam em `solidMeshes` para o raycast, mas com `visible = false`.
6. `setChaosIce(true)` troca o material de `floorMesh` pelo gelo. `setChaosIce(false)` devolve o original.
7. `computeGroundShadows` devolve um polígono por obstáculo ou árvore que projeta sombra. O polígono se afasta do obstáculo no sentido horizontal oposto ao do sol. Obstáculo mais alto projeta sombra mais longa.
8. Não projeta sombra o obstáculo cujo topo está em `y <= 0` (túnel) nem o que tem a base acima de 6 m. Nenhum ponto passa do limite do mapa (`±size/2`).
9. `groundDetailMesh` reúne sombras, manchas grandes, trilhas e borda escura junto ao muro em uma textura de no máximo 1024×1024 e uma draw call. Ela usa a geometria de `floorMesh`, então não cobre os buracos. Ela não entra em `solidMeshes`.
10. `horizon` usa no máximo 3 draw calls e 3.000 triângulos. Ele é filho de `skyDome`: some junto com o céu no Apagão e na Companhia. O disco solar também é filho de `skyDome` e some com ele. Ele não entra em `solidMeshes`.
11. `PlayerShadows.update(players, getGroundBelow)` desenha uma sombra redonda por jogador vivo, em uma draw call para todos. A sombra fica no chão abaixo do jogador e encolhe com a altura; a partir de 6 m acima do chão ela some. Jogador no chão usa o próprio `y`, sem raycast. A regra vale também para o jogador remoto: `StateInterpolator.sample` devolve `vy` em todos os caminhos, e `vy` diferente de 0 indica que ele está no ar. Entre dois estados, `vy` é o de `b`; se o de `b` for 0, é o de `a`, para a sombra não flutuar no pouso. `Game._clearPlayers` apaga todas as sombras.
12. O renderizador da partida usa `THREE.NeutralToneMapping`, e a pedra escura (`darkStone`) aparece como cinza-azulado legível, não preta.
13. Cada mapa respeita 200 draw calls e 20.000 triângulos, sem jogadores.
14. Sem `document` (testes em Node), `World` continua funcionando: as texturas são `null` e as malhas existem.
15. `World.dispose()` libera as geometrias, os materiais e as texturas novas.

## Nunca
- Nunca mostrar a sombra de um jogador morto, com `chaosInvisible` ou com `cloakInvisible`. A sombra entregaria a posição dele.
- Nunca mudar `getColliders()`, `getRamps()`, os spawns ou o resultado de um raycast em `solidMeshes`.
- Nunca ligar `shadowMap`, pós-processamento ou animação ambiente. Nuvens ficam paradas.
- Nunca criar objeto do Three.js por quadro.

## Não mexer
`src/config.js`, `src/physics.js`, `src/network/` (exceção: `sample` em `sync.js` devolve `vy`; o formato das mensagens não muda), as miniaturas de mapa (`createMapPreviewDataURL`) e os testes existentes.

## Cuidados
- Direção do sol: vale para a luz, o disco solar e as sombras. Os três concordam.
- O chão da arena é quase preto (`createFloorCanvas`). Clareie para azul-ardósia médio.
- A areia parece tábua por causa das faixas horizontais. Troque as faixas por ondulação irregular. O gelo tem o mesmo defeito com faixas verticais.
- O jogador precisa se destacar do cenário: chão e muros menos saturados que o `accent`.
- `World` é recriado a cada troca de mapa: nenhum estado global.

## Provas além dos testes
O orquestrador fotografa os 11 mapas antes e depois. A faixa branca da Floresta e a linha pontilhada do Lago não podem aparecer.
