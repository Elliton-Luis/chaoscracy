# Task 20: explicação da aba "Cabelo"

A janela de personagem ganha a aba "Cabelo", com 23 estilos de desenho próprio e as 20 cores.

## O problema
- **Antes:** todos tinham o mesmo cabelo.
- **Agora:** o cabelo é uma escolha separada. "Cabelo Comum" é o padrão e mantém o visual de antes.

## Os estilos
- **Cheios (14):** Afro, Longo Liso, Longo Ondulado, Cacheado, Dreads, Tranças, Trança Nagô, Rabo de Cavalo, Coque, Moicano, Topete, Chanel, Raspado e Mullet.
- **Calvícies (6):** Frade, Só dos Lados, Só o Tampo, Tiozinho, Poucos Fios e Careca Brilhante.
- **Um fio (2):** Fio Ondulado e Fio Trançado.

## Como funciona
### 1. A montagem (`src/hairstyles.js`)
```js
const id = Object.hasOwn(HAIRSTYLES, hairstyle) ? hairstyle : 'default';
```
Um estilo fora da lista vira `default`. `addHairstyle` escolhe o desenho e devolve as partes que se mexem.

### 2. O recorte (`src/hair_boxes.js`)
```js
bear_beanie: [above(0.084), ...bothSides(box(0.13, 0.2, -0.155, 0.09, -0.012, 0.114))],
```
Cada peça de cabeça tem uma zona. `subtract` tira do cabelo o que entra na zona. O gorro corta o que passa de 0,084 m de altura, e o comprimento de trás continua.

### 3. O balanço (`src/hairstyles.js` e `src/player.js`)
```js
rig.tail.rotation.x = -TAIL_ANGLE * (0.5 + 0.5 * Math.sin(rig.swayClock * SWAY_SPEED));
```
A conta entre parênteses vai de 0 a 1. Por isso o cabelo comprido abre só para trás e não entra no tronco.
```js
const warped = Math.max(speed, climbSpeed) > HAIR_WARP_SPEED;
```
Um movimento acima de 30 m/s é um teleporte, e o cabelo não balança por ele.

### 4. O brilho (`src/hair_glint.js`)
A estrela da careca aparece por 0,4 s a cada 6 s. Ela não aparece com o jogador morto, invisível ou com peça na cabeça.

### 5. A escolha (`src/appearance.js`)
```js
hairstyle: pick(COSMETICS.hairstyles, 'hairstyle'),
```
O perfil salvo e a rede passam pela mesma conferência das outras peças. Um perfil antigo, sem o campo, vira `default`.

### 6. A prévia (`src/game.js`)
O boneco da janela não anda. O cabelo balança quando ele gira.

## Escolhas
- **Cor:** a fileira "Cabelo" saiu da aba "Cabeça" e foi para a aba nova.
- **Tiozinho:** as têmporas ficam grisalhas em qualquer cor.
- **Um fio com boné:** o fio e a trança somem inteiros.
- **Desempenho:** cada estilo usa no máximo 12 malhas, e os cheios usam 2.

## Sobra algo solto? Abre brecha?
Não há brecha: a malha de acerto não muda, e a rede não aceita um estilo fora da lista.
Um ponto não foi medido: na regra de cabeça gigante e no corpo caído, o cabelo comprido pode entrar no tronco.
