# Explicação da task 01: visual colorido dos mapas

A task dá a cada um dos 11 mapas cores, luz, sombras e horizonte próprios, sem mudar a jogabilidade.

## Problema, antes e depois
| Antes | Agora |
|---|---|
| As três luzes eram iguais em todos os mapas | Cada mapa tem um perfil em `src/map_visuals.js` |
| Caixas e árvores pareciam soltas no chão | Sombras fixas, desenhadas uma vez por mapa |
| Céu liso atrás do muro | Nuvens e silhuetas paradas |
| O piso mostrava falhas da cor do céu | O piso desenhado é uma malha só |
| A pedra escura aparecia preta | A pedra escura aparece cinza-azulada |
| Pico de 130 draw calls e 6.158 triângulos | Pico de 121 draw calls e 8.026 triângulos |

## Escolhas de arquitetura
### Perfil por mapa
```js
export function getMapVisual(mapId) {
  // Devolve o perfil do mapa. Id sem perfil recebe o da arena_01.
  return MAP_VISUALS[Object.hasOwn(MAP_VISUALS, mapId) ? mapId : DEFAULT_MAP_ID];
}
```
As cores saíram de `src/world.js` e foram para um arquivo só de valores. O material `rust` virou metal neutro, tingido com o `accent` do perfil. Alternativa descartada: uma textura por mapa, que gastaria mais memória.

### Piso em duas partes
```js
floor.visible = false;        // o ladrilho antigo não é mais desenhado
this.solidMeshes.push(floor); // mas os tiros continuam a acertar nele
```
`src/ground_surface.js` cria a malha desenhada. O raycast não mudou, então nenhum tiro muda de resultado.

### Sombras do cenário
```js
// Quanto a sombra anda no chão para cada metro de altura, no sentido oposto ao do sol.
const slide = { x: -sunDirection.x / sunDirection.y, z: -sunDirection.z / sunDirection.y };
```
`src/ground_shadows.js` calcula os polígonos e os pinta em uma textura de 1024 × 1024, com manchas, trilhas e a borda do muro. Alternativa descartada: `shadowMap`, que redesenha a cena a cada quadro. Limite: a sombra só aparece no chão, não em cima de plataformas.

### Sombra dos jogadores
```js
// Pula jogador morto ou invisível: a sombra entregaria a posição dele.
if (!player.alive || player.chaosInvisible || player.cloakInvisible || used === CAPACITY) continue;
```
`src/player_shadows.js` desenha todas em uma draw call e reaproveita `DenseInstances` e `getGroundBelow`.

```js
vy: b.vy || a.vy, // usa a velocidade vertical do estado seguinte; se for 0, a do anterior
```
`src/network/sync.js` já recebia `vy` pela rede, mas não o devolvia na interpolação. Sem ele, a sombra de outro jogador subia junto no pulo. O formato das mensagens não mudou.

### Horizonte
`src/map_horizon.js` usa 2 draw calls. O horizonte e o disco solar são filhos de `skyDome`, então somem com o céu no Apagão e na Companhia.

## Sobra algo solto?
Não. `World.dispose` libera as peças novas, e `Game._clearPlayers` apaga as sombras dos jogadores.

## Abre brecha?
Não. A sombra não aparece para jogador invisível. Colisores, rampas e spawns são os mesmos.

## O que a revisão achou
1. As sombras ficavam no chão depois que os jogadores saíam. Corrigido.
2. Faltavam testes da ligação em `src/game.js` e do descarte das texturas. Adicionados.
3. A sombra flutuava por um instante no pouso de outro jogador. Corrigido.
4. O raycast cria um vetor por acerto para cada jogador no ar. Aceito: custa de 4 a 22 µs por chamada.

## Provado e não provado
- **Provado:** 157 verificações em `tests/map_visuals.test.js`, 69 testes em `tests/arena.test.js`, o build e fotos dos 11 mapas.
- **Não provado:** uma partida real entre duas pessoas. A chamada por quadro de `playerShadows.update` só tem um teste que confere o texto do código. O FPS em jogo não foi medido.

## Exceções aos limites
`src/world.js`, `src/game.js` e `src/textures.js` já passavam de 200 linhas. O corpo novo ficou nos módulos novos.
