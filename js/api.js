// Todo o acesso à ESPN (API pública, não oficial) fica aqui e devolve objetos normalizados.
// Se a ESPN mudar o formato, só este arquivo precisa de ajuste. Caminhos conferidos com respostas reais.
import {TEAMS, STAT_LABELS, LEADER_CATS, PLAYER_CATS} from './util.js';

const API = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const STANDINGS_API = 'https://site.api.espn.com/apis/v2/sports/football/nfl/standings';   // note: /apis/v2 (sem /site)

// Modo demo: só para desenvolvimento (#demo ou ?demo=1). Nunca é ativado sozinho por uma falha de rede.
let demo = null;
export async function enableDemo(){ demo = (await import('./demo.js')).DEMO; }

async function getJSON(url){
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(url, {signal:c.signal});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

// ================= Normalização =================
// Número ou null (nunca NaN).
const num = v => { const n = Number(v); return v === undefined || v === null || v === '' || !Number.isFinite(n) ? null : n; };

function normTeam(c = {}){
  const t = c.team || {}, st = TEAMS[t.abbreviation] || [];
  const recs = c.records || c.record || [];   // scoreboard: records; summary: record
  return {
    id: String(t.id ?? t.abbreviation), abbr: t.abbreviation || '?',
    name: t.shortDisplayName || t.name || st[0] || '',
    logo: t.logo || t.logos?.[0]?.href || '',
    color: '#' + (t.color || st[1] || '555555'), alt: '#' + (t.alternateColor || st[2] || 'ffffff'),
    score: num(c.score?.value ?? c.score?.displayValue ?? c.score),
    record: recs[0]?.summary || recs[0]?.displayValue || '',
    winner: !!c.winner,
    timeouts: num(c.timeoutsRemaining),
    linescores: (c.linescores || []).map(l => l.displayValue ?? l.value)
  };
}

function normGame(ev){
  const comp = ev.competitions?.[0] || ev, st = ev.status || comp.status || {}, type = st.type || {};
  const cs = comp.competitors || [], sit = comp.situation || {};
  const homeRaw = cs.find(c => c.homeAway === 'home'), awayRaw = cs.find(c => c.homeAway === 'away');
  const home = normTeam(homeRaw), away = normTeam(awayRaw);
  const state = type.state || 'pre';
  if (state === 'pre') home.score = away.score = null;
  if (home.timeouts == null && sit.homeTimeouts != null) home.timeouts = num(sit.homeTimeouts);
  if (away.timeouts == null && sit.awayTimeouts != null) away.timeouts = num(sit.awayTimeouts);
  // Se a ESPN não marcar o vencedor, deduz pelo placar.
  if (state === 'post' && !home.winner && !away.winner && home.score !== away.score)
    (home.score > away.score ? home : away).winner = true;
  const possComp = cs.find(c => c.possession === true);
  const poss = sit.possession ? String(sit.possession) : possComp ? String(possComp.team?.id ?? possComp.team?.abbreviation ?? '') : null;
  return {
    id: String(ev.id ?? comp.id), date: new Date(ev.date || comp.date), state, status: type.name || '',
    detail: type.shortDetail || type.detail || '',
    venue: comp.venue?.fullName || '',
    tv: comp.broadcasts?.[0]?.names?.[0] || comp.broadcasts?.[0]?.media?.shortName || '',
    poss: poss || null,
    dd: sit.downDistanceText || sit.shortDownDistanceText || '',
    redZone: !!sit.isRedZone,
    home, away
  };
}

function normDetail(s, id){
  const g = normGame({id, competitions: s.header?.competitions || []});
  g.venue ||= s.gameInfo?.venue?.fullName || '';

  const plays = (s.scoringPlays || []).map(p => ({
    q: p.period?.number, clock: p.clock?.displayValue || '', team: p.team?.abbreviation || '',
    text: (p.text || '').trim(), h: p.homeScore, a: p.awayScore
  }));

  // Estatísticas: só as de STAT_LABELS. No pré-jogo a ESPN manda médias da temporada, que ficam de fora.
  const bt = s.boxscore?.teams || [], statsOf = ab => bt.find(t => t.team?.abbreviation === ab)?.statistics || [];
  const hs = statsOf(g.home.abbr), as = statsOf(g.away.abbr), seen = new Set();
  const stats = hs.filter(x => STAT_LABELS[x.name] && !seen.has(x.name) && seen.add(x.name)).map(x => ({
    label: STAT_LABELS[x.name], home: x.displayValue, away: as.find(y => y.name === x.name)?.displayValue ?? ''
  }));

  const L = s.leaders || [];
  const leadOf = (ab, cat) => {
    const l = L.find(t => t.team?.abbreviation === ab)?.leaders?.find(c => c.name === cat)?.leaders?.[0];
    return l ? {name: l.athlete?.displayName || '', value: l.displayValue || ''} : null;
  };
  const leaders = LEADER_CATS.map(([k, label]) => ({label, away: leadOf(g.away.abbr, k), home: leadOf(g.home.abbr, k)}))
    .filter(r => r.away || r.home);

  // Jogadores (aba "Jogadores"): por time, só categorias com gente. Fumbles: só quem teve algum lance.
  const bp = s.boxscore?.players || [];
  const playersOf = ab => {
    const t = bp.find(x => x.team?.abbreviation === ab);
    return PLAYER_CATS.map(([key, title]) => {
      const c = t?.statistics?.find(x => x.name === key);
      let rows = (c?.athletes || []).map(a => ({name: a.athlete?.displayName || '', num: a.athlete?.jersey || '', stats: (a.stats || []).map(String)}));
      if (key === 'fumbles') rows = rows.filter(r => r.stats.some(v => Number(v) > 0));
      return rows.length ? {key, title, labels: c.labels || [], rows, totals: (c.totals || []).map(String)} : null;
    }).filter(Boolean);
  };
  const players = {home: playersOf(g.home.abbr), away: playersOf(g.away.abbr)};

  // Drives (opcional): mais recente primeiro.
  const dv = [...(s.drives?.previous || []), ...(s.drives?.current ? [s.drives.current] : [])];
  const drives = dv.map(d => ({
    team: d.team?.abbreviation || '', q: d.start?.period?.number, clock: d.start?.clock?.displayValue || '',
    result: d.displayResult || d.result || '', desc: d.description || '', score: !!d.isScore
  })).reverse();

  // Drive atual ao vivo (última jogada, jogadas da campanha e red zone).
  const cd = s.drives?.current, cdRawPlays = cd?.plays || [];
  const lastRaw = cdRawPlays.at(-1);
  const sitLastText = s.header?.competitions?.[0]?.situation?.lastPlay?.text;
  if (g.state === 'in') {
    if (!g.dd) g.dd = lastRaw?.end?.shortDownDistanceText || lastRaw?.end?.downDistanceText || '';
    const yte = num(lastRaw?.end?.yardsToEndzone);
    if (!g.redZone && yte != null && yte > 0 && yte <= 20) g.redZone = true;
  }
  const cplays = cdRawPlays.filter(p => p.text).map(p => ({
    q: p.period?.number, clock: p.clock?.displayValue || '', text: String(p.text).trim(),
    dd: p.start?.shortDownDistanceText || p.start?.downDistanceText || ''
  }));
  const currentDrive = g.state === 'in' && (cd || sitLastText) ? {
    team: cd?.team?.abbreviation || '',
    desc: cd?.description || '',
    lastPlay: cplays.at(-1) || (sitLastText ? {q: null, clock: '', text: String(sitLastText).trim(), dd: ''} : null),
    plays: [...cplays].reverse()
  } : null;

  // Clima no estádio (estádios abertos): temperaturas em °F e rajadas em mph na ESPN.
  const w = s.gameInfo?.weather;
  const weather = w ? {tempF: num(w.temperature), precip: num(w.precipitation), gustMph: num(w.gust)} : null;
  const cleanWeather = weather && (weather.tempF != null || weather.precip != null || weather.gustMph != null) ? weather : null;

  return {game: g, plays, stats, leaders, drives, players, weather: cleanWeather, currentDrive};
}

function normStanding(e){
  const t = e.team || {}, st = TEAMS[t.abbreviation] || [], v = {};
  (e.stats || []).forEach(s => { v[s.name] = s.displayValue ?? String(s.value ?? ''); });
  return {
    id: String(t.id ?? t.abbreviation), abbr: t.abbreviation || '?', name: t.shortDisplayName || t.name || st[0] || '',
    logo: t.logos?.[0]?.href || '', color: '#' + (st[1] || '555555'),
    seed: Number(v.playoffSeed) || 99, clincher: v.clincher || '',
    record: v.overall || '', pct: v.winPercent || '', pf: v.pointsFor || '', pa: v.pointsAgainst || '',
    diff: v.differential || v.pointDifferential || '', streak: (v.streak || '').replace(/^W/, 'V').replace(/^L/, 'D').replace(/^T/, 'E'),   // W3 -> V3, L1 -> D1
    home: v.Home || '', road: v.Road || '', div: v['vs. Div.'] || '', conf: v['vs. Conf.'] || ''
  };
}

// ================= API pública =================
// Devolve {games, week, type, year, bye}. Sem argumentos: semana atual.
export async function getScoreboard({type, week, year} = {}){
  const raw = demo ? demo.scoreboard({type, week})
    : await getJSON(API + '/scoreboard' + (week ? `?seasontype=${type}&week=${week}&dates=${year}` : ''));
  return {
    games: (raw.events || []).map(normGame),
    week: raw.week?.number ?? null,
    type: raw.season?.type ?? null,
    year: raw.season?.year ?? null,
    bye: (raw.week?.teamsOnBye || []).map(t => t.abbreviation)
  };
}

export async function getGame(id){
  const raw = demo ? demo.summary(id) : await getJSON(API + '/summary?event=' + encodeURIComponent(id));
  return normDetail(raw, id);
}

// A ESPN põe no topo da divisão quem já tem situação definida (até os eliminados). A posição na conferência
// já traz os critérios de desempate da NFL; sem ela, vale o aproveitamento.
const byRank = (a, b) => a.seed - b.seed || (Number(b.pct) || 0) - (Number(a.pct) || 0);

// Classificação por conferência e divisão (uma requisição, level=3). Ordem das divisões: a da ESPN.
export async function getStandings(){
  const raw = demo ? demo.standings() : await getJSON(STANDINGS_API + '?level=3');
  return {
    season: raw.season?.displayName || raw.season?.year || '',
    confs: (raw.children || []).map(c => ({
      name: c.abbreviation || c.name,
      divisions: (c.children || []).map(d => ({name: d.name, teams: (d.standings?.entries || []).map(normStanding).sort(byRank)}))
    }))
  };
}

// Agenda da temporada de um time (sigla ESPN, ex: SEA).
export async function getSchedule(teamAbbr){
  const ab = String(teamAbbr || 'SEA').toUpperCase();
  const slug = TEAMS[ab] ? ab.toLowerCase() : 'sea';
  const raw = demo ? demo.schedule(ab) : await getJSON(`${API}/teams/${slug}/schedule`);
  const games = (raw.events || []).map(ev => ({
    ...normGame(ev),
    week: num(ev.week?.number),
    seasonType: num(ev.seasonType?.type) ?? 2
  }));
  return {
    season: raw.season?.displayName || String(raw.season?.year || ''),
    team: {
      abbr: raw.team?.abbreviation || ab,
      name: raw.team?.displayName || TEAMS[ab]?.[0] || ab,
      record: raw.team?.recordSummary || '',
      standing: raw.team?.standingSummary || ''
    },
    byeWeek: num(raw.byeWeek),
    games
  };
}
