# Explicação da task 03: Zona Móvel

A task cria um objetivo em que os jogadores disputam uma área que muda de lugar.

## Problema, antes e depois
| Antes | Agora |
|---|---|
| Os objetivos não obrigavam os jogadores a circular | A zona muda de lugar a cada 45 s |
| Nenhum objetivo dava ponto por posição em todas as salas | Quem está sozinho na zona ganha 1 ponto por segundo |

## Como funciona
### A regra fica separada do jogo
`src/zone_round.js` só faz contas. Ele não conhece rede, tela nem Three.js.
```js
// Conta o tempo só até a mudança da zona: o ponto completo entra antes de ela mudar.
const scored = this._scoreHolder(players, Math.min(now, this.moveAt));
```
```js
// Aceita o ponto só se o círculo inteiro está livre de obstáculo, rampa e buraco.
obstacles.every((rect) => distanceToRect(x, z, rect) >= ZONE_RADIUS)
```

### O host decide
`src/zone_objective.js` liga a regra ao jogo.
```js
// Envia o estado só quando placar, dono, disputa ou lugar mudou.
if (!ended && round?.step?.(players, now)) this.controller.publish();
```

### O relógio de cada máquina
```js
// Desconta o tempo que passou neste computador desde a chegada da mensagem.
return Math.max(0, this.game.objectiveState.movesInMs - (this.game._gameTimeMs - this.stampedAt));
```

## Escolhas de arquitetura
- **O host sorteia os lugares.** Alternativa descartada: uma lista fixa por mapa, que pede manutenção a cada mapa novo.
- **A zona reaproveita `objective_state`, `WELCOME`, o HUD e o placar** dos outros objetivos.
- **`tests/match_objectives.test.js` mudou**, apesar do "Não mexer" do contrato. O teste do menu conta as opções, e agora são cinco.

## Sobra algo solto?
Não. Sair da partida e a votação da revanche escondem a zona.

## Abre brecha?
Não achei. O host ignora placar e zona enviados por um convidado, e um teste cobre isso.

## Provado e não provado
- **Provado:** a suíte inteira, com 393 testes, e o build.
- **Não provado:** uma partida no navegador, com jogadores reais e conexão entre redes diferentes.
- **Cuidado:** o teste de 200 ms da busca mede tempo real e pode falhar com a máquina ocupada. Com ela livre, a busca leva no máximo 67 ms.
