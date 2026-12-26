# Task 28: explicação das seis armas primárias novas

O arsenal ganha P90, DMR, LMG, Escopeta Automática, Espingarda de Dois Canos e M4 Carabina.

## Como fica
- `src/base_weapons.js` (novo): os valores das seis armas.
- `src/base_weapon_art.js` (novo): a silhueta de cada uma. A mesma arte vira o ícone e o modelo 3D.
- `src/config.js`, `src/textures.js` e `src/reload_visual.js`: só a ligação.

As listas novas seguem o formato de `src/odd_weapons.js`. O arsenal, a votação de banimento e a Roleta de Armas leem as listas gerais, e as armas novas entram sozinhas.

## Escolhas
- A Espingarda de Dois Canos usa a rajada que já existia na Pistola Rajada: `burstCount: 2` e `burstDelay: 0.2`. Um clique gasta 2 munições, e o próximo clique vale 1 s depois.
- A M4 dá 29 de dano, contra 26 da M4A1 Silenciada, e é a automática de bala mais precisa.
- O Gun Game continua com as mesmas 15 armas.

## Abre brecha?
Uma pequena, que já existia na Pistola Rajada. Em arma de rajada, o host aceita um tiro a cada 130 ms, também entre dois cliques. Um cliente alterado atira a Espingarda mais rápido que o normal.
