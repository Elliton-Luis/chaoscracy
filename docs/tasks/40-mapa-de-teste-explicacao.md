# Task 40, mapa de teste: explicação do código

## O que mudou no jogo
O mapa de teste passou de 44 para 100 m. A praça central tem um pórtico vermelho para o tiro e um azul para o parkour. São quatro raias de tiro e três percursos.

## 1. O mapa: `src/practice_range.js`
```js
const floorMark = (x, z, w, d, paint) => ({ ...paintBlock(x, 0.01, z, w, 0.03, d, paint), noCollision: true });
```
- Desenha uma marca no chão: uma placa de 3 cm com cor própria. `noCollision` impede que ela atrapalhe quem anda.

```js
x: LANE_CENTERS[i], y: 0, z: FIRING_LINE_Z - TARGET_DISTANCES[i]
```
- Cada boneco fica no centro da sua raia, a 10, 20, 30 ou 40 m da linha vermelha.
- Os quatro bots andam 4 m de lado, cada um dentro da sua raia.

## 2. Cor própria: `src/world.js`
```js
if (paint === undefined) return this.materials[mat] || this.materials.crate;
return this.materials[`paint_${paint}`] ??= new THREE.MeshLambertMaterial({ color: paint, flatShading: true, vertexColors: true });
```
- Bloco sem `paint` usa o material de sempre. Nenhum mapa jogável usa `paint`.
- Bloco com `paint` ganha um material daquela cor. O `??=` cria o material uma vez e o reutiliza.

## 3. Os percursos: `src/practice_challenges.js`
Cada laje é `[x, topo, z, lado]`.
- **Fácil, 14 saltos:** passeio em curvas, com uma trave para andar.
- **Médio, 15 saltos:** zigue-zague e espiral em torno de uma torre, até o topo, a 6 m.
- **Difícil, 16 saltos:** lajes estreitas, pilares no caminho, trave fina, salto longo e mirante a 5 m.

```js
export const PRACTICE_VOID = [
  { minX: -50, maxX: 50, minZ: 22, maxZ: 50 },
  { minX: -6.5, maxX: 0.5, minZ: 16, maxZ: 22 },
  { minX: 22.6, maxX: 26.5, minZ: 16, maxZ: 22 },
];
```
- O primeiro retângulo é o vazio sob os percursos.
- Os outros dois são recortes ao lado das largadas do médio e do difícil. Quem salta para trás ali cai no vazio e volta ao ponto salvo.

`if (player.y < 0.16) this.resetCourse();` não mudou: tocar o chão firme zera o percurso.

Os ids `parkour_east` e `parkour_west` são agora o fácil e o médio, para não perder as medalhas já ganhas. O difícil tem uma medalha nova, `parkour_hard`.

## 4. Testes
`tests/practice_range.test.js` simula todos os saltos e a queda pelos quatro lados de cada laje. Ele confere também o caminho a pé, os bots nas raias, as medalhas de tiro e o custo do desenho. Em `tests/arena.test.js`, dois testes do mapa antigo foram trocados.

## 5. O que ninguém conferiu
Nenhuma pessoa jogou os percursos. A simulação prova que cada salto é possível, não que ele é agradável.
