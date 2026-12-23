# Task 24: espada dourada com dano em área

Pedido do usuário (2026-12-23): "adicione uma espada, uma dourada com o cabo preto, a lamina deve ter umas lascas o poder dessa espada é dar um dano em área".

## Decisão
O nome e o formato são próprios do Chaoscracy. A espada não segue o desenho de nenhuma espada de filme, jogo ou animação.

## Comportamentos
1. Arma nova da categoria corpo a corpo: `golden_sword`, "Lasca de Ouro", nome curto "LASCA".
2. Desenho: lâmina larga e reta, dourada, de um gume só, com a ponta cortada em diagonal. O gume tem quatro lascas de tamanhos diferentes. A guarda é uma placa curta de seis lados, e o cabo é preto, com faixas. O modelo aparece em primeira pessoa, nos outros jogadores e no ícone.
3. Golpe comum: 40 de dano, alcance de 2,7 m, 70 golpes por minuto, velocidade de movimento 1,1.
4. Poder "Estouro Dourado": a pessoa bate a espada no chão. Todo inimigo a até 4,5 m, em qualquer direção, sofre dano: 70 no centro, com queda em linha reta até 35 na borda.
5. A espera do poder é de 7 s. Se o poder não acerta ninguém, a espera cai para 2 s, como na marreta.
6. O poder não atravessa parede e não atinge aliados nem o próprio jogador. Na cabeça, ele não elimina de uma vez.
7. O efeito é um anel dourado no chão com lascas que voam, do tamanho da área real. Todos os jogadores o veem.
8. O host confere a arma na mão, a distância, a parede e a espera, e calcula o dano. Ele ignora o valor que o convidado envia.
9. A espada aparece no arsenal, no Gun Game só se a lista dele já usa todas as armas brancas, e segue as regras de arma aleatória como as outras.

## Nunca
- Nunca as outras armas brancas mudam de dano, alcance ou espera.
- Nunca o poder acerta o mesmo jogador duas vezes no mesmo golpe.

## Onde cada peça vai
`src/golden_sword.js` (novo): o modelo, o efeito e o cálculo do dano por distância. Ligações em `src/config.js`, `src/game.js`, `src/player.js` e `src/textures.js`.

## Testes
`tests/golden_sword.test.js` (novo), um teste por comportamento, com host e convidado.
