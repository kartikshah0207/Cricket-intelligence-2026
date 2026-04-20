/**
 * matchContext.js — MatchContext + useLiveMatch Hook
 * ────────────────────────────────────────────────────
 * Equivalent to React Context API + useContext hook,
 * implemented with a lightweight vanilla JS pub-sub pattern.
 *
 * When migrating to React/Next.js, replace this with:
 *   const MatchContext = createContext<MatchData>(defaultState);
 *   export const MatchProvider = ({ children }) => { ... }
 *   export const useLiveMatch  = () => useContext(MatchContext);
 *
 * ARCHITECTURE:
 *   matchContext.js  ──onSnapshot──▶  Firestore live_stats/current
 *                    ──onSnapshot──▶  Firestore nudges (latest 20)
 *                    ──publish────▶   All registered UI subscribers
 *
 * FIREBASE HOOK MARKERS:
 *   Search for "FIREBASE HOOK" comments to find exact swap points.
 */

import {
  liveStatsRef,
  nudgesRef,
  onSnapshot,
  query,
  orderBy,
  limit,
} from './firebase.js';

// ── CONNECTION STATUS ──────────────────────────────────────────────────────
// 'connecting' | 'synced' | 'offline'
let connectionStatus = 'connecting';

// ── MATCH STATE (the "Source of Truth") ───────────────────────────────────
let matchState = {
  score:            0,
  wickets:          0,
  overs:            0,
  runRate:          0,
  reqRunRate:       0,
  partnership:      0,
  partnershipBalls: 0,
  lastBalls:        [],
  winProbGT:        50,
  winProbLSG:       50,
  orpScore:         50,
  wicketThreat:     25,
  pressureIndex:    40,
  fanSentiment:     60,
  updatedAt:        null,
};

let nudges = [];  // Array of Nudge objects, newest first

// ── SUBSCRIBERS (pub-sub pattern) ──────────────────────────────────────────
const subscribers     = new Set();
const nudgeSubscribers = new Set();
const statusSubscribers = new Set();

function notifyState()  { subscribers.forEach(fn => fn(matchState)); }
function notifyNudges() { nudgeSubscribers.forEach(fn => fn([...nudges])); }
function notifyStatus() { statusSubscribers.forEach(fn => fn(connectionStatus)); }

// ── UNSUBSCRIBE HANDLES (prevents memory leaks on unmount) ─────────────────
let unsubStats  = null;
let unsubNudges = null;

// ── START FIREBASE LISTENERS ───────────────────────────────────────────────
// FIREBASE HOOK: This is the main real-time connection.
// Replace the setInterval mock in index.html with this.
export function startListeners() {
  connectionStatus = 'connecting';
  notifyStatus();

  // ── Listener 1: live_stats/current ──────────────────────────────────────
  // FIREBASE HOOK: onSnapshot → fires on EVERY Firestore document change
  unsubStats = onSnapshot(
    liveStatsRef,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();

        // Update match state from Firestore document
        matchState = {
          score:            data.score            ?? matchState.score,
          wickets:          data.wickets          ?? matchState.wickets,
          overs:            data.overs            ?? matchState.overs,
          runRate:          data.runRate          ?? matchState.runRate,
          reqRunRate:       data.reqRunRate       ?? matchState.reqRunRate,
          partnership:      data.partnership      ?? matchState.partnership,
          partnershipBalls: data.partnershipBalls ?? matchState.partnershipBalls,
          lastBalls:        data.lastBalls        ?? matchState.lastBalls,
          winProbGT:        data.winProbGT        ?? matchState.winProbGT,
          winProbLSG:       data.winProbLSG       ?? matchState.winProbLSG,
          orpScore:         data.orpScore         ?? matchState.orpScore,
          wicketThreat:     data.wicketThreat     ?? matchState.wicketThreat,
          pressureIndex:    data.pressureIndex    ?? matchState.pressureIndex,
          fanSentiment:     data.fanSentiment     ?? matchState.fanSentiment,
          updatedAt:        data.updatedAt?.toDate() ?? null,
        };

        // Detect if data is from cache (offline) or server (live)
        const isFromCache = snapshot.metadata.fromCache;
        connectionStatus  = isFromCache ? 'offline' : 'synced';
        notifyStatus();
        notifyState();

      } else {
        console.warn('[MatchContext] live_stats/current document not found. Check Firestore setup.');
        connectionStatus = 'offline';
        notifyStatus();
      }
    },
    (error) => {
      // FIREBASE HOOK: Error handler — fires if rules block access or network drops
      console.error('[MatchContext] Firestore listener error:', error.code, error.message);
      connectionStatus = 'offline';
      notifyStatus();
    }
  );

  // ── Listener 2: nudges sub-collection ───────────────────────────────────
  // FIREBASE HOOK: Ordered query — newest nudges first, limited to 20
  const nudgesQuery = query(
    nudgesRef,
    orderBy('timestamp', 'desc'),
    limit(20)
  );

  unsubNudges = onSnapshot(
    nudgesQuery,
    (snapshot) => {
      // Map Firestore docs → nudge objects
      nudges = snapshot.docs.map(doc => ({
        id:         doc.id,
        category:   doc.data().category   || 'STAT',
        icon:       doc.data().icon       || '📊',
        text:       doc.data().text       || '',
        timestamp:  doc.data().timestamp?.toDate() || new Date(),
        confidence: doc.data().confidence || 0,
      }));
      notifyNudges();
    },
    (error) => {
      console.error('[MatchContext] Nudges listener error:', error.code, error.message);
    }
  );
}

// ── STOP LISTENERS (call on page unload to prevent memory leaks) ──────────
// FIREBASE HOOK: React equivalent → return () => unsubscribe() from useEffect
export function stopListeners() {
  if (unsubStats)  { unsubStats();  unsubStats  = null; }
  if (unsubNudges) { unsubNudges(); unsubNudges = null; }
  console.log('[MatchContext] Firebase listeners unsubscribed.');
}

// Automatically clean up when the page unloads
window.addEventListener('beforeunload', stopListeners);

// ── useLiveMatch HOOK ──────────────────────────────────────────────────────
// In React/Next.js this would be: const useLiveMatch = () => useContext(MatchContext)
// Here it's a pub-sub subscription function.
//
// Usage:
//   const unsub = useLiveMatch(state => { renderDashboard(state); });
//   // Later: unsub() to stop receiving updates
export function useLiveMatch(callback) {
  subscribers.add(callback);
  callback(matchState); // Immediately call with current state
  return () => subscribers.delete(callback);
}

// ── useNudges HOOK ──────────────────────────────────────────────────────────
export function useNudges(callback) {
  nudgeSubscribers.add(callback);
  callback([...nudges]);
  return () => nudgeSubscribers.delete(callback);
}

// ── useConnectionStatus HOOK ───────────────────────────────────────────────
export function useConnectionStatus(callback) {
  statusSubscribers.add(callback);
  callback(connectionStatus);
  return () => statusSubscribers.delete(callback);
}

// ── GETTERS (for one-time reads without subscribing) ──────────────────────
export const getMatchState       = () => ({ ...matchState });
export const getNudges           = () => ([...nudges]);
export const getConnectionStatus = () => connectionStatus;
