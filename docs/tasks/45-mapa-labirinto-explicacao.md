# Task 45: explicação do código

## O que mudou no jogo
O mapa 12, "Cidade sobre o Labirinto", tem dois andares inteiros de 100 m. Embaixo há um labirinto de pedra com muros até o teto e 7 salas. Em cima, a 7 m, há uma cidade com praça, igreja, mercado, 26 casas e 3 pontes. São 13 rampas para subir e 10 buracos para cair.

## 1. O traçado: `src/maze_layout.js`
- `LAYOUT` é um desenho em texto. Cada letra vale um quadro de 4 m: `#` é muro, `.` é corredor, `A` a `G` são salas, e as setas são rampas.
- Para mudar o labirinto, mude o desenho. Os muros, a laje e as rampas saem dele.
- `mergeTiles` junta quadros vizinhos em poucos blocos grandes. Isso deixa o mapa leve.
- Não há sorteio: todos os jogadores montam o mesmo mapa.

## 2. O labirinto
- `maze_walls.js`: os muros sobem até a face de baixo da laje (6,5 m), sem fresta. A laje da cidade tem 0,5 m. Pátios e rampas têm parapeito. Os buracos têm um friso vermelho sem colisão.
- `maze_courts.js`: as salas a céu aberto (fonte, ruínas e cisterna com água).
- `maze_vaults.js`: as salas cobertas (cripta, forja e depósito).
- `maze_signs.js`: tochas, cristais e setas. Cada quarto do mapa tem uma cor, e as setas apontam a subida.

## 3. A cidade
- `maze_houses.js`: as casas fechadas e as abertas.
- `maze_landmarks.js`: igreja com torre, monumento, barracas, árvores e pontes.
- `maze_city.js`: onde fica cada peça.
- `maze_map.js`: junta tudo e define nascimentos, Seções do Golpe e o lugar da bandeira. Os times nascem na cidade, ao norte e ao sul.

## 4. Cor e luz: `src/world.js`
- `tint` dá cor a um bloco pelos vértices. Blocos de cores diferentes usam o mesmo material, então o custo de desenho não sobe.
- `glow` usa um material aceso, sem luz de verdade. As tochas não pesam.
- `floorTint` muda a cor do chão. Os outros mapas não usam esses campos.

## 5. Caçador Imortal: `src/hunter*.js` e `src/maze_hunter.js`
- A malha dele só criava pontos em volta do que nasce no chão. `hunterNodes` dá os pontos da cidade.
- `findReachableGoal` agora afasta o alvo nos dois eixos. Num canto entre dois muros, ele antes não chegava. Isso vale para todos os mapas.

## 6. Regras com dois andares: `src/upper_floor.js`
O jogo supunha chão em `y = 0`. O mapa declara `upperFloor: 7`, e três regras passam a olhar os dois andares. Sem esse campo, os outros mapas seguem o código de antes.
- **Nascimento:** `pickTwoFloorSpawn` sorteia o andar em partes iguais e procura até 10 lugares livres nele. Na cidade, o corpo inteiro fica sobre a laje. `HEIGHT_WEIGHT` faz um rival no outro andar contar como mais distante.
- **Zona:** `findZoneSpots` (`src/zone_spots.js`) faz a mesma busca em cada andar. São 24 lugares na cidade e 38 embaixo.
- **Furacão:** ele nasce na altura da laje. `shelterY` protege quem está abaixo dela (`src/hurricane.js`).
- O muro de fora tem 16 m, porque com 12 m dava para subir nele pelos telhados.
- `railSpan` (`src/maze_walls.js`) abre o parapeito nas pontas das pontes.

## 7. Outros arquivos
- `src/coup_cover.js`: o murinho da Seção fica na altura da Seção. Antes ele ficava sempre no chão.
- `src/config.js`, `src/map_visuals.js` e `src/textures.js`: a ligação do mapa, as cores do céu e a miniatura.

## 8. Testes
- `tests/maze_map.test.js` e `tests/maze_checks.js`: caminhos duplos, becos, salas, buracos, subidas, nascimentos, Seções, bandeira e peso.
- `tests/maze_map_hunter.test.js`: o Caçador nos dois andares.
- `tests/maze_rules.test.js`: nascimento, zona e furacão nos dois andares, e a prova de que os outros 11 mapas não mudaram.
- `tests/zone_round.test.js`: cada zona vale no seu andar.
- `tests/arena.test.js`, `tests/coup_cover.test.js` e `tests/map_visuals.test.js` aceitam o mapa 12 e as alturas dele.

## 9. O que ficou perto do limite
O mapa tem 19.258 triângulos, e o limite é 20.000. Na cidade, 19,8% das linhas de visão passam de 30 m, e o limite é 20%. Peça nova pede medida nova.
