# Task 19: explicação da barba por fazer e do cavanhaque

A aba "Rosto" ganha duas peças: "Barba por Fazer" e "Cavanhaque por Fazer".

## O problema
- **Antes:** as barbas do jogo eram blocos cheios, com cor fixa de pelo.
- **Agora:** há uma sombra lisa, que só escurece a pele e a deixa um pouco cinza.

## Como funciona
### 1. A cor (`src/stubble.js`)
```js
const mixed = skin.map((channel, index) => channel * (1 - GRAY_SHARE) + STUBBLE_GRAY[index] * GRAY_SHARE);
const limit = luminance(skin) * MAX_SHADOW_LUMINANCE;
```
`stubbleColor` mistura 65% da pele com 35% de cinza. O brilho do resultado é no máximo 78% do brilho da pele. Na pele tão escura quanto o cinza, a função usa a pele com 55% do brilho.

### 2. A sombra (`src/stubble.js`)
Cada peça é um desenho só, sem pontos e sem buracos. O miolo usa a cor cheia, e a borda some em três degraus: 75%, 50% e 25%. A barba segue o bigode, o maxilar e as costeletas. O cavanhaque fica no bigode e no queixo.

### 3. A pele em uso (`src/appearance.js`)
```js
if (COSMETICS.outfits[outfit]?.isChicken) return CHICKEN_SKIN_HEX;
```
`skinInUseHex` diz qual pele o boneco mostra. O boneco, o ícone e o avatar da lista usam esta função. Com a roupa de frango, os três usam o amarelo.

## Escolhas
- **Cor escolhida:** a fileira de cores da aba "Rosto" troca a cor da sombra, sem mistura com a pele.
- **Rente à pele:** a sombra fica 3 mm à frente do rosto e não tem volume.
- **`src/seeded_random.js`:** o sorteio saiu de `src/textures.js`, para os dois arquivos não dependerem um do outro.

## Sobra algo solto? Abre brecha?
- **Áreas de acerto e barbas antigas:** não mudam.
- **Rede:** a escolha passa pela mesma conferência das outras peças.
- **Memória:** os jogadores usam as mesmas texturas, que ficam guardadas uma vez.

## Revisão e provas
- A revisão pediu correções na cor das peles escuras, no ícone da roupa de frango e em três testes. Tudo entrou.
- A primeira versão tinha pontos. O usuário corrigiu o pedido, e a sombra ficou lisa.
- `tests/stubble.test.js` tem 34 testes, e todos passam.
- **Sem prova:** a sombra vista de longe, numa partida com outras pessoas.
