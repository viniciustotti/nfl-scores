// Tela de classificação (#standings): tabelas planas por divisão ou pela conferência (posição de playoffs).
// Colunas principais ('p') sempre visíveis; as secundárias ('s') ficam em cinza e somem no celular.
import {esc, logo, banner, metaBar, divName, CLINCHERS} from '../util.js';

const COLS = [['V-D', 'record', 'p'], ['PCT', 'pct', 'p'], ['DIF', 'diff', 'p'], ['SEQ', 'streak', 'p'],
  ['PF', 'pf', 's'], ['PA', 'pa', 's'], ['Casa', 'home', 's'], ['Fora', 'road', 's'], ['Div', 'div', 's'], ['Conf', 'conf', 's']];
const PLAYOFF_SPOTS = 7;   // por conferência; as posições 1–4 são líderes de divisão

const confOf = (st, abbr) => st.confs.find(c => c.divisions.some(d => d.teams.some(t => t.abbr === abbr)))?.name;

function table(title, teams, S, {seeds = false} = {}){
  const cl = t => t.clincher && Object.hasOwn(CLINCHERS, t.clincher) ? `<span class="cl" title="${esc(CLINCHERS[t.clincher])}">${esc(t.clincher)}</span>` : '';
  const row = (t, i) => `<tr class="${t.abbr === S.fav ? 'me' : ''}${seeds && i === PLAYOFF_SPOTS ? ' cut' : ''}"><td><span class="tm2">${seeds ? `<span class="seed">${t.seed}</span>` : ''}${logo(t)}<b>${esc(t.abbr)}</b>${cl(t)}</span></td>${COLS.map(([, k, c]) => `<td class="${c}">${esc(t[k])}</td>`).join('')}</tr>`;
  return `<section class="card"><h3>${esc(title)}</h3><div class="scroll"><table class="stand"><thead><tr><th>Time</th>${COLS.map(([l, , c]) => `<th class="${c}">${l}</th>`).join('')}</tr></thead>
    <tbody>${teams.map(row).join('')}</tbody></table></div></section>`;
}

const tabs = (items, cur, attr, label, cls) => `<div class="${cls}" role="tablist" aria-label="${label}">${items.map(([k, l]) =>
  `<button role="tab" data-k="${attr}-${k}" data-${attr}="${k}" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;

export function standingsView(S){
  const h = banner(S), st = S.standings;
  if (!st) return h + '<div class="sk"></div><div class="sk"></div>';
  if (!st.confs.length) return h + metaBar(S) + '<p class="empty">Classificação indisponível.</p>';

  const conf = st.confs.find(c => c.name === S.sconf) || st.confs.find(c => c.name === confOf(st, S.fav)) || st.confs[0];
  const allTeams = conf.divisions.flatMap(d => d.teams);
  const usedClinch = Object.keys(CLINCHERS).filter(k => allTeams.some(t => t.clincher === k));
  const legend = usedClinch.length ? `<p class="foot">Legenda: ${usedClinch.map(k => `<b>${esc(k)}</b> ${esc(CLINCHERS[k])}`).join(', ')}.</p>` : '';
  let body;
  if (S.sview === 'conf') {
    const teams = [...allTeams].sort((a, b) => a.seed - b.seed);
    body = table(`Classificação da ${conf.name}`, teams, S, {seeds: true})
      + `<p class="foot">Acima da linha tracejada: zona de playoffs (${PLAYOFF_SPOTS} vagas; 1 a 4 são líderes de divisão).</p>`;
  } else {
    body = conf.divisions.map(d => table(divName(d.name), d.teams, S)).join('');
  }
  return h + metaBar(S) + tabs([['div', 'Divisões'], ['conf', 'Conferência']], S.sview, 'sview', 'Tipo de tabela', 'tabs')
    + tabs(st.confs.map(c => [c.name, c.name]), conf.name, 'sconf', 'Conferência', 'seg')
    + body + legend + `<p class="foot">Temporada ${esc(st.season)}. Dados da API pública (não oficial) da ESPN.</p>`;
}
