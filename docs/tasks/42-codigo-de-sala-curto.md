# Task 42: código da sala com 5 caracteres

## Objetivo e porquê
Pedido do usuário, 2026-12-26: "seria possivel reduzir o tamanho do código que é passado para outro player?" e "coloque 5 caracteres". O código passa de `D-ABC234` (8) para `K7PM4` (5).

## Decisões
- A letra do modo e o traço saem. O modo da sala vem do host, no campo `roomMode` que `WELCOME` e as outras mensagens já levam (task 38).
- Os caracteres continuam os mesmos 32, sem `I`, `O`, `0` e `1`.
- O código antigo deixa de valer. As salas vivem pouco, e todos recarregam a página.

## Interface fixa
```js
// src/network/protocol.js
generateRoomCode(length = 5) // => 'K7PM4'
parseRoomCode(rawCode, length = 5) // => 'K7PM4', ou lança Error
// src/config.js: NETWORK.CODE_LENGTH = 5
```
`PeerNetwork.createRoom(mode)` continua a devolver `{ roomCode, peerId, mode }`. `joinRoom(code)` devolve `{ roomCode, peerId, hostPeerId }`, sem `mode`.

## Comportamentos
1. O código novo tem 5 caracteres da lista, no host, na sala, na partida, na pausa, no convite e no link `?room=`.
2. O campo de entrada aceita minúsculas e espaços ou traços em qualquer lugar (`k7p-m4`, ` k7 pm4 `). O campo não corta um código colado com espaços.
3. Código com tamanho ou caractere errado mostra: "Use o código completo, com 5 caracteres, como K7PM4." O código antigo mostra a mesma mensagem.
4. Se o código sorteado já está em uso no servidor de conexão (erro `unavailable-id`), o host sorteia outro, até 5 tentativas, sem mostrar erro. Depois da quinta, vale o erro de hoje. Outro tipo de erro não gera nova tentativa.
5. O convidado mostra o modo certo (Democracia, Caos ou FPS) na sala e na partida, com o valor que o host envia. Antes de o valor chegar, a tela não afirma um modo errado.
6. Sem `roomMode` válido na mensagem, o convidado mantém o último modo recebido.
7. Os textos de exemplo e de ajuda (`index.html`, `README.md`, mensagens) mostram o formato novo.

## Nunca
- Nunca o host fica com dois `Peer` abertos depois de uma nova tentativa.
- Nunca "Sair" ou cancelar durante a nova tentativa abre uma sala depois.
- Nunca o convidado decide o modo da sala.

## Onde
`src/network/protocol.js`, `src/network/peer.js`, `src/config.js` (só `CODE_LENGTH`), `src/game.js`, `src/ui.js`, `src/invite_entry.js`, `index.html`, `README.md`.

## Testes
`tests/room_code.test.js` (novo) e os testes atuais que usam o formato antigo.
