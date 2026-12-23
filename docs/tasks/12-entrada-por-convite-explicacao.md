# Explicação da task 12: entrada direta pelo convite

Quem abre o link do convite vê só uma janela, com o nome e a aparência. Uma tecla leva a pessoa para a sala.

## Antes e depois
- **Antes:** o link só preenchia o código. A pessoa via as etapas de criar sala e procurava "Entrar".
- **Agora:** a janela "Você foi convidado!" abre direto. "Entrar na sala", ou Enter no nome, conecta.

## Como funciona
`src/invite_entry.js` lê o código do endereço e abre a janela de personagem com a classe `is-invite`. A classe mostra o nome, o visor e as teclas do convite, e esconde as peças do menu.

Um script curto no `<head>` marca a página antes do desenho, para o menu não piscar. Se o jogo não iniciar, a marca sai e o menu aparece.

`src/network/peer.js` tem agora um prazo de 12 s para a entrada inteira. Um erro antes da abertura falha na hora. Uma tentativa abandonada não mexe na nova.

## Escolhas de arquitetura
- A janela de personagem é a mesma do menu. Não há uma segunda prévia 3D.
- O código sai do endereço quando a pessoa sai da sala ou vai para o menu. Recarregar a página durante a partida abre o convite outra vez.

## Sobra algo solto?
Não. O preenchimento antigo do campo de código saiu.

## Abre brecha?
Não. O código e o nome entram por `textContent` e `value`. O jogo só conecta depois da confirmação.

## O que a revisão achou
Um erro de conexão liberava as teclas cedo demais. A segunda tentativa caía quando a primeira terminava. O menu comum já tinha esse defeito, e a correção vale para os dois.

## Provado e não provado
- **Provado:** a suíte inteira, o build e a entrada real pelo link, na sala de espera e no meio da partida.
- **Não provado:** um celular de verdade e duas redes diferentes.
- **Sala cheia:** a pessoa vai para o menu, com o aviso "Sala cheia.".
