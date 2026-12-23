# Task 23: explicação do queixo fendido

A aba "Rosto" ganha o "Queixo Fendido": um queixo um pouco saliente, com uma covinha no meio.

## Como funciona
- **Desenho:** a malha fica em `src/cosmetic_accessories.js`. O sulco usa a pele com 70% do brilho.
- **Cor:** a peça usa `skinInUseHex`, então segue o tom, a cor da paleta ou o amarelo da roupa de frango. A fileira de cores fica desativada.

## Escolhas
- O queixo some com as máscaras e com o Casaco Pesado, porque essas peças cobrem o lugar dele.
- A aba "Rosto" aceita uma peça por vez. O queixo não combina com a barba.

## Sobra algo solto? Abre brecha?
Não. A malha de acerto não muda, e a escolha passa pela mesma conferência das outras peças.

## Provas
`tests/cleft_chin.test.js` tem 17 testes, e todos passam. O orquestrador viu a peça no navegador, em pele clara e escura.
