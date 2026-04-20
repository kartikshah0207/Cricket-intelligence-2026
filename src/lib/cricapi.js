/**
 * ══════════════════════════════════════════════════════════════
 *  Cricket Live Data — RapidAPI Service
 *  Host   : cricket-api-free-data.p.rapidapi.com
 *  Key    : injected from window.__ENV__.RAPIDAPI_KEY
 *
 *  CORS note:
 *  When running via the local dev server (server.js), all
 *  RapidAPI calls are forwarded through /api/* proxy routes,
 *  avoiding browser CORS restrictions entirely.
 *  When running as a raw file:// page, fetch() falls back to
 *  direct RapidAPI calls (only works if CORS is permitted).
 * ══════════════════════════════════════════════════════════════
 */

const RAPID_HOST = 'cricket-api-free-data.p.rapidapi.com';
const BASE_URL   = `https://${RAPID_HOST}`;

// Auto-detect whether we are running through the local dev server.
// If yes, route through the /api proxy instead of calling RapidAPI directly.
const IS_LOCAL_SERVER = window.location.protocol === 'http:'
  && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

let _pollerTimer = null;

/* ─────────────────────────────────────────────────────────────
   INTERNAL: shared fetch helper
   • Via local dev server  → calls /api/<endpoint>  (no CORS)
   • Direct file:// access → calls RapidAPI directly
───────────────────────────────────────────────────────────── */
async function _rapidFetch(path, apiKey) {
  let url, opts;

  if (IS_LOCAL_SERVER) {
    // Strip leading slash and forward via local proxy
    const safePath = path.replace(/^\//, '');
    url  = `/api/${safePath}`;
    opts = { method: 'GET' };          // key handled server-side
  } else {
    // Direct call (works only if RapidAPI allows the origin)
    url  = `${BASE_URL}${path}`;
    opts = {
      method : 'GET',
      headers: {
        'x-rapidapi-key' : apiKey,
        'x-rapidapi-host': RAPID_HOST,
        'Content-Type'   : 'application/json',
      },
    };
  }

  const res = await fetch(url, opts);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} — ${body || res.statusText}`);
  }
  return res.json();
}

/* ─────────────────────────────────────────────────────────────
   Normalise a single raw match object → standard shape
───────────────────────────────────────────────────────────── */
function _normalise(raw) {
  // API returns varied shapes — handle gracefully
  const team1 = raw.team1 || raw.t1 || raw.teamName1 || 'Team 1';
  const team2 = raw.team2 || raw.t2 || raw.teamName2 || 'Team 2';

  // Score strings: "182/4 (18.3 Ov)" or objects
  const s1 = raw.score1 || raw.t1s || raw.team1score || raw.score?.[0] || null;
  const s2 = raw.score2 || raw.t2s || raw.team2score || raw.score?.[1] || null;

  const formatScore = (s) => {
    if (!s) return '—';
    if (typeof s === 'string') return s;
    if (typeof s === 'object') {
      const r = s.runs ?? s.r ?? '';
      const w = s.wickets ?? s.w ?? '';
      const o = s.overs ?? s.o ?? '';
      if (r === '') return '—';
      return `${r}/${w}${o ? ` (${o} Ov)` : ''}`;
    }
    return String(s);
  };

  return {
    id       : raw.id || raw.matchId || raw.matchid || String(Math.random()),
    team1    : String(team1).trim(),
    team2    : String(team2).trim(),
    score1   : formatScore(s1),
    score2   : formatScore(s2),
    status   : raw.status || raw.matchStatus || raw.state || 'Live',
    matchType: (raw.matchType || raw.type || raw.format || 'T20').toUpperCase(),
    venue    : raw.venue || raw.ground || raw.stadium || '',
    series   : raw.series || raw.seriesName || raw.tournament || '',
    started  : raw.matchStarted ?? true,
    ended    : raw.matchEnded   ?? false,
  };
}

/* ─────────────────────────────────────────────────────────────
   LIVE MATCHES — /cricket-matches-live
   Returns { ok, matches, raw, error }
───────────────────────────────────────────────────────────── */
export async function fetchLiveMatches(apiKey) {
  if (!apiKey) return { ok: false, matches: [], error: 'No API key provided.' };

  try {
    const data = await _rapidFetch('/cricket-matches-live', apiKey);
    console.log('[CricAPI] raw response:', data);

    // Normalise varied response shapes from this API
    const arr = Array.isArray(data)
      ? data
      : data.data   || data.matches  || data.result
      || data.items || data.response || data.list || [];

    const matches = arr
      .map(_normalise)
      .filter(m => m.started && !m.ended);

    return { ok: true, matches, raw: data };
  } catch (err) {
    console.warn('[CricAPI] fetchLiveMatches failed:', err.message);
    return { ok: false, matches: [], error: err.message };
  }
}

/* Upcoming matches — /cricket-matches-upcoming */
export async function fetchUpcomingMatches(apiKey) {
  if (!apiKey) return { ok: false, matches: [], error: 'No API key.' };
  try {
    const data = await _rapidFetch('/cricket-matches-upcoming', apiKey);
    const arr  = Array.isArray(data) ? data
      : data.data || data.matches || data.result || data.items || [];
    return { ok: true, matches: arr.map(_normalise) };
  } catch (err) {
    return { ok: false, matches: [], error: err.message };
  }
}

/* Recent matches — /cricket-matches-recent */
export async function fetchRecentMatches(apiKey) {
  if (!apiKey) return { ok: false, matches: [], error: 'No API key.' };
  try {
    const data = await _rapidFetch('/cricket-matches-recent', apiKey);
    const arr  = Array.isArray(data) ? data
      : data.data || data.matches || data.result || data.items || [];
    return { ok: true, matches: arr.map(_normalise) };
  } catch (err) {
    return { ok: false, matches: [], error: err.message };
  }
}

/* ─────────────────────────────────────────────────────────────
   PLAYERS BY TEAM — /cricket-players?teamid=N
───────────────────────────────────────────────────────────── */
export async function fetchPlayersByTeam(apiKey, teamId = 2) {
  if (!apiKey) return { ok: false, players: [], error: 'No API key provided.' };

  try {
    const data    = await _rapidFetch(`/cricket-players?teamid=${teamId}`, apiKey);
    const arr     = Array.isArray(data) ? data : data.data || data.players || [];
    const players = arr.map(p => ({
      id  : p.id   || p.playerId   || '',
      name: p.name || p.playerName || 'Unknown',
      role: p.role || p.playerRole || '',
      team: p.team || p.teamName   || '',
    }));
    return { ok: true, players };
  } catch (err) {
    console.warn('[CricAPI] fetchPlayersByTeam failed:', err.message);
    return { ok: false, players: [], error: err.message };
  }
}

/* ─────────────────────────────────────────────────────────────
   SCORECARD — /cricket-match-scorecard?matchid=N
───────────────────────────────────────────────────────────── */
export async function fetchScorecard(apiKey, matchId) {
  if (!apiKey || !matchId) return { ok: false, error: 'Missing params.' };

  try {
    const data = await _rapidFetch(`/cricket-match-scorecard?matchid=${matchId}`, apiKey);
    return { ok: true, data };
  } catch (err) {
    console.warn('[CricAPI] fetchScorecard failed:', err.message);
    return { ok: false, error: err.message };
  }
}

/* ─────────────────────────────────────────────────────────────
   POLLING ENGINE
   Fires callback(result) immediately, then every `intervalMs`
───────────────────────────────────────────────────────────── */
export function startLivePoller(apiKey, callback, intervalMs = 45_000) {
  stopLivePoller(); // clear any existing poller

  const tick = async () => {
    const result = await fetchLiveMatches(apiKey);
    try { callback(result); } catch (e) { console.error('[CricAPI] callback error', e); }
  };

  tick(); // immediate first call
  _pollerTimer = setInterval(tick, intervalMs);
  console.log(`[CricAPI] 🏏 Poller started — every ${intervalMs / 1000}s`);
}

export function stopLivePoller() {
  if (_pollerTimer) {
    clearInterval(_pollerTimer);
    _pollerTimer = null;
    console.log('[CricAPI] Poller stopped.');
  }
}

/* ─────────────────────────────────────────────────────────────
   HELPERS
───────────────────────────────────────────────────────────── */

/** Returns true if a match looks like an IPL game */
export function isIPL(match) {
  const IPL_TEAMS = [
    'mumbai','chennai','bangalore','kolkata','delhi','rajasthan',
    'hyderabad','punjab','gujarat','lucknow','sunrisers','titans',
    'mi','csk','rcb','kkr','dc','rr','srh','gt','lsg','pbks',
  ];
  const hay = `${match.team1} ${match.team2} ${match.series}`.toLowerCase();
  return IPL_TEAMS.some(t => hay.includes(t));
}

/** Extract runs/wickets/overs from a score string like "182/4 (18.3 Ov)" */
export function parseScoreString(str) {
  if (!str || str === '—') return null;
  const m = String(str).match(/^(\d+)\/(\d+)\s*\(?([\d.]+)?/);
  if (!m) return null;
  return { runs: +m[1], wickets: +m[2], overs: m[3] ? +m[3] : null };
}
