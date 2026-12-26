# Task 44: rampas com espessura e fundo

## Objetivo e porquê
Pedido do usuário, 2026-12-26: "além das rampas serem mt feias um triangulo voando, debaixo elas são invisiveis o que permite atira em que está em cima".

Causa: `_createRampGeometry` em `src/world.js` desenha uma cunha sem face de baixo. O material tem uma face só, então de baixo a rampa não aparece, e o raio do tiro passa por ela.

## Comportamentos
1. Toda rampa é uma prancha inclinada com 0,3 m de espessura, com as seis faces: em cima, embaixo, os dois lados e as duas pontas. A face de cima fica exatamente onde está hoje.
2. Na ponta baixa, a prancha termina na altura `yLow`, sem furar o piso nem deixar fresta.
3. De baixo, a rampa aparece com textura e luz, e tapa quem está em cima.
4. Um tiro de baixo para cima bate na rampa e deixa marca. Um tiro de cima para baixo também. O mesmo vale para projétil, granada, explosão, raio, linha de visão de regras e do Caçador Imortal, sempre que hoje uma laje os bloqueia.
5. Cada rampa tem acabamento: vigas laterais e, quando o vão embaixo passa de 1,5 m, apoios até o piso ou a laje de baixo. O apoio não ocupa a passagem: fica rente às bordas da rampa. Rampa que se apoia em duas lajes, sem piso perto embaixo, não ganha apoio comprido solto no ar.
6. O acabamento combina com o material: madeira, metal, pedra e gelo não ficam iguais.
7. Quem anda por baixo da rampa continua a passar onde passa hoje, e quem sobe não sente diferença.

8. `hasLineOfSight` (`src/physics.js`) passa a considerar a prancha da rampa. O dano em área que hoje atravessa uma laje (foguete, granada) continua a atravessar a rampa: mudar isso é balanceamento e fica fora desta task. Fogo, cola, puxão, raio, golpe, mira automática, Companhia e Caçador Imortal não atingem quem está do outro lado. As chamadas de hoje recebem só os `colliders`: a lista que `World.getColliders()` devolve leva as rampas numa propriedade `ramps`, e a função lê essa propriedade. Os itens da lista não mudam. A navegação do Caçador usa lista própria, sem rampas, e continua igual. Olho ou alvo encostado na face de cima (até 0,05 m) não conta como tapado.

## Nunca
- Nunca muda a altura da rampa na física, nem os `colliders` ou os dados dos mapas.
- Nunca o acabamento passa da superfície de cima ou da largura da rampa em mais de 0,05 m, atravessa bloco vizinho de modo visível ou pisca com ele.
- Nunca um mapa passa de 200 draw calls ou 20.000 triângulos. Peças iguais de rampa se juntam numa malha por material.
- Nunca a marca de tiro fica no ar.

## Onde
`src/ramp_geometry.js` (novo): a geometria, sem depender de `World`. `src/physics.js`: a linha de visão. Em `src/world.js`, só a ligação, e sai `_createRampGeometry`.

## Testes
`tests/ramp_geometry.test.js` (novo).

## Acréscimo de 2026-12-26
Pedido do usuário: "deixe a rampa mais bonita, esse triangulo solto sem conexão tá mt feio, deixe a parte de baixo angulada também".
9. A ponta alta e a ponta baixa ficam ligadas ao piso ou à laje, sem fresta visível, com travessa de lado a lado na junção de cima. Folga de até 0,6 m se fecha só no desenho.
10. A viga lateral tem de 0,35 a 0,6 m de altura e afina até o piso na ponta baixa, sem dente. O apoio tem 0,22 m ou mais.

## Acréscimo: o vão embaixo é passagem de verdade
A prancha deixou o vão aberto para a vista e para o tiro, mas a física ainda trata a rampa como cunha cheia. Isso cria uma parede invisível. Este acréscimo vale mais que o comportamento 7 no que toca ao vão.
11. Quem cabe embaixo da prancha (topo da cabeça abaixo do fundo dela) anda ali livremente, pelos lados e por trás. A altura do corpo é a que a física já usa contra os blocos, igual em pé e agachado: agachar não encolhe o corpo neste jogo.
12. Quem anda por baixo em direção à ponta baixa para onde a cabeça toca o fundo. Ele nunca sobe para cima da rampa, nunca é jogado para o outro lado e nunca fica preso: sempre volta por onde veio.
13. Quem pula embaixo bate a cabeça no fundo inclinado e cai. Nunca atravessa para cima.
14. Subir, descer, pular e entrar pela ponta baixa ficam iguais a hoje. A lateral sem altura para passar continua sólida.
15. O Caçador Imortal continua a alcançar os mesmos lugares e não fica preso embaixo de uma rampa.
A altura da face de cima e os dados dos mapas não mudam. Os apoios continuam sem colisão, porque ficam finos e rentes às bordas.
