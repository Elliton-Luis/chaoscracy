# Explicação da task 10: menu e telas em forma de urna

O menu virou uma urna eletrônica em pixel art. As outras telas usam o mesmo visual: votações, sala, armas, personagem, regras, configurações, fim de partida, pausa e hub de armas. O HUD da partida não mudou.

## O que mudou na tela
- O fundo do menu tem desfoque.
- As etapas continuam como abas. A opção escolhida recebe um X de voto.
- Na última etapa, "Criar Sala" ocupa o lugar de "Próximo".
- Verde confirma, laranja volta, branco é secundário e vermelho sai da sala.
- O fim de partida é uma tira de papel impressa.

## Como funciona
A tecla verde troca pela etapa, em `src/menu_steps.js`:
```js
const isLastStep = currentIndex === this.tabs.length - 1;
this.nextButton?.classList.toggle('hidden', isLastStep);
this.finishButton?.classList.toggle('hidden', !isLastStep);
```
As texturas do plástico e da tela nascem no navegador, em `src/menu_textures.js`. Elas só clareiam ou escurecem. A cor vem das variáveis `--urna-*` do CSS.

`src/pixel_emoji.js` redesenha o emoji de cada regra em 24 × 24 pixels e guarda o resultado. A votação se redesenha muitas vezes, e o desenho não se repete.

## Escolhas de arquitetura
- A fonte Jersey 10 fica em `public/fonts`, com a licença OFL. A página não pede nada a outro servidor.
- `menu.css` e `urna_windows.css` passam de 200 linhas. O motivo está no topo de cada um.

## Sobra algo solto?
Não. O CSS antigo do menu saiu de `style.css`.

## Abre brecha?
Não. O texto dos jogadores entra por `textContent`.

## O que as revisões acharam
- O erro de entrada ficava fora da tela no celular.
- "2 x 2" aparecia marcado com os times desligados.
- O placar da tecla Tab perdeu o negrito.
- Em janela de 960 × 540, as opções 3 e 4 da votação ficavam fora da tela.

Os quatro defeitos têm correção.

## Provado e não provado
- **Provado:** a suíte inteira, o build e as fotos em 1280 × 720 e 420 px.
- **Não provado:** Firefox, Safari e toque.
- **Fica a melhorar:** com poucos jogadores, sobra uma área vazia no fim de partida.
