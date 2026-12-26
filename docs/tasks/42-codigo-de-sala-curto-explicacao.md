# Task 42: explicação do código

## O que mudou no jogo
O código da sala passou de 8 caracteres (`D-ABC234`) para 5 (`K7PM4`). O campo aceita minúsculas, espaços e traços. Quem tem a página aberta precisa recarregá-la.

## 1. Criar e ler o código: `src/network/protocol.js`
```js
export function parseRoomCode(rawCode, length = 5) {
  const code = rawCode.replace(/[\s-]/g, '').toUpperCase();
  if (code.length !== length || [...code].some((char) => !CODE_CHARS.includes(char))) {
    throw new Error(`Use o código completo, com ${length} caracteres, como K7PM4.`);
  }
  return code;
}
```
- A primeira linha tira espaços e traços e passa tudo para maiúsculas.
- A condição recusa tamanho errado ou caractere fora da lista. O código antigo cai aqui, porque tem 7 caracteres sem o traço.

`generateRoomCode` sorteia 5 caracteres entre 32. São 33,5 milhões de combinações. A letra do modo saiu, e `ROOM_MODES` perdeu o campo `prefix`.

## 2. Código já em uso: `src/network/peer.js`
```js
if (!settled && err.type === 'unavailable-id' && attempt < ROOM_CODE_ATTEMPTS) {
  peer.destroy();
  this._openRoomPeer({ mode, attempt: attempt + 1, resolve, reject });
  return;
}
```
- Se o servidor de conexão diz que o código está em uso, o host fecha a conexão e sorteia outro.
- São no máximo 5 tentativas no total. Depois da quinta, aparece o erro de antes.
- Outro tipo de erro não repete.

`if (this.peer !== peer) return;` abre cada evento. Uma conexão descartada não age mais. Por isso, sair no meio não abre uma sala depois.

## 3. O modo da sala no convidado: `src/game.js` e `src/ui.js`
```js
// O modo é do host: fica vazio até a primeira mensagem dele.
this._roomMode = null;
```
- Antes, o convidado lia o modo na letra do código. Agora ele espera o valor do host, que chega na primeira mensagem.
- Enquanto o valor não chega, `_roomTitle` mostra só o código, sem afirmar um modo.

## 4. Testes
- `tests/room_code.test.js` (novo): 25 testes, com conexão falsa para o código em uso, a saída no meio e os outros erros.
- Os testes antigos passaram ao formato novo. A prova do modo pela letra virou prova do modo pelo host.

## 5. O que se sabe de ruim
- Um link escrito à mão com traço (`?room=k7p-m4`) entra na sala, mas a janela de convite mostra o traço.
- `src/network/peer.js` tem 249 linhas, acima do limite de 200. Já passava antes.
- Ninguém testou com duas pessoas em rede real.
