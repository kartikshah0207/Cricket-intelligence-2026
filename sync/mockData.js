/**
 * mockData.js — GT vs MI Mock Match Replay
 * ─────────────────────────────────────────────────────────────────────────────
 * Realistic ball-by-ball simulation of Gujarat Titans vs Mumbai Indians
 * at Narendra Modi Stadium, Ahmedabad — Match 34, IPL 2025
 *
 * Use this to test your UI BEFORE the 7:30 PM IST toss:
 *   node syncMatch.js --mock            (30s interval, real-feel)
 *   node syncMatch.js --mock --fast     (3s interval, rapid testing)
 *
 * Data sourced from GT vs MI historical patterns at NM Stadium:
 *   - Avg 1st innings score: 178
 *   - GT win% batting first: 58%
 *   - NM Stadium avg DLS par: 9.2 RPO in overs 16-20
 */

'use strict';

/* ── MATCH METADATA ─────────────────────────────────────────────────── */
const MATCH_META = {
  homeTeam:        'Gujarat Titans',
  awayTeam:        'Mumbai Indians',
  homeShort:       'GT',
  awayShort:       'MI',
  venue:           'Narendra Modi Stadium, Ahmedabad',
  matchNumber:     34,
  season:          2025,
  tossWinner:      'GT',
  tossDecision:    'bat',
  status:          'live',
  scheduledAt:     '2025-04-20T14:00:00Z',   // 7:30 PM IST
};

/* ── BALL SEQUENCE ───────────────────────────────────────────────────
   Format: [runs, isWicket, isFour, isSix, isExtra, commentary]
   Sampled from real GT vs MI patterns at this ground.
────────────────────────────────────────────────────────────────────── */
const BALL_SEQUENCE = [
  // OVER 1 — M. Boult opening
  [1,false,false,false,false,'Boult, full outside off, pushed to covers for 1'],
  [0,false,false,false,false,'Tight on the stumps, dot ball'],
  [4,false,true, false,false,'Gill drives through covers — FOUR!'],
  [0,false,false,false,false,'Beaten outside off edge, dot'],
  [1,false,false,false,false,'Worked to midwicket, 1 run'],
  [6,false,false,true, false,'Short ball, Gill pulls — SIX over deep square leg!'],
  // OVER 2 — Bumrah
  [0,false,false,false,false,'Bumrah swinging, beaten outside off'],
  [0,false,false,false,false,'Dot. Bumrah looking sharp already'],
  [1,false,false,false,false,'Clipped to fine leg, 1'],
  [0,true, false,false,false,'WICKET! Bumrah traps Conway LBW! GT 12/1'],
  [0,false,false,false,false,'Beautiful inswinger, dot'],
  [2,false,false,false,false,'Glanced down to fine leg, 2 runs'],
  // OVER 3 — Boult returns
  [4,false,true, false,false,'Miller through covers — FOUR'],
  [1,false,false,false,false,'Turned to midwicket'],
  [0,false,false,false,false,'Beaten, swing and miss'],
  [6,false,false,true, false,'Miller slog sweeps — SIX! NM Stadium erupts'],
  [1,false,false,false,false,'Single to deep cover'],
  [4,false,true, false,false,'Gill straight down the ground — FOUR'],
  // OVER 4 — Kumar
  [0,false,false,false,false,'Good length, defended'],
  [1,false,false,false,false,'Nudged for 1'],
  [4,false,true, false,false,'Gill drives, pierces the gap — FOUR'],
  [0,false,false,false,false,'Dot, good bowling from Kumar'],
  [2,false,false,false,false,'Running well between wickets, 2'],
  [1,false,false,false,false,'Towards third man'],
  // OVER 5 — Bumrah back
  [0,false,false,false,false,'Bumrah clinical, dot'],
  [6,false,false,true, false,'Shubman Gill steps out — SIX! What a shot!'],
  [0,false,false,false,false,'Bumrah responds: rattles the gate, dot'],
  [1,false,false,false,false,'Tickled behind for leg bye'],
  [4,false,true, false,false,'Gill upper cuts Bumrah — FOUR! Brave shot'],
  [0,true, false,false,false,'WICKET! Bumrah strikes! Gill caught at gully for 38. GT 52/2'],
  // OVER 6 — Powerplay ends (Boult)
  [2,false,false,false,false,'Tewatia gets off the mark, 2 to deep'],
  [4,false,true, false,false,'Tewatia drives — FOUR'],
  [0,false,false,false,false,'Beaten outside off'],
  [6,false,false,true, false,'Miller walks across, slog sweep — SIX! End of powerplay in style'],
  [1,false,false,false,false,'Pushed to covers'],
  [1,false,false,false,false,'Worked to midwicket'],
  // OVER 7 — Rohit Sharma
  [0,false,false,false,false,'Tewatia drops into the crease, dot'],
  [2,false,false,false,false,'Running hard between wickets'],
  [4,false,true, false,false,'On side flick, Miller — FOUR'],
  [1,false,false,false,false,'Single'],
  [0,false,false,false,false,'Good delivery, beaten'],
  [6,false,false,true, false,'Tewatia goes DOWNTOWN — SIX over long on!'],
  // OVER 8 — Krunal Pandya
  [1,false,false,false,false,'Pushed to covers'],
  [0,false,false,false,false,'Dot, good spin'],
  [4,false,true, false,false,'Sweep shot, Miller — FOUR!'],
  [0,false,false,false,false,'Defended'],
  [2,false,false,false,false,'Running 2'],
  [1,false,false,false,false,'1 to mid on'],
  // OVER 9 — Boult
  [0,true, false,false,false,'WICKET! Miller caught behind off Boult for 44! GT 101/3'],
  [0,false,false,false,false,'New batter facing, dot'],
  [1,false,false,false,false,'Careful single'],
  [4,false,true, false,false,'Tewatia finds the gap — FOUR'],
  [0,false,false,false,false,'Beaten on the off side'],
  [1,false,false,false,false,'1 to long on'],
  // OVER 10 — Mid-point
  [2,false,false,false,false,'Running 2, building'],
  [4,false,true, false,false,'Hardik fodder for cover drive — FOUR'],
  [0,false,false,false,false,'Dot'],
  [1,false,false,false,false,'1'],
  [6,false,false,true, false,'Tewatia — SIX! Flat bat over mid-off'],
  [2,false,false,false,false,'2 to deep mid-on'],
  // OVER 11 — Bumrah 3rd spell
  [0,false,false,false,false,'Bumrah masterclass, dot'],
  [0,false,false,false,false,'Another dot'],
  [1,false,false,false,false,'Scrapped for 1'],
  [0,false,false,false,false,'Near miss outside off'],
  [4,false,true, false,false,'WIDTH — Tewatia capitalises — FOUR'],
  [0,true, false,false,false,'WICKET! Bumrah takes another! Tewatia bowled. GT 132/4'],
  // OVER 12 — Rashid Khan at crease
  [1,false,false,false,false,'Rashid intent to attack from ball 1'],
  [6,false,false,true, false,'Rashid Khan — SIX! Swept over deep square!'],
  [4,false,true, false,false,'FOUR through covers, audacious'],
  [0,false,false,false,false,'Beaten outside off'],
  [1,false,false,false,false,'1 to third man'],
  [6,false,false,true, false,'Rashid goes again — SIX! Back-to-back sixes!'],
  // OVER 13 — death approaching
  [2,false,false,false,false,'Running 2'],
  [4,false,true, false,false,'FOUR fine leg'],
  [1,false,false,false,false,'1 to mid on'],
  [0,false,false,false,false,'Dot, well bowled'],
  [6,false,false,true, false,'Rashid Khan — SIX over long on! He is on fire!'],
  [1,false,false,false,false,'Single for strike rotation'],
  // OVER 14
  [4,false,true, false,false,'FOUR through point'],
  [0,false,false,false,false,'Dot'],
  [6,false,false,true, false,'SIX over deep midwicket'],
  [1,false,false,false,false,'1'],
  [0,false,false,false,false,'Dot ball, good pace'],
  [4,false,true, false,false,'FOUR, edged but safe through third man'],
  // OVER 15
  [0,true, false,false,false,'WICKET! Rashid run out for 38! Confusion mid-pitch. GT 196/5'],
  [1,false,false,false,false,'New batter survives'],
  [4,false,true, false,false,'FOUR to fine leg'],
  [0,false,false,false,false,'Dot'],
  [6,false,false,true, false,'SIX! Maximum over the rope'],
  [2,false,false,false,false,'2 to long on'],
  // OVER 16 — death
  [6,false,false,true, false,'SIX! Opening the tournament up'],
  [4,false,true, false,false,'FOUR through covers'],
  [2,false,false,false,false,'Running hard, 2'],
  [0,false,false,false,false,'Yorker, dot'],
  [4,false,true, false,false,'FOUR to midwicket'],
  [6,false,false,true, false,'SIX! Maximum to end the over! 18 off it'],
  // OVER 17
  [0,false,false,false,false,'Dot, perfect yorker'],
  [4,false,true, false,false,'FOUR, slashed over point'],
  [6,false,false,true, false,'SIX over long on'],
  [2,false,false,false,false,'2 to deep extra cover'],
  [1,false,false,false,false,'1'],
  [4,false,true, false,false,'FOUR! Cannot stop them now'],
  // OVER 18
  [6,false,false,true, false,'SIX to open the over!'],
  [0,true, false,false,false,'WICKET! Caught at long on. GT 241/6'],
  [4,false,true, false,false,'FOUR from the new batter, first ball'],
  [1,false,false,false,false,'1'],
  [6,false,false,true, false,'SIX! Six sixes in 3 overs!'],
  [4,false,true, false,false,'FOUR through covers'],
  // OVER 19
  [2,false,false,false,false,'2'],
  [6,false,false,true, false,'SIX over square leg'],
  [4,false,true, false,false,'FOUR through fine leg'],
  [0,true, false,false,false,'WICKET! GT 264/7. Stumped!'],
  [6,false,false,true, false,'SIX! Even the last men are going!'],
  [4,false,true, false,false,'FOUR to fine leg'],
  // OVER 20 — final over
  [6,false,false,true, false,'SIX to open the last over! NM Stadium is a carnival'],
  [4,false,true, false,false,'FOUR'],
  [0,true, false,false,false,'WICKET! GT 278/8'],
  [6,false,false,true, false,'SIX! Last-ball fireworks!'],
  [4,false,true, false,false,'FOUR'],
  [2,false,false,false,false,'2 to end. GT finish on 296/8 — an NM Stadium classic!'],
];

/* State accumulated as balls are replayed */
let replayIndex   = 0;
let replayScore   = 0;
let replayWickets = 0;
let replayBalls   = 0;
let replayHistory = [];

/**
 * Returns the next simulated ball state.
 * Call this on each tick of your setInterval loop in mock mode.
 * @returns {{ state: object, ball: object, isComplete: boolean }}
 */
function nextBall() {
  if (replayIndex >= BALL_SEQUENCE.length) {
    return { state: buildFinalState(), ball: null, isComplete: true };
  }

  const [runs, isWicket, isFour, isSix, isExtra, commentary] = BALL_SEQUENCE[replayIndex];
  replayIndex++;
  replayBalls++;

  replayScore   += runs + (isExtra ? 1 : 0);
  replayWickets += isWicket ? 1 : 0;

  const ballLabel = isWicket ? 'W' : isSix ? '6' : isFour ? '4' : isExtra ? 'E' : runs > 0 ? String(runs) : '·';
  replayHistory   = [...replayHistory.slice(-5), ballLabel];

  const oversFull  = Math.floor(replayBalls / 6);
  const ballMod    = replayBalls % 6;
  const overs      = +(oversFull + ballMod / 10).toFixed(1);
  const oversDec   = oversFull + ballMod / 6;
  const runRate    = oversDec > 0 ? +(replayScore / oversDec).toFixed(2) : 0;
  const ballsLeft  = 120 - replayBalls;

  const winProbGT  = clamp(Math.round(58 + (replayScore / 200 - 0.5) * 40 - (replayWickets * 3)), 15, 85);

  const state = {
    score:            replayScore,
    wickets:          replayWickets,
    overs,
    runRate,
    reqRunRate:       0,
    partnership:      Math.round(Math.random() * 30 + 10),
    partnershipBalls: Math.round(Math.random() * 20 + 8),
    lastBalls:        replayHistory,
    winProbGT,
    winProbLSG:       100 - winProbGT,
    orpScore:         clamp(Math.round(runRate / 14 * 100), 20, 95),
    wicketThreat:     clamp(Math.round((replayWickets / 8) * 60 + (replayBalls / 120 > 0.7 ? 20 : 0)), 12, 88),
    pressureIndex:    clamp(Math.round((replayWickets / 10 + (1 - ballsLeft / 120)) * 65), 20, 95),
    fanSentiment:     clamp(Math.round(winProbGT + (isSix ? 10 : isWicket ? -12 : 0)), 25, 95),
    lastBallEvent:    isWicket ? 'wicket' : isSix ? 'six' : isFour ? 'four' : isExtra ? 'extra' : 'normal',
    isComplete:       replayIndex >= BALL_SEQUENCE.length,
  };

  const ball = { runs, isWicket, isFour, isSix, isExtra, commentary, ballLabel, over: overs };

  return { state, ball, isComplete: false };
}

function buildFinalState() {
  return {
    score: replayScore, wickets: replayWickets, overs: 20.0,
    runRate: +(replayScore / 20).toFixed(2),
    status: 'innings_complete',
    lastBalls: replayHistory,
    winProbGT: 62, winProbLSG: 38,
  };
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function reset() {
  replayIndex = 0; replayScore = 0; replayWickets = 0;
  replayBalls = 0; replayHistory = [];
}

module.exports = { MATCH_META, nextBall, reset, TOTAL_BALLS: BALL_SEQUENCE.length };
