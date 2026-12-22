# Explicação da task 09: mísseis mais rápidos

As quatro armas de míssil voam mais rápido. A Bazuca e o RPG-7 têm agora a mesma velocidade.

## Antes e depois
| Arma | Antes | Agora |
|---|---|---|
| Bazuca | 24 m/s | 84 m/s |
| RPG-7 | 42 m/s | 84 m/s |
| Morteiro Pesado | 24 m/s | 48 m/s |
| Pistola Morteiro | 26 m/s | 52 m/s |

## Como funciona
O jogo confere acertos 60 vezes por segundo. A 84 m/s, o foguete anda 1,4 m entre duas conferências e atravessaria um jogador. Agora cada passo se divide em partes de até 0,75 m:
```js
const parts = Math.max(1, Math.ceil(Math.hypot(r.vx, r.vy, r.vz) * dt / MAX_ROCKET_PART_DISTANCE));
```
Nos morteiros, a gravidade ficou 4 vezes maior e o tempo de voo caiu pela metade. O arco e o alcance são os mesmos, na metade do tempo.

## Escolhas de arquitetura
`stepRockets` foi dividido em métodos curtos, porque o corpo do laço agora roda uma vez por parte. A ordem das conferências não mudou.

## Sobra algo solto?
Não.

## Abre brecha?
Não. O host continua a decidir o acerto.

## O que a revisão achou
Uma conferência extra na saída do tiro podia acertar alguém atrás de uma parede fina, ou um aliado colado. Ela saiu, e os dois casos têm teste.

## O que muda na partida
- Fica mais difícil derrubar um míssil com tiros, sobretudo para quem não é o host.
- O furacão e o ímã desviam menos os mísseis.

## Provado e não provado
- **Provado:** a suíte inteira. Sem os passos menores, os testes de atravessar jogador falham.
- **Não provado:** o equilíbrio das armas em partida com pessoas.
