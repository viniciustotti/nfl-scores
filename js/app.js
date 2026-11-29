// Bootstrap, roteamento por hash, polling e navegação de semanas.
import {$, TEAMS, POST_WEEKS, store, fmtTime, applyAccent, applyTheme, installLogoFallback} from './util.js';
import {getScoreboard, getGame, getStandings, getSchedule, enableDemo} from './api.js';
import {listView} from './views/list.js';
import {gameView} from './views/game.js';
import {stepWeek, pollDelay} from './logic.js';
import {standingsView} from './views/standings.js';
import {scheduleView} from './views/schedule.js';

const THEMES = ['auto', 'light', 'dark'];
const THEME_META = {auto: ['◐', 'Tema: automático'], light: ['☀', 'Tema: claro'], dark: ['☾', 'Tema: escuro']};

const app = $('#app');
const savedTheme = store.get('theme', 'auto');
const S = {
  demo: false, fav: store.get('favTeam', 'SEA'), theme: THEMES.includes(savedTheme) ? savedTheme : 'auto',
  week: null, type: null, year: null, curWeek: null, curType: null, curYear: null,
  games: [], bye: [], loaded: false,
  view: 'list', gameId: null, detail: null, tab: 'game', pteam: null,
  standings: null, sview: 'div', sconf: null,
  schedule: null, scheduleFav: null,
  error: false, timer: null, req: 0, fromApp: false, listY: 0
};

// ================= Render =================
let lastCtx = '';
function setNavCurrent(el, on){
  el.classList.toggle('on', on);
  if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
}
function render({keepScroll = true} = {}){
  const ctx = `${S.view}:${S.gameId}:${S.tab}:${S.pteam}:${S.sview}:${S.sconf}:${S.fav}`;
  const sameCtx = keepScroll && ctx === lastCtx;
  const y = window.scrollY, k = document.activeElement?.dataset?.k;   // preserva rolagem e foco do teclado
  const openDetails = sameCtx ? new Set([...app.querySelectorAll('details[open]')].map(el => el.className)) : null;
  const scrolls = sameCtx ? [...app.querySelectorAll('.scroll')].map(el => el.scrollLeft) : [];
  app.innerHTML = S.view === 'game' ? gameView(S)
    : S.view === 'standings' ? standingsView(S)
    : S.view === 'schedule' ? scheduleView(S)
    : listView(S);
  lastCtx = ctx;
  document.body.dataset.view = S.view;
  setNavCurrent($('#nav-games'), S.view === 'list' || S.view === 'game');
  setNavCurrent($('#nav-st'), S.view === 'standings');
  setNavCurrent($('#nav-sc'), S.view === 'schedule');
  updMeta();
  if (openDetails?.size) app.querySelectorAll('details').forEach(el => { if (openDetails.has(el.className)) el.open = true; });
  if (scrolls.length) [...app.querySelectorAll('.scroll')].forEach((el, i) => { if (scrolls[i]) el.scrollLeft = scrolls[i]; });
  if (keepScroll) window.scrollTo(0, y);   // o polling não pode jogar a página para o topo
  if (k) app.querySelector(`[data-k="${k}"]`)?.focus({preventScroll: true});
}

function updWeek(){
  $('#wk').textContent = S.type === 4 ? 'Fora de temporada'
    : S.type === 3 ? (POST_WEEKS[S.week] || `Playoffs ${S.week}`)
    : S.type === 1 ? `Pré-temporada ${S.week}` : `Semana ${S.week ?? '—'}`;
  $('#prev').disabled = !stepWeek(S.week, S.type, -1);
  $('#next').disabled = !stepWeek(S.week, S.type, 1);
  const awayFromCur = S.curType != null && (S.type !== S.curType || S.week !== S.curWeek);
  $('#cur-wk').hidden = !awayFromCur;
}

function updMeta(){
  const el = $('#upd'), t = $('#upd-t');
  if (!el || !t) return;
  el.hidden = !S.updatedAt;
  t.textContent = S.updatedAt ? fmtTime.format(S.updatedAt) : '';
}

function updTheme(){
  applyTheme(S.theme);
  const [icon, label] = THEME_META[S.theme];
  const btn = $('#theme');
  btn.textContent = icon;
  btn.setAttribute('aria-label', label);
  btn.title = label;
}

// ================= Dados e polling =================
async function loadList(req){
  const initial = S.week == null && S.type == null;
  const r = await getScoreboard({type: S.type, week: S.week, year: S.year});
  if (req !== S.req) return false;           // chegou depois de uma troca de semana/tela: descarta
  S.games = r.games; S.bye = r.bye;
  if (r.week) S.week = r.week;
  if (r.type) S.type = r.type;
  if (r.year) S.year = r.year;
  if (initial && S.curType == null && S.type != null) { S.curWeek = S.week; S.curType = S.type; S.curYear = S.year; }
  S.loaded = true; updWeek();
  return true;
}

async function refresh(){
  const req = ++S.req;
  try {
    if (S.view === 'game') {
      const id = S.gameId, detail = await getGame(id);
      if (req !== S.req || id !== S.gameId) return;
      S.detail = detail;
    } else if (S.view === 'standings') {
      const st = await getStandings();
      if (req !== S.req) return;
      S.standings = st;
    } else if (S.view === 'schedule') {
      const fav = S.fav, sc = await getSchedule(fav);
      if (req !== S.req || fav !== S.fav) return;
      S.schedule = sc; S.scheduleFav = fav;
    } else if (!await loadList(req)) return;
    S.error = false; S.updatedAt = Date.now();
  } catch (e) {
    if (req !== S.req) return;
    S.error = true;
  }
  try { render(); } catch (e) { console.error(e); S.error = true; }   // uma falha ao desenhar não pode parar as atualizações
  schedule();
}

// Regras em logic.js (pollDelay); aqui só agenda.
function schedule(){
  clearTimeout(S.timer);
  const ms = pollDelay({view: S.view, games: S.games, detail: S.detail, error: S.error, hidden: document.hidden, now: Date.now()});
  if (ms) S.timer = setTimeout(refresh, ms);
}

function goWeek(week, type, year = S.year){
  S.week = week; S.type = type; S.year = year; S.games = []; S.bye = []; S.loaded = false; S.error = false; S.updatedAt = null;
  updWeek();
  if (S.view === 'game') { location.hash = ''; return; }   // o hashchange recarrega a lista
  render(); refresh();
}
function shiftWeek(d){
  const n = stepWeek(S.week, S.type, d);
  if (n) goWeek(n.week, n.type);
}

// ================= Rotas =================
function route(){
  const m = location.hash.match(/^#game-([\w-]+)$/);
  if (m) {
    if (S.view === 'list') S.listY = window.scrollY;
    S.view = 'game'; S.gameId = m[1]; S.detail = null; S.error = false; S.updatedAt = null; S.tab = 'game'; S.pteam = null;
    render({keepScroll: false}); window.scrollTo(0, 0); refresh();
  } else if (location.hash === '#standings') {
    if (S.view === 'list') S.listY = window.scrollY;
    S.view = 'standings'; S.detail = null; S.error = false; S.updatedAt = null; S.fromApp = false;
    render({keepScroll: false}); window.scrollTo(0, 0); refresh();
  } else if (location.hash === '#schedule') {
    if (S.view === 'list') S.listY = window.scrollY;
    if (S.scheduleFav !== S.fav) S.schedule = null;
    S.view = 'schedule'; S.detail = null; S.error = false; S.updatedAt = null; S.fromApp = false;
    render({keepScroll: false}); window.scrollTo(0, 0); refresh();
  } else {
    S.view = 'list'; S.detail = null; S.error = false; S.updatedAt = null; S.fromApp = false;
    render({keepScroll: false}); window.scrollTo(0, S.listY); refresh();
  }
}

// ================= Init =================
const sel = $('#fav');
sel.innerHTML = Object.entries(TEAMS).sort((a, b) => a[1][0].localeCompare(b[1][0]))
  .map(([ab, [n]]) => `<option value="${ab}"${ab === S.fav ? ' selected' : ''}>${n}</option>`).join('');
if (!TEAMS[S.fav]) { S.fav = 'SEA'; sel.value = 'SEA'; }
sel.addEventListener('change', () => {
  S.fav = sel.value; store.set('favTeam', S.fav); applyAccent(S.fav);
  if (S.view === 'schedule') { S.schedule = null; S.updatedAt = null; render({keepScroll: false}); refresh(); }
  else render();
});
$('#prev').addEventListener('click', () => shiftWeek(-1));
$('#next').addEventListener('click', () => shiftWeek(1));
$('#cur-wk').addEventListener('click', () => { if (S.curType != null) goWeek(S.curWeek, S.curType, S.curYear); });
$('#refresh').addEventListener('click', () => refresh());
$('#theme').addEventListener('click', () => {
  S.theme = THEMES[(THEMES.indexOf(S.theme) + 1) % THEMES.length];
  store.set('theme', S.theme);
  updTheme();
});
updWeek();
updTheme();
app.addEventListener('click', e => {
  if (e.target.closest('#back')) { if (S.fromApp) history.back(); else location.hash = ''; }
  if (e.target.closest('[data-refresh]')) { refresh(); return; }
  if (e.target.closest('a.g')) S.fromApp = true;
  const tb = e.target.closest('[data-tab]'), pt = e.target.closest('[data-pteam]');
  if (tb) { S.tab = tb.dataset.tab; render(); }
  if (pt) { S.pteam = pt.dataset.pteam; render(); }
  const sv = e.target.closest('[data-sview]'), sc = e.target.closest('[data-sconf]');
  if (sv) { S.sview = sv.dataset.sview; render(); }
  if (sc) { S.sconf = sc.dataset.sconf; render(); }
});
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(S.timer); else refresh(); });
installLogoFallback();
applyAccent(S.fav);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(e => console.warn('Service worker não registrado:', e));

(async () => {
  if (/[?&]demo=1\b/.test(location.search) || location.hash === '#demo') { await enableDemo(); S.demo = true; }
  route();
})();
