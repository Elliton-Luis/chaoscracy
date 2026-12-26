# Task 45: mapa novo, a cidade sobre o labirinto

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "adicione um mapa 100% maze, muros bem altos mesmo acima dos muros tem uma baita estrutura, um mundo normal quase, faça algo interessante". Ele escolheu "Cidade sobre o labirinto": em cima, ruas, praça, casas e pontes; embaixo, corredores de pedra escuros; rampas para subir e buracos para cair.

## Decisões
- `id`: `maze_city`. Nome: "Cidade sobre o Labirinto". É o mapa 12, no fim de `PLAYABLE_MAP_IDS`.
- Tamanho: 100 m de lado. O labirinto fica no chão (`y` = 0). O piso da cidade fica a 7 m.
- O traçado é fixo e escrito no código. O host e os convidados montam o mesmo mapa: nada de sorteio.

## O labirinto (embaixo)
1. Ele ocupa toda a área do mapa. Os muros vão do chão até o piso da cidade, sem fresta: ninguém vê nem passa por cima deles.
2. Os corredores têm de 3 a 4,5 m de largura. Há curvas, cruzamentos, voltas fechadas e no máximo 8 becos sem saída, cada um com até 8 m.
3. De qualquer corredor a qualquer outro há 2 caminhos ou mais. Fechar um só ponto não separa o labirinto, fora os becos.
4. Há de 5 a 8 salas de 8 m ou mais, cada uma com aparência própria: poço de luz com fonte, cripta com colunas, depósito, cisterna com água rasa, ruína com raízes, forja.
5. É escuro, mas se enxerga um adversário a 20 m. Tochas e cristais de cor marcam as regiões: cada quarto do mapa tem uma cor, para a pessoa saber onde está.
6. Setas ou faixas de cor no muro apontam para a subida mais próxima.

## A cidade (em cima)
7. Ela cobre de 60% a 80% do mapa. Tem uma praça central com monumento, ruas de 4 a 7 m, 12 casas ou mais (6 ou mais em que se entra, com telhado colorido), um mercado com barracas, uma igreja ou torre de relógio com 20 m ou mais acima do piso, e árvores.
8. Há 3 pontes ou mais sobre vãos abertos de onde se vê o labirinto.
9. Há de 8 a 12 buracos de 3 a 6 m: poços, ruas desabadas e pátios. Cada um tem borda visível, e quem cai chega vivo a um corredor ou sala.
10. As casas e os muros da cidade dão cobertura: em cima, no máximo 20% das linhas de visão passam de 30 m.

## Ligação entre os dois
11. Há 8 rampas largas ou mais do labirinto à cidade, espalhadas. De qualquer ponto do labirinto, a subida mais próxima fica a 35 m de caminho ou menos.
12. De qualquer ponto alcançável se chega a qualquer outro a pé, com ou sem queda. Nenhum lugar prende a pessoa.

## Regras do jogo
13. Os nascimentos dos times ficam na cidade, em lados opostos, com cobertura a até 8 m e sem um ver o outro. Os outros nascimentos se dividem entre os dois andares.
14. Mata-mata, times, bandeira, zona, Golpe de Estado, espada e os outros modos funcionam. Há 20 pontos ou mais em `findZoneSpots`, e a bandeira tem lugar livre.
15. `coupSites` próprios: um na praça, atrás de um murinho, e outro numa sala do labirinto. Valem as distâncias da task 41, medidas pelo caminho a pé.
16. O Caçador Imortal chega ao jogador parado nos dois andares. O passo dele fica em 16 ms ou menos em 99% dos casos.
17. Granada, foguete, corpo caído, item e marca de tiro ficam no piso certo: o que cai na cidade não atravessa para o labirinto, fora pelos buracos.

## Aparência
18. Perfil visual próprio em `src/map_visuals.js`: fim de tarde quente na cidade, frio e escuro embaixo. O par de céu e destaque é diferente dos outros mapas.
19. Miniatura própria em `src/textures.js`: a cidade em cima e o labirinto em corte embaixo.
20. O mapa aparece na escolha de mapa, na votação e no menu, como os outros.

## Nunca
- Nunca mais de 200 draw calls ou 20.000 triângulos, com o acabamento das rampas.
- Nunca blocos sobrepostos acima de 0,05 m nos três eixos, nem faces no mesmo plano que piscam.
- Nunca uma luz dinâmica por tocha: use material aceso e cor de vértice.
- Nunca mudança nos outros mapas.
- Nunca arquivo novo com mais de 200 linhas ou função com mais de 40.

## Onde
`src/maze_*.js` (novos): traçado, muros, salas, cidade, casas e montagem. Reuse `src/map_blocks.js`, `src/lookout_tower.js` e `src/castle_geometry.js`. Nos arquivos que já existem, só a ligação do mapa novo.

## Testes
`tests/maze_map.test.js` (novo), com `tests/map_sightlines.js`. Os testes que contam 11 mapas passam a contar 12.

## Acréscimo da revisão (2026-12-26): regras com dois andares
O mapa declara `upperFloor: 7`. Sem esse campo, tudo fica igual a hoje nos outros mapas, inclusive a sequência de sorteio.
21. **Nascimento sorteado** (`getRandomSpawnPoint`): os pontos se dividem entre os dois andares, de 40% a 60% em cada. Na cidade, o corpo inteiro fica sobre a laje, longe da borda, e fora de casas fechadas. A distância aos rivais conta a altura: um rival no outro andar pesa menos que um no mesmo corredor. Este item troca, no comportamento 13, os lados opostos por time: como nos outros mapas, só o Golpe usa lados fixos.
22. **Zona** (`findZoneSpots`): há 10 lugares ou mais na cidade, a céu aberto, com o círculo inteiro sobre a laje e ligados a pé aos nascimentos, e 10 ou mais embaixo. Quem está no outro andar não conta. O marcador aparece na altura certa.
23. **Furacão** (`setHurricane`): nasce na cidade, na altura da laje, num lugar livre. Quem está no labirinto coberto não é puxado.
24. O muro externo tem 16 m: ninguém sobe nele.
O meteoro continua a cair na superfície mais alta: o labirinto coberto protege, como um telhado.
