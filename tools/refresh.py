#!/usr/bin/env python3
"""Codziennie odświeżenie data.js Dashboardu NBA — uruchamiane przez GitHub Actions.

Pobiera z ESPN migawkę awaryjną (wyniki, terminarz, tabela, liderzy, statystyki,
kontuzje), dolicza rekordy sezonu przyrostowo (baza top 5 z poprzedniego
data.js + box score'y ostatnich dni) i aktualizuje linie TV PL z Satkuriera.
Strona i tak pobiera większość sekcji na żywo w przeglądarce; ten skrypt
utrzymuje świeżą migawkę, rekordy i polskie transmisje bez udziału Muse.
"""
import concurrent.futures
import datetime
import json
import os
import re
import sys
import urllib.request
from zoneinfo import ZoneInfo

BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba'
COMMON = 'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_JS = os.path.join(ROOT, 'data.js')
INDEX_HTML = os.path.join(ROOT, 'index.html')
NY = ZoneInfo('America/New_York')


def get(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=25) as r:
                return json.loads(r.read())
        except Exception:
            if i == tries - 1:
                raise


def us_today():
    return datetime.datetime.now(NY).date()


def season_year(d):
    return d.year + 1 if d.month >= 9 else d.year


def load_old():
    try:
        s = open(DATA_JS, encoding='utf-8').read()
        return json.loads(s[len('window.SNAPSHOT='):].rstrip().rstrip(';'))
    except Exception:
        return {}


# --- parsowanie meczów / box score'ów (jak w dotychczasowym fetch.py) ---
def parse_game(ev):
    comp = ev['competitions'][0]
    cs = comp['competitors']
    home = [c for c in cs if c['homeAway'] == 'home'][0]
    away = [c for c in cs if c['homeAway'] == 'away'][0]

    def tc(c):
        score = c.get('score')
        if isinstance(score, dict):
            score = int(float(score['value']))
        elif score not in (None, ''):
            score = int(score)
        else:
            score = None
        return {'abbr': c['team']['abbreviation'], 'name': c['team']['displayName'],
                'score': score,
                'record': (c.get('records') or [{}])[0].get('summary'),
                'linescores': [int(float(l.get('value', l.get('displayValue', 0))))
                               for l in c.get('linescores', [])],
                'winner': c.get('winner', False)}

    bc = []
    for b in comp.get('geoBroadcasts', []):
        name = b.get('media', {}).get('shortName')
        if not name:
            continue
        market = (b.get('market', {}).get('type') or '').lower()
        ex = [x for x in bc if x['market'] == market]
        if ex:
            if name not in ex[0]['names']:
                ex[0]['names'].append(name)
        else:
            bc.append({'market': market, 'names': [name]})
    if not bc:
        for b in comp.get('broadcasts', []):
            names = [n for n in (b.get('names') or []) if n and n != 'NBA League Pass']
            m = b.get('market')
            if isinstance(m, dict):
                m = (m.get('type') or '').lower()
            if names:
                bc.append({'market': m, 'names': names})
    return {'id': ev['id'], 'date': ev['date'],
            'status': (ev.get('status') or comp.get('status') or {}).get('type', {}).get('name'),
            'statusDetail': (ev.get('status') or comp.get('status') or {}).get('type', {}).get('detail'),
            'home': tc(home), 'away': tc(away), 'broadcasts': bc,
            'venue': comp.get('venue', {}).get('fullName')}


def scoreboard(d):
    data = get(f"{BASE}/scoreboard?dates={d.strftime('%Y%m%d')}&limit=50")
    return [parse_game(e) for e in data.get('events', [])]


DNP_PL = [("coach's decision", "decyzja trenera"), ("not with team", "nieobecny przy drużynie"),
          ("rest", "odpoczynek"), ("illness", "choroba"), ("personal", "sprawy osobiste"),
          ("suspension", "zawieszenie"), ("g league", "G League"), ("two-way", "kontrakt two-way"),
          ("right", "prawy"), ("left", "lewy"), ("knee", "kolano"), ("ankle", "kostka"),
          ("hamstring", "dwugłowy uda"), ("calf", "łydka"), ("groin", "pachwina"),
          ("shoulder", "bark"), ("elbow", "łokieć"), ("wrist", "nadgarstek"),
          ("back", "plecy"), ("hip", "biodro"), ("foot", "stopa"), ("toe", "palec u nogi"),
          ("finger", "palec"), ("thumb", "kciuk"), ("neck", "kark"),
          ("achilles", "ścięgno Achillesa"), ("quad", "czworogłowy uda"),
          ("soreness", "bolesność"), ("stiffness", "sztywność"), ("inflammation", "stan zapalny"),
          ("sprain", "skręcenie"), ("strain", "naciągnięcie"), ("contusion", "stłuczenie"),
          ("fracture", "złamanie"), ("surgery", "operacja"), ("recovery", "rekonwalescencja"),
          ("management", "zarządzanie obciążeniem"), ("tightness", "napięcie"), ("pain", "ból"),
          ("concussion", "wstrząśnienie mózgu"), ("protocol", "protokół"), ("injury", "uraz"),
          ("lower leg", "podudzie"), ("upper leg", "udo"), ("abdomen", "brzuch"), ("rib", "żebro"),
          ("hand", "dłoń"), ("arm", "ramię"), ("leg", "noga"), ("eye", "oko"), ("nose", "nos"),
          ("dental", "zęby"), ("viral", "infekcja wirusowa"), ("flu", "grypa"), ("cold", "przeziębienie")]


def pl_reason(r):
    if not r:
        return "nie zagrał"
    low = r.strip().lower()
    for en, pl in DNP_PL:
        low = re.sub(r'\b' + re.escape(en) + r'\b', pl, low)
    return low[0].upper() + low[1:] if low else r


def parse_summary(sid):
    d = get(f'{BASE}/summary?event={sid}')
    hdr = d.get('header', {}).get('competitions', [{}])[0]
    gi = d.get('gameInfo', {})
    box = {'id': sid, 'venue': gi.get('venue', {}).get('fullName'),
           'attendance': gi.get('attendance'), 'teams': []}
    lines = {}
    for c in hdr.get('competitors', []):
        lines[c['team']['abbreviation']] = [
            int(float(l.get('value', l.get('displayValue', 0)))) for l in c.get('linescores', [])]
    teamstats = {}
    for tb in d.get('boxscore', {}).get('teams', []):
        teamstats[tb['team']['abbreviation']] = {s['name']: s['displayValue']
                                                 for s in tb.get('statistics', [])}
    for pb in d.get('boxscore', {}).get('players', []):
        ab = pb['team']['abbreviation']
        st = pb['statistics'][0]
        names = st['names']
        players, dnp = [], []
        for a in st.get('athletes', []):
            nm = a['athlete']['displayName']
            if a.get('didNotPlay'):
                dnp.append({'name': nm, 'reason': pl_reason(a.get('reason'))})
            else:
                players.append({'name': nm, 'starter': a.get('starter', False),
                                'stats': dict(zip(names, a.get('stats', [])))})
        box['teams'].append({'abbr': ab, 'linescores': lines.get(ab, []),
                             'totals': dict(zip(names, st.get('totals', []))),
                             'players': players, 'dnp': dnp,
                             'teamStats': teamstats.get(ab, {})})
    return box


# --- rekordy sezonu: baza z poprzedniego data.js + ostatnie dni ---
def update_records(old, today):
    base = old.get('records') or {}
    cats = ('pts', 'reb', 'ast', 'blk')
    seen = set()
    for k in cats:
        for r in base.get(k, []):
            seen.add((r['name'], r['date'], r['abbr'], r['pts'], r['reb'], r['ast'], r['blk']))
    # zakres: od dnia po dacie starej migawki (min. 3 dni wstecz) do dziś, max 45 dni
    try:
        gen = datetime.datetime.fromisoformat(old['generatedAt']).astimezone(NY).date()
        start = gen - datetime.timedelta(days=2)
    except Exception:
        start = today - datetime.timedelta(days=3)
    start = max(start, today - datetime.timedelta(days=45))
    start = min(start, today - datetime.timedelta(days=3))
    games = []
    d = start
    while d <= today:
        for g in scoreboard(d):
            if g['status'] == 'STATUS_FINAL':
                games.append((d, g))
        d += datetime.timedelta(days=1)
    print('records: final games in range', len(games), 'from', start)
    thresh = {k: (base[k][4][k] if len(base.get(k, [])) >= 5 else 0) for k in cats}
    lines = []

    def game_lines(item):
        d, g = item
        box = parse_summary(g['id'])
        out = []
        for tm in box['teams']:
            ab = tm['abbr']
            opp = g['home']['abbr'] if ab == g['away']['abbr'] else g['away']['abbr']
            score = (f"{g['away']['score']}:{g['home']['score']}" if ab == g['away']['abbr']
                     else f"{g['home']['score']}:{g['away']['score']}")
            for p in tm['players']:
                s = p['stats']

                def num(k):
                    try:
                        return int(s.get(k, 0) or 0)
                    except Exception:
                        return 0
                try:
                    mins = float(s.get('MIN', 0) or 0)
                except Exception:
                    mins = 0
                line = {'name': p['name'], 'abbr': ab, 'opp': opp, 'score': score,
                        'date': d.strftime('%Y%m%d'), 'min': mins,
                        'pts': num('PTS'), 'reb': num('REB'), 'ast': num('AST'),
                        'stl': num('STL'), 'blk': num('BLK'),
                        'fg': s.get('FG'), 'tp': s.get('3PT')}
                if any(line[k] >= thresh[k] for k in cats):
                    out.append(line)
        return out

    with concurrent.futures.ThreadPoolExecutor(12) as ex:
        for lst in ex.map(game_lines, games):
            for line in lst:
                key = (line['name'], line['date'], line['abbr'],
                       line['pts'], line['reb'], line['ast'], line['blk'])
                if key not in seen:
                    seen.add(key)
                    lines.append(line)
    records = {}
    for k in cats:
        records[k] = sorted(list(base.get(k, [])) + lines,
                            key=lambda x: (-x[k], x['min']))[:5]
    return records


# --- linie TV PL: Satkurier (artykuły z planem + EPG) ---
# Artykuły „NBA ... plan transmisji" w kategorii koszykówka dają tabelę na
# ~14 dni; EPG per kanał (7 dni, tylko wpisy Live) jest autorytatywne na
# najbliższy tydzień i łapie zmiany ramówki. Parsowanie po tekście strony
# (bez polegania na klasach HTML). Dopasowanie do meczów ESPN po parze
# drużyn i czasie (PL -> mecz), bo kolejność w Satkurierze to gospodarz-gość,
# a klucz data.js to AWAY@HOME|data-US.
import html as _html
from zoneinfo import ZoneInfo as _ZI
WARSAW = _ZI('Europe/Warsaw')
MONTHS_PL = {'stycznia': 1, 'lutego': 2, 'marca': 3, 'kwietnia': 4, 'maja': 5,
             'czerwca': 6, 'lipca': 7, 'sierpnia': 8, 'września': 9,
             'października': 10, 'listopada': 11, 'grudnia': 12}
TEAM_ALIASES = {"Philadelphia 76'ers": 'PHI', 'Philadelphia 76’ers': 'PHI',
                'Philadelphia 76ers': 'PHI', 'New Orlean Pelicans': 'NO',
                'LA Clippers': 'LAC', 'Los Angeles Clippers': 'LAC'}


def fetch_text(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=25) as r:
        raw = r.read().decode('utf-8', 'replace')
    raw = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', raw, flags=re.S | re.I)
    text = re.sub(r'<[^>]+>', '\n', raw)
    text = _html.unescape(text)
    return '\n'.join(ln.strip() for ln in text.splitlines() if ln.strip())


def team_abbr(name, teams):
    name = name.strip()
    if name in TEAM_ALIASES:
        return TEAM_ALIASES[name]
    for ab, info in teams.items():
        if info['name'] == name:
            return ab
    return None


def _entry_dt(day, month, hh, mm, today):
    """Data PL wpisu; rok wnioskowany tak, by wpis był w oknie -10..+40 dni."""
    best = None
    for year in (today.year - 1, today.year, today.year + 1):
        try:
            dt = datetime.datetime(year, month, day, hh, mm, tzinfo=WARSAW)
        except ValueError:
            continue
        delta = (dt.date() - today).days
        if -10 <= delta <= 40 and (best is None or abs(delta) < abs((best.date() - today).days)):
            best = dt
    return best


def parse_plan_article(text, teams, today):
    """Zwraca (wpisy [(datetime PL, abbr1, abbr2, kanał)], ostatnia data planu)."""
    entries, last_date = [], None
    cur = None  # (dzień1, dzień2|None, miesiąc)
    in_plan = False
    for ln in text.splitlines():
        if 'Plan transmisji' in ln and 'NBA' in ln:
            in_plan = True
            continue
        if not in_plan:
            continue
        if 'Materiał chroniony' in ln:
            break
        m = re.match(r'^(\d{1,2})(?:/(\d{1,2}))?\s+(' + '|'.join(MONTHS_PL) + r')\b', ln)
        if m:
            cur = (int(m.group(1)), int(m.group(2)) if m.group(2) else None,
                   MONTHS_PL[m.group(3)])
            continue
        m = re.match(r'^(\d{1,2}):(\d{2})\s+(.+?)\s+-\s+(.+?),\s*(.+)$', ln)
        if not m or not cur:
            continue
        hh, mm = int(m.group(1)), int(m.group(2))
        a1, a2 = team_abbr(m.group(3), teams), team_abbr(m.group(4), teams)
        chans = [c.strip() for c in m.group(5).split(',')]
        chans = [c for c in chans if c in ('Eurosport 3', 'TVP Sport', 'Metro')]
        if not a1 or not a2 or not chans:
            continue
        day = cur[0]
        if cur[1] and hh < 12:
            day = cur[1]
        dt = _entry_dt(day, cur[2], hh, mm, today)
        if dt:
            entries.append((dt, a1, a2, ', '.join(chans)))
            last_date = max(last_date, dt.date()) if last_date else dt.date()
    return entries, last_date


def parse_epg(text, page_date, channel, teams):
    """Wpisy Live z EPG jednego kanału; godziny <12 należą do dnia +1."""
    entries = []
    pat = re.compile(r'(\d{1,2}):(\d{2})\s*\n?\s*Live\s*\n?\s*Koszykówka(?: mężczyzn)?: NBA\s*\n?\s*(.+?)\s+-\s+([^\n]+)')
    for m in pat.finditer(text):
        hh, mm = int(m.group(1)), int(m.group(2))
        a1, a2 = team_abbr(m.group(3), teams), team_abbr(m.group(4), teams)
        if not a1 or not a2:
            continue
        d = page_date + datetime.timedelta(days=1 if hh < 12 else 0)
        entries.append((datetime.datetime(d.year, d.month, d.day, hh, mm, tzinfo=WARSAW),
                        a1, a2, channel))
    return entries


def satkurier_entries(teams, today):
    """(wpisy z artykułów, wpisy z EPG, ostatnia data planu artykułu)."""
    article_entries, last_plan = [], None
    try:
        # linki do artykułów bierzemy z surowego HTML kategorii
        req = urllib.request.Request('https://satkurier.pl/category/91/koszykowka.html',
                                     headers={'User-Agent': 'Mozilla/5.0'})
        raw = urllib.request.urlopen(req, timeout=25).read().decode('utf-8', 'replace')
        urls = []
        for href in re.findall(r'href="(https://satkurier\.pl/news/\d+/[^"]*nba[^"]*plan-transmisji[^"]*)"', raw):
            if href not in urls:
                urls.append(href)
        for url in urls[:2]:
            entries, last = parse_plan_article(fetch_text(url), teams, today)
            article_entries += entries
            if last:
                last_plan = max(last_plan, last) if last_plan else last
    except Exception as e:
        print('satkurier article failed:', e)
    epg_entries = []
    for slug, chan in (('eurosport-3', 'Eurosport 3'), ('tvp-sport', 'TVP Sport'),
                       ('metro', 'Metro')):
        for delta in range(7):
            d = today + datetime.timedelta(days=delta)
            try:
                epg_entries += parse_epg(
                    fetch_text(f'https://satkurier.pl/program-tv/{slug}/{d.isoformat()}'),
                    d, chan, teams)
            except Exception as e:
                print('satkurier epg failed:', slug, d, e)
    return article_entries, epg_entries, last_plan


def update_tv_pl(old, today, teams):
    """Zwraca (tvPL, tvPLUnconfirmed, tvPLKnownUntil)."""
    tv = {}
    for key, chan in (old.get('tvPL') or {}).items():
        if key.rsplit('|', 1)[-1] >= (today - datetime.timedelta(days=1)).isoformat():
            tv[key] = chan
    unconfirmed = [k for k in (old.get('tvPLUnconfirmed') or [])
                   if k.rsplit('|', 1)[-1] >= today.isoformat()]
    known_until = old.get('tvPLKnownUntil') or today.isoformat()

    article_entries, epg_entries, last_plan = satkurier_entries(teams, today)
    print('satkurier: article entries', len(article_entries),
          'epg entries', len(epg_entries), 'last plan', last_plan)
    if not article_entries and not epg_entries:
        return tv, unconfirmed, known_until  # guard: nie nadpisuj pustką

    # terminarz ESPN na 16 dni do dopasowania par drużyn i czasów
    games = []
    for delta in range(-1, 16):
        try:
            games += scoreboard(today + datetime.timedelta(days=delta))
        except Exception as e:
            print('scoreboard for tv matching failed:', e)

    def match(dt, a1, a2):
        best = None
        for g in games:
            if {g['away']['abbr'], g['home']['abbr']} != {a1, a2}:
                continue
            gdt = datetime.datetime.fromisoformat(g['date'].replace('Z', '+00:00'))
            diff = abs((gdt - dt).total_seconds())
            if diff <= 3 * 3600 and (best is None or diff < best[0]):
                best = (diff, g)
        if not best:
            return None
        g = best[1]
        us_date = datetime.datetime.fromisoformat(
            g['date'].replace('Z', '+00:00')).astimezone(NY).date()
        return f"{g['away']['abbr']}@{g['home']['abbr']}|{us_date.isoformat()}"

    matched = 0
    for entries in (article_entries, epg_entries):  # EPG nadpisuje artykuł
        for dt, a1, a2, chan in entries:
            key = match(dt, a1, a2)
            if key:
                tv[key] = chan
                matched += 1
    print('satkurier matched to ESPN games:', matched)
    if last_plan:
        known_until = max(known_until, last_plan.isoformat())
    unconfirmed = [k for k in unconfirmed if k not in tv]
    return tv, unconfirmed, known_until

def main():
    today = us_today()
    season = season_year(today)
    old = load_old()
    out = {'generatedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()}

    t = get(f'{BASE}/teams?limit=40')
    teams = {}
    for x in t['sports'][0]['leagues'][0]['teams']:
        tm = x['team']
        slug = 'gsw' if tm['abbreviation'] == 'GS' else tm['abbreviation'].lower()
        teams[tm['abbreviation']] = {'id': tm['id'], 'name': tm['displayName'],
                                     'short': tm.get('shortDisplayName', tm['displayName']),
                                     'slug': slug, 'logoOk': True}
    out['teams'] = teams
    out['id2abbr'] = {v['id']: k for k, v in teams.items()}

    def key(prefix, d):
        return prefix + d.strftime('%m%d')

    results = {}
    for delta in (-2, -1, 0):
        d = today + datetime.timedelta(days=delta)
        games = [g for g in scoreboard(d) if g['status'] == 'STATUS_FINAL']
        if games:
            results[key('results', d)] = games
    out.update(results)
    out[key('tonight', today)] = scoreboard(today)
    tomorrow = today + datetime.timedelta(days=1)
    out[key('tomorrow', tomorrow)] = scoreboard(tomorrow)
    # sekcja świąteczna tylko do końca meczów 25.12 (czasu US)
    xmas = datetime.date(today.year, 12, 25)
    if today <= xmas + datetime.timedelta(days=1) and today.month == 12:
        out['christmas1225'] = scoreboard(xmas)
    else:
        out['christmas1225'] = []

    ids = [g['id'] for games in results.values() for g in games]
    with concurrent.futures.ThreadPoolExecutor(12) as ex:
        boxes = list(ex.map(parse_summary, ids))
    out['boxscores'] = {b['id']: b for b in boxes}
    last_night = results[sorted(results)[-1]] if results else []
    perf = []
    for g in last_night:
        b = out['boxscores'].get(g['id'])
        if not b:
            continue
        for tm in b['teams']:
            for p in tm['players']:
                s = p['stats']
                perf.append({'name': p['name'], 'abbr': tm['abbr'],
                             'pts': int(s.get('PTS', 0) or 0), 'reb': int(s.get('REB', 0) or 0),
                             'ast': int(s.get('AST', 0) or 0), 'stl': int(s.get('STL', 0) or 0),
                             'blk': int(s.get('BLK', 0) or 0)})
    out['nightPerf'] = sorted(perf, key=lambda x: -x['pts'])[:8]

    d = get('https://site.api.espn.com/apis/v2/sports/basketball/nba/standings')
    stand = {}
    for child in d['children']:
        conf = 'East' if 'East' in child['name'] else 'West'
        rows = []
        for e in child['standings']['entries']:
            stats = {s['name']: s for s in e['stats']}

            def v(n, stats=stats):
                s = stats.get(n)
                return s.get('displayValue') if s else None
            rows.append({'abbr': e['team']['abbreviation'], 'name': e['team']['displayName'],
                         'w': int(stats['wins']['value']), 'l': int(stats['losses']['value']),
                         'pct': v('winPercent'), 'gb': v('gamesBehind'),
                         'seed': int(stats['playoffSeed']['value']),
                         'l10': v('Last Ten Games') or v('lastTenGames'),
                         'streak': v('streak') or v('Streak'),
                         'home': v('Home') or v('home'), 'road': v('Road') or v('road'),
                         'ppg': v('avgPointsFor'), 'oppg': v('avgPointsAgainst')})
        stand[conf] = sorted(rows, key=lambda r: r['seed'])
    out['standings'] = stand

    d = get(f'{BASE}/teams/9/schedule?season={season}')
    sched = [parse_game(ev) for ev in d.get('events', [])]
    now = datetime.datetime.now(datetime.timezone.utc)

    def gdate(g):
        return datetime.datetime.fromisoformat(g['date'].replace('Z', '+00:00'))
    out['warriorsNext10'] = [g for g in sched if gdate(g) > now][:10]
    out['warriorsLast5'] = [g for g in sched if gdate(g) <= now][-5:]

    cats = [('pts', 'offensive.avgPoints', 'avgPoints'),
            ('reb', 'general.avgRebounds', 'avgRebounds'),
            ('ast', 'offensive.avgAssists', 'avgAssists'),
            ('stl', 'defensive.avgSteals', 'avgSteals'),
            ('blk', 'defensive.avgBlocks', 'avgBlocks'),
            ('tpm', 'offensive.avgThreePointFieldGoalsMade', 'avgThreePointFieldGoalsMade')]

    def byathlete(sort, limit=10, qualified='true'):
        return get(f'{COMMON}/statistics/byathlete?region=us&lang=en&contentorigin=espn'
                   f'&isqualified={qualified}&limit={limit}&sort={sort}:desc'
                   f'&season={season}&seasontype=2')

    leaders = {}
    for k, sort, field in cats:
        d = byathlete(sort)
        catnames = {c['name']: c['names'] for c in d['categories']}
        catname = sort.split('.')[0]
        rows = []
        for a in d['athletes']:
            cc = {c['name']: dict(zip(catnames[c['name']], c['values']))
                  for c in a['categories']}
            rows.append({'name': a['athlete']['displayName'],
                         'teamId': a['athlete'].get('teamId'),
                         'value': cc[catname][field], 'gp': cc['general']['gamesPlayed']})
        leaders[k] = rows
    out['leaders'] = leaders

    d = byathlete('offensive.avgPoints', limit=600, qualified='false')
    catnames = {c['name']: c['names'] for c in d['categories']}
    wp = []
    for a in d['athletes']:
        ath = a['athlete']
        if str(ath.get('teamId')) != '9':
            continue
        cc = {c['name']: dict(zip(catnames[c['name']], c['values'])) for c in a['categories']}
        g, o, df = cc['general'], cc['offensive'], cc['defensive']
        if not g.get('gamesPlayed'):
            continue
        wp.append({'name': ath['displayName'],
                   'pos': ath.get('position', {}).get('abbreviation'),
                   'gp': g['gamesPlayed'], 'min': g['avgMinutes'], 'pts': o['avgPoints'],
                   'reb': g['avgRebounds'], 'ast': o['avgAssists'], 'stl': df['avgSteals'],
                   'blk': df['avgBlocks'], 'fg': o['fieldGoalPct'],
                   'tp': o['threePointFieldGoalPct'], 'ft': o['freeThrowPct'],
                   'tpm': o['avgThreePointFieldGoalsMade']})
    out['warriorsPlayers'] = sorted(wp, key=lambda x: -x['pts'])
    r = get(f'{BASE}/teams/9/roster')
    out['warriorsRoster'] = [a['displayName'] for a in r.get('athletes', [])]

    # statystyki zaawansowane z byteam (jak wersja przeglądarkowa)
    d = get(f'{COMMON}/statistics/byteam?region=us&lang=en&contentorigin=espn'
            f'&limit=50&season={season}&seasontype=2')
    names = {}
    for c in d['categories']:
        if c.get('names') and c['name'] not in names:
            names[c['name']] = c['names']

    def pick(o):
        return {'fga': o.get('fieldGoalsAttempted', 0), 'fgm': o.get('fieldGoalsMade', 0),
                'tpm': o.get('threePointFieldGoalsMade', 0),
                'fta': o.get('freeThrowsAttempted', 0),
                'oreb': o.get('offensiveRebounds', 0), 'tov': o.get('turnovers', 0),
                'pts': o.get('points', 0)}
    adv = []
    for trow in d['teams']:
        cc = {}
        for c in trow['categories']:
            cc[c['name'] + '|' + str(c.get('splitId') or '0')] = dict(
                zip(names.get(c['name'], []), c['values']))
        gp = cc['general|0']['gamesPlayed']
        own, opp = pick(cc['offensive|0']), pick(cc['offensive|900'])
        poss = own['fga'] + 0.44 * own['fta'] - own['oreb'] + own['tov']
        oposs = opp['fga'] + 0.44 * opp['fta'] - opp['oreb'] + opp['tov']
        r1 = lambda x: round(x, 1)
        adv.append({'abbr': trow['team']['abbreviation'], 'gp': gp,
                    'ppg': r1(own['pts'] / gp), 'ortg': r1(100 * own['pts'] / poss),
                    'drtg': r1(100 * opp['pts'] / oposs),
                    'net': r1(100 * own['pts'] / poss - 100 * opp['pts'] / oposs),
                    'pace': r1(poss / gp),
                    'efg': r1(100 * (own['fgm'] + 0.5 * own['tpm']) / own['fga']),
                    'ts': r1(100 * own['pts'] / (2 * (own['fga'] + 0.44 * own['fta']))),
                    'oppg': r1(opp['pts'] / gp)})
    out['advanced'] = adv

    d = get(f'{BASE}/injuries')
    inj = []
    for ti in d.get('injuries', []):
        ab = out['id2abbr'].get(str(ti.get('id')))
        if not ab:
            continue
        for i in ti.get('injuries', []):
            det = i.get('details') or {}
            inj.append({'abbr': ab, 'name': i['athlete']['displayName'],
                        'status': i.get('status'), 'type': det.get('type'),
                        'returnDate': det.get('returnDate'),
                        'comment': i.get('shortComment') or i.get('longComment')})
    opp = set()
    for g in out['warriorsNext10'][:5]:
        opp.add(g['home']['abbr'] if g['away']['abbr'] == 'GS' else g['away']['abbr'])
    major = {'Cade Cunningham', 'Paolo Banchero', 'Franz Wagner', 'Scottie Barnes',
             'Kawhi Leonard', "De'Aaron Fox", 'Damian Lillard', 'Jalen Williams',
             'Chet Holmgren', 'Jalen Johnson', 'CJ McCollum'}
    out['injuriesFiltered'] = [i for i in inj if i['abbr'] == 'GS' or i['abbr'] in opp]
    out['injuriesMajor'] = [i for i in inj if i['name'] in major and i['status'] == 'Out']

    out['records'] = update_records(old, today)
    tv, unconfirmed, known_until = update_tv_pl(old, today, teams)
    out['tvPL'], out['tvPLUnconfirmed'], out['tvPLKnownUntil'] = tv, unconfirmed, known_until

    # walidacja: nigdy nie nadpisuj dobrej migawki pustą
    assert len(out['teams']) == 30, 'teams'
    assert len(out['advanced']) == 30, 'advanced'
    assert all(len(out['leaders'][k]) >= 5 for k, _, _ in cats), 'leaders'
    assert all(len(out['records'][k]) == 5 for k in ('pts', 'reb', 'ast', 'blk')), 'records'
    assert out['warriorsNext10'], 'warriors schedule'

    js = 'window.SNAPSHOT=' + json.dumps(out, ensure_ascii=False,
                                         separators=(',', ':')) + ';\n'
    with open(DATA_JS, 'w', encoding='utf-8') as f:
        f.write(js)
    # cache-busting: podbij wersję assetów w index.html
    try:
        html = open(INDEX_HTML, encoding='utf-8').read()
        ver = today.strftime('%Y%m%d')
        html2 = re.sub(r'\?v=[0-9a-z]+', '?v=' + ver, html)
        if html2 != html:
            open(INDEX_HTML, 'w', encoding='utf-8').write(html2)
    except Exception as e:
        print('index.html bump skipped:', e)
    print('data.js bytes', len(js.encode()), 'tvPL entries', len(tv),
          'knownUntil', known_until)


if __name__ == '__main__':
    main()
