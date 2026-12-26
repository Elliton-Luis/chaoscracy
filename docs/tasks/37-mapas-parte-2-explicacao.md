# Task 37: explicação do código

## O que mudou no jogo
Floresta, vila, porto, neve e Lago Congelado ganharam torres, muros altos e cobertura. O Lago Congelado foi refeito em volta de um navio quebra-gelo.

| Mapa | Linhas de visão acima de 30 m, antes | Agora |
|---|---|---|
| Floresta | 20% | 12% |
| Vila | 21% | 8% |
| Porto | 22% | 10% |
| Neve | 22% | 5% |
| Lago Congelado | 29% | 9% |

## 1. Peças comuns: `src/map_blocks.js`
```js
export function makeBox(minX, maxX, minY, maxY, minZ, maxZ, mat) {
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2,
    w: maxX - minX, h: maxY - minY, d: maxZ - minZ, mat };
}
```
- O motor guarda cada bloco pelo centro e pelo tamanho. Esta função aceita as bordas e calcula o centro.
- O castelo e as pirâmides já tinham cópias dela. Agora usam esta. O revisor comparou os mapas publicados, e a geometria é idêntica.

## 2. Como um mapa recebe as peças
```js
addDockStructures(MAPS.cargo_dock);
addSnowStructures(MAPS.snow_fort);
addForestPieces(MAPS.forest_camp);
addTownPieces(MAPS.desert_town);
```
- Em `src/config.js`, cada função acrescenta blocos e rampas a um mapa que já existe. O desenho antigo fica.
- O lago é diferente: `ice_rink: createIceRinkMap()` cria o mapa inteiro.
- Cada função define também `map.coupSites`, os dois lugares da bomba. Por isso os cinco mapas saíram de `src/coup_site_table.js`.

## 3. Torres com subida
`src/lookout_tower.js` faz a torre da floresta e o minarete da vila:
```js
const STRIPS = [
  { hole: [-5.6, -3.15], ramp: [-5.48, -3.28], dir: '+x' },
  { hole: [-3.15, -0.65], ramp: [-3, -0.8], dir: '-x' },
];
```
- Cada andar usa uma das duas faixas, e a faixa troca de andar em andar. Assim a rampa de cima não bate na cabeça de quem sobe.
- `hole` é o buraco no piso por onde a rampa passa.

`src/zigzag_tower.js` faz a torre de radar da neve e a subida do guindaste: lances de 4 m, com um patamar em cada ponta.

## 4. O gelo: `src/ice_grip.js` e `src/physics.js`
```js
const gripped = state.grounded && surfaceOpts?.gripZones &&
  hasGrip(state, surfaceOpts.gripZones, colliders, ramps, radius);
const friction = gripped ? 1 : surfaceOpts?.friction ?? 1.0;
```
- Se a pessoa está no chão e o mapa tem faixas de tábuas, o jogo pergunta se há aderência ali.
- Com aderência, o atrito é 1, o normal. Sem ela, vale o atrito do mapa.
- Mapa sem `gripZones` para na segunda condição e não muda.

```js
if (Math.abs(state.y) <= FLOOR_EPSILON) return gripZones.some((zone) => isOverZone(state, zone));
```
- No nível do gelo, vale a faixa. Acima dele, vale o material em que a pessoa pisa: gelo e neve escorregam, madeira não.

Em `src/game.js`, a regra de votação com atrito próprio e o efeito de escorregão desligam as faixas. Os dois continuam a funcionar sobre as tábuas.

## 5. Testes
`tests/classic_maps.test.js` compara os mapas com um retrato de antes da mudança (`classic_maps_before.json`). Ele confere torres, rampas, linhas de visão, nascimentos, lugares da bomba e a volta a pé de todo lugar.

## 6. O que ainda se sabe de ruim
- O Caçador Imortal fica preso junto às rampas do caminho elevado da vila, se o jogador ficar parado longe. O defeito já existia: 16 de 90 trajetos antes, 18 de 90 agora.
- O porão do navio e as cabanas do lago escorregam.
- Na floresta, os dois lugares da bomba ficam a 88 m um do outro.
- `src/config.js` usa mais CPU ao carregar: 530 a 800 ms agora, contra 470 a 560 ms antes. O tempo de relógio ficou parecido.
- Ninguém jogou uma partida nesses mapas.
