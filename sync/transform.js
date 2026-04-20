/**
 * transform.js — API Response Normalizer
 * ────────────────────────────────────────────────────────────────────────────
 * Each cricket API returns raw data in a different schema. This module
 * normalizes all of them into a single canonical MatchState object that
 * Firestore and the frontend always expect.
 *
 * Think of it as the "DTO" layer in your Spring Boot / Midas Core pattern —
 * the API is the external service, this is the mapper, Firestore is the DB.
 *
 * Canonical MatchState (mirrors Firestore live_stats/current schema):
 * ─────────────────────────────────────────────────────────────────────
 *   {
 *     score, wickets, overs, runRate, reqRunRate,
 *     partnership, partnershipBalls,
 *     lastBalls: string[],    // ['·','4','6','W','·','2']
 *     winProbGT, winProbLSG,  // 0-100, sum = 100
 *     orpScore,               // Over Run Probability 0-100
 *     wicketThreat,           // 0-100
 *     pressureIndex,          // 0-100
 *     fanSentiment,           // 0-100
 *     batter1, batter2,       // { name, runs, balls, sr }
 *     bowler,                 // { name, overs, runs, wickets, economy }
 *     lastBallEvent,          // 'normal'|'four'|'six'|'wicket'|'extra'
 *     updatedAt,              // set by syncMatch.js to serverTimestamp()
 *   }
 */

'use strict';

/* ── SPORTMONKS ADAPTER ──────────────────────────────────────────────────────
   Docs: https://docs.sportmonks.com/cricket/endpoints/livescores
   Key fields: fixture.batting, fixture.bowling, fixture.scoreboards
──────────────────────────────────────────────────────────────────────────── */
function fromSportmonks(raw) {
  const fixture   = raw?.data ?? raw;
  const batting   = fixture?.batting ?? [];
  const bowling   = fixture?.bowling ?? [];
  const board     = fixture?.scoreboards?.find(s => s.type === 'total') ?? {};
  const balls     = (fixture?.balls ?? []).slice(-6).map(b => labelBall(b));

  const score = board.runs   ?? 0;
  const wkts  = board.wickets ?? 0;
  const overs = board.overs   ?? 0;
  const balls6 = overs * 6;
  const rr     = balls6 > 0 ? +(score / (balls6 / 6)).toFixed(2) : 0;

  const b1 = batting[0] ?? {};
  const b2 = batting[1] ?? {};
  const bwl= bowling.find(b => b.active) ?? bowling[0] ?? {};

  return buildState({ score, wkts, overs, rr, balls, b1, b2, bwl, fixture });
}

/* ── ROANUZ ADAPTER ──────────────────────────────────────────────────────────
   Docs: https://cricket.roanuz.com/docs/
   Key fields: response.teams[], response.toss, response.innings
──────────────────────────────────────────────────────────────────────────── */
function fromRoanuz(raw) {
  const match   = raw?.response ?? raw;
  const current = match?.innings?.find(i => i.status === 'in_progress') ?? match?.innings?.[0] ?? {};
  const score   = current?.runs     ?? 0;
  const wkts    = current?.wickets  ?? 0;
  const overs   = current?.overs    ?? 0;
  const rr      = current?.run_rate ?? 0;
  const balls   = (current?.ball_history ?? '').split(' ').slice(-6).map(normBallStr);

  const batsmen = current?.batsmen ?? [];
  const b1 = batsmen[0] ?? {};
  const b2 = batsmen[1] ?? {};
  const bwl= current?.bowler ?? {};

  return buildState({ score, wkts, overs: parseFloat(overs), rr: parseFloat(rr), balls, b1, b2, bwl, fixture: match });
}

/* ── CRICAPI ADAPTER ─────────────────────────────────────────────────────────
   Docs: https://documenter.getpostman.com/view/485903/UVsEVUsg
──────────────────────────────────────────────────────────────────────────── */
function fromCricApi(raw) {
  const match = raw?.data ?? raw;
  const score = match?.runs   ?? 0;
  const wkts  = match?.wickets ?? 0;
  const overs = parseFloat(match?.overs ?? 0);
  const rr    = overs > 0 ? +(score / overs).toFixed(2) : 0;
  const balls = (match?.recent_ball_history ?? []).slice(-6).map(normBallStr);

  return buildState({ score, wkts, overs, rr, balls, fixture: match });
}

/* ── COMMON STATE BUILDER ─────────────────────────────────────────────────── */
function buildState({ score, wkts, overs, rr, balls, b1 = {}, b2 = {}, bwl = {}, fixture = {} }) {
  const lastEvent = detectLastEvent(balls);

  // Simple win probability heuristic (replace with Vertex AI endpoint in production)
  const ballsTotal    = 120;
  const ballsBowled   = Math.floor(overs) * 6 + Math.round((overs % 1) * 10);
  const ballsLeft     = ballsTotal - ballsBowled;
  const progressPct   = ballsBowled / ballsTotal;
  const scorePct      = Math.min(score / 180, 1); // par = 180 at NM Stadium
  const winProbGT     = Math.round(clamp(50 + (scorePct - 0.5 + (wkts < 5 ? 0.1 : -0.1) * progressPct) * 60, 15, 85));

  // Derived metrics (heuristics; swap with ML models later)
  const orpScore      = clamp(Math.round(rr / 14 * 100), 20, 95);
  const wicketThreat  = clamp(Math.round((wkts / 8) * 60 + (progressPct > 0.7 ? 20 : 0)), 12, 88);
  const pressureIndex = clamp(Math.round((wkts / 10 + (1 - ballsLeft / ballsTotal)) * 60), 20, 95);
  const fanSentiment  = clamp(Math.round(winProbGT + (lastEvent === 'six' ? 10 : lastEvent === 'wicket' ? -15 : 0)), 25, 95);

  return {
    score,
    wickets:          wkts,
    overs,
    runRate:          rr,
    reqRunRate:       0,            // set during chase (2nd inning)
    partnership:      0,            // sum from batting partnership data if available
    partnershipBalls: 0,
    lastBalls:        balls.length ? balls : ['·', '·', '·', '·', '·', '·'],
    winProbGT,
    winProbLSG:       100 - winProbGT,
    orpScore,
    wicketThreat,
    pressureIndex,
    fanSentiment,
    batter1: {
      name:  b1.name  ?? b1.batsman  ?? 'Batter 1',
      runs:  b1.runs  ?? b1.run      ?? 0,
      balls: b1.balls ?? b1.ball     ?? 0,
      sr:    b1.sr    ?? b1.strikerate ?? 0,
    },
    batter2: {
      name:  b2.name  ?? b2.batsman  ?? 'Batter 2',
      runs:  b2.runs  ?? b2.run      ?? 0,
      balls: b2.balls ?? b2.ball     ?? 0,
      sr:    b2.sr    ?? b2.strikerate ?? 0,
    },
    bowler: {
      name:    bwl.name    ?? bwl.bowler   ?? 'Bowler',
      overs:   bwl.overs   ?? 0,
      runs:    bwl.runs    ?? 0,
      wickets: bwl.wickets ?? 0,
      economy: bwl.economy ?? 0,
    },
    lastBallEvent: lastEvent,
  };
}

/* ── HELPERS ─────────────────────────────────────────────────────────────── */
function normBallStr(s) {
  s = String(s).trim();
  if (s === 'W' || s === 'wicket') return 'W';
  if (s === '4' || s === 'four')   return '4';
  if (s === '6' || s === 'six')    return '6';
  if (s === 'WD'|| s === 'NB' || s === 'extra') return 'E';
  if (s === '0' || s === 'dot' || s === '.')     return '·';
  return s.replace(/[^0-9WE·]/g,'') || '·';
}

function labelBall(b) {
  if (b?.wicket)   return 'W';
  if (b?.boundary?.six)  return '6';
  if (b?.boundary?.four) return '4';
  if (b?.noball || b?.wide) return 'E';
  return String(b?.score ?? '·');
}

function detectLastEvent(balls) {
  const last = balls[balls.length - 1] ?? '·';
  if (last === 'W') return 'wicket';
  if (last === '6') return 'six';
  if (last === '4') return 'four';
  if (last === 'E') return 'extra';
  return 'normal';
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

/* ── EXPORTS ─────────────────────────────────────────────────────────────── */
module.exports = { fromSportmonks, fromRoanuz, fromCricApi, normBallStr };
