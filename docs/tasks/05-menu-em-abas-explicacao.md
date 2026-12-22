# Explicação da task 05: menu inicial em abas

A task divide o menu inicial em passos para criar uma sala.

## Problema, antes e depois
| Antes | Agora |
|---|---|
| Duas colunas com perfil, armas, sala e objetivo juntos | Três passos: Sala, Modo e Personagem |
| O objetivo era uma lista sem explicação | Cada objetivo é um cartão com uma frase |
| O modo da sala e o objetivo voltavam ao padrão | O menu lembra os dois |

A aba "Times" entra na task 07.

## Como funciona
`src/menu_steps.js` só troca os passos. Ele lê a ordem das abas no HTML:
```js
panel.classList.toggle('hidden', panel.dataset.menuPanel !== stepId); // mostra só o painel do passo
```
`src/ui.js` restaura as escolhas salvas:
```js
// Valor desconhecido ou ausente vira o padrão.
this._checkRadio('room-mode', Object.hasOwn(ROOM_MODES, roomMode) ? roomMode : 'democracy');
```

## Escolhas de arquitetura
- **O nome e o código da sala ficam acima das abas.** Quem recebe um convite não passa pelos passos.
- **`MenuSteps` não conhece o nome dos passos.** Uma aba nova pede só HTML.
- **O teste dos 200 ms da Zona Móvel** agora mede o tempo de CPU, e não o relógio. Antes, ele falhava com a máquina ocupada. O limite não mudou.

## Sobra algo solto?
Não. O `<select>` e o CSS das colunas saíram.

## Abre brecha?
Não. A rede envia os mesmos campos.

## O que a revisão achou
O teclado perdia o lugar quando "Próximo" ou "Voltar" sumia. `Alt` com seta trocava o passo. Os dois casos foram corrigidos e têm teste.

## Provado e não provado
- **Provado:** a suíte inteira, e os três passos no Edge em 1280 × 720 e 420 × 800.
- **Não provado:** Firefox, Safari e toque em celular.
