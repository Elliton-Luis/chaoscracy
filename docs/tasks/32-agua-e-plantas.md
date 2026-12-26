# Task 32: água, cactos e palmeiras

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "um foço com agua que se a pessoa cair ela tem que subir por uma rampa se não fica presa, agua com minimo de fisica, só cair levemente mais lento e não conseguir pular ou andar tão rapido"; "coloque mais obstaculos, muros cactos".

## Interface fixa
```js
map.waterZones = [{ minX, maxX, minZ, maxZ, surfaceY, floorY }] // o fundo é um obstáculo comum; o buraco no piso vai em groundHoles
map.trees = [{ x, z, scale, kind }] // kind: 'pine' (padrão), 'cactus' ou 'palm'
// src/water.js (novo, sem Three.js)
isInWater(state, waterZones) // => true se x/z está na zona e state.y < surfaceY - 0.5
```

## Comportamentos da água
1. Quem está na água anda a 55% da velocidade, correndo ou não.
2. Na água, o pulo não faz nada: nem o pulo do chão, nem o pulo duplo, nem o bater de asas.
3. A gravidade é 45% da normal, e a queda não passa de 3 m/s.
4. Subir por uma rampa até sair da água devolve a física normal no mesmo passo.
5. A água não dá dano, não apaga fogo e não para tiro, projétil nem granada.
6. A regra vale igual no jogador local, no boneco que o host move e no teste, porque fica em `stepPlayerPhysics`, por `surfaceOpts.waterZones`.
7. Fora da água, e em mapa sem `waterZones`, a física tem o mesmo resultado de hoje.
8. A Ventosa, a levitação e o empurrão de arma continuam a tirar a pessoa da água.

## Comportamentos do desenho
9. A superfície é um plano por zona, translúcido e pixelado, com ondulação leve na textura. Todas as zonas usam um material, e a água custa no máximo 2 draw calls. Ela não entra em `solidMeshes`.
10. Quem está com a câmera abaixo de `surfaceY` vê a tela levemente azulada.
11. O cacto tem tronco com dois braços, e a palmeira tem tronco inclinado com folhas. Os dois são low-poly e entram em `batchStaticMeshes`. O tronco colide como o do pinheiro e serve de cobertura.
12. `World.dispose()` libera o que é novo.

## Nunca
- Nunca cria objeto do Three.js por quadro.
- Nunca muda o pinheiro.

## Onde
`src/water.js`, `src/water_surface.js` e `src/map_plants.js` (novos). `src/physics.js`, `src/game.js` e `src/world.js`: só as ligações.

## Testes
`tests/water.test.js`.
