# Tasks 31 a 36: explicação da parte 1 dos mapas

## Murinhos das Seções (task 31)
`src/coup_cover.js`, chamado para cada mapa no fim de `src/config.js`:

```js
map.coupSites ??= COUP_SITE_TABLE[map.id].map(([x, z]) => ({ x, y: 0, z }));
for (const site of map.coupSites) map.obstacles.push(...createSiteCover(site, attack, defense, mat));
```

- `coupSites` guarda as Seções A e B. O castelo e as pirâmides definem as suas; os outros oito mapas usam uma tabela fixa, com os mesmos pontos de antes.
- `createSiteCover` põe de 3 a 5 blocos de 1,1 m em volta do ponto: um trecho virado para cada time e um no maior vão. Sobram duas passagens ou mais.
- O material é o mais comum do próprio mapa.

## Água (task 32)
`src/water.js` diz quem está na água, e `src/physics.js` usa a resposta:

```js
const waterMult = inWater ? WATER.SPEED_MULTIPLIER : 1;   // 0,55 da velocidade
if (!inWater && input.jump && state.grounded) {           // na água, o pulo não faz nada
if (inWater) state.vy = Math.max(state.vy, -WATER.MAX_FALL_SPEED); // cai a 3 m/s, no máximo
```

A regra fica na física comum. Por isso ela vale igual para o jogador, para os bonecos que o host move e para o Caçador. A água é uma malha só, e a tela fica azulada com a câmera dentro dela. Cactos e palmeiras são tipos novos de árvore (`src/map_plants.js`).

## Castelo (task 33)
`src/castle_map.js` soma cinco peças: fosso, muralha com torres, torre principal, pátio e arredores.

```js
mergeStructures(makeMoat(), makeRampartsAndTowers(), makeKeep(), makeCourtyard(), makeOutskirts());
```

O fosso é um quarto repetido nos quatro lados, com 8 rampas de saída no total. As linhas de visão acima de 30 m caíram de 49% para 5%.

## Pirâmides (task 34)
- **Gizé** (`src/pyramid_maps.js`): todos os blocos antigos ficam. Entram muros de ruína, cactos, colunas caídas, esfinge e escavação.
- **Templo** (`src/oasis_map.js`): refeito, com uma pirâmide, lago com ponte, templo murado, vila de barro, mercado e avenida de estátuas.
- As linhas acima de 30 m caíram de cerca de 30% para 12% nos dois.

## Menu rápido (task 35)
- `style.css` mostra `public/menu-bg.webp`, uma foto de 28 KB do Complexo Industrial, antes de o JavaScript carregar.
- `this.world = null` no construtor de `src/game.js`: o mapa 3D só é montado em `_enterMatch` e é liberado em `_releaseWorld`, na volta ao menu.
- `if (this.inMatch) this.renderer.render(...)`: o menu não gasta placa de vídeo com a cena da partida.
- A lista de todas as regras é montada quando a pessoa a abre.
- **Custo:** a primeira partida monta o mapa na entrada.

## Bordas, buracos e Caçador (task 36)
A revisão achou estes erros antes da publicação:

- **Queda no vazio:** ao lado de uma rampa, a colisão deixava a pessoa um pouco abaixo do piso, e o piso só segurava quem estava em 0 ou acima. Agora ele segura até 0,45 m abaixo (`FLOOR_SNAP_DEPTH`).
- **Granadas e corpos** caem até o fundo real do buraco. `src/body_ground.js` diz ao corpo onde está o chão.
- **Caçador Imortal** (regra Companhia): contorna o fosso pelas pontes, desce pelas rampas e perde velocidade na água. `src/hunter_search.js` divide o cálculo de caminho entre passos, para não travar o jogo do host.
