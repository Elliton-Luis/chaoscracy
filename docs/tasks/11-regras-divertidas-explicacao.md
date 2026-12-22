# Explicação da task 11: regras divertidas

Saíram 13 regras sem graça, entraram 9 e duas foram refeitas. O jogo tem agora 43 regras de efeito.

## O que saiu
Plano de Saúde Cancelado, Recarga em Câmera Lenta, Confisco no Vestiário, Quebraram a Luneta, Cano de Gelatina, Capacete de Panela, Joelho de Vidro, Freio de Mão, Tijolo Voador, VIP do Andar de Cima, Pernas de Mola, Só na Pistola e Seu Mouse Te Odeia.

## O que entrou
| Regra | O que acontece |
|---|---|
| Batatinha Frita 1, 2, 3 | Quem se mexe na luz vermelha perde 15 de vida |
| Dança das Cadeiras | A cada 20 s, todos trocam de lugar |
| Previsão: Meteoro | A cada 2,5 s, um círculo avisa e um meteoro cai |
| Sinuca de Bala | A bala quica até 3 vezes |
| Ônibus Sem Freio | Quem para por 2 s perde vida |
| Praga do Defunto | Quem mata leva uma praga do morto |
| Batata Quente | A bomba passa por contato e explode em 15 s |
| Amor à Primeira Vista | Cada um é puxado para o jogador mais próximo |
| Galinha Voadora | Cada pulo no ar bate as asas |

## O que foi refeito
- **Pisca-Pisca** (era a invisibilidade): cada um alterna 1 s visível e 1 s invisível. Quem atira ou sofre dano aparece por 1,5 s.
- **Apagão de Lanterna** (era a tela escura): noite azulada, com uma lanterna para cada um. Agachar apaga a lanterna.

## Como funciona
O tempo e o sorteio vêm de fora da regra, em `src/party_rules.js`. A troca de lugar sorteia um ciclo só, e por isso ninguém fica onde está:
```js
for (let i = places.length - 1; i > 0; i--) {
  const j = Math.floor(this.random() * i);
  [places[i], places[j]] = [places[j], places[i]];
}
```
O pisca-pisca tira a fase do id do jogador, para nem todos sumirem juntos:
```js
return Math.floor((gameTimeMs + phase) / BLINK_HALF_PERIOD_MS) % 2 === 1;
```

## Escolhas de arquitetura
- `src/party_rules.js`, `party_watch.js` e `party_potato.js` são regra pura. `party_controller.js` liga a regra ao jogo e à rede. `party_view.js` desenha.
- O host envia `PARTY_STATE` a cada mudança e a cada 1 s, com o tempo que falta. O relógio de cada máquina é diferente.
- A troca de lugar tem mensagem própria, enviada uma vez. Dentro do estado repetido, ela aconteceria de novo.

## Sobra algo solto?
Não. O código das 13 regras saiu. Os objetos do meteoro e da batata ficam escondidos na cena, para uso na próxima vez.

## Abre brecha?
Não. Só o host decide evento, troca e dano. O convidado descarta mensagem malformada, e o host corta os quiques que recebe.

## O que as revisões acharam
- Antes do código, 15 pontos. Um deles: a Batatinha punia quem só escorregava no gelo.
- Depois do código: o aviso da praga ficava preso na tela, dado malformado causava erro no host, e a troca usava quem morreu no mesmo passo.
- Na partida real: o facho da lanterna do rival cobria a tela.

## Provado e não provado
- **Provado:** a suíte inteira e uma partida real com dois jogadores conectados.
- **Não provado:** o equilíbrio com pessoas, uma sala com 8 jogadores e redes diferentes.
