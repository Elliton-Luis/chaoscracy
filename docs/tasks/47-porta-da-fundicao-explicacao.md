# Task 47: explicação

Esta task abre a porta leste de um galpão da Fundição Celeste, que uma rampa tapava.

## O problema, antes e agora
A rampa ficava a 0,35 m da parede do galpão, e ninguém saía por ali. Agora há um corredor de 1,85 m entre a parede e a rampa.

## O código
`src/foundry_layout.js`, em `CLIMBS`:
```js
climb(-42.9, -52, -36, '+z'), // antes -44.4: a borda oeste da rampa vai 1,5 m para leste; comprimento e altura iguais
```
A abertura do guarda-corpo sai da mesma lista, por isso segue a rampa sem outra mudança.

## Escolhas
- Com 1,7 m, a margem da rampa tocava um painel do muro do pátio, e o mapa o retirava. Com 1,5 m, o painel fica.
- A rampa do lado oposto não mudou, porque lá não há porta. O mapa perde essa simetria.

## O Caçador Imortal no porto
A revisão da task 46 apontou uma parada dele no porto. O alvo ficava em z = 52,5, dentro do muro externo. Com alvos dentro do mapa, ele chegou em todas as 4.114 perseguições. Não havia defeito, e nenhum código mudou.

## Sobra algo solto? Abre brecha?
Só a rampa e as duas peças do guarda-corpo dela mudaram. Nenhum nascimento cai dentro de peça ou rampa.

## Provas
`tests/foundry_shed_door.test.js`: jogador e Caçador reais passam pela porta. No código antigo, 12 testes falham. A suíte completa passou: 2910 de 2910. As fotos mostram a porta livre.
O retrato `spawns` de `sky_foundry` mudou, porque um ponto que caía na margem da rampa antiga agora é aceito.

## Sem prova
O usuário pediu para finalizar, e a revisão separada não aconteceu. Ninguém jogou uma partida real.
