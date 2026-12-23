# Task 24: explicação da espada "Lasca de Ouro"

O arsenal ganha uma espada dourada de cabo preto, com lascas na lâmina e um poder de dano em área.

## Como funciona
### 1. O dano (`src/golden_sword.js`)
```js
return Math.round(skill.damage - (skill.damage - skill.edgeDamage) * (distance / skill.radius));
```
O dano é 70 no centro e cai em linha reta até 35, a 4,5 m.

### 2. O host decide
`resolveGoldenBurst` procura os alvos e calcula o dano só no host. Ele não usa a lista que o convidado envia. O poder não atravessa parede e não atinge aliados.

### 3. A espera
Depois de um acerto, a espera é de 7 s. Se o poder não acerta ninguém, ela cai para 2 s. O host aceita o poder até 300 ms antes, por causa do atraso da rede, e envia a espera certa ao convidado.

### 4. O desenho
O modelo e o ícone usam a mesma arte, feita para o jogo: lâmina larga de um gume, quatro lascas, ponta em diagonal e guarda de seis lados.

## Escolhas
- **Golpe comum:** 40 de dano. Na cabeça, ele elimina de uma vez, como as outras armas brancas. O poder não faz isso.
- **Golpe comum em rede:** o host confere a distância, a parede e o intervalo entre golpes.
- **Gun Game:** a espada fica fora, porque a lista dele só usa a faca.

## Sobra algo solto? Abre brecha?
As outras armas brancas não mudam. O host ainda não faz nelas a mesma conferência de distância e parede.

## Provas
- `tests/golden_sword.test.js` tem 47 testes, e todos passam.
- A revisão achou dois erros de rede, na espera e no alcance. Os dois estão corrigidos.
- No navegador, com duas pessoas a 2,4 m, a vida caiu de 100 para 49, como a regra calcula.
- **Sem prova:** duas redes diferentes e mais de dois jogadores.
