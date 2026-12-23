# Task 22: explicação das roupas neutras e da cor dos detalhes

As peças comuns ficam neutras, e a pessoa escolhe também a cor dos detalhes.

## O problema
- **Antes:** as polos tinham um cinto marrom e calça verde. O gorro tinha três cores. Listras, bolsos e flores tinham cor fixa.
- **Agora:** as polos não têm cinto, e a calça delas é cinza. O gorro tem uma cor só. A fileira "Detalhes" muda a cor do resto.

## Como funciona
### 1. As vagas de cor (`src/piece_colors.js`)
A lista de vagas ganha `outfitTrim` e `pantsTrim`. As duas passam pela mesma conferência das outras vagas, no perfil salvo e na rede. Um perfil antigo, sem elas, recebe `original`.

### 2. O detalhe sem cor escolhida
Se a calça tem cor e o detalhe está em `original`, o detalhe usa a cor da calça com 70% do brilho. A gola da polo lisa usa 85%. A listra das outras polos mantém a cor original.

### 3. A camisa lisa (`camisa_lisa`)
A manga cobre a metade de cima do braço. O resto do braço usa a pele que o boneco mostra, com `skinInUseHex`.

### 4. As fileiras (`src/color_row.js` e `urna_windows.css`)
As 20 cores cabem em uma linha acima de 700 px de largura. No celular, os quadradinhos continuam maiores, para o toque. A fileira "Detalhes" fica desativada nas peças sem detalhe para pintar.

## Escolhas
- **Fardas, terno e fantasias não mudam:** o detalhe define a peça.
- **O gorro mantém a forma:** só as cores mudaram.

## Sobra algo solto? Abre brecha?
- **Áreas de acerto:** não mudam.
- **Rede:** um valor inválido nas vagas novas vira `original`.

## Revisão e provas
- A revisão aprovou a task. As três sugestões dela entraram: a pele no ícone da camisa e dois testes.
- O orquestrador viu dez combinações no navegador e mediu as fileiras em três tamanhos de tela.
- **Sem prova:** as peças numa partida em rede com outras pessoas.
