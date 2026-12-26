# Task 43: explicação do código

## O que mudou no jogo
- **DMR:** mirar mostra a tela de luneta da Sniper e esconde a arma. O zoom, a sensibilidade e o dano são os mesmos.
- **Outras 8 armas** desciam pouco ao mirar e tampavam o centro: P90, LMG, Escopeta Automática, Buraco de Bolso, lançador de cola, facas de arremesso, pistola remota e pistola de sobrecarga. Agora elas ficam logo abaixo da mira.
- **Camuflagem Óptica:** o botão direito causava um erro. Agora mostra o estado da camuflagem.

## 1. A luneta da DMR: `src/base_weapons.js` e `src/game.js`
```js
hasScope: true, aimSensitivity: 0.62,
```
- `hasScope` liga a tela de luneta e esconde o modelo. A Sniper já usa esse caminho.
- `hasScope` também baixava a sensibilidade para 0,35. `aimSensitivity` mantém os 0,62 que a DMR tinha.

```js
(this.weapon.config.aimSensitivity ?? (this.weapon.config.hasScope ? 0.35 : 0.62))
```
- Se a arma tem valor próprio, vale ele. Se não, vale a regra de antes.

## 2. A altura das outras armas: `src/aim_pose.js`
```js
height = Math.min(height, -CLEAR_SCREEN_FRACTION * screenHeightAtUnitDepth * depth - point.y);
```
- A função passa por todos os pontos do modelo. Para cada um, calcula a altura em que ele fica 3,1% da tela abaixo do centro, no zoom daquela arma.
- Ela guarda a menor altura. Modelo baixo fica onde estava (`AIM_HEIGHT`). Modelo alto desce só o necessário.
- O cálculo roda uma vez, quando a pessoa troca de arma, e não a cada quadro.
- Não há lista de armas. Uma arma nova e alta desce sozinha.

`src/player.js` usa esse valor no lugar do número fixo `-0.145`.

## 3. Camuflagem Óptica: `src/game.js`
`local.cloakUntil` virou `this.localPlayer.cloakUntil`. A variável `local` não existia naquele trecho.

## 4. Testes
`tests/aim_view.test.js` (novo) monta a câmera real com cada arma de tiro e prova que nada cobre o centro. Ele confere também que a luneta some ao recarregar, trocar, morrer, pausar ou soltar a mira.

## 5. Para observar no jogo
As facas de arremesso descem bastante ao mirar. A lâmina aparece, mas o cabo e a mão saem da tela.
