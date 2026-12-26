# Task 36: bordas de rampa, granadas, corpos e Caçador nos buracos

## Objetivo e porquê
A revisão das tasks 32 a 34 achou estes erros no fosso e no lago. Parte deles já existia nos túneis, mas os mapas novos os tornam comuns.

## Comportamentos
1. Quem anda no chão firme, encostado na lateral ou no topo de uma rampa que desce para um buraco, nunca atravessa o piso. O piso aceita quem está até 0,45 m abaixo dele (constante com nome em `src/physics.js`).
2. Fora desse caso, a física dá o mesmo resultado de hoje. Quem está no fosso ou no lago continua a sair só por rampa.
3. Granada e molotov sobre um buraco caem até o fundo real e quicam nele. Não param na altura do chão. Fora dos buracos, nada muda.
4. O corpo de quem morre num buraco cai até o chão real sob ele. Não sobe para a altura do chão.
5. O Caçador respeita os buracos: não anda sobre o ar nem sobre a água. Ele dá a volta pelas pontes quando o alvo está do outro lado.
6. Se o alvo está dentro do fosso, do lago ou de um túnel, o Caçador desce pela rampa e o alcança. Depois consegue sair.
7. Na água, o Caçador perde velocidade na mesma proporção que as pessoas.

## Nunca
- Nunca o Caçador fica preso num buraco nem morre no vazio.
- Nunca o cálculo de caminho do Caçador fica mais de 2 vezes mais caro que hoje num mapa sem buraco.

## Onde
`src/physics.js` (1, 2), `src/world.js`, `stepGrenades` (3), `src/player.js` (4), `src/hunter.js` e `src/hunter_navigation.js` (5 a 7).

## Testes
`tests/ground_edges.test.js` (1 a 4) e o arquivo de testes do Caçador que já existe (5 a 7).

## Caçador sem travar o jogo (acrescentado na conferência)
A medição da entrega achou travamentos do host: a primeira rota levava 1,7 s no castelo, e as seguintes 0,35 s.

8. O cálculo de caminho do Caçador é dividido entre passos. Em cada passo ele gasta no máximo cerca de 4 ms de CPU, tanto para montar o grafo como para buscar a rota.
9. Enquanto a rota nova não fica pronta, o Caçador segue a rota atual. Sem rota, ele anda direto para o alvo se o trecho é livre; se não é, ele espera.
10. A primeira rota fica pronta em até 3 s de jogo a 60 passos por segundo, no castelo. As seguintes, em até 1 s.
11. `game.js` passa `mapData` ao `step` do Caçador.
