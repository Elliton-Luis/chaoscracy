# Task 12: entrada direta pelo link de convite

Pedido do usuário (2026-12-23): "ao ser chamado por um link ele deve entrar na sala direto, só aparecendo um pop up de escolher o nome e a skin, vamos evitar confusão".

## Hoje
O link `?room=CODIGO` só preenche o campo do código. O convidado vê as etapas de criar sala e precisa achar "Entrar".

## Comportamentos
1. Com `?room=` ou `?sala=` no endereço, o jogo abre direto a janela de convite. O menu e as etapas não aparecem.
2. A janela de convite é a janela de personagem (`#customize-overlay`), com a classe `is-invite`. O título é "Você foi convidado!", e o visor mostra o código da sala. O campo "Seu nome" fica no topo, com o nome salvo. As abas de aparência e a prévia 3D funcionam como hoje.
3. Há uma tecla verde "Entrar na sala" e uma tecla branca "Ir para o menu". "Cancelar" e "Salvar" não aparecem.
4. "Entrar na sala", ou Enter no campo do nome, salva o nome e a aparência e entra na sala do link. O próximo passo é a sala de espera, ou a partida que já começou, como hoje. Nome vazio vira "Jogador".
5. Durante a conexão, a tecla fica desativada e a janela mostra "Conectando à sala CODIGO...". Um segundo clique ou Enter não cria outra conexão.
6. Se a entrada falhar, a janela continua aberta, com o erro visível, a prévia 3D ligada e a tecla ativa para tentar de novo. O nome e a aparência escolhidos continuam.
7. "Ir para o menu" fecha a janela, tira o código do endereço (`history.replaceState`) e abre o menu normal, com o campo de código vazio. O nome e a aparência escolhidos ficam salvos.
8. Quem entrou e depois sai da sala vê o menu normal, e o código sai do endereço. Recarregar a página durante a sala ou a partida abre a janela de convite outra vez.
9. Sem código no endereço, nada muda: o menu e a janela de personagem ficam como hoje.
10. O botão de copiar link da pausa usa `createRoomInviteUrl`, como o da sala de espera.
11. A janela cabe em 1280 × 720 e em 960 × 540 sem esconder a tecla verde. Em 420 × 800, a tecla verde fica visível sem rolar. O foco inicial vai para o campo do nome, com o texto selecionado, só em tela com mouse (em toque, o teclado cobriria a tela).

## Nunca
- Nunca o jogo conecta antes de o convidado confirmar.
- Nunca o código do link ou o nome entra como HTML.
- Nunca a janela de personagem aberta pelo menu mostra as peças do convite.

## Interface fixa
```html
<input id="invite-name" maxlength="16">  <p id="invite-status" role="status">  <span id="invite-room-code">
<button id="btn-invite-join">  <button id="btn-invite-menu">
```
```js
// src/invite_entry.js
new InviteEntry({ ui, location, history })  // lê o código com roomCodeFromSearch
invite.active                      // true enquanto a janela de convite vale
invite.code
invite.open()                      // chamado por Game depois de ligar as ações da tela
invite.setBusy(busy, message, isError)     // UI.setMenuBusy repassa quando active
invite.leaveToMenu()               // comportamento 7
invite.clearAddress()              // tira room e sala do endereço, mantém os outros parâmetros
```
Peças novas ficam escondidas por `.hidden` ou pela falta de `is-invite`. O nome usa o mesmo perfil salvo (`_saveProfile`) e o mesmo `#player-name`.

## Testes
`tests/invite_entry.test.js`, no modelo de `tests/menu_steps.test.js`, com elementos falsos. Um teste por comportamento, menos o 11, que o orquestrador vê no navegador.
