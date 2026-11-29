import {test, expect} from '@playwright/test';
import {mockEspn, watchErrors, noHScroll, fixture} from './helpers.js';

const NOON = new Date('2026-11-22T20:00:00Z');

test.beforeEach(async ({page}) => { await page.clock.install({time: NOON}); });

test('lista: logotipo centralizado, folga do Seahawks, blocos e linhas em ordem', async ({page}) => {
  const errors = watchErrors(page); await mockEspn(page);
  await page.goto('/');
  await expect(page.locator('.bye')).toHaveText('Os Seahawks estão de folga nesta semana.');
  await expect(page).toHaveTitle('SEA Scores');
  await expect(page.locator('.masthead img')).toBeVisible();
  const [logo, col] = await page.evaluate(() => { const a = document.querySelector('.masthead img').getBoundingClientRect(), b = document.querySelector('main').getBoundingClientRect();
    return [a.left + a.width / 2, b.left + b.width / 2]; });
  expect(Math.abs(logo - col)).toBeLessThan(2);
  await expect(page.locator('h2')).toHaveText(['Ao vivo', 'Próximos', 'Finalizados']);
  await expect(page.locator('a.g')).toHaveCount(4);
  await expect(page.locator('.status.live')).toHaveCount(1);
  await expect(page.locator('#wk')).toHaveText('Semana 11');
  expect(errors).toEqual([]);
});

test('favorito: seletor fica discreto no rodapé, troca para o SF e persiste ao recarregar', async ({page}) => {
  await mockEspn(page);
  await page.goto('/');
  await expect(page.locator('header.top #fav')).toHaveCount(0);
  await expect(page.locator('footer.site-foot #fav')).toBeVisible();
  await page.selectOption('#fav', 'SF');
  await expect(page.locator('a.g.fav')).toContainText('SF');
  await expect(page.locator('a.g.fav')).toHaveAttribute('aria-label', /^Seu time: /);
  await page.reload();
  await expect(page.locator('#fav')).toHaveValue('SF');
  await expect(page.locator('a.g.fav')).toHaveCount(1);
});

test('detalhe: abre o jogo, mostra as duas cores no topo, abas e o botão voltar', async ({page}) => {
  const errors = watchErrors(page); await mockEspn(page);
  await page.goto('/');
  await page.locator('a[href="#game-401873071"]').click();
  await expect(page.locator('.hero')).toBeVisible();
  await expect(page.locator('.hero .abbr')).toHaveText(['NO', 'CHI']);
  await expect(page.locator('.tabs button')).toHaveText(['Resumo', 'Jogadores']);
  await expect(page.getByRole('heading', {name: 'Placar por quarto'})).toBeVisible();
  await page.getByRole('tab', {name: 'Jogadores'}).click();
  await expect(page.getByRole('heading', {name: 'Passe'})).toBeVisible();
  await page.locator('[data-pteam="home"]').click();
  await expect(page.locator('.seg .on')).toHaveText('CHI');
  await page.locator('#back').click();
  await expect(page).toHaveURL(/\/#?$/);
  await expect(page.locator('a.g')).toHaveCount(4);
  // Botão Voltar usou history.back(): avançar no navegador volta para o jogo.
  await page.goForward();
  await expect(page).toHaveURL(/#game-401873071$/);
  await expect(page.locator('.hero')).toBeVisible();
  expect(errors).toEqual([]);
});

test('detalhe: pré-jogo não tem abas nem placar por quarto', async ({page}) => {
  await mockEspn(page);
  await page.goto('/#game-401873078');
  await expect(page.getByRole('heading', {name: 'Informações'})).toBeVisible();
  await expect(page.locator('.tabs')).toHaveCount(0);
  await expect(page.getByRole('heading', {name: 'Placar por quarto'})).toHaveCount(0);
});

test('classificação: divisões, favorito destacado, conferência com linha de playoffs', async ({page}) => {
  const errors = watchErrors(page); await mockEspn(page);
  await page.goto('/');
  await expect(page.locator('#nav-games')).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', {name: 'Classificação'}).click();
  await expect(page.locator('#nav-st')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#nav-games')).not.toHaveAttribute('aria-current', /.*/);
  await expect(page.locator('.card h3')).toHaveText(['NFC Leste', 'NFC Norte', 'NFC Sul', 'NFC Oeste']);
  await expect(page.locator('.stand tr.me')).toContainText('SEA');
  await page.locator('[data-sview="conf"]').click();
  await expect(page.locator('.stand tbody tr')).toHaveCount(16);
  await expect(page.locator('.stand tbody tr').nth(7)).toHaveClass(/cut/);
  await page.locator('[data-sconf="AFC"]').click();
  await expect(page.locator('.card h3')).toHaveText('Classificação da AFC');
  await page.getByRole('link', {name: 'Jogos', exact: true}).click();
  await expect(page.locator('a.g')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('troca de semana: pede a semana, a temporada e o ano certos, e a lista volta a carregar', async ({page}) => {
  const urls = []; await mockEspn(page);
  page.on('request', r => { if (r.url().includes('site.api.espn.com') && r.url().includes('/scoreboard')) urls.push(r.url()); });
  await page.goto('/');
  await expect(page.locator('#wk')).toHaveText('Semana 11');
  await page.locator('#prev').click();
  await expect(page.locator('#wk')).toHaveText('Semana 10');
  await expect(page.locator('a.g')).toHaveCount(4);
  expect(urls.at(-1)).toMatch(/seasontype=2&week=10&dates=2026$/);
  await page.locator('#next').click();
  await expect(page.locator('#wk')).toHaveText('Semana 11');
});

test('troca de semana com erro não mostra o horário da semana anterior no banner', async ({page}) => {
  const m = await mockEspn(page);
  await page.goto('/');
  await expect(page.locator('a.g')).toHaveCount(4);
  m.state.fail = true;
  await page.locator('#prev').click();
  await expect(page.locator('.notice.err')).toContainText('Não foi possível atualizar');
  await expect(page.locator('.notice.err')).not.toContainText('Mostrando dados de');
});

test('fora de temporada: exibe "Fora de temporada", desabilita avançar e volta para o Super Bowl', async ({page}) => {
  const urls = [];
  const off = {week: {number: 1, teamsOnBye: []}, season: {year: 2026, type: 4}, events: []};
  await mockEspn(page, {scoreboard: off});
  page.on('request', r => { if (r.url().includes('site.api.espn.com') && r.url().includes('/scoreboard')) urls.push(r.url()); });
  await page.goto('/');
  await expect(page.locator('#wk')).toHaveText('Fora de temporada');
  await expect(page.locator('#next')).toBeDisabled();
  await expect(page.locator('#prev')).toBeEnabled();
  await page.locator('#prev').click();
  await expect(page.locator('#wk')).toHaveText('Super Bowl');
  expect(urls.at(-1)).toMatch(/seasontype=3&week=5&dates=2026$/);
});

test('detalhe ao vivo: mantém Drives aberto e rolagem horizontal das tabelas após polling de 30 s', async ({page}) => {
  await page.setViewportSize({width: 375, height: 700});
  const liveSummary = fixture('summary-post');
  liveSummary.header.competitions[0].status.type = {name: 'STATUS_IN_PROGRESS', state: 'in', shortDetail: '4:10 - 3rd', detail: '4:10 - 3rd'};
  const m = await mockEspn(page, {summary: liveSummary});
  await page.goto('/#game-401873071');
  const drives = page.locator('details.card');
  await drives.locator('summary').click();
  await expect(drives).toHaveAttribute('open', '');
  const before = m.calls.summary;
  await page.clock.runFor(30_000 + 2_000);
  await expect.poll(() => m.calls.summary).toBeGreaterThan(before);
  await expect(drives).toHaveAttribute('open', '');
  // Na aba Jogadores, rolagem horizontal preservada no polling
  await page.getByRole('tab', {name: 'Jogadores'}).click();
  const scrollEl = page.locator('.scroll').first();
  await scrollEl.evaluate(el => { el.scrollLeft = 60; });
  const before2 = m.calls.summary;
  await page.clock.runFor(30_000 + 2_000);
  await expect.poll(() => m.calls.summary).toBeGreaterThan(before2);
  expect(await scrollEl.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
});

test('erro de rede: banner de erro e nenhum dado inventado', async ({page}) => {
  await mockEspn(page, {fail: true});
  await page.goto('/');
  await expect(page.locator('.notice.err')).toContainText('Não foi possível atualizar');
  await expect(page.locator('a.g')).toHaveCount(0);
  await expect(page.locator('.notice:not(.err)')).toHaveCount(0);   // nada de "Modo demo" sozinho
});

test('erro de rede depois de carregar: mantém a lista e mostra a hora dos últimos dados', async ({page}) => {
  const m = await mockEspn(page);
  await page.goto('/');
  await expect(page.locator('a.g')).toHaveCount(4);
  m.state.fail = true;
  await page.clock.runFor(30_000 + 2_000);
  await expect(page.locator('.notice.err')).toContainText('Mostrando dados de');
  await expect(page.locator('a.g')).toHaveCount(4);
});

test('atualização automática: com jogo ao vivo a lista busca de novo em 30 s', async ({page}) => {
  const m = await mockEspn(page);
  await page.goto('/');
  await expect(page.locator('a.g')).toHaveCount(4);
  const before = m.calls.scoreboard;
  await page.clock.runFor(30_000 + 2_000);
  await expect.poll(() => m.calls.scoreboard).toBeGreaterThan(before);
});

test('sem jogo ao vivo e com o próximo jogo longe: acorda sozinho quando a janela de 2 h se aproxima', async ({page}) => {
  const sb = fixture('scoreboard');
  sb.events = sb.events.filter(e => e.status.type.state !== 'in');   // sem jogo ao vivo
  const m = await mockEspn(page, {scoreboard: sb});
  await page.clock.setSystemTime(new Date('2026-11-23T10:00:00Z'));   // pré-jogo é 2026-11-24T01:15Z: bem adiante
  await page.goto('/');
  await expect(page.locator('a.g')).toHaveCount(3);
  const before = m.calls.scoreboard;
  // O timer é de 30 min. Avançar além disso estoura o limite de 8 s da requisição (que também usa o relógio falso) antes da resposta chegar.
  await page.clock.runFor(30 * 60_000 + 2_000);
  await expect.poll(() => m.calls.scoreboard).toBeGreaterThan(before);
});

test.describe('celular 375 px', () => {
  test.use({viewport: {width: 375, height: 700}});
  test('lista, detalhe e classificação sem rolagem horizontal, logotipo e navegação visíveis', async ({page}) => {
    const errors = watchErrors(page); await mockEspn(page);
    await page.goto('/');
    await expect(page.locator('a.g')).toHaveCount(4);
    expect(await noHScroll(page)).toBe(true);
    await expect(page.locator('.masthead img')).toBeVisible();
    await expect(page.getByRole('link', {name: 'Classificação'})).toBeVisible();
    // Cabeçalho superior e faixa da semana em uma linha só (compactos no celular)
    expect(await page.locator('header.top').evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(52);
    expect(await page.locator('.subbar').evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(48);
    await page.locator('a[href="#game-401873071"]').click();
    await expect(page.locator('.hero')).toBeVisible();
    expect(await noHScroll(page)).toBe(true);
    await page.getByRole('tab', {name: 'Jogadores'}).click();
    await expect(page.getByRole('heading', {name: 'Passe'})).toBeVisible();
    expect(await noHScroll(page)).toBe(true);
    await page.goto('/#standings');
    await expect(page.locator('.stand').first()).toBeVisible();
    expect(await noHScroll(page)).toBe(true);
    await expect(page.locator('.stand th.s').first()).toBeHidden();   // colunas secundárias somem no celular
    await page.goto('/#schedule');
    await expect(page.locator('.sched-head')).toBeVisible();
    expect(await noHScroll(page)).toBe(true);
    expect(errors).toEqual([]);
  });
});

test('atalhos: botão Atual volta para semana corrente, refresh manual atualiza e tema persiste', async ({page}) => {
  const m = await mockEspn(page);
  await page.goto('/');
  await expect(page.locator('#wk')).toHaveText('Semana 11');
  await expect(page.locator('#cur-wk')).toBeHidden();
  await page.locator('#prev').click();
  await expect(page.locator('#wk')).toHaveText('Semana 10');
  await expect(page.locator('#cur-wk')).toBeVisible();
  await page.locator('#cur-wk').click();
  await expect(page.locator('#wk')).toHaveText('Semana 11');
  await expect(page.locator('#cur-wk')).toBeHidden();
  // Refresh manual
  await expect(page.locator('.meta')).toContainText('Atualizado às');
  const before = m.calls.scoreboard;
  await page.locator('#refresh').click();
  await expect.poll(() => m.calls.scoreboard).toBeGreaterThan(before);
  // Tema: auto -> light -> dark -> persiste
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('agenda: abre pelo link da folga, mostra jogos e folga, e troca ao mudar time favorito', async ({page}) => {
  const urls = [];
  const errors = watchErrors(page);
  await mockEspn(page);
  page.on('request', r => { if (r.url().includes('/schedule')) urls.push(r.url()); });
  await page.goto('/');
  await page.locator('.bye-link').click();
  await expect(page).toHaveURL(/#schedule$/);
  await expect(page.locator('#nav-sc')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.sched-head')).toContainText('Seattle Seahawks');
  await expect(page.locator('.sched-bye')).toContainText('Semana 11 — Folga');
  await expect(page.locator('a.g.sched')).toHaveCount(5);
  await page.selectOption('#fav', 'SF');
  await expect.poll(() => urls.at(-1)).toMatch(/\/teams\/sf\/schedule$/);
  expect(errors).toEqual([]);
});

test('detalhe ao vivo: posse no hero, timeouts, RED ZONE, Drive atual e clima', async ({page}) => {
  const s = fixture('summary-post');
  const comp = s.header.competitions[0];
  comp.status.type = {name: 'STATUS_IN_PROGRESS', state: 'in', shortDetail: '2:15 - 4th', detail: '2:15 - 4th'};
  comp.competitors[0].possession = true;
  comp.competitors[0].timeoutsRemaining = 2;
  comp.competitors[1].timeoutsRemaining = 3;
  s.drives.current = {
    team: {abbreviation: comp.competitors[0].team.abbreviation},
    description: '7 plays, 60 yards, 3:10',
    plays: [
      {period: {number: 4}, clock: {displayValue: '2:45'}, start: {shortDownDistanceText: '1st & 10'}, text: 'Passe de 15 jardas.'},
      {period: {number: 4}, clock: {displayValue: '2:15'}, start: {shortDownDistanceText: '1st & Goal'}, end: {yardsToEndzone: 8}, text: 'Corrida até a linha de 8.'}
    ]
  };
  s.gameInfo.weather = {temperature: 50, precipitation: 40, gust: 25};
  await mockEspn(page, {summary: s});
  await page.goto('/#game-401873071');
  await expect(page.locator('.hero .hposs')).toHaveCount(1);
  await expect(page.locator('.hero .tos')).toHaveCount(2);
  await expect(page.locator('.hero .rz')).toHaveText('RED ZONE');
  await expect(page.locator('.live-drive')).toContainText('Corrida até a linha de 8.');
  await expect(page.locator('dl')).toContainText('10 °C, chuva 40%, vento 40 km/h');
});

test('service worker: instala, guarda o logotipo e o app abre da cache com a rede desligada', async ({page, context}) => {
  await mockEspn(page);
  await page.goto('/');
  await expect(page.locator('a.g')).toHaveCount(4);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate(() => new Promise(r => { if (navigator.serviceWorker.controller) r(); else navigator.serviceWorker.addEventListener('controllerchange', r); }));
  const cached = await page.evaluate(async () => (await (await caches.open(await (async () => (await caches.keys())[0])())).keys()).map(r => new URL(r.url).pathname));
  expect(cached).toEqual(expect.arrayContaining(['/js/logic.js', '/img/logo-light.png', '/styles.css']));
  await context.setOffline(true);
  const res = await page.evaluate(async () => (await fetch('/js/app.js')).status);
  expect(res).toBe(200);
});
