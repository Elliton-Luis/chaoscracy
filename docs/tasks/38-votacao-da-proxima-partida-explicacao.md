# Task 38: explicação do código

## O que mudou no jogo
No fim da partida, todos votam no mapa, no modo e nas regras da próxima. O botão "Votar Mapa" saiu. Entraram "Jogar novamente" (todos) e "Começar agora" (só o host).

## 1. A regra: `src/next_match_vote.js`
```js
function leadingOptions(lineCounts) {
  const named = Object.entries(lineCounts).filter(([option, votes]) => option !== ANY_CHOICE && votes > 0);
  const most = Math.max(0, ...named.map(([, votes]) => votes));
  return named.filter(([, votes]) => votes === most).map(([option]) => option);
}
```
- A primeira linha tira "Tanto faz" e as opções sem voto.
- A segunda acha o maior número de votos.
- A terceira devolve todas as opções com esse número. Mais de uma significa empate.

```js
const leaders = leadingOptions(counts[line]);
return leaders.length ? leaders[Math.floor(this.random() * leaders.length)] : this.previous[line];
```
- Se há líderes, o host sorteia um deles. Com um líder só, o sorteio devolve sempre esse líder.
- Se ninguém escolheu nada, vale o que a partida anterior usava.

```js
const objective = lacksTeamSeats(chosen, presentCount) ? 'deathmatch' : normalizeMatchObjective(roomMode, chosen);
```
- Golpe de Estado com mais de 8 pessoas vira Mata-mata.
- Nos outros casos, `normalizeMatchObjective` decide. Ela já trocava CTF por Mata-mata em FPS.

## 2. A rede e o tempo: `src/next_match_controller.js`
```js
receiveCast(playerId, choice) {
  if (!this.vote || !this._voterIds().includes(playerId)) return;
```
- Só o host tem `vote`. Voto fora da votação, ou de quem não está na partida, não faz nada.

```js
const endsAt = this.completeSince === null
  ? this.deadline : Math.min(this.deadline, this.completeSince + ALL_VOTED_WAIT_MS);
```
- O prazo normal é de 25 s.
- Se todos votaram nas três linhas, o fim passa para 3 s depois, sem nunca passar do prazo normal.

```js
startNow() {
  if (!this.vote) return;
  const result = this.vote.result(this._voterIds().length);
  this.reset();
  this.game._hostPlayNextMatch(result);
}
```
- `reset` apaga a votação antes de a partida começar. Um segundo clique para na primeira linha, e só uma partida começa.

## 3. A troca de partida: `src/game.js`
```js
this._applyRoomMode(roomMode);
this._matchObjective = normalizeMatchObjective(this._roomMode, objective);
this.teams.retarget(this._matchObjective, [...this._ruleVoters()]);
if (map === 'other') {
  this._hostRematchToMapVote();
  return;
}
```
- O host aplica as regras, depois o modo, depois os times.
- "Outro mapa" abre a votação de mapa que já existia.
- "Mesmo mapa" segue adiante: desmonta o mundo e começa a partida.

```js
if (this.isHost && !this.players.has(peerId) && this.teams.isOutsider(peerId)) return;
```
- Antes, quem estava sem time e saía não era removido. Agora só a pessoa que a sala recusou é ignorada.

`_enterMatch` apagava o código da sala. Agora ele guarda o código, e a partida seguinte da mesma sala continua com ele.

O convidado descobria o modo da sala pela letra do código. Agora cinco mensagens levam `roomMode`, e `_applyRoomMode` aceita só um valor que existe em `ROOM_MODES`.

## 4. Os times: `src/team_controller.js`
```js
if (previous?.madeForCoup && !needsTeams) previous = null;
const size = TEAM_SIZES.find((option) => option >= (previous?.size ?? 0) && option * 2 >= playerIds.length);
```
- Os times que o Golpe criou numa sala individual somem quando o modo muda.
- O tamanho do time nunca diminui, e sobe até caber todos. Se nem 4 contra 4 basta, `size` fica vazio e a partida começa sem times.
- `benched` guarda os times enquanto o modo não usa times, como no Gun Game.

## 5. A tela: `src/next_match_view.js`, `index.html`, `urna_windows.css`
O painel monta uma vez e depois só troca os números. Assim o foco do teclado não se perde. Se o host sai, `hostLeft` fecha o painel, para o contador e escreve "O host saiu.".

## 6. Testes
- Novos: `next_match_vote`, `next_match_match` e `next_match_teams`, com a sala falsa em `next_match_room.js`.
- Os testes antigos com jogo falso ganharam um `nextMatch` vazio. Nenhuma conferência deles mudou.
- `base_weapons.test.js`: os 8 testes da Dois Canos agora esperam 2 tiros no pente.

## 7. O que ninguém conferiu
- Uma partida jogada por pessoas em rede real.
- Numa simulação com 3 navegadores, a partida seguinte levou 22 s para começar. As duas simulações seguintes não repetiram isso, e a causa não é conhecida.
