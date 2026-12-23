# Tasks 14, 16 e 17: explicação das roupas novas

O personagem ganha a polo branca, cinco acessórios e uma aba "Calças" com oito opções.

## O problema
- **Antes:** a calça vinha presa à roupa, e havia poucas peças comuns.
- **Agora:** a calça é uma escolha separada. "Da Roupa" mantém o visual de antes, e é o padrão.

## Como funciona
### 1. A escolha da calça (`src/leg_wear.js`)
`resolvePantsId` aceita só um texto que seja uma chave do catálogo. Qualquer outro valor vira `none`. O perfil salvo (`src/ui.js`) e a rede (`src/player.js`) usam a mesma função.

### 2. O desenho das pernas (`src/leg_wear.js`)
`createLegPivots` monta as duas pernas, com o tecido, os detalhes e o calçado. Os shorts mostram a perna no tom de pele. Com a roupa de frango, a perna segue o amarelo da fantasia.

### 3. Os acessórios (`src/cosmetic_accessories.js`)
Este arquivo desenha a polo, o fone, a bandana, a mochila, os óculos redondos e o gorro de ursinho. O `src/player.js` só chama as funções.

## Escolhas
- **Arquivos novos:** `src/player.js` já passa de 1500 linhas, então os desenhos ficam fora dele.
- **Peças cobertas somem:** os botões da polo, com os quatro coletes de placa, e os óculos redondos, com a máscara do Jason.
- **Desenho próprio:** as peças são roupas comuns, sem personagem nem marca.

## Sobra algo solto? Abre brecha?
- **Áreas de acerto:** não mudam. Nenhuma peça dá vantagem.
- **Mensagem malformada:** a task 18, no mesmo commit, faz a conferência única de todos os campos da aparência.

## Revisão e provas
- A revisão achou um erro: `pants: ['none']` pela rede deixava as pernas brancas. A correção está no item 1.
- `tests/leg_wear.test.js` tem 33 testes, e `tests/new_cosmetics.test.js` tem 34. Todos passam.
- Onze mutantes das calças morreram.
- O orquestrador viu as peças e os ícones no navegador.
- **Sem prova:** as peças numa partida com outros jogadores.
