import assert from 'node:assert/strict';
import test from 'node:test';
import { createFakeDocument, createStorage, installGlobals, isVisible, mountMenu } from './fake_menu_dom.js';

// Import dinâmico: sem o módulo, só os testes de MenuSteps falham.
const stepsModule = await import('../src/menu_steps.js').catch((error) => ({ loadError: error }));

const STEPS = ['room', 'objective', 'teams', 'character'];
const APPEARANCE_KEYS = ['appearance', 'name', 'skinId', 'weaponId'];

const visiblePanels = (menu) => STEPS.filter((id) => isVisible(menu.panel(id)));
const selected = (menu) => STEPS.map((id) => menu.tab(id).getAttribute('aria-selected'));
const withClass = (menu, name) => STEPS.filter((id) => menu.tab(id).classList.contains(name));
const checkedObjective = (menu) => menu.document.querySelector('input[name="match-objective"]:checked')?.value;
const checkedRoom = (menu) => menu.document.querySelector('input[name="room-mode"]:checked')?.value;

test('T-05 comp. 1: ao abrir, o passo é a sala e só o painel dela aparece', (t) => {
  const menu = mountMenu(t);
  assert.deepEqual(visiblePanels(menu), ['room']);
  assert.deepEqual(['objective', 'teams', 'character'].map((id) => menu.panel(id).classList.contains('hidden')), [true, true, true]);
});

test('T-05 comp. 1: as abas estão em #menu-steps, na ordem dos passos', (t) => {
  const menu = mountMenu(t);
  assert.deepEqual(menu.$('#menu-steps').querySelectorAll('[data-menu-step]').map((tab) => tab.dataset.menuStep), STEPS);
});

test('T-05 comp. 2: o clique na aba vai direto a ela; Próximo e Voltar andam um passo', (t) => {
  const menu = mountMenu(t);
  menu.tab('character').click();
  assert.deepEqual(visiblePanels(menu), ['character']);
  menu.$('#btn-menu-back').click();
  assert.deepEqual(visiblePanels(menu), ['teams']);
  menu.tab('room').click();
  menu.$('#btn-menu-next').click();
  assert.deepEqual(visiblePanels(menu), ['objective']);
});

test('T-05 comp. 3: Voltar some no primeiro passo; Próximo some no último e Criar aparece', async (t) => {
  const menu = mountMenu(t);
  for (const [step, expected] of [
    ['room', { back: false, next: true, create: false }],
    ['objective', { back: true, next: true, create: false }],
    ['teams', { back: true, next: true, create: false }],
    ['character', { back: true, next: false, create: true }],
  ]) {
    await t.test(step, () => {
      menu.tab(step).click();
      assert.deepEqual({ back: isVisible(menu.$('#btn-menu-back')), next: isVisible(menu.$('#btn-menu-next')),
        create: isVisible(menu.$('#btn-create')) }, expected);
    });
  }
  // T-10 comp. 2: "Criar Sala" ocupa o lugar de "Próximo" na coluna de teclas.
  assert.equal(menu.$('#btn-create').closest('[data-menu-panel]'), null, '#btn-create fica fora dos painéis');
  assert.equal(menu.$('#btn-create').parentElement, menu.$('#btn-menu-next').parentElement, 'mesma coluna de Próximo');
});

test('T-05 comp. 4: a aba atual é active e selecionada; as anteriores são done', async (t) => {
  const menu = mountMenu(t);
  for (const [step, active, done, aria] of [
    ['room', ['room'], [], ['true', 'false', 'false', 'false']],
    ['objective', ['objective'], ['room'], ['false', 'true', 'false', 'false']],
    ['teams', ['teams'], ['room', 'objective'], ['false', 'false', 'true', 'false']],
    ['character', ['character'], ['room', 'objective', 'teams'], ['false', 'false', 'false', 'true']],
    ['room', ['room'], [], ['true', 'false', 'false', 'false']],
  ]) {
    await t.test(step, () => {
      menu.tab(step).click();
      assert.deepEqual([withClass(menu, 'active'), withClass(menu, 'done'), selected(menu)], [active, done, aria]);
    });
  }
});

test('T-05 comp. 5: as setas na aba mudam de passo e levam o foco; nas pontas nada muda', (t) => {
  const menu = mountMenu(t);
  menu.tab('room').focus();
  const press = (key, step) => {
    menu.document.activeElement.dispatch('keydown', { key });
    assert.deepEqual(visiblePanels(menu), [step], `${key} -> ${step}`);
    assert.equal(menu.document.activeElement, menu.tab(step), `foco em ${step}`);
  };
  press('ArrowLeft', 'room');
  press('ArrowRight', 'objective');
  press('ArrowRight', 'teams');
  press('ArrowRight', 'character');
  press('ArrowRight', 'character');
  press('ArrowLeft', 'teams');
});

test('T-05 comp. 5: se o clique esconde Próximo ou Voltar, o foco vai para a aba atual', async (t) => {
  for (const [from, button, to] of [['teams', '#btn-menu-next', 'character'], ['objective', '#btn-menu-back', 'room']]) {
    await t.test(button, (sub) => {
      const menu = mountMenu(sub);
      menu.tab(from).click();
      menu.$(button).focus();
      menu.$(button).click();
      assert.equal(isVisible(menu.$(button)), false, 'a tecla usada some');
      assert.equal(menu.document.activeElement, menu.tab(to));
    });
  }
});

test('T-05 comp. 5: seta com Alt, Ctrl ou Meta não muda o passo nem chama preventDefault', async (t) => {
  const menu = mountMenu(t);
  menu.tab('objective').click();
  menu.tab('objective').focus();
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      await t.test(`${modifier} + ${key}`, () => {
        let prevented = 0;
        menu.tab('objective').dispatch('keydown', { key, [modifier]: true, preventDefault: () => { prevented += 1; } });
        assert.deepEqual([visiblePanels(menu), prevented], [['objective'], 0]);
        assert.equal(menu.document.activeElement, menu.tab('objective'));
      });
    }
  }
});

test('T-05 comp. 6: sair da sala volta ao menu no mesmo passo', async (t) => {
  for (const step of STEPS) {
    await t.test(step, (sub) => {
      const menu = mountMenu(sub);
      menu.tab(step).click();
      menu.ui.showLobby('D-ABC234', true, 'democracy', 5, 'deathmatch');
      menu.$('#menu-screen').classList.add('hidden');
      menu.ui.showMenu();
      assert.deepEqual(visiblePanels(menu), [step]);
    });
  }
});

test('T-05 comp. 7: o resumo das abas mostra sala, objetivo e arma principal', (t) => {
  const menu = mountMenu(t);
  assert.match(menu.summary('room'), /Democracia/);
  assert.match(menu.summary('objective'), /Mata-mata/);
  assert.match(menu.summary('character'), /AK-47/);
});

test('T-05 comp. 7: o resumo muda junto com a escolha', (t) => {
  const menu = mountMenu(t);
  menu.room('chaos');
  menu.objective('ctf').click();
  assert.match(menu.summary('room'), /Caos/);
  assert.match(menu.summary('objective'), /CTF — Rei da Torre/);
  menu.room('normal');
  assert.match(menu.summary('room'), /FPS/);
  assert.match(menu.summary('objective'), /Mata-mata/, 'CTF desmarcado pela sala FPS');
});

test('T-05 comp. 7: o resumo mostra a arma principal escolhida no arsenal', (t) => {
  const menu = mountMenu(t);
  menu.$('#btn-open-weapon-select').click();
  menu.$('[data-start-weapon="sniper"]').click();
  menu.$('#btn-close-weapon-select').click();
  assert.match(menu.summary('character'), /Sniper/);
  assert.doesNotMatch(menu.summary('character'), /AK-47/);
});

test('T-05 comp. 7: cancelar o arsenal devolve o resumo à arma anterior', (t) => {
  const menu = mountMenu(t);
  menu.$('#btn-open-weapon-select').click();
  menu.$('[data-start-weapon="sniper"]').click();
  menu.$('#btn-cancel-weapon-select').click();
  assert.match(menu.summary('character'), /AK-47/);
});

test('T-05 comp. 8: cada cartão de objetivo mostra o nome e a frase, na ordem', (t) => {
  const menu = mountMenu(t);
  const radios = menu.$('#match-objective-options').querySelectorAll('input[type="radio"][name="match-objective"]');
  assert.deepEqual(radios.map((radio) => radio.value), ['deathmatch', 'ctf', 'gungame', 'leader_hunt', 'zone', 'coup']);
  const texts = radios.map((radio) => radio.closest('label.mode-card')?.textContent.replace(/\s+/g, ' ').trim());
  [['Mata-mata', 'Quem elimina mais vence'], ['CTF — Rei da Torre', 'Segure a bandeira da torre'],
    ['Gun Game', 'Cada eliminação troca a arma'], ['Caça ao Líder', 'O líder vale 3 pontos'],
    ['Zona Móvel', 'Domine a zona que muda de lugar']].forEach(([name, phrase], index) => {
    assert.ok(texts[index]?.includes(name) && texts[index].includes(phrase), `${name}: ${texts[index]}`);
  });
});

test('T-05 comp. 9: na sala FPS o cartão CTF some e fica desativado; o marcado vira Mata-mata', (t) => {
  const menu = mountMenu(t);
  const card = () => menu.objective('ctf').closest('label');
  menu.objective('ctf').click();
  assert.equal(menu.ui.getMatchObjective(), 'ctf');
  menu.room('normal');
  menu.tab('objective').click();
  assert.deepEqual([isVisible(card()), menu.objective('ctf').disabled], [false, true]);
  assert.deepEqual([checkedObjective(menu), menu.ui.getMatchObjective()], ['deathmatch', 'deathmatch']);
  menu.room('democracy');
  assert.deepEqual([isVisible(card()), menu.objective('ctf').disabled], [true, false]);
});

test('T-05 comp. 10: o intervalo entre regras aparece só na sala Caos, no passo da sala', async (t) => {
  const menu = mountMenu(t);
  for (const [mode, step, expected] of [
    ['chaos', 'room', true], ['chaos', 'objective', false], ['chaos', 'character', false],
    ['democracy', 'room', false], ['normal', 'room', false],
  ]) {
    await t.test(`${mode} no passo ${step}`, () => {
      menu.room(mode);
      menu.tab(step).click();
      assert.equal(isVisible(menu.$('#chaos-interval-field')), expected);
    });
  }
});

test('T-05 comp. 11: o modo da sala e o objetivo voltam marcados ao reabrir', (t) => {
  const storage = createStorage();
  const first = mountMenu(t, { storage });
  first.room('chaos');
  first.objective('zone').click();
  const menu = mountMenu(t, { storage });
  assert.deepEqual([checkedRoom(menu), checkedObjective(menu)], ['chaos', 'zone']);
  assert.deepEqual([menu.ui.getRoomMode(), menu.ui.getMatchObjective()], ['chaos', 'zone']);
  assert.match(menu.summary('room'), /Caos/);
  assert.match(menu.summary('objective'), /Zona Móvel/);
  assert.equal(isVisible(menu.$('#chaos-interval-field')), true);
});

test('T-05 comp. 11: valor salvo ausente, desconhecido ou proibido vira o padrão', async (t) => {
  for (const [label, profile, expected] of [
    ['ausente', { name: 'Ana' }, ['democracy', 'deathmatch']],
    ['vazio', { roomMode: '', matchObjective: '' }, ['democracy', 'deathmatch']],
    ['desconhecido', { roomMode: 'x"]', matchObjective: 'x"]' }, ['democracy', 'deathmatch']],
    ['FPS com CTF', { roomMode: 'normal', matchObjective: 'ctf' }, ['normal', 'deathmatch']],
    ['FPS com Zona', { roomMode: 'normal', matchObjective: 'zone' }, ['normal', 'zone']],
  ]) {
    await t.test(label, (sub) => {
      const menu = mountMenu(sub, { profile });
      assert.deepEqual([checkedRoom(menu), checkedObjective(menu)], expected);
    });
  }
});

test('T-05 comp. 12: criar sala envia os mesmos campos de hoje, com as escolhas', (t) => {
  const menu = mountMenu(t);
  menu.$('#player-name').value = 'Ana';
  menu.room('chaos');
  menu.tab('objective').click();
  menu.objective('gungame').click();
  menu.tab('character').click();
  menu.$('#btn-create').click();
  assert.equal(menu.calls.create.length, 1);
  const sent = menu.calls.create[0];
  assert.deepEqual(Object.keys(sent).sort(),
    ['appearance', 'chaosIntervalSeconds', 'matchMinutes', 'mode', 'name', 'objective', 'skinId', 'teams', 'weaponId']);
  assert.deepEqual([sent.name, sent.mode, sent.objective, sent.weaponId, sent.matchMinutes, sent.chaosIntervalSeconds],
    ['Ana', 'chaos', 'gungame', 'ak47', 5, 60]);
});

test('T-05 comp. 12: entrar por código, por botão ou Enter, funciona em qualquer passo', async (t) => {
  for (const step of STEPS) {
    await t.test(step, (sub) => {
      const menu = mountMenu(sub);
      menu.tab(step).click();
      const input = menu.$('#room-code-input');
      input.value = ' d-abc234 ';
      assert.deepEqual([isVisible(input), isVisible(menu.$('#btn-join'))], [true, true]);
      menu.$('#btn-join').click();
      input.dispatch('keydown', { key: 'Enter' });
      assert.deepEqual(menu.calls.join.map((sent) => sent.code), ['D-ABC234', 'D-ABC234']);
      assert.deepEqual(Object.keys(menu.calls.join[0]).sort(), [...APPEARANCE_KEYS, 'code'].sort());
    });
  }
});

test('T-05 comp. 13: a mensagem do menu aparece em todos os passos', (t) => {
  const menu = mountMenu(t);
  menu.ui.setMenuBusy(false, 'Sala não encontrada', true);
  for (const step of STEPS) {
    menu.tab(step).click();
    assert.equal(isVisible(menu.$('#menu-status')), true, step);
    assert.equal(menu.$('#menu-status').textContent, 'Sala não encontrada', step);
  }
});

test('T-05 Nunca: o nome, o código e o botão Entrar ficam fora dos passos', (t) => {
  const menu = mountMenu(t);
  for (const selector of ['#player-name', '#room-code-input', '#btn-join']) {
    assert.equal(menu.$(selector).closest('[data-menu-panel]'), null, selector);
    assert.equal(isVisible(menu.$(selector)), true, selector);
  }
});

test('T-05 Nunca: o Mapa de Teste envia os mesmos campos, de qualquer passo', async (t) => {
  for (const step of STEPS) {
    await t.test(step, (sub) => {
      const menu = mountMenu(sub);
      menu.tab(step).click();
      assert.equal(isVisible(menu.$('#btn-test-range')), true);
      menu.$('#btn-test-range').click();
      assert.deepEqual(menu.calls.testRange.map((sent) => Object.keys(sent).sort()), [APPEARANCE_KEYS]);
    });
  }
});

test('T-05 corrida: com a criação em andamento, a aba muda e Criar continua desativado', (t) => {
  const menu = mountMenu(t);
  menu.tab('character').click();
  menu.$('#btn-create').click();
  menu.ui.setMenuBusy(true, 'Criando sala...');
  menu.tab('room').click();
  assert.deepEqual(visiblePanels(menu), ['room']);
  menu.tab('character').click();
  assert.equal(menu.$('#btn-create').disabled, true);
  menu.$('#btn-create').click();
  assert.equal(menu.calls.create.length, 1);
  menu.ui.setMenuBusy(false);
  assert.equal(menu.$('#btn-create').disabled, false);
});

// ---- MenuSteps isolado ----

// Quatro passos com nomes que o menu não usa: a classe não pode conhecer os passos.
function fourSteps(t) {
  if (stepsModule.loadError) throw stepsModule.loadError;
  const ids = ['alpha', 'beta', 'gamma', 'delta'];
  const document = createFakeDocument(`${ids.map((id) => `<button data-menu-step="${id}"></button>`).join('')}
    ${ids.map((id) => `<div data-menu-panel="${id}"></div>`).join('')}<button id="back"></button><button id="next"></button>`);
  installGlobals(t, { document });
  const tabs = document.querySelectorAll('[data-menu-step]');
  const panels = document.querySelectorAll('[data-menu-panel]');
  const backButton = document.getElementById('back');
  const nextButton = document.getElementById('next');
  const steps = new stepsModule.MenuSteps({ tabs, panels, backButton, nextButton });
  const shown = () => ids.filter((id, i) => isVisible(panels[i]));
  return { steps, tabs, backButton, nextButton, shown };
}

test('T-05 cuidado: uma aba a mais funciona sem mudar MenuSteps', (t) => {
  const { steps, tabs, backButton, nextButton, shown } = fourSteps(t);
  assert.deepEqual([steps.current, shown()], ['alpha', ['alpha']]);
  for (const id of ['beta', 'gamma', 'delta']) {
    nextButton.click();
    assert.deepEqual([steps.current, shown()], [id, [id]]);
  }
  assert.equal(isVisible(nextButton), false);
  backButton.click();
  assert.equal(steps.current, 'gamma');
  tabs[0].click();
  assert.deepEqual([steps.current, isVisible(backButton)], ['alpha', false]);
});

test('T-05 interface: show mostra o passo e um id desconhecido não muda nada', async (t) => {
  const { steps, tabs, shown } = fourSteps(t);
  steps.show('gamma');
  assert.deepEqual([steps.current, shown()], ['gamma', ['gamma']]);
  for (const id of ['nada', '', undefined]) {
    await t.test(`id ${id}`, () => {
      steps.show(id);
      assert.deepEqual([steps.current, shown(), tabs[2].getAttribute('aria-selected')], ['gamma', ['gamma'], 'true']);
    });
  }
});
