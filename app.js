'use strict';
const S = window.SNAPSHOT;
const TEAMS = S.teams;
const $ = (sel, el) => (el || document).querySelector(sel);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- theme ---------- */
function currentTheme(){ return document.documentElement.getAttribute('data-theme') || 'light'; }
function logoUrl(abbr){
  const slug = (TEAMS[abbr] && TEAMS[abbr].slug) || abbr.toLowerCase();
  return 'https://a.espncdn.com/i/teamlogos/nba/' + (currentTheme() === 'dark' ? '500-dark' : '500') + '/' + slug + '.png';
}
function logoImg(abbr, cls){
  const name = TEAMS[abbr] ? TEAMS[abbr].name : abbr;
  return '<img data-logo="' + esc(abbr) + '"' + (cls ? ' class="' + cls + '"' : '') +
    ' src="' + logoUrl(abbr) + '" alt="' + esc(name) + '" loading="lazy">';
}
function refreshLogos(){
  document.querySelectorAll('img[data-logo]').forEach(img => { img.src = logoUrl(img.getAttribute('data-logo')); });
}
(function initTheme(){
  let t = null;
  try { t = localStorage.getItem('nba-theme'); } catch(e){}
  if (!t) t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  const btn = $('#themeToggle');
  const paint = () => { btn.textContent = currentTheme() === 'dark' ? '☀️' : '🌙'; };
  paint();
  btn.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('nba-theme', next); } catch(e){}
    paint(); refreshLogos();
  });
})();

/* ---------- dates ---------- */
const dtfDay = new Intl.DateTimeFormat('pl-PL', {timeZone:'Europe/Warsaw', weekday:'long', day:'numeric', month:'long'});
const dtfDayShort = new Intl.DateTimeFormat('pl-PL', {timeZone:'Europe/Warsaw', weekday:'short', day:'numeric', month:'numeric'});
const dtfTime = new Intl.DateTimeFormat('pl-PL', {timeZone:'Europe/Warsaw', hour:'2-digit', minute:'2-digit'});
function fmtDay(iso){ const s = dtfDay.format(new Date(iso)); return s.charAt(0).toUpperCase() + s.slice(1); }
function fmtWhen(iso){ return dtfDayShort.format(new Date(iso)) + ', ' + dtfTime.format(new Date(iso)); }
function usDateKey(iso){
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date(iso));
  return parts; // YYYY-MM-DD
}

/* ---------- TV lines ---------- */
function tvPL(game){
  const key = game.away.abbr + '@' + game.home.abbr + '|' + usDateKey(game.date);
  if (S.tvPL[key]) return S.tvPL[key];
  if ((S.tvPLUnconfirmed || []).includes(key)) return 'ramówka PL niepotwierdzona';
  if (usDateKey(game.date) <= S.tvPLKnownUntil) return 'NBA League Pass (bez polskiej TV)';
  return 'ramówka PL niepotwierdzona';
}
function tvUS(game){
  const nat = [], loc = [];
  (game.broadcasts || []).forEach(b => {
    const market = typeof b.market === 'string' ? b.market : ((b.market && b.market.type) || '').toLowerCase();
    (b.names || []).forEach(n => {
      if (!n) return;
      if (market === 'national') { if (!nat.includes(n)) nat.push(n); }
      else if (!loc.includes(n)) loc.push(n);
    });
  });
  const parts = [];
  if (nat.length) parts.push(nat.join(', '));
  if (loc.length) parts.push('lokalnie: ' + loc.join(', '));
  return parts.length ? parts.join(' · ') : 'NBA League Pass';
}
function tvLine(game){
  return '<div class="tv-line"><span class="pl">📺 PL: ' + esc(tvPL(game)) + '</span>' +
         '<span class="us">USA: ' + esc(tvUS(game)) + '</span></div>';
}

/* ---------- game cards ---------- */
function teamRow(t, showScore, isWinner, gameDone){
  const rec = t.record ? '<div class="rec">' + esc(t.record) + '</div>' : '';
  const score = showScore && t.score != null ? '<div class="score">' + t.score + '</div>' : '';
  const cls = gameDone && !isWinner ? 'team-row loser' : 'team-row';
  return '<div class="' + cls + '">' + logoImg(t.abbr) +
    '<div class="tname">' + esc(t.name) + rec + '</div>' + score + '</div>';
}
function quartersLine(g){
  const a = g.away.linescores || [], h = g.home.linescores || [];
  if (!a.length || !h.length) return '';
  const labels = a.map((_, i) => i < 4 ? 'Q' + (i + 1) : 'OT' + (i - 3));
  return '<div class="quarters">' + labels.map((l, i) => l + ' ' + a[i] + ':' + h[i]).join(' · ') + '</div>';
}
function gameCard(g, opts){
  opts = opts || {};
  const done = g.status === 'STATUS_FINAL';
  const live = g.status === 'STATUS_IN_PROGRESS';
  let when = fmtWhen(g.date);
  if (done) when += ' · koniec';
  if (live) when += ' · <span class="badge gold">NA ŻYWO</span> ' + esc(g.statusDetail || '');
  const aw = done && g.away.score > g.home.score, hw = done && g.home.score > g.away.score;
  let html = '<div class="game' + (opts.clickable ? ' clickable' : '') + '"' +
    (opts.clickable ? ' data-game="' + esc(g.id) + '" title="Pokaż opis meczu"' : '') + '>';
  html += '<div class="when"><span>' + when + '</span>' + (opts.badge ? '<span class="badge gold">' + esc(opts.badge) + '</span>' : '') + '</div>';
  html += teamRow(g.away, done || live, aw, done);
  html += teamRow(g.home, done || live, hw, done);
  if (done || live) html += quartersLine(g);
  if (!done) {
    html += tvLine(g);
    html += '<div class="preview-row"><button class="preview-btn" type="button" data-preview="' +
      esc(g.id) + '">Zapowiedź meczu</button></div>';
  }
  if (done) {
    html += '<div class="game-actions">' +
      [['opis','Opis'],['boxscore','Boxscore'],['skrot','Skrót meczu']].map(([v, label]) =>
        '<button class="game-btn" type="button" data-game-action="' + v +
        '" data-game-id="' + esc(g.id) + '">' + label + '</button>').join('') + '</div>';
  }
  html += '</div>';
  return html;
}

/* ---------- box score ---------- */
const BS_COLS = ['MIN','PTS','FG','FG%','3PT','3P%','FT','FT%','OREB','DREB','REB','AST','STL','BLK','TO','PF','+/-'];
function pct(madeAtt){
  if (!madeAtt || madeAtt.indexOf('-') < 0) return '';
  const [m, a] = madeAtt.split('-').map(Number);
  return a ? (100 * m / a).toFixed(1) : '0.0';
}
function playerRow(p){
  const s = p.stats;
  const vals = {MIN:s.MIN, PTS:s.PTS, FG:s.FG, 'FG%':pct(s.FG), '3PT':s['3PT'], '3P%':pct(s['3PT']),
    FT:s.FT, 'FT%':pct(s.FT), OREB:s.OREB, DREB:s.DREB, REB:s.REB, AST:s.AST, STL:s.STL,
    BLK:s.BLK, TO:s.TO, PF:s.PF, '+/-':s['+/-']};
  return '<tr><td>' + esc(p.name) + '</td>' + BS_COLS.map(c => '<td>' + esc(vals[c] == null ? '' : vals[c]) + '</td>').join('') + '</tr>';
}
function teamBoxTable(tm){
  const starters = tm.players.filter(p => p.starter);
  const bench = tm.players.filter(p => !p.starter);
  let html = '<div class="bs-team-head">' + logoImg(tm.abbr) + '<strong>' + esc(TEAMS[tm.abbr] ? TEAMS[tm.abbr].name : tm.abbr) + '</strong></div>';
  html += '<div class="table-wrap"><table class="bs-table"><thead><tr><th>Zawodnik</th>' +
    BS_COLS.map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>';
  if (starters.length) html += '<tr class="group"><td colspan="' + (BS_COLS.length + 1) + '">Wyjściowa piątka</td></tr>' + starters.map(playerRow).join('');
  if (bench.length) html += '<tr class="group"><td colspan="' + (BS_COLS.length + 1) + '">Ławka</td></tr>' + bench.map(playerRow).join('');
  const t = tm.totals || {};
  const tvals = {MIN:t.MIN, PTS:t.PTS, FG:t.FG, 'FG%':pct(t.FG), '3PT':t['3PT'], '3P%':pct(t['3PT']),
    FT:t.FT, 'FT%':pct(t.FT), OREB:t.OREB, DREB:t.DREB, REB:t.REB, AST:t.AST, STL:t.STL,
    BLK:t.BLK, TO:t.TO, PF:t.PF, '+/-':t['+/-']};
  html += '<tr class="totals"><td>Razem</td>' + BS_COLS.map(c => '<td>' + esc(tvals[c] == null ? '' : tvals[c]) + '</td>').join('') + '</tr>';
  html += '</tbody></table></div>';
  if (tm.dnp && tm.dnp.length)
    html += '<div class="dnp">Nie zagrali: ' + tm.dnp.map(d => esc(d.name) + ' (' + esc(d.reason) + ')').join(', ') + '</div>';
  return html;
}
const CMP_ROWS = [
  ['Rzuty z gry', 'fieldGoalsMade-fieldGoalsAttempted', 'fieldGoalPct', '%'],
  ['Rzuty za 3', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'threePointFieldGoalPct', '%'],
  ['Rzuty wolne', 'freeThrowsMade-freeThrowsAttempted', 'freeThrowPct', '%'],
  ['Zbiórki', 'totalRebounds'], ['Zbiórki w ataku', 'offensiveRebounds'],
  ['Asysty', 'assists'], ['Przechwyty', 'steals'], ['Bloki', 'blocks'],
  ['Straty', 'totalTurnovers'], ['Punkty z kontry', 'fastBreakPoints'],
  ['Punkty z pomalowanego', 'pointsInPaint'], ['Największe prowadzenie', 'largestLead']
];
function panelHead(game){
  return '<div class="bs-head"><h3>' + esc(game.away.name) + ' ' + game.away.score + ' : ' +
    game.home.score + ' ' + esc(game.home.name) + '</h3>' +
    '<button class="close-btn" type="button" data-close-bs>Zamknij</button></div>';
}
function opisHtml(game, box){
  const a = box.teams.find(t => t.abbr === game.away.abbr) || box.teams[0];
  const h = box.teams.find(t => t.abbr === game.home.abbr) || box.teams[1];
  return panelHead(game) + recapHtml(game, box, a, h);
}
function boxScoreHtml(game, box){
  let html = panelHead(game);
  // line score
  const a = box.teams.find(t => t.abbr === game.away.abbr) || box.teams[0];
  const h = box.teams.find(t => t.abbr === game.home.abbr) || box.teams[1];
  if (a && h && a.linescores.length) {
    const labels = a.linescores.map((_, i) => i < 4 ? 'Q' + (i + 1) : 'OT' + (i - 3));
    html += '<div class="table-wrap"><table><thead><tr><th></th>' + labels.map(l => '<th>' + l + '</th>').join('') +
      '<th>Razem</th></tr></thead><tbody>';
    [a, h].forEach(tm => {
      const total = tm.linescores.reduce((x, y) => x + y, 0);
      html += '<tr><td class="team-cell">' + logoImg(tm.abbr) + esc(TEAMS[tm.abbr] ? TEAMS[tm.abbr].name : tm.abbr) + '</td>' +
        tm.linescores.map(v => '<td>' + v + '</td>').join('') + '<td><strong>' + total + '</strong></td></tr>';
    });
    html += '</tbody></table></div>';
  }
  box.teams.forEach(tm => { html += teamBoxTable(tm); });
  if (a && h && a.teamStats && h.teamStats) {
    html += '<h3>Statystyki drużynowe</h3><table class="cmp"><tbody>';
    CMP_ROWS.forEach(row => {
      const [label, key, pctKey, suffix] = row;
      let av = a.teamStats[key], hv = h.teamStats[key];
      if (av == null || hv == null) return;
      if (pctKey) { av += ' (' + a.teamStats[pctKey] + suffix + ')'; hv += ' (' + h.teamStats[pctKey] + suffix + ')'; }
      html += '<tr><td>' + esc(av) + '</td><td class="mid">' + esc(label) + '</td><td>' + esc(hv) + '</td></tr>';
    });
    html += '</tbody></table>';
  }
  const meta = [];
  if (box.venue) meta.push('Hala: ' + box.venue);
  if (box.attendance) meta.push('Frekwencja: ' + Number(box.attendance).toLocaleString('pl-PL'));
  if (meta.length) html += '<div class="meta-line">' + esc(meta.join(' · ')) + '</div>';
  return html;
}
const DNP_PL = [["coach's decision","decyzja trenera"],["not with team","nieobecny przy drużynie"],
  ["personal reasons","sprawy osobiste"],["rest","odpoczynek"],["illness","choroba"],
  ["suspension","zawieszenie"],["right","prawy"],["left","lewy"],["knee","kolano"],["ankle","kostka"],
  ["hamstring","dwugłowy uda"],["calf","łydka"],["groin","pachwina"],["shoulder","bark"],["elbow","łokieć"],
  ["wrist","nadgarstek"],["back","plecy"],["hip","biodro"],["foot","stopa"],["toe","palec u nogi"],
  ["finger","palec"],["thumb","kciuk"],["neck","kark"],["achilles","ścięgno Achillesa"],
  ["soreness","bolesność"],["stiffness","sztywność"],["inflammation","stan zapalny"],["sprain","skręcenie"],
  ["strain","naciągnięcie"],["contusion","stłuczenie"],["fracture","złamanie"],["surgery","operacja"],
  ["management","zarządzanie obciążeniem"],["tightness","napięcie"],["pain","ból"],["injury","uraz"],
  ["pelvis","miednica"],["abdomen","brzuch"],["quad","czworogłowy uda"],["concussion","wstrząśnienie mózgu"],
  ["viral","infekcja wirusowa"],["flu","grypa"],["rib","żebro"],["hand","dłoń"],["arm","ramię"],["leg","noga"]];
function plReason(r){
  if (!r) return 'nie zagrał';
  let s = ' ' + r.trim().toLowerCase() + ' ';
  DNP_PL.forEach(([en, pl]) => { s = s.split(' ' + en + ' ').join(' ' + pl + ' '); });
  s = s.trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function parseSummaryLive(d, id){
  const hdr = (d.header && d.header.competitions && d.header.competitions[0]) || {};
  const gi = d.gameInfo || {};
  const box = {id, venue: gi.venue && gi.venue.fullName, attendance: gi.attendance, teams: []};
  const art = d.article || {};
  if (art.type === 'Recap' && art.links && art.links.web && art.links.web.href)
    box.articleUrl = art.links.web.href;
  box.highlight = pickHighlight(d.videos);
  box.flow = flowFromPlays(d.plays);
  box.series = seriesFromSummary(d.seasonseries);
  const lines = {};
  (hdr.competitors || []).forEach(c => {
    lines[c.team.abbreviation] = (c.linescores || []).map(l => Math.round(parseFloat(l.value != null ? l.value : l.displayValue)));
  });
  const teamStats = {};
  ((d.boxscore && d.boxscore.teams) || []).forEach(tb => {
    teamStats[tb.team.abbreviation] = {};
    (tb.statistics || []).forEach(s => { teamStats[tb.team.abbreviation][s.name] = s.displayValue; });
  });
  ((d.boxscore && d.boxscore.players) || []).forEach(pb => {
    const ab = pb.team.abbreviation, st = pb.statistics[0], names = st.names;
    const players = [], dnp = [];
    (st.athletes || []).forEach(a => {
      if (a.didNotPlay) dnp.push({name: a.athlete.displayName, reason: plReason(a.reason)});
      else {
        const stats = {}; names.forEach((n, i) => { stats[n] = (a.stats || [])[i]; });
        players.push({name: a.athlete.displayName, starter: !!a.starter, stats});
      }
    });
    const totals = {}; names.forEach((n, i) => { totals[n] = (st.totals || [])[i]; });
    box.teams.push({abbr: ab, linescores: lines[ab] || [], totals, players, dnp, teamStats: teamStats[ab] || {}});
  });
  return box;
}

/* Skrót meczu: ESPN summary niesie listę klipów; właściwy skrót całego meczu
   ma nagłówek „...: Game Highlights” (tracking.coverageType „Final Game
   Highlight”), ok. 70-90 s, z bezpośrednim mp4 i HLS na CDN Akamai
   (CORS *, bez tokenu w adresie). Pojedynczych akcji nie pokazujemy jako
   skrótu — gdy ESPN nie opublikował skrótu, panel mówi to wprost i daje
   linki zewnętrzne (YouTube/ESPN). */
function pickHighlight(videos){
  const cands = (videos || []).filter(v => {
    const head = (v.headline || '').toLowerCase();
    const cov = ((v.tracking && v.tracking.coverageType) || '').toLowerCase();
    return head.includes('game highlights') || cov.includes('game highlight');
  }).map(v => {
    const src = (v.links && v.links.source) || {};
    return {title: v.headline, duration: v.duration || null,
      thumbnail: v.thumbnail || null,
      mp4: (src.HD && src.HD.href) || src.href || null,
      hls: (src.HLS && src.HLS.href) || null,
      web: (v.links && v.links.web && v.links.web.href) || null};
  }).filter(v => v.mp4 || v.hls);
  if (!cands.length) return null;
  return cands.sort((x, y) => (y.duration || 0) - (x.duration || 0))[0];
}
function fmtDuration(sec){
  if (!sec) return '';
  return Math.floor(sec / 60) + ':' + String(Math.round(sec % 60)).padStart(2, '0');
}
function youtubeSearchUrl(game){
  const d = new Intl.DateTimeFormat('en-US', {timeZone: 'America/New_York',
    month: 'long', day: 'numeric', year: 'numeric'}).format(new Date(game.date));
  const q = game.away.name + ' vs ' + game.home.name + ' highlights ' + d;
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
}
function skrotHtml(game, box){
  let html = panelHead(game);
  const hl = box && box.highlight;
  if (hl) {
    html += '<div class="skrot"><h3>Skrót meczu</h3>' +
      '<p class="skrot-title">' + esc(hl.title) +
      (hl.duration ? ' · ' + fmtDuration(hl.duration) : '') + '</p>' +
      '<div class="video-wrap"><video controls preload="none" playsinline' +
      (hl.thumbnail ? ' poster="' + esc(hl.thumbnail) + '"' : '') +
      (hl.hls ? ' data-hls="' + esc(hl.hls) + '"' : '') + '>' +
      (hl.mp4 ? '<source src="' + esc(hl.mp4) + '" type="video/mp4">' : '') +
      '</video></div>' +
      '<p class="skrot-links">Jeśli odtwarzacz nie działa w Twojej sieci: ' +
      (hl.web ? '<a href="' + esc(hl.web) + '" target="_blank" rel="noopener">skrót na ESPN</a> · ' : '') +
      '<a href="' + esc(youtubeSearchUrl(game)) + '" target="_blank" rel="noopener">szukaj skrótu na YouTube</a></p></div>';
  } else {
    html += '<div class="skrot"><h3>Skrót meczu</h3>' +
      '<p>ESPN nie opublikował skrótu wideo tego meczu.</p>' +
      '<p class="skrot-links"><a href="' + esc(youtubeSearchUrl(game)) +
      '" target="_blank" rel="noopener">Szukaj skrótu na YouTube</a>' +
      (box && box.articleUrl
        ? ' · <a href="' + esc(box.articleUrl) + '" target="_blank" rel="noopener">opis meczu na ESPN</a>'
        : '') + '</p></div>';
  }
  return html;
}
/* HLS: Safari gra natywnie, Chrome/Android potrzebuje hls.js (ładowany
   leniwie dopiero po otwarciu skrótu); przy błędzie zostaje progresywny mp4. */
let hlsLibPromise = null;
function loadHlsLib(){
  if (window.Hls) return Promise.resolve(window.Hls);
  if (!hlsLibPromise) hlsLibPromise = new Promise(resolve => {
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js';
    sc.onload = () => resolve(window.Hls || null);
    sc.onerror = () => resolve(null);
    document.head.appendChild(sc);
  });
  return hlsLibPromise;
}
async function attachVideo(panel){
  const video = panel.querySelector('video[data-hls]');
  if (!video) return;
  const hlsUrl = video.getAttribute('data-hls');
  if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = hlsUrl;
    return;
  }
  const Hls = await loadHlsLib();
  if (!panel.isConnected || !Hls || !Hls.isSupported()) return; // zostaje mp4
  const hls = new Hls({maxBufferLength: 30});
  panel._hls = hls;
  hls.loadSource(hlsUrl);
  hls.attachMedia(video);
}
function destroyPanel(panel){
  if (panel._hls) { try { panel._hls.destroy(); } catch(e){} panel._hls = null; }
  const video = panel.querySelector('video');
  if (video) { try { video.pause(); } catch(e){} }
  panel.remove();
}

const boxCache = {};
async function fetchBoxScore(game){
  if (boxCache[game.id]) return boxCache[game.id];
  try {
    const r = await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=' + game.id);
    if (r.ok) {
      const box = parseSummaryLive(await r.json(), game.id);
      if (box.teams.length === 2) { boxCache[game.id] = box; return box; }
    }
  } catch(e){}
  return S.boxscores[game.id] || null;
}

/* ---------- opis meczu i zapowiedź ----------
   Polskie teksty generowane deterministycznie z prawdziwych danych ESPN:
   przebieg kwart i play-by-play, linie zawodników, statystyki drużyn,
   bilanse, forma, bezpośrednie mecze sezonu, liderzy i kontuzje.
   Gotowy angielski recap ESPN nie jest wklejany — dajemy tylko link. */
function plForm(n, one, few, many){
  n = Math.abs(n);
  if (n === 1) return one;
  const d = n % 10, h = n % 100;
  return (d >= 2 && d <= 4 && !(h >= 12 && h <= 14)) ? few : many;
}
const pkt = n => n + ' ' + plForm(n, 'punkt', 'punkty', 'punktów');
const zb = n => n + ' ' + plForm(n, 'zbiórkę', 'zbiórki', 'zbiórek');
const ast = n => n + ' ' + plForm(n, 'asystę', 'asysty', 'asyst');
function shortName(abbr){ return (TEAMS[abbr] && TEAMS[abbr].short) || abbr; }
function flowFromPlays(plays){
  if (!plays || !plays.length) return null;
  let leadChanges = 0, ties = 0, prevSign = 0, maxHome = 0, maxAway = 0;
  let runTeam = null, runPts = 0, bestRun = null, lastChange = null;
  plays.forEach(p => {
    if (p.awayScore == null || p.homeScore == null) return;
    const diff = p.homeScore - p.awayScore;
    if (diff > maxHome) maxHome = diff;
    if (-diff > maxAway) maxAway = -diff;
    const sign = Math.sign(diff);
    if (sign !== 0 && prevSign !== 0 && sign !== prevSign) {
      leadChanges++;
      lastChange = {period: p.period && p.period.number, clock: p.clock && p.clock.displayValue};
    }
    if (sign === 0 && prevSign !== 0 && (p.awayScore || p.homeScore)) ties++;
    if (sign !== 0) prevSign = sign;
    if (p.scoringPlay && p.scoreValue) {
      const team = p.team && p.team.id;
      if (team && team === runTeam) runPts += p.scoreValue;
      else { runTeam = team; runPts = p.scoreValue; }
      if (!bestRun || runPts > bestRun.pts)
        bestRun = {pts: runPts, teamId: team, period: p.period && p.period.number};
    }
  });
  return {leadChanges, ties, maxHome, maxAway, bestRun, lastChange};
}
function seriesFromSummary(seasonseries){
  const ss = (seasonseries || []).find(s => s.type === 'season') || (seasonseries || [])[0];
  if (!ss || !ss.events) return null;
  const done = ss.events.filter(e => e.status === 'post' || (e.statusType && e.statusType.completed));
  const wins = {};
  const meetings = done.map(e => {
    const cs = (e.competitors || []).map(c => ({
      abbr: c.team && c.team.abbreviation, score: parseInt(c.score, 10)}));
    if (cs.length === 2 && cs.every(c => c.abbr && isFinite(c.score))) {
      const w = cs[0].score > cs[1].score ? cs[0] : cs[1];
      wins[w.abbr] = (wins[w.abbr] || 0) + 1;
      return {date: e.date, a: cs[0], b: cs[1]};
    }
    return null;
  }).filter(Boolean).sort((x, y) => new Date(x.date) - new Date(y.date));
  return {wins, meetings, total: ss.totalCompetitions || null};
}
function playerLine(p){
  const s = p.stats;
  const parts = [pkt(parseInt(s.PTS, 10) || 0)];
  const r = parseInt(s.REB, 10) || 0, a = parseInt(s.AST, 10) || 0;
  if (r >= 5) parts.push(zb(r));
  if (a >= 4) parts.push(ast(a));
  const stl = parseInt(s.STL, 10) || 0, blk = parseInt(s.BLK, 10) || 0;
  if (stl >= 3) parts.push(stl + ' ' + plForm(stl, 'przechwyt', 'przechwyty', 'przechwytów'));
  if (blk >= 3) parts.push(blk + ' ' + plForm(blk, 'blok', 'bloki', 'bloków'));
  const cats = [parseInt(s.PTS, 10) || 0, r, a, stl, blk].filter(v => v >= 10).length;
  if (cats >= 3) parts.push('triple-double');
  else if (cats === 2) parts.push('double-double');
  return parts.join(', ');
}
function topScorer(tm){
  return [...tm.players].sort((x, y) =>
    (parseInt(y.stats.PTS, 10) || 0) - (parseInt(x.stats.PTS, 10) || 0))[0];
}
function benchPoints(tm){
  return tm.players.filter(p => !p.starter)
    .reduce((sum, p) => sum + (parseInt(p.stats.PTS, 10) || 0), 0);
}
function recapHtml(game, box, a, h){
  if (!a || !h || game.away.score == null || game.home.score == null) return '';
  const awayWon = game.away.score > game.home.score;
  const W = awayWon ? a : h, L = awayWon ? h : a;
  const wScore = Math.max(game.away.score, game.home.score);
  const lScore = Math.min(game.away.score, game.home.score);
  const margin = wScore - lScore;
  const ot = Math.max(a.linescores.length, h.linescores.length) - 4;
  const paras = [];
  // 1. wynik i charakter meczu
  let p1 = (awayWon ? 'Goście lepsi w ' + (box.venue ? 'hali ' + box.venue : 'tym meczu') + ': ' : 'Gospodarze lepsi u siebie: ') +
    esc(game.away.name) + ' ' + game.away.score + ':' + game.home.score + ' ' + esc(game.home.name) + '. ';
  if (ot > 0) p1 += 'O zwycięstwie ' + shortName(W.abbr) + ' zdecydowała ' +
    (ot === 1 ? 'dogrywka' : ot + ' dogrywki') + '. ';
  else if (margin <= 3) p1 += 'Mecz rozstrzygnął się w końcówce — różnica wyniosła zaledwie ' + pkt(margin) + '. ';
  else if (margin <= 9) p1 += 'Było wyrównanie, a końcowa różnica to ' + pkt(margin) + '. ';
  else if (margin >= 25) p1 += 'To był jednostronny mecz, zakończony różnicą ' + margin + ' pkt' + '. ';
  else p1 += 'Zwycięstwo ' + shortName(W.abbr) + ' różnicą ' + margin + ' pkt' + ' nie podlegało dyskusji w końcówce. ';
  paras.push(p1.trim());
  // 2. przebieg kwart
  if (a.linescores.length >= 4 && h.linescores.length >= 4) {
    const cum = (tm, n) => tm.linescores.slice(0, n).reduce((x, y) => x + y, 0);
    const half = {a: cum(a, 2), h: cum(h, 2)}, q3 = {a: cum(a, 3), h: cum(h, 3)};
    const wHalf = awayWon ? half.a : half.h, lHalf = awayWon ? half.h : half.a;
    const wQ3 = awayWon ? q3.a : q3.h, lQ3 = awayWon ? q3.h : q3.a;
    let p2 = '';
    if (wHalf < lHalf) p2 += 'Do przerwy prowadziła drużyna ' + shortName(L.abbr) + ' ' +
      Math.max(half.a, half.h) + ':' + Math.min(half.a, half.h) + ', ';
    else if (wHalf > lHalf) p2 += 'Drużyna ' + shortName(W.abbr) + ' prowadziła już do przerwy ' +
      Math.max(half.a, half.h) + ':' + Math.min(half.a, half.h) + ', ';
    else p2 += 'Do przerwy był remis ' + half.a + ':' + half.h + ', ';
    if (wQ3 < lQ3) p2 += 'a przed czwartą kwartą wciąż przegrywała ' + (lQ3 - wQ3) + ' pkt. ' +
      'Decydująca okazała się ostatnia kwarta, wygrana ' +
      (awayWon ? a.linescores[3] : h.linescores[3]) + ':' + (awayWon ? h.linescores[3] : a.linescores[3]) + '.';
    else if (wQ3 > lQ3) p2 += 'a po trzech kwartach przewaga wynosiła ' + (wQ3 - lQ3) + ' pkt (' +
      Math.max(q3.a, q3.h) + ':' + Math.min(q3.a, q3.h) + ').';
    else p2 += 'a po trzech kwartach znów był remis ' + q3.a + ':' + q3.h + '.';
    const flow = box.flow;
    if (flow) {
      const maxDeficit = awayWon ? flow.maxHome : flow.maxAway;
      if (maxDeficit >= 12) p2 += ' Zwycięzcy odrobili w trakcie meczu stratę sięgającą ' + pkt(maxDeficit) + '.';
      else if (flow.leadChanges >= 10) p2 += ' Prowadzenie zmieniało się aż ' + flow.leadChanges + ' razy.';
      if (flow.bestRun && flow.bestRun.pts >= 14)
        p2 += ' Najdłuższa seria punktowa meczu to ' + flow.bestRun.pts + ':0' +
          (flow.bestRun.period ? ' w kwarcie ' + flow.bestRun.period : '') + '.';
    }
    paras.push(p2);
  }
  // 3. zawodnicy
  const wTop = topScorer(W), lTop = topScorer(L);
  if (wTop) {
    let p3 = 'Najwięcej dla zwycięzców zdobył ' + wTop.name + ' — ' + playerLine(wTop) + '.';
    const wSecond = [...W.players].filter(p => p !== wTop)
      .sort((x, y) => (parseInt(y.stats.PTS, 10) || 0) - (parseInt(x.stats.PTS, 10) || 0))[0];
    if (wSecond && (parseInt(wSecond.stats.PTS, 10) || 0) >= 18)
      p3 += ' Wsparł go ' + wSecond.name + ' (' + playerLine(wSecond) + ').';
    if (lTop && (parseInt(lTop.stats.PTS, 10) || 0) >= 20)
      p3 += ' W drużynie ' + shortName(L.abbr) + ' najskuteczniejszy był ' + lTop.name +
        ' — ' + playerLine(lTop) + ', ale to nie wystarczyło.';
    paras.push(p3);
  }
  // 4. statystyki drużyn + kontekst
  const ts = tm => tm.teamStats || {};
  const num = (tm, k) => parseFloat(ts(tm)[k]);
  const facts = [];
  if (isFinite(num(W, 'fieldGoalPct')) && isFinite(num(L, 'fieldGoalPct')) &&
      num(W, 'fieldGoalPct') - num(L, 'fieldGoalPct') >= 5)
    facts.push('skuteczność z gry ' + num(W, 'fieldGoalPct') + '% do ' + num(L, 'fieldGoalPct') + '%');
  const wTp = (ts(W)['threePointFieldGoalsMade-threePointFieldGoalsAttempted'] || '').split('-')[0];
  const lTp = (ts(L)['threePointFieldGoalsMade-threePointFieldGoalsAttempted'] || '').split('-')[0];
  if (wTp && lTp && wTp - lTp >= 4)
    facts.push('rzuty za trzy ' + wTp + ' do ' + lTp);
  if (isFinite(num(W, 'totalRebounds')) && num(W, 'totalRebounds') - num(L, 'totalRebounds') >= 7)
    facts.push('zbiórki ' + num(W, 'totalRebounds') + ' do ' + num(L, 'totalRebounds'));
  if (isFinite(num(W, 'turnoverPoints')) && num(W, 'turnoverPoints') - num(L, 'turnoverPoints') >= 8)
    facts.push('punkty po stratach rywala ' + num(W, 'turnoverPoints') + ' do ' + num(L, 'turnoverPoints'));
  const wBench = benchPoints(W), lBench = benchPoints(L);
  if (wBench - lBench >= 12)
    facts.push('punkty ławki ' + wBench + ' do ' + lBench);
  let p4 = '';
  if (facts.length) p4 += 'W liczbach przewaga drużyny ' + shortName(W.abbr) + ' to przede wszystkim ' +
    facts.slice(0, 3).join(', ') + '. ';
  const wRec = awayWon ? game.away.record : game.home.record;
  const lRec = awayWon ? game.home.record : game.away.record;
  if (wRec && lRec) p4 += 'Bilans po meczu: ' + shortName(W.abbr) + ' ' + wRec + ', ' +
    shortName(L.abbr) + ' ' + lRec + '.';
  if (box.series && box.series.meetings.length > 1) {
    const wa = box.series.wins[game.away.abbr] || 0, wh = box.series.wins[game.home.abbr] || 0;
    p4 += ' W bezpośrednich meczach tego sezonu jest ' + wa + ':' + wh +
      ' (z perspektywy ' + shortName(game.away.abbr) + ').';
  }
  if (p4.trim()) paras.push(p4.trim());
  let html = '<div class="recap"><h3>Opis meczu</h3>' +
    paras.map(p => '<p>' + esc(p) + '</p>').join('');
  if (box.articleUrl)
    html += '<p class="espn-link"><a href="' + esc(box.articleUrl) +
      '" target="_blank" rel="noopener">Pełny opis meczu na ESPN (po angielsku)</a></p>';
  html += '</div>';
  return html;
}

/* zapowiedź meczu nierozegranego */
const previewCache = {};
async function fetchPreviewData(game){
  if (previewCache[game.id]) return previewCache[game.id];
  let data = null;
  try {
    const d = await fetchJson(SITE + '/summary?event=' + game.id);
    const art = d.article || {};
    data = {
      series: seriesFromSummary(d.seasonseries),
      lastFive: {}, leaders: {}, injuries: {},
      articleUrl: art.type === 'Preview' && art.links && art.links.web ? art.links.web.href : null,
      predictor: null, venue: d.gameInfo && d.gameInfo.venue && d.gameInfo.venue.fullName
    };
    (d.lastFiveGames || []).forEach(t => {
      data.lastFive[t.team.abbreviation] = (t.events || []).map(e => e.gameResult).filter(Boolean);
    });
    (d.leaders || []).forEach(t => {
      data.leaders[t.team.abbreviation] = (t.leaders || []).map(l => ({
        name: l.name, player: l.leaders && l.leaders[0] && l.leaders[0].athlete.displayName,
        value: l.leaders && l.leaders[0] && l.leaders[0].displayValue}));
    });
    (d.injuries || []).forEach(t => {
      data.injuries[t.team.abbreviation] = (t.injuries || []).map(i => ({
        name: i.athlete.displayName, status: i.status,
        type: i.details && i.details.type}));
    });
    if (d.predictor && d.predictor.homeTeam && d.predictor.homeTeam.gameProjection)
      data.predictor = parseFloat(d.predictor.homeTeam.gameProjection);
  } catch(e){ data = null; }
  previewCache[game.id] = data;
  return data;
}
function standingRow(abbr){
  return [...(state.standings.East || []), ...(state.standings.West || [])]
    .find(r => r.abbr === abbr) || null;
}
function confName(abbr){
  if ((state.standings.East || []).some(r => r.abbr === abbr)) return 'Wschodzie';
  if ((state.standings.West || []).some(r => r.abbr === abbr)) return 'Zachodzie';
  return null;
}
function previewHtml(game, data){
  const A = game.away, H = game.home;
  const sA = standingRow(A.abbr), sH = standingRow(H.abbr);
  const paras = [];
  // 1. zestawienie: bilanse, miejsca, forma
  const describe = (t, s, home) => {
    let txt = t.name + (home ? ' (gospodarze)' : ' (goście)');
    const bits = [];
    if (t.record) bits.push('bilans ' + t.record);
    else if (s) bits.push('bilans ' + s.w + '-' + s.l);
    if (s) {
      const conf = confName(t.abbr);
      bits.push(s.seed + '. miejsce na ' + conf);
      bits.push('ostatnie 10 meczów: ' + s.l10);
      bits.push('seria ' + s.streak);
      bits.push(home ? 'u siebie ' + s.home : 'na wyjeździe ' + s.road);
    }
    return txt + (bits.length ? ' — ' + bits.join(', ') : '');
  };
  let p1 = describe(A, sA, false) + '; ' + describe(H, sH, true) + '.';
  if (data && data.lastFive) {
    const form = ab => (data.lastFive[ab] || []).map(r => r === 'W' ? 'W' : 'P').join(' ');
    if (form(A.abbr) && form(H.abbr))
      p1 += ' Ostatnie pięć meczów: ' + shortName(A.abbr) + ' ' + form(A.abbr) +
        ', ' + shortName(H.abbr) + ' ' + form(H.abbr) + ' (W — wygrana, P — porażka).';
  }
  paras.push(p1);
  // 2. bezpośrednie mecze sezonu
  if (data && data.series && data.series.meetings.length) {
    const wa = data.series.wins[A.abbr] || 0, wh = data.series.wins[H.abbr] || 0;
    const last = data.series.meetings[data.series.meetings.length - 1];
    const lastTxt = last.a.abbr + ' ' + last.a.score + ':' + last.b.score + ' ' + last.b.abbr +
      ' (' + new Intl.DateTimeFormat('pl-PL', {timeZone:'Europe/Warsaw', day:'numeric', month:'numeric'}).format(new Date(last.date)) + ')';
    paras.push('W tym sezonie drużyny grały już ze sobą ' +
      data.series.meetings.length + ' ' +
      plForm(data.series.meetings.length, 'raz', 'razy', 'razy') +
      '; bilans bezpośrednich meczów to ' + wa + ':' + wh + ' z perspektywy ' +
      shortName(A.abbr) + '. Ostatnie spotkanie: ' + lastTxt + '.');
  } else if (data && data.series) {
    paras.push('To pierwsze starcie tych drużyn w tym sezonie.');
  }
  // 3. porównanie statystyk i liderzy
  const adv = ab => (state.advanced || []).find(r => r.abbr === ab);
  const aA = adv(A.abbr), aH = adv(H.abbr);
  let p3 = '';
  const dec = v => String(v).replace('.', ',');
  const dec1 = v => v.toFixed(1).replace('.', ',');
  if (sA && sH && sA.ppg && sH.ppg)
    p3 += 'Średnio na mecz: ' + shortName(A.abbr) + ' zdobywa ' + dec(sA.ppg) + ' pkt i traci ' + dec(sA.oppg) +
      ', a ' + shortName(H.abbr) + ' zdobywa ' + dec(sH.ppg) + ' pkt i traci ' + dec(sH.oppg) + '. ';
  if (aA && aH)
    p3 += 'Rating ofensywny: ' + dec1(aA.ortg) + ' do ' + dec1(aH.ortg) +
      ', defensywny: ' + dec1(aA.drtg) + ' do ' + dec1(aH.drtg) +
      ', tempo gry: ' + dec1(aA.pace) + ' do ' + dec1(aH.pace) +
      ' posiadań (w kolejności ' + shortName(A.abbr) + ' – ' + shortName(H.abbr) + '). ';
  if (data && data.leaders) {
    const lead = ab => {
      const l = (data.leaders[ab] || []).find(x => x.name === 'pointsPerGame');
      return l && l.player ? l.player + ' (' + String(l.value).replace('.', ',') + ' pkt/mecz)' : null;
    };
    if (lead(A.abbr) && lead(H.abbr))
      p3 += 'Najskuteczniejsi w sezonie: ' + lead(A.abbr) + ' po stronie gości i ' +
        lead(H.abbr) + ' po stronie gospodarzy.';
  }
  if (p3.trim()) paras.push(p3.trim());
  // 4. kontuzje
  const injTxt = ab => {
    const list = (data && data.injuries && data.injuries[ab]) || [];
    const out = list.filter(i => i.status === 'Out');
    const dtd = list.filter(i => i.status !== 'Out');
    const parts = [];
    if (out.length) parts.push('nie zagrają: ' + out.map(i => i.name).join(', '));
    if (dtd.length) parts.push('pod znakiem zapytania: ' + dtd.map(i => i.name).join(', '));
    return parts.length ? shortName(ab) + ' — ' + parts.join('; ') : null;
  };
  const injParts = [injTxt(A.abbr), injTxt(H.abbr)].filter(Boolean);
  if (injParts.length) paras.push('Kontuzje i nieobecni: ' + injParts.join('. ') + '.');
  // 5. hala, godzina, model ESPN
  let p5 = 'Mecz ' + fmtDay(game.date).toLowerCase() + ' o ' +
    dtfTime.format(new Date(game.date)) + ' czasu polskiego';
  const venue = (data && data.venue) || game.venue;
  if (venue) p5 += ', hala ' + venue;
  p5 += '.';
  if (data && isFinite(data.predictor))
    p5 += ' Model ESPN daje gospodarzom ' + String(Math.round(data.predictor)).replace('.', ',') +
      '% szans na zwycięstwo.';
  paras.push(p5);
  let html = '<div class="recap"><h3>Zapowiedź meczu</h3>' +
    paras.map(p => '<p>' + esc(p) + '</p>').join('');
  if (data && data.articleUrl)
    html += '<p class="espn-link"><a href="' + esc(data.articleUrl) +
      '" target="_blank" rel="noopener">Pełna zapowiedź na ESPN (po angielsku)</a></p>';
  html += '</div>';
  return html;
}

/* ---------- state ---------- */
// klucze migawki mają daty w nazwie (results1219, tonight1220, ...) — bierzemy je po wzorcu
function snapGames(prefix){
  return Object.keys(S).filter(k => new RegExp('^' + prefix + '\\d+$').test(k))
    .sort().flatMap(k => S[k] || []);
}
const snapResults = snapGames('results');
const state = {
  results: snapResults,
  tonight: snapGames('tonight'),
  tomorrow: snapGames('tomorrow'),
  christmas: snapGames('christmas'),
  standings: S.standings,
  warriorsNext: S.warriorsNext10,
  warriorsLast: S.warriorsLast5,
  nightPerf: S.nightPerf || [],
  nightPerfNight: snapResults.length
    ? snapResults.map(g => usDateKey(g.date)).sort().reverse()[0] : null,
  leaders: S.leaders,
  advanced: S.advanced,
  warriorsPlayers: S.warriorsPlayers,
  warriorsRoster: S.warriorsRoster,
  injuriesFiltered: S.injuriesFiltered,
  injuriesMajor: S.injuriesMajor,
  records: S.records
};
// zweryfikowane ręcznie kanały USA z migawki (nadpisania ESPN) — zachowujemy je przy odświeżeniu na żywo
const snapBroadcasts = {};
[...state.results, ...state.tonight, ...state.tomorrow, ...state.christmas,
 ...state.warriorsNext, ...state.warriorsLast].forEach(g => {
  if (g.broadcasts && g.broadcasts.length) snapBroadcasts[g.id] = g.broadcasts;
});
const gameById = {};
function indexGames(){
  [...state.results, ...state.tonight, ...state.tomorrow, ...state.christmas,
   ...state.warriorsNext, ...state.warriorsLast]
    .forEach(g => { gameById[g.id] = g; });
}
indexGames();

/* ---------- pages ---------- */
function renderWyniki(){
  const el = $('#page-wyniki');
  const byNight = {};
  state.results.forEach(g => {
    const key = usDateKey(g.date);
    (byNight[key] = byNight[key] || []).push(g);
  });
  const nights = Object.keys(byNight).sort().reverse();
  let html = '';
  nights.forEach((key, idx) => {
    const games = byNight[key];
    html += '<h2>Wyniki — noc ' + esc(fmtDay(games[0].date)) + '</h2><div class="grid" data-results-grid>';
    html += games.map(g => gameCard(g, {clickable: true})).join('');
    html += '</div>';
    if (idx === 0 && state.nightPerf.length && state.nightPerfNight === key) {
      html += '<h2>Występy nocy</h2><div class="card"><div class="table-wrap"><table><thead><tr>' +
        '<th>Zawodnik</th><th>Drużyna</th><th>PKT</th><th>ZB</th><th>AS</th><th>PRZ</th><th>BLK</th></tr></thead><tbody>';
      html += state.nightPerf.map(p => '<tr><td>' + esc(p.name) + '</td><td class="team-cell">' + logoImg(p.abbr) +
        esc(TEAMS[p.abbr] ? TEAMS[p.abbr].name : p.abbr) + '</td><td>' + p.pts + '</td><td>' + p.reb +
        '</td><td>' + p.ast + '</td><td>' + p.stl + '</td><td>' + p.blk + '</td></tr>').join('');
      html += '</tbody></table></div></div>';
    }
  });
  el.innerHTML = html;
}
function renderDzis(){
  const el = $('#page-dzis');
  let html = '<h2>Mecze dzisiejszej nocy</h2><div class="grid">' +
    state.tonight.map(g => gameCard(g, {clickable: g.status === 'STATUS_FINAL'})).join('') + '</div>';
  html += '<h2>Następna noc</h2><div class="grid">' +
    state.tomorrow.map(g => gameCard(g, {clickable: g.status === 'STATUS_FINAL'})).join('') + '</div>';
  html += '<h2>Mecze świąteczne</h2><div class="grid">' +
    state.christmas.map(g => gameCard(g, {clickable: g.status === 'STATUS_FINAL',
      badge: (g.home.abbr === 'GS' || g.away.abbr === 'GS') ? 'Warriors' : null})).join('') + '</div>';
  el.innerHTML = html;
}
function standingsTable(rows, title){
  let html = '<h2>' + title + '</h2><div class="card"><div class="table-wrap"><table><thead><tr>' +
    '<th>#</th><th>Drużyna</th><th>W</th><th>P</th><th>%</th><th>Strata</th><th>Dom</th><th>Wyjazd</th><th>L10</th><th>Seria</th><th>PKT/m</th><th>PKT tracone/m</th>' +
    '</tr></thead><tbody>';
  html += rows.map(r => '<tr' + (r.abbr === 'GS' ? ' class="gsw-row"' : '') + '><td>' + r.seed + '</td>' +
    '<td class="team-cell">' + logoImg(r.abbr) + esc(r.name) + '</td><td>' + r.w + '</td><td>' + r.l +
    '</td><td>' + esc(r.pct) + '</td><td>' + esc(r.gb) + '</td><td>' + esc(r.home) + '</td><td>' + esc(r.road) +
    '</td><td>' + esc(r.l10) + '</td><td>' + esc(r.streak) + '</td><td>' + esc(r.ppg) + '</td><td>' + esc(r.oppg) + '</td></tr>').join('');
  html += '</tbody></table></div></div>';
  return html;
}
function renderTabela(){
  $('#page-tabela').innerHTML =
    standingsTable(state.standings.East, 'Konferencja Wschodnia') +
    standingsTable(state.standings.West, 'Konferencja Zachodnia');
}
function heroHtml(g, label){
  return '<div class="hero"><div class="when">' + esc(label) + ' · ' + esc(fmtDay(g.date)) + ', ' +
    esc(dtfTime.format(new Date(g.date))) + ' czasu polskiego' + (g.venue ? ' · ' + esc(g.venue) : '') + '</div>' +
    '<div class="hero-teams">' +
    '<div class="ht">' + logoImg(g.away.abbr) + '<div>' + esc(g.away.name) + '</div><div class="rec">' + esc(g.away.record || '') + '</div></div>' +
    '<div class="vs">@</div>' +
    '<div class="ht">' + logoImg(g.home.abbr) + '<div>' + esc(g.home.name) + '</div><div class="rec">' + esc(g.home.record || '') + '</div></div>' +
    '</div><div class="countdown" data-countdown="' + esc(g.date) + '"></div>' + tvLine(g) +
    '<div class="preview-row"><button class="preview-btn" type="button" data-preview="' +
    esc(g.id) + '">Zapowiedź meczu</button></div></div>';
}
function injuryRows(list){
  return list.map(i => {
    const cls = i.status === 'Out' ? 'inj-out' : 'inj-dtd';
    const statusPl = i.status === 'Out' ? 'nie zagra' : (i.status === 'Day-To-Day' ? 'dzień po dniu' : i.status);
    const ret = i.returnDate ? ' · powrót ok. ' + esc(i.returnDate) : '';
    const type = i.type ? ' · ' + esc(plReason(i.type).toLowerCase()) : '';
    return '<tr><td>' + esc(i.name) + '</td><td class="team-cell">' + logoImg(i.abbr) +
      esc(TEAMS[i.abbr] ? TEAMS[i.abbr].name : i.abbr) + '</td><td class="inj-status ' + cls + '">' +
      esc(statusPl) + '</td><td style="text-align:left;white-space:normal">' + esc((type + ret).replace(/^ · /, '')) + '</td></tr>';
  }).join('');
}
function injuriesTable(list, title){
  if (!list.length) return '';
  return '<h3>' + title + '</h3><div class="card"><div class="table-wrap"><table><thead><tr>' +
    '<th>Zawodnik</th><th>Drużyna</th><th>Status</th><th style="text-align:left">Szczegóły</th></tr></thead><tbody>' +
    injuryRows(list) + '</tbody></table></div></div>';
}
let warriorsSort = {key: 'pts', dir: -1};
function warriorsPlayersTable(){
  const cols = [['name','Zawodnik'],['pos','Poz.'],['gp','M'],['min','MIN'],['pts','PKT'],['reb','ZB'],
    ['ast','AS'],['stl','PRZ'],['blk','BLK'],['fg','FG%'],['tp','3P%'],['ft','FT%'],['tpm','3PT/m']];
  const rows = [...state.warriorsPlayers].sort((a, b) => {
    const x = a[warriorsSort.key], y = b[warriorsSort.key];
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * warriorsSort.dir;
  });
  let html = '<div class="card"><div class="table-wrap"><table><thead><tr>' +
    cols.map(([k, label]) => '<th class="sortable" data-wsort="' + k + '">' + label +
      (warriorsSort.key === k ? (warriorsSort.dir < 0 ? ' ↓' : ' ↑') : '') + '</th>').join('') +
    '</tr></thead><tbody>';
  html += rows.map(p => '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.pos || '') + '</td><td>' + p.gp +
    '</td><td>' + p.min.toFixed(1) + '</td><td>' + p.pts.toFixed(1) + '</td><td>' + p.reb.toFixed(1) +
    '</td><td>' + p.ast.toFixed(1) + '</td><td>' + p.stl.toFixed(1) + '</td><td>' + p.blk.toFixed(1) +
    '</td><td>' + p.fg.toFixed(1) + '</td><td>' + p.tp.toFixed(1) + '</td><td>' + p.ft.toFixed(1) +
    '</td><td>' + p.tpm.toFixed(1) + '</td></tr>').join('');
  html += '</tbody></table></div>';
  const played = new Set(state.warriorsPlayers.map(p => p.name));
  const notPlayed = state.warriorsRoster.filter(n => !played.has(n));
  if (notPlayed.length)
    html += '<div class="note" style="margin-top:8px">Jeszcze nie zagrali w tym sezonie: ' + esc(notPlayed.join(', ')) + '.</div>';
  html += '</div>';
  return html;
}
function renderWarriors(){
  const el = $('#page-warriors');
  const next = state.warriorsNext[0];
  const xmas = state.christmas.find(g => g.home.abbr === 'GS' || g.away.abbr === 'GS');
  let html = '';
  if (next) html += heroHtml(next, 'Następny mecz Warriors');
  if (xmas && (!next || xmas.id !== next.id)) html += heroHtml(xmas, 'Mecz świąteczny Warriors');
  const gs = state.standings.West.find(r => r.abbr === 'GS');
  if (gs) html += '<div class="card"><strong>Golden State Warriors</strong> · bilans ' + gs.w + '–' + gs.l +
    ' · ' + gs.seed + '. miejsce na Zachodzie · seria ' + esc(gs.streak) + ' · ostatnie 10: ' + esc(gs.l10) +
    ' · dom ' + esc(gs.home) + ' · wyjazd ' + esc(gs.road) + '</div>';
  html += '<h2>Terminarz — najbliższe mecze</h2><div class="grid">' +
    state.warriorsNext.map(g => gameCard(g, {})).join('') + '</div>';
  html += '<h2>Ostatnie mecze</h2><div class="grid">' +
    state.warriorsLast.slice().reverse().map(g => gameCard(g, {clickable: true})).join('') + '</div>';
  // leader cards
  const P = state.warriorsPlayers;
  const top = k => [...P].sort((a, b) => b[k] - a[k])[0];
  const cards = [['Punkty', top('pts'), 'pts'], ['Zbiórki', top('reb'), 'reb'], ['Asysty', top('ast'), 'ast'],
                 ['Skuteczność z gry', top('fg'), 'fg']];
  html += '<h2>Statystyki graczy Warriors (średnie sezonu)</h2><div class="leader-cards">' +
    cards.map(([lab, p, k]) => '<div class="leader-card"><div class="lab">' + lab + '</div><div class="val">' +
      p[k].toFixed(1) + (k === 'fg' ? '%' : '') + '</div><div class="who">' + esc(p.name) + '</div></div>').join('') + '</div>';
  html += '<div id="warriorsPlayersWrap">' + warriorsPlayersTable() + '</div>';
  html += '<h2>Kontuzje i nieobecni</h2>';
  html += injuriesTable(state.injuriesFiltered.filter(i => i.abbr === 'GS'), 'Warriors');
  html += injuriesTable(state.injuriesFiltered.filter(i => i.abbr !== 'GS'), 'Najbliżsi rywale');
  html += injuriesTable(state.injuriesMajor, 'Ważne nieobecności w lidze');
  el.innerHTML = html;
  startCountdowns();
}
const LEADER_TABS = [['pts','Punkty'],['reb','Zbiórki'],['ast','Asysty'],['stl','Przechwyty'],['blk','Bloki'],['tpm','Rzuty za 3']];
let leaderTab = 'pts';
let advSort = {key: 'net', dir: -1};
function leadersHtml(){
  const rows = state.leaders[leaderTab] || [];
  let html = '<div class="tabs">' + LEADER_TABS.map(([k, label]) =>
    '<button type="button" data-leader="' + k + '"' + (leaderTab === k ? ' class="active"' : '') + '>' + label + '</button>').join('') + '</div>';
  html += '<div class="card"><div class="table-wrap"><table><thead><tr><th>#</th><th>Zawodnik</th><th>Drużyna</th><th>Średnia</th><th>Mecze</th></tr></thead><tbody>';
  html += rows.map((r, i) => {
    const ab = S.id2abbr[r.teamId];
    return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.name) + '</td><td class="team-cell">' +
      (ab ? logoImg(ab) + esc(TEAMS[ab].name) : '') + '</td><td><strong>' + r.value.toFixed(1) +
      '</strong></td><td>' + r.gp + '</td></tr>';
  }).join('');
  html += '</tbody></table></div></div>';
  return html;
}
function advancedHtml(){
  const cols = [['abbr','Drużyna'],['ortg','ORtg'],['drtg','DRtg'],['net','NetRtg'],['pace','Tempo'],
    ['efg','eFG%'],['ts','TS%'],['ppg','PKT/m'],['oppg','Tracone/m']];
  const rows = [...state.advanced].sort((a, b) => {
    const x = a[advSort.key], y = b[advSort.key];
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * advSort.dir;
  });
  let html = '<div class="card"><div class="table-wrap"><table><thead><tr>' +
    cols.map(([k, label]) => '<th class="sortable" data-asort="' + k + '">' + label +
      (advSort.key === k ? (advSort.dir < 0 ? ' ↓' : ' ↑') : '') + '</th>').join('') +
    '</tr></thead><tbody>';
  html += rows.map(r => '<tr' + (r.abbr === 'GS' ? ' class="gsw-row"' : '') + '><td class="team-cell">' +
    logoImg(r.abbr) + esc(TEAMS[r.abbr].name) + '</td><td>' + r.ortg.toFixed(1) + '</td><td>' + r.drtg.toFixed(1) +
    '</td><td>' + (r.net > 0 ? '+' : '') + r.net.toFixed(1) + '</td><td>' + r.pace.toFixed(1) + '</td><td>' +
    r.efg.toFixed(1) + '</td><td>' + r.ts.toFixed(1) + '</td><td>' + r.ppg.toFixed(1) + '</td><td>' +
    r.oppg.toFixed(1) + '</td></tr>').join('');
  html += '</tbody></table></div></div>';
  return html;
}
function recordsHtml(){
  const cats = [['pts','Punkty'],['reb','Zbiórki'],['ast','Asysty'],['blk','Bloki']];
  let html = '<div class="grid">';
  cats.forEach(([k, label]) => {
    html += '<div class="card"><h3 style="margin-top:0">' + label + ' w jednym meczu</h3>' +
      '<div class="table-wrap"><table><thead><tr><th>#</th><th>Zawodnik</th><th>' + label + '</th><th>Mecz</th><th>Data</th></tr></thead><tbody>';
    html += (state.records[k] || []).map((r, i) => {
      const d = r.date;
      const datePl = d.slice(6, 8) + '.' + d.slice(4, 6) + '.' + d.slice(0, 4);
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.name) + '</td><td><strong>' + r[k] + '</strong></td>' +
        '<td class="team-cell">' + logoImg(r.abbr) + esc(r.score) + ' vs ' + logoImg(r.opp) + '</td><td>' + datePl + '</td></tr>';
    }).join('');
    html += '</tbody></table></div></div>';
  });
  html += '</div>';
  return html;
}
function renderLiderzy(){
  const el = $('#page-liderzy');
  const bestOff = [...state.advanced].sort((a, b) => b.ppg - a.ppg).slice(0, 8);
  let html = '<h2>Liderzy sezonu (średnie na mecz)</h2><div id="leadersWrap">' + leadersHtml() + '</div>';
  html += '<h2>Najlepsze ofensywy (punkty na mecz)</h2><div class="card"><div class="table-wrap"><table><thead><tr><th>#</th><th>Drużyna</th><th>PKT/m</th><th>ORtg</th><th>eFG%</th></tr></thead><tbody>';
  html += bestOff.map((r, i) => '<tr><td>' + (i + 1) + '</td><td class="team-cell">' + logoImg(r.abbr) +
    esc(TEAMS[r.abbr].name) + '</td><td><strong>' + r.ppg.toFixed(1) + '</strong></td><td>' + r.ortg.toFixed(1) +
    '</td><td>' + r.efg.toFixed(1) + '</td></tr>').join('');
  html += '</tbody></table></div></div>';
  html += '<h2>Statystyki zaawansowane drużyn</h2><div id="advWrap">' + advancedHtml() + '</div>';
  html += '<h2>Rekordy sezonu</h2>' + recordsHtml();
  el.innerHTML = html;
}
function renderAll(){
  renderWyniki(); renderDzis(); renderTabela(); renderWarriors(); renderLiderzy();
  refreshLogos();
}

/* ---------- countdown ---------- */
let countdownTimer = null;
function startCountdowns(){
  if (countdownTimer) clearInterval(countdownTimer);
  const tick = () => {
    document.querySelectorAll('[data-countdown]').forEach(el => {
      const diff = new Date(el.getAttribute('data-countdown')) - new Date();
      if (diff <= 0) { el.textContent = 'Mecz już się rozpoczął lub zakończył'; return; }
      const d = Math.floor(diff / 86400000), h = Math.floor(diff % 86400000 / 3600000),
            m = Math.floor(diff % 3600000 / 60000), s = Math.floor(diff % 60000 / 1000);
      el.textContent = 'Do meczu: ' + (d ? d + ' d ' : '') + h + ' godz. ' + m + ' min ' + s + ' s';
    });
  };
  tick(); countdownTimer = setInterval(tick, 1000);
}

/* ---------- navigation ---------- */
const PAGES = ['wyniki', 'dzis', 'tabela', 'warriors', 'liderzy'];
function showPage(){
  let page = (location.hash || '#wyniki').slice(1);
  if (!PAGES.includes(page)) page = 'wyniki';
  PAGES.forEach(p => { $('#page-' + p).hidden = p !== page; });
  document.querySelectorAll('#mainNav a').forEach(a =>
    a.classList.toggle('active', a.getAttribute('data-page') === page));
  window.scrollTo(0, 0);
  if (typeof ensurePageLive === 'function') ensurePageLive(page);
}
window.addEventListener('hashchange', showPage);

/* ---------- interactions ---------- */
document.addEventListener('click', async e => {
  const closeBtn = e.target.closest('[data-close-bs]');
  if (closeBtn) {
    const panel = closeBtn.closest('.bs-panel');
    const pid = panel.getAttribute('data-for');
    const scope = panel.parentElement;
    destroyPanel(panel);
    if (scope) scope.querySelectorAll('[data-game-id="' + pid + '"]')
      .forEach(b => b.classList.remove('active'));
    document.querySelectorAll('[data-preview="' + pid + '"]')
      .forEach(b => { b.textContent = 'Zapowiedź meczu'; });
    return;
  }
  const actionBtn = e.target.closest('[data-game-action]');
  if (actionBtn) {
    const card = actionBtn.closest('.game');
    if (card) toggleGamePanel(card, actionBtn.getAttribute('data-game-action'));
    return;
  }
  const previewBtn = e.target.closest('[data-preview]');
  if (previewBtn) { togglePreview(previewBtn); return; }
  const leaderBtn = e.target.closest('[data-leader]');
  if (leaderBtn) { leaderTab = leaderBtn.getAttribute('data-leader'); $('#leadersWrap').innerHTML = leadersHtml(); refreshLogos(); return; }
  const asort = e.target.closest('[data-asort]');
  if (asort) {
    const k = asort.getAttribute('data-asort');
    if (advSort.key === k) advSort.dir *= -1; else advSort = {key: k, dir: k === 'abbr' ? 1 : -1};
    $('#advWrap').innerHTML = advancedHtml(); refreshLogos(); return;
  }
  const wsort = e.target.closest('[data-wsort]');
  if (wsort) {
    const k = wsort.getAttribute('data-wsort');
    if (warriorsSort.key === k) warriorsSort.dir *= -1; else warriorsSort = {key: k, dir: (k === 'name' || k === 'pos') ? 1 : -1};
    $('#warriorsPlayersWrap').innerHTML = warriorsPlayersTable(); return;
  }
  const card = e.target.closest('[data-game]');
  if (card) toggleGamePanel(card, 'opis');
});
async function togglePreview(btn){
  const id = btn.getAttribute('data-preview');
  const anchor = btn.closest('.game, .hero');
  if (!anchor) return;
  const existing = anchor.parentElement.querySelector('.preview-panel[data-for="' + id + '"]');
  if (existing) { destroyPanel(existing); btn.textContent = 'Zapowiedź meczu'; return; }
  const game = gameById[id];
  if (!game) return;
  const panel = document.createElement('div');
  panel.className = 'bs-panel preview-panel'; panel.setAttribute('data-for', id);
  panel.innerHTML = '<div class="note">Ładowanie zapowiedzi…</div>';
  anchor.after(panel);
  btn.textContent = 'Ukryj zapowiedź';
  const data = await fetchPreviewData(game);
  if (!panel.isConnected) return;
  panel.innerHTML = '<div class="bs-head"><h3>' + esc(game.away.name) + ' @ ' + esc(game.home.name) +
    '</h3><button class="close-btn" type="button" data-close-bs>Zamknij</button></div>' +
    previewHtml(game, data);
  refreshLogos();
}
/* Panel meczu rozegranego: widoki Opis / Boxscore / Skrót meczu.
   Kliknięcie kafelka poza przyciskami otwiera Opis. Aktywny przycisk jest
   wyróżniony; ponowne kliknięcie aktywnego widoku zwija panel, a przełączanie
   widoków nie pobiera danych od nowa (boxCache). */
function markActiveBtn(card, view){
  card.querySelectorAll('[data-game-action]').forEach(b =>
    b.classList.toggle('active', !!view && b.getAttribute('data-game-action') === view));
}
function renderGamePanel(panel, game, box, view){
  if (panel._hls) { try { panel._hls.destroy(); } catch(e){} panel._hls = null; }
  panel.dataset.view = view;
  if (!box) {
    panel.innerHTML = panelHead(game) +
      '<div class="note">Dane meczu chwilowo niedostępne.</div>';
    return;
  }
  panel.innerHTML = view === 'opis' ? opisHtml(game, box)
    : view === 'skrot' ? skrotHtml(game, box)
    : boxScoreHtml(game, box);
  refreshLogos();
  if (view === 'skrot') attachVideo(panel);
}
async function toggleGamePanel(card, view){
  const id = card.getAttribute('data-game');
  const existing = card.parentElement.querySelector(
    '.bs-panel[data-for="' + id + '"]:not(.preview-panel)');
  if (existing) {
    if (existing.dataset.view === view) {
      destroyPanel(existing);
      markActiveBtn(card, null);
      return;
    }
    const game = gameById[id];
    if (!game) return;
    markActiveBtn(card, view);
    if (existing._box !== undefined) { renderGamePanel(existing, game, existing._box, view); return; }
    existing.dataset.view = view; // panel jeszcze się ładuje — widok podmieni się po pobraniu
    return;
  }
  const game = gameById[id];
  if (!game) return;
  const panel = document.createElement('div');
  panel.className = 'bs-panel'; panel.setAttribute('data-for', id);
  panel.dataset.view = view;
  panel.innerHTML = '<div class="note">Ładowanie…</div>';
  card.after(panel);
  markActiveBtn(card, view);
  const box = await fetchBoxScore(game);
  if (!panel.isConnected) return;
  panel._box = box;
  renderGamePanel(panel, game, box, panel.dataset.view || view);
}
/* ---------- live ESPN refresh ---------- */
function parseGameLive(ev){
  const comp = ev.competitions[0];
  const home = comp.competitors.find(c => c.homeAway === 'home');
  const away = comp.competitors.find(c => c.homeAway === 'away');
  const tc = c => ({
    abbr: c.team.abbreviation, name: c.team.displayName,
    score: c.score === '' || c.score == null ? null : parseInt(c.score, 10),
    record: c.records && c.records[0] ? c.records[0].summary : null,
    linescores: (c.linescores || []).map(l => Math.round(parseFloat(l.value))),
    winner: !!c.winner
  });
  let broadcasts = [];
  (comp.geoBroadcasts || []).forEach(b => {
    const market = ((b.market && b.market.type) || '').toLowerCase();
    const name = b.media && b.media.shortName;
    if (!name) return;
    const ex = broadcasts.find(x => x.market === market);
    if (ex) { if (!ex.names.includes(name)) ex.names.push(name); }
    else broadcasts.push({market, names: [name]});
  });
  if (!broadcasts.length) {
    broadcasts = (comp.broadcasts || []).map(b => ({
      market: typeof b.market === 'string' ? b.market : ((b.market && b.market.type) || '').toLowerCase(),
      names: (b.names || []).filter(n => n && n !== 'NBA League Pass')
    })).filter(b => b.names.length);
  }
  if (snapBroadcasts[ev.id]) broadcasts = snapBroadcasts[ev.id];
  return {id: ev.id, date: ev.date, status: ev.status.type.name,
    statusDetail: ev.status.type.detail, home: tc(home), away: tc(away),
    broadcasts, venue: comp.venue && comp.venue.fullName};
}
async function fetchScoreboard(yyyymmdd){
  const r = await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=' + yyyymmdd + '&limit=50');
  if (!r.ok) throw new Error('scoreboard ' + r.status);
  const d = await r.json();
  return (d.events || []).map(parseGameLive);
}
function usDateOffset(days){
  const now = new Date(new Date().toLocaleString('en-US', {timeZone: 'America/New_York'}));
  now.setDate(now.getDate() + days);
  const p = n => String(n).padStart(2, '0');
  return '' + now.getFullYear() + p(now.getMonth() + 1) + p(now.getDate());
}
function seasonYear(){
  const now = new Date(new Date().toLocaleString('en-US', {timeZone: 'America/New_York'}));
  return now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear();
}
async function fetchJson(url){
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}
async function liveRefresh(){
  try {
    const [d2, yday, today, tmro] = await Promise.all([
      fetchScoreboard(usDateOffset(-2)), fetchScoreboard(usDateOffset(-1)),
      fetchScoreboard(usDateOffset(0)), fetchScoreboard(usDateOffset(1))]);
    const finals = [...today, ...yday, ...d2].filter(g => g.status === 'STATUS_FINAL')
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    if (finals.length) state.results = finals;
    const tonightGames = today.filter(g => g.status !== 'STATUS_FINAL');
    if (tonightGames.length) state.tonight = tonightGames;
    else if (today.length) state.tonight = today;
    if (tmro.length) state.tomorrow = tmro;
    if (state.christmas.length) {
      const xmas = await fetchScoreboard(usDateKey(state.christmas[0].date).replace(/-/g, ''));
      if (xmas.length) state.christmas = xmas;
    }
  } catch(e){ /* zostaje migawka */ }
  try {
    const r = await fetch('https://site.api.espn.com/apis/v2/sports/basketball/nba/standings');
    if (r.ok) {
      const d = await r.json();
      const stand = {};
      d.children.forEach(child => {
        const conf = child.name.includes('East') ? 'East' : 'West';
        stand[conf] = child.standings.entries.map(e => {
          const stats = {}; e.stats.forEach(s => { stats[s.name] = s; });
          const v = n => stats[n] ? stats[n].displayValue : '';
          return {abbr: e.team.abbreviation, name: e.team.displayName,
            w: stats.wins.value, l: stats.losses.value, pct: v('winPercent'), gb: v('gamesBehind'),
            seed: stats.playoffSeed.value, l10: v('Last Ten Games'), streak: v('streak'),
            home: v('Home'), road: v('Road'), ppg: v('avgPointsFor'), oppg: v('avgPointsAgainst')};
        }).sort((a, b) => a.seed - b.seed);
      });
      if (stand.East && stand.West) state.standings = stand;
    }
  } catch(e){}
  try {
    const r = await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/9/schedule?season=' + seasonYear());
    if (r.ok) {
      const d = await r.json();
      const games = (d.events || []).map(ev => {
        const comp = ev.competitions[0];
        const home = comp.competitors.find(c => c.homeAway === 'home');
        const away = comp.competitors.find(c => c.homeAway === 'away');
        const tc = c => ({
          abbr: c.team.abbreviation, name: c.team.displayName,
          score: c.score && typeof c.score === 'object' ? Math.round(c.score.value) : null,
          record: c.records && c.records[0] ? c.records[0].summary : null,
          linescores: (c.linescores || []).map(l => Math.round(parseFloat(l.value != null ? l.value : l.displayValue))),
          winner: !!c.winner
        });
        let broadcasts = [];
        (comp.geoBroadcasts || comp.broadcasts || []).forEach(b => {
          const market = (b.market && b.market.type || '').toLowerCase();
          const name = b.media && b.media.shortName;
          if (!name || name === 'NBA League Pass') return;
          const ex = broadcasts.find(x => x.market === market);
          if (ex) { if (!ex.names.includes(name)) ex.names.push(name); }
          else broadcasts.push({market, names: [name]});
        });
        if (snapBroadcasts[ev.id]) broadcasts = snapBroadcasts[ev.id];
        return {id: ev.id, date: ev.date,
          status: comp.status && comp.status.type ? comp.status.type.name : null,
          statusDetail: comp.status && comp.status.type ? comp.status.type.detail : null,
          home: tc(home), away: tc(away), broadcasts,
          venue: comp.venue && comp.venue.fullName};
      });
      const now = new Date();
      const upcoming = games.filter(g => new Date(g.date) > now);
      const past = games.filter(g => new Date(g.date) <= now && g.status === 'STATUS_FINAL');
      if (upcoming.length) state.warriorsNext = upcoming.slice(0, 10);
      if (past.length) state.warriorsLast = past.slice(-5);
    }
  } catch(e){}
  indexGames();
  renderAll();
  showPage();
}

/* ---------- sekcje migawkowe pobierane na żywo ----------
   Liderzy, statystyki zaawansowane, gracze Warriors, kontuzje i występy nocy
   pobierają się z ESPN w przeglądarce (leniwe, przy wejściu na podstronę).
   Migawka data.js zostaje jako fallback: przy błędzie pobrania albo
   niekompletnych danych strona pokazuje dane z migawki, nigdy pustych pól.
   Rekordy sezonu: baza top 5 z migawki + doliczanie na żywo nocy po dacie
   migawki (liveRecords). W migawce zostają tylko linie TV PL (plany Satkurier). */
const COMMON = 'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba';
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
let coreDone = Promise.resolve();
const liveOnce = {};
function once(key, fn){
  if (!liveOnce[key]) liveOnce[key] = fn().catch(() => {});
  return liveOnce[key];
}
function rerender(page){
  if (document.querySelector('#page-' + page + ' .bs-panel')) return; // nie zamykaj otwartego box score
  ({wyniki: renderWyniki, dzis: renderDzis, tabela: renderTabela,
    warriors: renderWarriors, liderzy: renderLiderzy})[page]();
  refreshLogos();
}
function lastNightFinals(){
  const finals = state.results.filter(g => g.status === 'STATUS_FINAL');
  if (!finals.length) return {night: null, games: []};
  const night = finals.map(g => usDateKey(g.date)).sort().reverse()[0];
  return {night, games: finals.filter(g => usDateKey(g.date) === night)};
}
async function fetchBoxes(games){
  const boxes = {}; let i = 0;
  async function worker(){
    while (i < games.length) {
      const g = games[i++];
      const b = await fetchBoxScore(g);
      if (b) boxes[g.id] = b;
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  return boxes;
}
async function liveNightPerf(){
  await coreDone;
  const {night, games} = lastNightFinals();
  if (!night || !games.length) return;
  if (night === state.nightPerfNight && state.nightPerf.length) return;
  const boxes = await fetchBoxes(games);
  if (Object.keys(boxes).length < games.length) return; // niekompletne — zostaje migawka
  const perf = [];
  games.forEach(g => boxes[g.id].teams.forEach(tm => tm.players.forEach(p => {
    const s = p.stats;
    perf.push({name: p.name, abbr: tm.abbr, pts: parseInt(s.PTS, 10) || 0,
      reb: parseInt(s.REB, 10) || 0, ast: parseInt(s.AST, 10) || 0,
      stl: parseInt(s.STL, 10) || 0, blk: parseInt(s.BLK, 10) || 0});
  })));
  if (!perf.length) return;
  state.nightPerf = perf.sort((a, b) => b.pts - a.pts).slice(0, 8);
  state.nightPerfNight = night;
  rerender('wyniki');
}
/* Opóźnienie statystyk ESPN rano: endpointy statystyk potrafią nie zawierać
   ostatniej nocy. Wykrywamy je per drużyna (gp z byteam < mecze z tabeli)
   i doliczamy ostatnią noc z box score'ów, jak w augment.py. */
let lagCtxPromise = null;
function lagContext(){
  if (!lagCtxPromise) lagCtxPromise = (async () => {
    await coreDone;
    const {night, games} = lastNightFinals();
    const standGames = {};
    Object.values(state.standings).flat().forEach(r => { standGames[r.abbr] = r.w + r.l; });
    const played = new Set();
    games.forEach(g => { played.add(g.away.abbr); played.add(g.home.abbr); });
    return {night, games, standGames, played, boxline: null, teamBox: null};
  })();
  return lagCtxPromise;
}
async function lagBoxes(ctx, lagTeams){
  if (ctx.boxline) return [...lagTeams].every(ab => ctx.teamBox[ab]);
  const games = ctx.games.filter(g => lagTeams.has(g.away.abbr) || lagTeams.has(g.home.abbr));
  const boxes = await fetchBoxes(games);
  ctx.boxline = {}; ctx.teamBox = {};
  games.forEach(g => {
    const b = boxes[g.id];
    if (!b) return;
    b.teams.forEach(tm => {
      const opp = b.teams.find(t => t.abbr !== tm.abbr);
      ctx.teamBox[tm.abbr] = {
        teamStats: tm.teamStats, oppStats: opp ? opp.teamStats : {},
        myScore: g.home.abbr === tm.abbr ? g.home.score : g.away.score,
        oppScore: g.home.abbr === tm.abbr ? g.away.score : g.home.score
      };
      tm.players.forEach(p => { ctx.boxline[p.name] = {abbr: tm.abbr, stats: p.stats}; });
    });
  });
  return [...lagTeams].every(ab => ctx.teamBox[ab]);
}
let byteamPromise = null;
function fetchByteam(){
  if (!byteamPromise) byteamPromise = (async () => {
    const d = await fetchJson(COMMON + '/statistics/byteam?region=us&lang=en&contentorigin=espn' +
      '&limit=50&season=' + seasonYear() + '&seasontype=2');
    const names = {};
    d.categories.forEach(c => { if (c.names && !names[c.name]) names[c.name] = c.names; });
    const pick = o => ({fga: o.fieldGoalsAttempted || 0, fgm: o.fieldGoalsMade || 0,
      tpm: o.threePointFieldGoalsMade || 0, fta: o.freeThrowsAttempted || 0,
      oreb: o.offensiveRebounds || 0, tov: o.turnovers || 0, pts: o.points || 0});
    return d.teams.map(t => {
      const cats = {};
      t.categories.forEach(c => {
        const vals = {};
        (names[c.name] || []).forEach((n, i) => { vals[n] = c.values[i]; });
        cats[c.name + '|' + (c.splitId || '0')] = vals;
      });
      return {abbr: t.team.abbreviation,
        gp: cats['general|0'].gamesPlayed,
        own: pick(cats['offensive|0']), opp: pick(cats['offensive|900'])};
    });
  })();
  return byteamPromise;
}
async function lagTeamsFor(ctx, rawTeams){
  const lag = new Set(rawTeams
    .filter(r => r.gp < (ctx.standGames[r.abbr] || 0) && ctx.played.has(r.abbr))
    .map(r => r.abbr));
  if (lag.size && !(await lagBoxes(ctx, lag))) return null; // brak box score'ów — zostaje migawka
  return lag;
}
function addTeamStats(dst, ts, score){
  const fg = (ts['fieldGoalsMade-fieldGoalsAttempted'] || '0-0').split('-').map(Number);
  const tp = (ts['threePointFieldGoalsMade-threePointFieldGoalsAttempted'] || '0-0').split('-').map(Number);
  const ft = (ts['freeThrowsMade-freeThrowsAttempted'] || '0-0').split('-').map(Number);
  dst.fgm += fg[0] || 0; dst.fga += fg[1] || 0; dst.tpm += tp[0] || 0;
  dst.fta += ft[1] || 0; dst.oreb += parseInt(ts.offensiveRebounds, 10) || 0;
  dst.tov += parseInt(ts.turnovers, 10) || 0; dst.pts += score || 0;
}
async function liveAdvanced(){
  const ctx = await lagContext();
  const raw = await fetchByteam();
  if (raw.length !== 30) return;
  const lag = await lagTeamsFor(ctx, raw);
  if (!lag) return;
  const r1 = x => Math.round(x * 10) / 10;
  const rows = raw.map(r => {
    const own = {...r.own}, opp = {...r.opp};
    let gp = r.gp;
    if (lag.has(r.abbr)) {
      const tb = ctx.teamBox[r.abbr];
      addTeamStats(own, tb.teamStats, tb.myScore);
      addTeamStats(opp, tb.oppStats, tb.oppScore);
      gp += 1;
    }
    const poss = own.fga + 0.44 * own.fta - own.oreb + own.tov;
    const oposs = opp.fga + 0.44 * opp.fta - opp.oreb + opp.tov;
    if (!gp || !poss || !oposs || !own.fga) return null;
    const ortg = 100 * own.pts / poss, drtg = 100 * opp.pts / oposs;
    return {abbr: r.abbr, gp, ppg: r1(own.pts / gp), ortg: r1(ortg), drtg: r1(drtg),
      net: r1(ortg - drtg), pace: r1(poss / gp),
      efg: r1(100 * (own.fgm + 0.5 * own.tpm) / own.fga),
      ts: r1(100 * own.pts / (2 * (own.fga + 0.44 * own.fta))),
      oppg: r1(opp.pts / gp)};
  });
  if (rows.some(r => !r || Object.values(r).some(v => typeof v === 'number' && !isFinite(v)))) return;
  state.advanced = rows;
  rerender('liderzy');
}
const LEADER_CATS = [['pts','offensive.avgPoints','avgPoints','PTS'],
  ['reb','general.avgRebounds','avgRebounds','REB'],
  ['ast','offensive.avgAssists','avgAssists','AST'],
  ['stl','defensive.avgSteals','avgSteals','STL'],
  ['blk','defensive.avgBlocks','avgBlocks','BLK'],
  ['tpm','offensive.avgThreePointFieldGoalsMade','avgThreePointFieldGoalsMade','3PT']];
async function liveLeaders(){
  const ctx = await lagContext();
  const lag = await lagTeamsFor(ctx, await fetchByteam());
  if (!lag) return;
  const results = await Promise.all(LEADER_CATS.map(async ([key, sort, field, boxk]) => {
    const d = await fetchJson(COMMON + '/statistics/byathlete?region=us&lang=en&contentorigin=espn' +
      '&isqualified=true&limit=25&sort=' + sort + ':desc&season=' + seasonYear() + '&seasontype=2');
    const catnames = {};
    d.categories.forEach(c => { catnames[c.name] = c.names; });
    const catname = sort.split('.')[0];
    const rows = d.athletes.map(a => {
      const cats = {};
      a.categories.forEach(c => {
        cats[c.name] = {};
        catnames[c.name].forEach((n, i) => { cats[c.name][n] = c.values[i]; });
      });
      const ab = S.id2abbr[String(a.athlete.teamId)];
      let gp = cats.general.gamesPlayed;
      let total = cats[catname][field] * gp;
      const bl = ctx.boxline && ctx.boxline[a.athlete.displayName];
      if (lag.has(ab) && bl && bl.abbr === ab) {
        total += boxk === '3PT'
          ? parseInt((bl.stats['3PT'] || '0-0').split('-')[0], 10) || 0
          : parseInt(bl.stats[boxk], 10) || 0;
        gp += 1;
      }
      return {name: a.athlete.displayName, teamId: a.athlete.teamId, value: total / gp, gp};
    });
    return [key, rows.sort((x, y) => y.value - x.value).slice(0, 10)];
  }));
  const leaders = Object.fromEntries(results);
  if (LEADER_CATS.some(([k]) => !leaders[k] || leaders[k].length < 10 ||
      leaders[k].some(r => !isFinite(r.value) || !r.gp))) return;
  state.leaders = leaders;
  rerender('liderzy');
}
async function liveWarriorsPlayers(){
  const ctx = await lagContext();
  const lag = await lagTeamsFor(ctx, await fetchByteam());
  if (!lag) return;
  const roster = await fetchJson(SITE + '/teams/9/roster');
  const athletes = roster.athletes || [];
  if (athletes.length < 10) return;
  const season = seasonYear();
  const players = await Promise.all(athletes.map(async a => {
    try {
      const d = await fetchJson(COMMON + '/athletes/' + a.id +
        '/stats?region=us&lang=en&contentorigin=espn&season=' + season + '&seasontype=2');
      const cat = {};
      d.categories.forEach(c => {
        const row = (c.statistics || []).find(s => s.season.year === season && String(s.teamId) === '9');
        if (row) { cat[c.name] = {}; c.names.forEach((n, i) => { cat[c.name][n] = row.stats[i]; }); }
      });
      if (!cat.averages || !cat.totals) return null;
      const gp = parseInt(cat.averages.gamesPlayed, 10) || 0;
      if (!gp) return null;
      const madeAtt = v => (v || '0-0').split('-').map(Number);
      const [fgm, fga] = madeAtt(cat.totals['fieldGoalsMade-fieldGoalsAttempted']);
      const [tpm, tpa] = madeAtt(cat.totals['threePointFieldGoalsMade-threePointFieldGoalsAttempted']);
      const [ftm, fta] = madeAtt(cat.totals['freeThrowsMade-freeThrowsAttempted']);
      const tot = {gp, min: (parseFloat(cat.averages.avgMinutes) || 0) * gp,
        pts: parseFloat(cat.totals.points) || 0, reb: parseFloat(cat.totals.totalRebounds) || 0,
        ast: parseFloat(cat.totals.assists) || 0, stl: parseFloat(cat.totals.steals) || 0,
        blk: parseFloat(cat.totals.blocks) || 0, fgm, fga, tpm, tpa, ftm, fta};
      const bl = ctx.boxline && ctx.boxline[a.displayName];
      if (lag.has('GS') && bl && bl.abbr === 'GS') {
        const st = bl.stats;
        tot.gp += 1; tot.min += parseFloat(st.MIN) || 0;
        [['pts','PTS'],['reb','REB'],['ast','AST'],['stl','STL'],['blk','BLK']]
          .forEach(([k, bk]) => { tot[k] += parseInt(st[bk], 10) || 0; });
        [['fgm','fga','FG'],['tpm','tpa','3PT'],['ftm','fta','FT']].forEach(([mk, ak, bk]) => {
          const [m, at] = madeAtt(st[bk]); tot[mk] += m || 0; tot[ak] += at || 0;
        });
      }
      const g = tot.gp;
      return {name: a.displayName, pos: a.position && a.position.abbreviation, gp: g,
        min: tot.min / g, pts: tot.pts / g, reb: tot.reb / g, ast: tot.ast / g,
        stl: tot.stl / g, blk: tot.blk / g,
        fg: tot.fga ? 100 * tot.fgm / tot.fga : 0,
        tp: tot.tpa ? 100 * tot.tpm / tot.tpa : 0,
        ft: tot.fta ? 100 * tot.ftm / tot.fta : 0, tpm: tot.tpm / g};
    } catch(e){ return null; }
  }));
  const played = players.filter(Boolean);
  if (played.length < 10) return;
  state.warriorsPlayers = played.sort((x, y) => y.pts - x.pts);
  state.warriorsRoster = athletes.map(a => a.displayName);
  rerender('warriors');
}
const MAJOR_INJURIES = new Set(['Cade Cunningham','Paolo Banchero','Franz Wagner','Scottie Barnes',
  'Kawhi Leonard',"De'Aaron Fox",'Damian Lillard','Jalen Williams','Chet Holmgren',
  'Jalen Johnson','CJ McCollum']);
async function liveInjuries(){
  await coreDone;
  const d = await fetchJson(SITE + '/injuries');
  if (!d.injuries || d.injuries.length < 30) return;
  const inj = [];
  d.injuries.forEach(ti => {
    const ab = S.id2abbr[String(ti.id)];
    if (!ab) return;
    (ti.injuries || []).forEach(i => {
      const det = i.details || {};
      inj.push({abbr: ab, name: i.athlete.displayName, status: i.status,
        type: det.type, returnDate: det.returnDate,
        comment: i.shortComment || i.longComment});
    });
  });
  const opp = new Set(state.warriorsNext.slice(0, 5)
    .map(g => g.away.abbr === 'GS' ? g.home.abbr : g.away.abbr));
  state.injuriesFiltered = inj.filter(i => i.abbr === 'GS' || opp.has(i.abbr));
  state.injuriesMajor = inj.filter(i => MAJOR_INJURIES.has(i.name) && i.status === 'Out');
  rerender('warriors');
}
/* Rekordy sezonu na żywo: migawka zawiera top 5 do swojej daty (generatedAt).
   Dociągamy scoreboardy i box score'y wszystkich zakończonych meczów po
   tej dacie (prefiltr po liderach meczu odpada: scoreboard nie niesie
   bloków, więc rekord bloków mógłby umknąć). Wynik scalany z bazą,
   duplikaty (mecze już w migawce) odrzucane po kluczu zawodnik+data+linia.
   Limit 21 dni wstecz chroni przed lawiną requestów przy bardzo starej
   migawce; przy codziennym odświeżaniu migawki zakres to 1-2 noce
   (~10-20 box score'ów, leniwie przy wejściu na Liderzy). */
async function liveRecords(){
  await coreDone;
  const base = S.records;
  if (!base || !S.generatedAt) return;
  const cats = ['pts','reb','ast','blk'];
  const dayMs = 86400000;
  const startKey = usDateKey(new Date(new Date(S.generatedAt).getTime() - 2 * dayMs).toISOString());
  const todayKey = usDateKey(new Date().toISOString());
  let start = new Date(startKey + 'T12:00:00Z');
  const end = new Date(todayKey + 'T12:00:00Z');
  if ((end - start) / dayMs > 21) start = new Date(end.getTime() - 21 * dayMs);
  const days = [];
  for (let d = new Date(start); d <= end; d = new Date(d.getTime() + dayMs)) {
    days.push(d.toISOString().slice(0, 10).replace(/-/g, ''));
  }
  const boards = await Promise.all(days.map(ds =>
    fetchJson(SITE + '/scoreboard?dates=' + ds + '&limit=50')
      .then(d => ({ds, events: d.events || []})).catch(() => null)));
  if (boards.some(b => !b)) return; // niekompletne — zostaje migawka
  const cand = [];
  boards.forEach(({ds, events}) => events.forEach(ev => {
    if (!ev.status || ev.status.type.name !== 'STATUS_FINAL') return;
    cand.push({game: parseGameLive(ev), ds});
  }));
  const uniq = [...new Map(cand.map(c => [c.game.id, c])).values()];
  if (!uniq.length) return;
  const boxes = await fetchBoxes(uniq.map(c => c.game));
  if (Object.keys(boxes).length < uniq.length) return;
  const seen = new Set();
  cats.forEach(k => (base[k] || []).forEach(r =>
    seen.add([r.name, r.date, r.abbr, r.pts, r.reb, r.ast, r.blk].join('|'))));
  const lines = [];
  uniq.forEach(({game, ds}) => {
    const box = boxes[game.id];
    box.teams.forEach(tm => {
      const opp = tm.abbr === game.away.abbr ? game.home.abbr : game.away.abbr;
      const score = tm.abbr === game.away.abbr
        ? game.away.score + ':' + game.home.score
        : game.home.score + ':' + game.away.score;
      tm.players.forEach(p => {
        const st = p.stats;
        const line = {name: p.name, abbr: tm.abbr, opp, score, date: ds,
          min: parseFloat(st.MIN) || 0,
          pts: parseInt(st.PTS, 10) || 0, reb: parseInt(st.REB, 10) || 0,
          ast: parseInt(st.AST, 10) || 0, stl: parseInt(st.STL, 10) || 0,
          blk: parseInt(st.BLK, 10) || 0, fg: st.FG, tp: st['3PT']};
        const key = [line.name, line.date, line.abbr, line.pts, line.reb, line.ast, line.blk].join('|');
        if (!seen.has(key)) { seen.add(key); lines.push(line); }
      });
    });
  });
  if (!lines.length) return;
  const merged = {};
  cats.forEach(k => {
    merged[k] = [...(base[k] || []), ...lines]
      .sort((a, b) => b[k] - a[k] || a.min - b.min).slice(0, 5);
  });
  state.records = merged;
  rerender('liderzy');
}

function ensurePageLive(page){
  if (page === 'wyniki') once('nightPerf', liveNightPerf);
  else if (page === 'liderzy') { once('leaders', liveLeaders); once('advanced', liveAdvanced); once('records', liveRecords); }
  else if (page === 'warriors') { once('warriorsPlayers', liveWarriorsPlayers); once('injuries', liveInjuries); }
}

renderAll();
showPage();
coreDone = liveRefresh();
coreDone.then(() => once('nightPerf', liveNightPerf));
