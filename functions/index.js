/**
 * index.js — IPL Agentic Assistant: Insight Dispatcher
 * ══════════════════════════════════════════════════════
 *
 * Controller in the MVC pattern:
 *   View     → React frontend (index.html)
 *   Model    → Firestore sub-collections
 *   Controller → This Cloud Function
 *
 * Exposes TWO entry points:
 *
 *   1. dispatchNudge (onCall)
 *      For trusted internal callers: Vertex AI script, backend services.
 *      Authentication via Firebase App Check OR API secret header.
 *      Callable from frontend SDK: functions().httpsCallable('dispatchNudge')
 *
 *   2. dispatchNudgeHTTPS (onRequest)
 *      REST endpoint for external systems: Python/Gemini pipelines,
 *      Postman testing, GCP Cloud Scheduler, etc.
 *      Authorization via X-API-Secret header.
 *
 * Firestore path written:
 *   matches/{matchId}/nudges/{auto-id}
 *
 * TypeScript Interfaces (reference for migration):
 * ─────────────────────────────────────────────────
 *   interface NudgeRequest {
 *     matchId:    string;
 *     nudgeText:  string;
 *     nudgeType:  'tactical'|'momentum'|'prediction'|'wicket'|'stat';
 *     icon?:      string;
 *     confidence?: number;  // 0-100
 *   }
 *
 *   interface NudgeDocument {
 *     text:        string;
 *     category:    string;       // uppercase: 'TACTICAL' etc.
 *     icon:        string;
 *     type:        string;
 *     confidence:  number;
 *     generatedBy: string;       // 'Gemini-1.5-Flash' | 'Vertex-AutoML' etc.
 *     matchId:     string;
 *     timestamp:   FieldValue;   // serverTimestamp() — never client clock
 *     createdByFn: string;       // Function name for traceability
 *   }
 */

'use strict';

const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule }                    = require('firebase-functions/v2/scheduler');
const { setGlobalOptions }              = require('firebase-functions/v2');
const logger                            = require('firebase-functions/logger');
const { initializeApp }                 = require('firebase-admin/app');
const { getFirestore, FieldValue }      = require('firebase-admin/firestore');
const { validateNudgePayload, resolveNudgeMeta } = require('./validators');

/* ── GLOBAL CONFIG ───────────────────────────────────────────────────────
   Set the region closest to your users.
   'asia-south1' = Mumbai — lowest latency for Indian IPL fans.
   Change to 'us-central1' if your Vertex AI pipeline is US-based.
──────────────────────────────────────────────────────────────────────── */
setGlobalOptions({ region: 'asia-south1', maxInstances: 10 });

/* ── FIREBASE ADMIN INIT (singleton) ─────────────────────────────────── */
initializeApp();
const db = getFirestore();

/* ── SECURITY: API SECRET from environment ───────────────────────────
   Set via: firebase functions:secrets:set NUDGE_API_SECRET
   Or in functions/.env for local emulator testing.
──────────────────────────────────────────────────────────────────────── */
const NUDGE_API_SECRET = process.env.NUDGE_API_SECRET;

/** Verify API secret from request header */
function verifyApiSecret(req) {
  const provided = req.headers['x-api-secret'];
  if (!NUDGE_API_SECRET) {
    logger.warn('NUDGE_API_SECRET not configured — running in open mode (dev only)');
    return true; // Allow in dev if secret not set
  }
  return provided === NUDGE_API_SECRET;
}

/* ── CORE WRITE LOGIC (shared by both endpoints) ─────────────────────
   Validates, checks Firestore, writes nudge document.
   Returns the new document ID on success.
──────────────────────────────────────────────────────────────────────── */
async function writeNudge({ matchId, nudgeText, nudgeType, icon, confidence = 0, generatedBy = 'Gemini-1.5-Flash' }) {

  // 1. Validate payload
  const { valid, errors } = validateNudgePayload({ matchId, nudgeText, nudgeType, confidence });
  if (!valid) {
    logger.warn('Nudge validation failed', { matchId, errors });
    return { success: false, statusCode: 400, errors };
  }

  // 2. Verify matchId document exists (prevent phantom nudges)
  const matchRef = db.collection('matches').doc(matchId);
  const matchSnap = await matchRef.get();
  if (!matchSnap.exists) {
    logger.warn('Match document not found', { matchId });
    return { success: false, statusCode: 404, errors: [`Match "${matchId}" not found in Firestore`] };
  }

  // 3. Resolve display metadata
  const { category, icon: defaultIcon } = resolveNudgeMeta(nudgeType);
  const resolvedIcon = icon || defaultIcon;

  // 4. Build Firestore document
  // KEY: serverTimestamp() — always server clock, never client/AI clock.
  // This guarantees chronological order regardless of timezone or caller origin.
  const nudgeDoc = {
    text:        nudgeText.trim(),
    category,                              // Uppercase: 'TACTICAL', 'MOMENTUM' etc.
    icon:        resolvedIcon,
    type:        nudgeType,
    confidence:  Math.min(100, Math.max(0, confidence)),
    generatedBy,                           // AI source traceability
    matchId,
    timestamp:   FieldValue.serverTimestamp(), // ← server clock, not client
    createdByFn: 'dispatchNudge',
  };

  // 5. Write to Firestore sub-collection
  // Path: matches/{matchId}/nudges/{auto-id}
  const nudgesCollection = matchRef.collection('nudges');
  const docRef = await nudgesCollection.add(nudgeDoc);

  logger.info('Nudge dispatched successfully', {
    nudgeId:     docRef.id,
    matchId,
    category,
    generatedBy,
    textPreview: nudgeText.substring(0, 60),
  });

  return { success: true, nudgeId: docRef.id, category, matchId };
}

/* ══════════════════════════════════════════════════════════════════════
   EXPORT 1: dispatchNudge — Firebase Callable Function (onCall)
   ──────────────────────────────────────────────────────────────────
   For: Vertex AI scripts, trusted internal services, frontend SDK.
   Auth: Firebase App Check (recommended) or API secret.

   Client usage (JS SDK):
     const fn = getFunctions(); // from 'firebase/functions'
     const dispatch = httpsCallable(fn, 'dispatchNudge');
     await dispatch({ matchId, nudgeText, nudgeType });

   Python/Vertex AI usage:
     import requests, json
     requests.post(CALLABLE_URL, json={"data": payload}, headers={"Authorization": f"Bearer {id_token}"})
══════════════════════════════════════════════════════════════════════ */
exports.dispatchNudge = onCall(
  {
    // Enforce App Check in production — prevents bot spam during live matches
    // Set to true once Firebase App Check is configured in your console
    enforceAppCheck: false, // ← flip to true in production
  },
  async (request) => {
    const { matchId, nudgeText, nudgeType, icon, confidence, generatedBy } = request.data;

    logger.info('dispatchNudge (onCall) invoked', {
      matchId,
      nudgeType,
      caller: request.auth?.uid || 'unauthenticated',
    });

    const result = await writeNudge({ matchId, nudgeText, nudgeType, icon, confidence, generatedBy });

    if (!result.success) {
      // onCall errors must be thrown as HttpsError — not returned
      const code = result.statusCode === 404 ? 'not-found' : 'invalid-argument';
      throw new HttpsError(code, result.errors.join('; '), result.errors);
    }

    return result;
  }
);

/* ══════════════════════════════════════════════════════════════════════
   EXPORT 2: dispatchNudgeHTTPS — REST Endpoint (onRequest)
   ──────────────────────────────────────────────────────────────────
   For: Python Vertex AI pipelines, curl, Postman, GCP Cloud Scheduler.
   Auth: X-API-Secret header.

   Test with curl:
     curl -X POST https://asia-south1-YOUR_PROJECT.cloudfunctions.net/dispatchNudgeHTTPS \
       -H "Content-Type: application/json" \
       -H "X-API-Secret: YOUR_SECRET" \
       -d '{"matchId":"match_ipl_2025_gt_lsg","nudgeText":"Spinners getting grip!","nudgeType":"tactical"}'

   Test payload for Firebase Console:
     { "matchId": "match_ipl_2025_gt_lsg", "nudgeText": "Bring in Rashid Khan now!", "nudgeType": "tactical" }
══════════════════════════════════════════════════════════════════════ */
exports.dispatchNudgeHTTPS = onRequest(
  { cors: false }, // Disable CORS — external server-to-server only
  async (req, res) => {

    // Only POST
    if (req.method !== 'POST') {
      logger.warn('Invalid method', { method: req.method });
      return res.status(405).json({ success: false, error: 'Method Not Allowed. Use POST.' });
    }

    // Verify API secret
    if (!verifyApiSecret(req)) {
      logger.error('Unauthorized nudge dispatch attempt', { ip: req.ip });
      return res.status(401).json({ success: false, error: 'Unauthorized. Invalid or missing X-API-Secret header.' });
    }

    const { matchId, nudgeText, nudgeType, icon, confidence, generatedBy } = req.body;

    logger.info('dispatchNudgeHTTPS invoked', { matchId, nudgeType, ip: req.ip });

    const result = await writeNudge({ matchId, nudgeText, nudgeType, icon, confidence, generatedBy });

    if (!result.success) {
      return res.status(result.statusCode).json({ success: false, errors: result.errors });
    }

    return res.status(201).json({
      success:  true,
      nudgeId:  result.nudgeId,
      category: result.category,
      matchId:  result.matchId,
      message:  `Nudge dispatched to matches/${matchId}/nudges/${result.nudgeId}`,
    });
  }
);

/* ══════════════════════════════════════════════════════════════════════
   EXPORT 3: updateLiveStats — Firestore Live Stats Updater
   ──────────────────────────────────────────────────────────────────
   Called by your Vertex AI inference pipeline after each ball.
   Updates the live_stats/current document that the frontend listens to.

   Payload: { matchId, score, wickets, overs, runRate, winProbGT,
              wicketThreat, orpScore, pressureIndex, fanSentiment }
══════════════════════════════════════════════════════════════════════ */
exports.updateLiveStats = onRequest(
  { cors: false },
  async (req, res) => {

    if (req.method !== 'POST') {
      return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    }

    if (!verifyApiSecret(req)) {
      logger.error('Unauthorized live stats update attempt', { ip: req.ip });
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const { matchId, ...stats } = req.body;

    if (!matchId) {
      return res.status(400).json({ success: false, error: '"matchId" is required' });
    }

    // Validate matchId exists
    const matchRef = db.collection('matches').doc(matchId);
    const matchSnap = await matchRef.get();
    if (!matchSnap.exists) {
      return res.status(404).json({ success: false, error: `Match "${matchId}" not found` });
    }

    // Write to live_stats/current — the document the frontend's onSnapshot listens to
    const liveStatsRef = matchRef.collection('live_stats').doc('current');

    const payload = {
      ...stats,
      winProbLSG: stats.winProbGT !== undefined ? 100 - stats.winProbGT : undefined,
      updatedAt:  FieldValue.serverTimestamp(), // ← always server time
    };

    // Remove undefined fields
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

    await liveStatsRef.set(payload, { merge: true });

    logger.info('Live stats updated', { matchId, score: stats.score, overs: stats.overs });

    return res.status(200).json({
      success: true,
      message: `live_stats/current updated for match "${matchId}"`,
    });
  }
);

/* ══════════════════════════════════════════════════════════════════════
   EXPORT 4: getMatchSummary — Read-only convenience endpoint
   ──────────────────────────────────────────────────────────────────
   Used by your Python Vertex AI script to fetch current match state
   before generating the next nudge (gives AI context window).
══════════════════════════════════════════════════════════════════════ */
exports.getMatchSummary = onRequest(
  { cors: true }, // Allow GET from anywhere (read-only, public data)
  async (req, res) => {

    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Use GET' });
    }

    const matchId = req.query.matchId;
    if (!matchId) {
      return res.status(400).json({ error: '"matchId" query param required' });
    }

    const [matchSnap, statsSnap, nudgesSnap] = await Promise.all([
      db.collection('matches').doc(matchId).get(),
      db.collection('matches').doc(matchId).collection('live_stats').doc('current').get(),
      db.collection('matches').doc(matchId).collection('nudges')
        .orderBy('timestamp', 'desc').limit(5).get(),
    ]);

    if (!matchSnap.exists) {
      return res.status(404).json({ error: `Match "${matchId}" not found` });
    }

    const recentNudges = nudgesSnap.docs.map(d => ({
      id:       d.id,
      text:     d.data().text,
      category: d.data().category,
      type:     d.data().type,
    }));

    // This payload becomes the "context window" fed to Gemini for the next nudge
    return res.status(200).json({
      match:        matchSnap.data(),
      liveStats:    statsSnap.exists ? statsSnap.data() : null,
      recentNudges,
    });
  }
);

/* ══════════════════════════════════════════════════════════════════════
   EXPORT 5: syncLiveMatch — Scheduled Cron Job (onSchedule)
   ──────────────────────────────────────────────────────────────────
   Runs every minute (minimum resolution for Cloud Scheduler).
   Fetches live API data, maps it to our generic `liveStats` schema, 
   handles 'Live', 'Completed', 'Upcoming' status detection, and 
   pushes cleanly to Firestore so our UI auto-updates.
══════════════════════════════════════════════════════════════════════ */
exports.syncLiveMatch = onSchedule(
  {
    schedule: '* * * * *', // Every minute
    timeZone: 'Asia/Kolkata',
    retryCount: 0,
    timeoutSeconds: 30, // Don't hang if API is down
  },
  async (event) => {
    // Usually mapped via env var, but using hardcoded for today's match per requirements
    const MATCH_ID = 'ipl_2026_match_30';
    const SPORTMONKS_MATCH_ID = '65432'; // The internal API fixture ID
    const API_TOKEN = process.env.API_TOKEN || ''; // Read from secrets
    
    // Safety check: Don't hammer the API if token isn't configured
    if (!API_TOKEN) {
         logger.warn('Skipping API fetch: API_TOKEN secret is not set.');
         return null;
    }

    try {
      logger.info(`Fetching live data for match ${MATCH_ID}...`);
      
      // Node 18+ has native fetch() built-in.
      const url = `https://cricket.sportmonks.com/api/v2.0/fixtures/${SPORTMONKS_MATCH_ID}?include=batting;bowling;scoreboards;balls&api_token=${API_TOKEN}`;
      const response = await fetch(url);
      
      if (!response.ok) throw new Error(`API returned ${response.status} ${response.statusText}`);
      
      const rawBody = await response.json();
      const fixture = rawBody.data;
      
      if (!fixture) throw new Error('Invalid API response structure');

      // Detect Match Status
      const rawStatus = fixture.status || '';
      let matchStatus = 'Upcoming';
      if (['1st Innings', '2nd Innings', 'Innings Break'].includes(rawStatus)) matchStatus = 'Live';
      else if (['Finished', 'Abandoned', 'Draw'].includes(rawStatus)) matchStatus = 'Completed';
      
      // Parse data
      const board = fixture.scoreboards?.find(s => s.type === 'total') || {};
      const score = board.runs || 0;
      const wickets = board.wickets || 0;
      const overs = board.overs || 0.0;
      const ballsLength = Math.floor(overs) * 6 + Math.round((overs % 1) * 10);
      const ballsLeft = 120 - ballsLength;
      const runRate = overs > 0 ? (score / overs) : 0;
      
      // Build Payload
      const liveStatsPayload = {
        score,
        wickets,
        overs,
        runRate,
        status: matchStatus,
        target: 215, // Dummy target mapping for MI
        updatedAt: FieldValue.serverTimestamp(),
      };

      // Extract Recent Balls
      const recentBalls = (fixture.balls || []).slice(-6).map(b => {
          if (b.wicket) return 'W';
          if (b.boundary?.six) return '6';
          if (b.boundary?.four) return '4';
          if (b.noball || b.wide) return 'E';
          return String(b.score || '·');
      });
      if (recentBalls.length) {
          liveStatsPayload.lastBalls = recentBalls;
      }

      // Write to Firestore single document path
      const matchRef = db.collection('matches').doc(MATCH_ID);
      await matchRef.collection('live_stats').doc('current').set(liveStatsPayload, { merge: true });
      await matchRef.set({ status: matchStatus }, { merge: true });

      logger.info(`Successfully synced match ${MATCH_ID} | Status: ${matchStatus} | Score: ${score}/${wickets}`);
      return null;
      
    } catch (err) {
      logger.error('API Fetch failed', { error: err.message });
      // We log gracefully and return null instead of crashing the function
      return null;
    }
  }
);
