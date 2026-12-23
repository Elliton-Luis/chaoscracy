# Task 15: explicação do modo tático "Golpe de Estado", entrega 1

O jogo ganha um modo próprio por rodadas: os Sabotadores instalam o Interferidor, e os Mesários o desligam.

## O problema
- **Antes:** todos os modos tinham renascimento, e a partida acabava pelo relógio.
- **Agora:** quem morre espera a próxima rodada. Vence o time que chega a 7 rodadas, com uma troca de lados depois da sexta.

## Como funciona
### 1. A regra (`src/coup_round.js`)
`CoupRound` guarda a fase, o portador, a ação e o resultado. Ela não conhece rede nem tela, e por isso os testes a executam com um relógio falso. As fases são `prep` (10 s), `live` (105 s), `armed` (40 s) e `over` (5 s).

### 2. Os lugares (`src/coup_places.js`)
Os times nascem nos dois `spawns` mais distantes. As Seções A e B são o par de pontos com distâncias parecidas para os dois times.

### 3. A ligação (`src/coup_controller.js`)
Só o host tem a rodada. O convidado envia apenas se segura a tecla **E**. O host confere vida, posição, movimento e fase.

### 4. O segredo do portador (`src/coup_snapshot.js`)
```js
carrierId: hidden ? null : round.carrierId,   // hidden: quem recebe é Mesário
```
O host envia um estado para cada jogador. O Mesário não recebe o portador, o Interferidor caído nem a ação de instalar.

### 5. A tela
`src/coup_view.js` e `coup_hud.css` mostram o HUD, a barra e as marcas. `src/coup_device_model.js` desenha o aparelho. `src/coup_camera.js` segue um aliado vivo. Depois de 1,5 s, a tela de quem foi eliminado fica sem desfoque e sem vermelho.

## Escolhas
- **Desligado neste modo:** as votações de regra e o relógio da partida.
- **Arsenal:** muda só em `prep`. A escolha das utilitárias é local, e o host não tem como recusar a troca.
- **Mudança em todos os modos:** o host recusa granada de quem está morto.

## Sobra algo solto? Abre brecha?
- **Solto:** nada. A saída da sala limpa o estado, o HUD e as marcas.
- **Brecha antiga que continua:** o host ainda aceita de um convidado `PLAYER_LEFT`, `PLAYER_JOINED`, `DAMAGE` e `MAP_VOTE_START`. Um jogo adulterado poderia remover um inimigo. Isso pede uma task própria.

## Revisão e provas
- A revisão do contrato corrigiu o lugar das Seções antes do código.
- Os testes acharam um laço parado. O navegador mostrou o vazamento do portador, o HUD grande demais e o aparelho pouco visível. Tudo está corrigido.
- `tests/coup_round.test.js` tem 64 testes, e `tests/coup_match.test.js` tem 60. Todos passam.
- O orquestrador jogou no navegador com três jogadores: instalação, desarme, câmera do aliado, troca de lados e fim da partida. Ele adiantou os contadores de rodada e de vitórias.
- **Sem prova:** oito jogadores, duas redes diferentes e o equilíbrio das rodadas com pessoas.
