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
    (opts.clickable ? ' data-game="' + esc(g.id) + '" role="button" tabindex="0" title="Pokaż box score"' : '') + '>';
  html += '<div class="when"><span>' + when + '</span>' + (opts.badge ? '<span class="badge gold">' + esc(opts.badge) + '</span>' : '') + '</div>';
  html += teamRow(g.away, done || live, aw, done);
  html += teamRow(g.home, done || live, hw, done);
  if (done || live) html += quartersLine(g);
  if (!done) html += tvLine(g);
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
function boxScoreHtml(game, box){
  let html = '<div class="bs-head"><h3>' + esc(game.away.name) + ' ' + game.away.score + ' : ' +
    game.home.score + ' ' + esc(game.home.name) + '</h3>' +
    '<button class="close-btn" type="button" data-close-bs>Zamknij</button></div>';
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
  ["management","zarządzanie obciążeniem"],["tightness","napięcie"],["pain","ból"],["injury","uraz"]];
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
async function fetchBoxScore(game){
  try {
    const r = await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=' + game.id);
    if (r.ok) {
      const box = parseSummaryLive(await r.json(), game.id);
      if (box.teams.length === 2) return box;
    }
  } catch(e){}
  return S.boxscores[game.id] || null;
}

/* ---------- state ---------- */
const state = {
  results: [...S.results1218, ...S.results1217],
  tonight: S.tonight1219,
  tomorrow: S.tomorrow1220,
  christmas: S.christmas1225,
  standings: S.standings,
  warriorsNext: S.warriorsNext10,
  warriorsLast: S.warriorsLast5
};
const gameById = {};
function indexGames(){
  [...state.results, ...state.tonight, ...state.tomorrow, ...state.christmas, ...state.warriorsNext]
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
    if (idx === 0 && S.nightPerf && S.nightPerf.length) {
      html += '<h2>Występy nocy</h2><div class="card"><div class="table-wrap"><table><thead><tr>' +
        '<th>Zawodnik</th><th>Drużyna</th><th>PKT</th><th>ZB</th><th>AS</th><th>PRZ</th><th>BLK</th></tr></thead><tbody>';
      html += S.nightPerf.map(p => '<tr><td>' + esc(p.name) + '</td><td class="team-cell">' + logoImg(p.abbr) +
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
    state.tomorrow.map(g => gameCard(g, {})).join('') + '</div>';
  html += '<h2>Mecze świąteczne</h2><div class="grid">' +
    state.christmas.map(g => gameCard(g, {badge: (g.home.abbr === 'GS' || g.away.abbr === 'GS') ? 'Warriors' : null})).join('') + '</div>';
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
    '</div><div class="countdown" data-countdown="' + esc(g.date) + '"></div>' + tvLine(g) + '</div>';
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
  const rows = [...S.warriorsPlayers].sort((a, b) => {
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
  const played = new Set(S.warriorsPlayers.map(p => p.name));
  const notPlayed = S.warriorsRoster.filter(n => !played.has(n));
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
  const P = S.warriorsPlayers;
  const top = k => [...P].sort((a, b) => b[k] - a[k])[0];
  const cards = [['Punkty', top('pts'), 'pts'], ['Zbiórki', top('reb'), 'reb'], ['Asysty', top('ast'), 'ast'],
                 ['Skuteczność z gry', top('fg'), 'fg']];
  html += '<h2>Statystyki graczy Warriors (średnie sezonu)</h2><div class="leader-cards">' +
    cards.map(([lab, p, k]) => '<div class="leader-card"><div class="lab">' + lab + '</div><div class="val">' +
      p[k].toFixed(1) + (k === 'fg' ? '%' : '') + '</div><div class="who">' + esc(p.name) + '</div></div>').join('') + '</div>';
  html += '<div id="warriorsPlayersWrap">' + warriorsPlayersTable() + '</div>';
  html += '<h2>Kontuzje i nieobecni</h2>';
  html += injuriesTable(S.injuriesFiltered.filter(i => i.abbr === 'GS'), 'Warriors');
  html += injuriesTable(S.injuriesFiltered.filter(i => i.abbr !== 'GS'), 'Najbliżsi rywale');
  html += injuriesTable(S.injuriesMajor, 'Ważne nieobecności w lidze');
  el.innerHTML = html;
  startCountdowns();
}
const LEADER_TABS = [['pts','Punkty'],['reb','Zbiórki'],['ast','Asysty'],['stl','Przechwyty'],['blk','Bloki'],['tpm','Rzuty za 3']];
let leaderTab = 'pts';
let advSort = {key: 'net', dir: -1};
function leadersHtml(){
  const rows = S.leaders[leaderTab] || [];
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
  const rows = [...S.advanced].sort((a, b) => {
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
    html += (S.records[k] || []).map((r, i) => {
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
  const bestOff = [...S.advanced].sort((a, b) => b.ppg - a.ppg).slice(0, 8);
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
}
window.addEventListener('hashchange', showPage);

/* ---------- interactions ---------- */
document.addEventListener('click', async e => {
  const closeBtn = e.target.closest('[data-close-bs]');
  if (closeBtn) { closeBtn.closest('.bs-panel').remove(); return; }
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
  if (card) toggleBoxScore(card);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-game]')) toggleBoxScore(e.target);
});
async function toggleBoxScore(card){
  const id = card.getAttribute('data-game');
  const existing = card.parentElement.querySelector('.bs-panel[data-for="' + id + '"]');
  if (existing) { existing.remove(); return; }
  const game = gameById[id];
  if (!game) return;
  const panel = document.createElement('div');
  panel.className = 'bs-panel'; panel.setAttribute('data-for', id);
  panel.innerHTML = '<div class="note">Ładowanie box score…</div>';
  card.after(panel);
  const box = await fetchBoxScore(game);
  if (!panel.isConnected) return;
  panel.innerHTML = box ? boxScoreHtml(game, box)
    : '<div class="note">Box score chwilowo niedostępny.</div><button class="close-btn" type="button" data-close-bs>Zamknij</button>';
  refreshLogos();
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
  const broadcasts = (comp.broadcasts || []).map(b => ({market: b.market, names: b.names || []}));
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
    const r = await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/9/schedule?season=2027');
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
        const broadcasts = [];
        (comp.broadcasts || []).forEach(b => {
          const market = (b.market && b.market.type || '').toLowerCase();
          const ex = broadcasts.find(x => x.market === market);
          if (ex) ex.names.push(b.media.shortName);
          else broadcasts.push({market, names: [b.media.shortName]});
        });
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

renderAll();
showPage();
liveRefresh();
