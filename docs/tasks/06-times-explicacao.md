# Explicação da task 06: regra dos times

A task cria a regra e a rede dos times. O menu e as telas entram na task 07.

## Problema, antes e depois

| Antes | Agora |
|---|---|
| Só havia todos contra todos | Mata-mata, Capturar a Bandeira e Zona Móvel aceitam 2 x 2, 3 x 3 e 4 x 4 |
| A sala não tinha limite por modo | A sala enche com 4, 6 ou 8 jogadores e recusa o próximo com "Sala cheia." |

A partida começa com um jogador. O jogo distribui quem chega.

## Como funciona
`src/teams.js` tem a regra, sem rede e sem tela. Quem entra vai para o time com menos jogadores:
```js
const byPoints = this.points[1] < this.points[0] ? 1 : 0; // números iguais: time com menos pontos
let team = byPoints;                                       // pontos iguais: time 0
if (first !== second) team = second < first ? 1 : 0;       // time com menos jogadores
```
Se alguém sai e a diferença chega a 2, o último a entrar no time maior muda de lado. Em partida, ele muda ao renascer.

O empate usa a contagem guardada quando faltam 60 s. Quem sai depois disso não muda o resultado:
```js
lockCounts() {
  this.lockedCounts ??= this.counts(); // só a primeira chamada guarda
}
```
Um time vazio nessa contagem não vence no desempate. O resultado é empate.

`src/team_controller.js` liga a regra ao jogo. Só o host decide, e os convidados recebem o estado pronto.

O fogo amigo não existe. O host recusa o golpe antes de calcular dano ou efeito:
```js
if (areAllies(attacker, victim)) return;
```

## Escolhas de arquitetura
- **Os pontos são do time.** Eles ficam quando um jogador sai ou muda de lado.
- **`src/zone_spots.js`** recebeu a busca de lugares da Zona Móvel, sem mudança, porque `zone_round.js` passou de 200 linhas.
- **A explosão de um aliado ainda empurra você,** mas não fere.

## Sobra algo solto?
A regra não aparece na tela até a task 07. O host envia o resultado do time, e a tela final passa a usá-lo nela.

## Abre brecha?
Não. O host ignora uma mensagem de time enviada por um convidado.

## O que a revisão e a mutação acharam
- **Revisão:** um campo sem uso, e um aliado na frente bloqueava o Bastão de Mola contra o rival. Os dois casos foram corrigidos.
- **Mutação:** 33 de 40 erros plantados foram pegos na primeira rodada. Dos 7 restantes, 4 pediam teste novo e 3 não mudam o jogo. Seis testes novos cobrem todos, menos um: a guarda de host no relógio, que não tem efeito.

## Provado e não provado
- **Provado:** a regra, e as mensagens entre um host e um convidado com rede falsa.
- **Não provado:** uma sala com 8 pessoas em redes diferentes.
