// Tela de agenda da temporada do time favorito (#schedule).
import {TEAMS, POST_WEEKS, esc, logo, statusHTML, fullLabel, banner, metaBar} from '../util.js';

function resultBadge(g, fav){
  if (g.state === 'post') {
    const me = g.home.abbr === fav ? g.home : g.away;
    const opp = g.home.abbr === fav ? g.away : g.home;
    const tie = me.score != null && opp.score != null && me.score === opp.score;
    const cls = tie ? 't' : me.winner ? 'w' : 'l';
    const tag = tie ? 'E' : me.winner ? 'V' : 'D';
    const sc = me.score != null && opp.score != null ? `${me.score}–${opp.score}` : '';
    return `<span class="res-badge ${cls}">${tag}</span><span class="sc">${sc}</span>`;
  }
  if (g.state === 'in') {
    const me = g.home.abbr === fav ? g.home : g.away;
    const opp = g.home.abbr === fav ? g.away : g.home;
    return `<span class="sc">${me.score ?? 0}–${opp.score ?? 0}</span>`;
  }
  return g.tv ? `<span class="sub">${esc(g.tv)}</span>` : '';
}

function weekTag(g){
  if (g.seasonType === 3) return POST_WEEKS[g.week] || `Playoffs ${g.week ?? ''}`.trim();
  if (g.seasonType === 1) return g.week ? `Pré ${g.week}` : 'Pré';
  return g.week ? `Sem ${g.week}` : '';
}

function gameRow(g, fav){
  const isHome = g.home.abbr === fav;
  const opp = isHome ? g.away : g.home;
  const side = isHome ? 'vs' : 'em';
  const wk = weekTag(g);
  const when = g.state === 'pre' ? `<span class="sub">${esc(fullLabel(g.date))}</span>` : statusHTML(g);
  const label = `${wk} ${side} ${opp.name}`;
  return `<a class="g sched" href="#game-${esc(g.id)}" aria-label="${esc(label)}">
    <span class="info"><span class="wk-tag">${esc(wk)}</span>${when}</span>
    <div class="sched-opp"><span class="side-tag">${side}</span>${logo(opp)}<span class="nm"><b class="abbr">${esc(opp.abbr)}</b><span class="opp-nm">${esc(opp.name)}</span></span></div>
    <div class="sched-res">${resultBadge(g, fav)}</div></a>`;
}

export function scheduleView(S){
  const h = banner(S), sc = S.schedule;
  if (!sc) return h + '<div class="sk"></div><div class="sk"></div><div class="sk"></div>';
  const fav = sc.team.abbr || S.fav;
  const teamInfo = TEAMS[fav] || [];
  const head = `<section class="sched-head">${logo({abbr: fav, color: '#' + (teamInfo[1] || '555555')})}
    <div><h2>${esc(sc.team.name || teamInfo[0] || fav)}</h2>
    <p class="sub">${[sc.team.record, sc.team.standing].filter(Boolean).map(esc).join(', ') || `Temporada ${esc(sc.season)}`}</p></div></section>`;

  const items = sc.games.map(g => ({seasonType: g.seasonType ?? 2, week: g.week ?? 99, kind: 'game', g}));
  if (sc.byeWeek && !sc.games.some(g => (g.seasonType ?? 2) === 2 && g.week === sc.byeWeek))
    items.push({seasonType: 2, week: sc.byeWeek, kind: 'bye'});
  items.sort((a, b) => (a.seasonType - b.seasonType) || (a.week - b.week));

  const body = items.length
    ? `<div class="rows">${items.map(it => it.kind === 'bye'
        ? `<div class="bye sched-bye">Semana ${esc(it.week)} — Folga</div>`
        : gameRow(it.g, fav)).join('')}</div>`
    : '<p class="empty">Agenda indisponível.</p>';

  return h + metaBar(S) + head + body + `<p class="foot">Temporada ${esc(sc.season)}. Dados da API pública (não oficial) da ESPN. Horários no seu fuso.</p>`;
}
