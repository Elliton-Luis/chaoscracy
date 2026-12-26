# Task 47: porta leste do galpão da Fundição

## Objetivo e porquê
Pedido do usuário, 2026-12-26: "sim, corrige os dois". O primeiro defeito: em `sky_foundry`, a rampa `climb(-44.4, -52, -36, '+z')` (`CLIMBS` em `src/foundry_layout.js`) passa a 0,35 m da porta leste do galpão centrado em (-52, -50) e a tapa. A porta ocupa z de -51,6 a -48,4, com a parede em x de -45,25 a -44,75.

O segundo defeito, o Caçador Imortal que para no porto, não existe: o alvo do teste ficava em z = 52,5, dentro do muro externo (o mapa acaba em z = 51). Com alvos dentro do mapa, ele chegou em todas as perseguições. Não há código a mudar.

## Decisão
A rampa vai 1,5 m para leste: `climb(-42.9, -52, -36, '+z')`, x de -42,9 a -40,3. Com 1,7 m, um painel do muro do pátio sumiria. Fica um corredor de 1,85 m entre a parede do galpão e a rampa. O comprimento, a altura e o piso de destino (x de -48 a -38, z de -36 a -26) não mudam. A abertura do guarda-corpo segue a rampa. A rampa do lado leste (`41.8`) fica onde está, porque lá não há porta.

## Comportamentos
1. Um jogador em pé sai pela porta leste do galpão (-52, -50), sem pular, e chega ao pátio dos dois lados: ao norte (z menor que -53) e ao sul (z maior que -43). O caminho inverso também passa.
2. As outras portas dos dois galpões de `sky_foundry` continuam a dar passagem.
3. Quem sobe reto pela rampa chega ao piso de 8 m sem pular, e o guarda-corpo não tapa a chegada nem deixa abertura no lugar antigo.
4. O Caçador Imortal passa pela porta leste e continua a alcançar os lugares que já alcançava.
5. No porto (`cargo_dock`), o Caçador alcança alvos fora da porta sul do galpão, a partir de dentro e do mezanino (alvos com z até 50,5).

## Nunca
- Nunca outra rampa ou outro obstáculo muda de lugar, fora o guarda-corpo que segue a rampa.
- Nunca a rampa sobrepõe outra peça.
- Nunca o mapa passa de 200 draw calls ou 20.000 triângulos.

## Testes
`tests/foundry_shed_door.test.js` (novo). Os retratos exatos de `sky_foundry` (como `spawns` em `tests/maze_rules.test.js`) podem mudar, só por causa desta rampa. O subagente de testes prova a causa antes de trocar o valor.
