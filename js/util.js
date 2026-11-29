import {validDate} from './logic.js';

// Helpers: constantes, datas, formatação e pequenas peças de HTML compartilhadas pelas telas.

// ================= Constantes =================
// abreviação ESPN: [nome, cor principal, cor alternativa]
export const TEAMS = {ARI:['Cardinals','97233f','ffb612'],ATL:['Falcons','a71930','000000'],BAL:['Ravens','241773','9e7c0c'],BUF:['Bills','00338d','c60c30'],
CAR:['Panthers','0085ca','101820'],CHI:['Bears','0b162a','c83803'],CIN:['Bengals','fb4f14','000000'],CLE:['Browns','311d00','ff3c00'],
DAL:['Cowboys','003594','869397'],DEN:['Broncos','fb4f14','002244'],DET:['Lions','0076b6','b0b7bc'],GB:['Packers','203731','ffb612'],
HOU:['Texans','03202f','a71930'],IND:['Colts','002c5f','a2aaad'],JAX:['Jaguars','006778','d7a22a'],KC:['Chiefs','e31837','ffb612'],
LV:['Raiders','000000','a5acaf'],LAC:['Chargers','0080c6','ffc20e'],LAR:['Rams','003594','ffa300'],MIA:['Dolphins','008e97','fc4c02'],
MIN:['Vikings','4f2683','ffc62f'],NE:['Patriots','002244','c60c30'],NO:['Saints','d3bc8d','101820'],NYG:['Giants','0b2265','a71930'],
NYJ:['Jets','125740','ffffff'],PHI:['Eagles','004c54','a5acaf'],PIT:['Steelers','ffb612','101820'],SF:['49ers','aa0000','b3995d'],
SEA:['Seahawks','002244','69be28'],TB:['Buccaneers','d50a0a','34302b'],TEN:['Titans','4b92db','0c2340'],WSH:['Commanders','5a1414','ffb612']};
export const STAT_LABELS = {firstDowns:'First downs',totalYards:'Jardas totais',netPassingYards:'Jardas de passe',rushingYards:'Jardas de corrida',
  thirdDownEff:'3ª descida',turnovers:'Turnovers',totalPenaltiesYards:'Penalidades',possessionTime:'Posse de bola'};
export const LEADER_CATS = [['passingYards','Passe'],['rushingYards','Corrida'],['receivingYards','Recepção']];
// Estatísticas por jogador (boxscore.players): [chave ESPN, título]. Retornos de kick/punt ficam de fora.
export const PLAYER_CATS = [['passing','Passe'],['rushing','Corrida'],['receiving','Recepção'],['defensive','Defesa'],
  ['interceptions','Interceptações'],['fumbles','Fumbles'],['kicking','Chute'],['punting','Punt']];
const DIV_PT = {East: 'Leste', North: 'Norte', South: 'Sul', West: 'Oeste'};
export const divName = n => String(n).replace(/\b(East|North|South|West)\b/, m => DIV_PT[m]);   // "AFC East" -> "AFC Leste"
export const POST_WEEKS = {1:'Wild Card',2:'Divisional',3:'Final de conferência',4:'Pro Bowl',5:'Super Bowl'};
export const CLINCHERS = {'*':'Líder da conferência e folga', z:'Campeão da divisão', y:'Vaga garantida (Wild Card)', x:'Classificado aos playoffs', e:'Eliminado'};

// ================= DOM e texto =================
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const store = {
  get(k, d){ try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v){ try { localStorage.setItem(k, v); } catch {} }
};

// ================= Datas (sempre no fuso do navegador) =================
export const fmtDay = new Intl.DateTimeFormat('pt-BR', {weekday:'long', day:'numeric', month:'short'});
export const fmtTime = new Intl.DateTimeFormat('pt-BR', {hour:'2-digit', minute:'2-digit'});
export const fmtFull = new Intl.DateTimeFormat('pt-BR', {weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});

// ================= Cor de destaque =================
function lum(hex){
  const n = parseInt(hex, 16);
  const c = [n >> 16, n >> 8 & 255, n & 255].map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}
// Cor principal do time; se for muito escura (luminância < 0.06), usa a alternativa.
export function applyAccent(fav){
  const [, p = '69be28', a] = TEAMS[fav] || [];
  const c = a && lum(p) < .06 ? a : p;
  const root = document.documentElement.style;
  root.setProperty('--accent', '#' + c);
  root.setProperty('--on-accent', lum(c) > .3 ? '#0a1117' : '#ffffff');
}
export function applyTheme(theme){
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  const src = typeof document !== 'undefined' && document.querySelector('.masthead source');
  if (src) src.media = theme === 'dark' ? 'all' : theme === 'light' ? 'not all' : '(prefers-color-scheme: dark)';
}
export function fmtWeather(w){
  if (!w) return '';
  const parts = [];
  if (w.tempF != null) parts.push(`${Math.round((w.tempF - 32) * 5 / 9)} °C`);
  if (w.precip != null && w.precip > 0) parts.push(`chuva ${Math.round(w.precip)}%`);
  if (w.gustMph != null && w.gustMph > 0) parts.push(`vento ${Math.round(w.gustMph * 1.60934)} km/h`);
  return parts.join(', ');
}

// ================= Peças de HTML compartilhadas =================
// ESPN (pt-BR) para o texto de status. `detail` é o status.type.shortDetail.
export function tr(d){
  if (!d) return 'Ao vivo';
  if (/^halftime$/i.test(d)) return 'Intervalo';
  let m = d.match(/^(\d+:\d+) - (\d)(?:st|nd|rd|th)$/); if (m) return `${m[2]}º Q ${m[1]}`;
  m = d.match(/^End of (\d)(?:st|nd|rd|th)/i); if (m) return `Fim do ${m[1]}º Q`;
  return d.replace(/\bOT\b/, 'Prorrogação');
}
// Situações especiais da ESPN que não são "jogo normal".
const SPECIAL = {STATUS_POSTPONED: 'Adiado', STATUS_CANCELED: 'Cancelado', STATUS_CANCELLED: 'Cancelado',
  STATUS_DELAYED: 'Atrasado', STATUS_RAIN_DELAY: 'Atrasado pela chuva', STATUS_SUSPENDED: 'Suspenso', STATUS_FORFEIT: 'W.O.'};
export const dayLabel = d => validDate(d) ? cap(fmtDay.format(d)) : 'Data a definir';
export const fullLabel = d => validDate(d) ? cap(fmtFull.format(d)) : 'A definir';
// Rótulo do período: 1º Q … 4º Q, OT, OT2 (o mesmo usado no cabeçalho do placar por quarto).
export const periodLabel = q => !q ? '' : q <= 4 ? `${q}º Q` : q === 5 ? 'OT' : `OT${q - 4}`;
export function statusHTML(g, long){
  if (Object.hasOwn(SPECIAL, g.status)) return `<span class="status">${SPECIAL[g.status]}</span>`;
  if (g.state === 'in') return `<span class="status live">${esc(tr(g.detail))}</span>`;
  if (g.state === 'post') return `<span class="status">${/OT/.test(g.detail) ? 'Final, prorrogação' : 'Final'}</span>`;
  if (!validDate(g.date)) return '<span class="status">Horário a definir</span>';
  const diff = g.date - Date.now();
  if (diff > 0 && diff < 2 * 3600e3) return `<span class="status">Começa em ${Math.max(1, Math.round(diff / 6e4))} min</span>`;
  return `<span class="status">${long ? fullLabel(g.date) : fmtTime.format(g.date)}</span>`;
}

// Cor do texto sobre um fundo de time (escuro ou branco, conforme a luminância) e distância entre duas cores.
export const textOn = hex => lum(hex.replace('#', '')) > .3 ? '#0a1117' : '#ffffff';
export const colorDist = (a, b) => { const p = h => [1, 3, 5].map(i => parseInt(h.replace('#', '').slice(i - 1, i + 1), 16));
  const [x, y] = [p(a), p(b)]; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

// Logo da ESPN; se não vier na resposta, usa o padrão do CDN. Se a imagem falhar, vira um círculo com a sigla.
export const logoUrl = t => t.logo || `https://a.espncdn.com/i/teamlogos/nfl/500/${String(t.abbr).toLowerCase()}.png`;
export const logo = t => `<img class="logo" src="${esc(logoUrl(t))}" alt="" loading="lazy" data-ab="${esc(t.abbr)}" style="--tc:${esc(t.color)}">`;
export function installLogoFallback(){
  document.addEventListener('error', e => {
    const i = e.target;
    if (i.tagName === 'IMG' && i.classList.contains('logo')) {
      const s = document.createElement('span');
      s.className = 'logo'; s.style.cssText = i.style.cssText; s.textContent = i.dataset.ab;
      i.replaceWith(s);
    }
  }, true);
}

// Time perdedor de um jogo já finalizado (texto em cinza, sem opacidade, para manter o contraste).
export const loses = (t, g) => g.state === 'post' && !t.winner && (g.home.winner || g.away.winner);

// Avisos no topo da tela: modo demo e erro de rede.
export function banner(S){
  let h = '';
  if (S.demo) h += `<p class="notice" role="status">Modo demo: <strong>dados de exemplo</strong> (jogos e placares inventados), só para desenvolvimento.</p>`;
  if (S.error) h += `<p class="notice err" role="status">${S.updatedAt ? `Mostrando dados de ${fmtTime.format(S.updatedAt)}. ` : ''}Não foi possível atualizar; tentando de novo…</p>`;
  return h;
}
export function metaBar(S){
  return `<div class="meta"><span>${S.updatedAt ? `<span class="upd-lbl">Atualizado às </span>${fmtTime.format(S.updatedAt)}` : ''}</span><button class="refresh" data-refresh data-k="refresh" aria-label="Atualizar agora" title="Atualizar agora">↺</button></div>`;
}
