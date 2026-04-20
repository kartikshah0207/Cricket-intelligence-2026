/**
 * firebase.js — Firebase SDK v10 Initialization
 * ─────────────────────────────────────────────
 * Uses Firebase JS SDK v10 (modular/tree-shakeable) loaded via CDN.
 * All credentials come from window.__ENV__ (injected by index.html)
 * so they can be swapped without touching this file.
 *
 * SECURITY: In production, use a backend proxy or Firebase App Check
 * to prevent unauthorized access. Never expose Admin SDK creds here.
 *
 * TypeScript Interface (for reference if migrating to TS):
 * ────────────────────────────────────────────────────────
 * interface MatchData {
 *   homeTeam:         string;
 *   awayTeam:         string;
 *   venue:            string;
 *   score:            number;
 *   wickets:          number;
 *   overs:            number;
 *   runRate:          number;
 *   reqRunRate:       number;
 *   partnership:      number;
 *   partnershipBalls: number;
 *   lastBalls:        string[];
 *   winProbGT:        number;
 *   winProbLSG:       number;
 *   orpScore:         number;
 *   wicketThreat:     number;
 *   pressureIndex:    number;
 *   fanSentiment:     number;
 *   updatedAt:        Timestamp;
 * }
 *
 * interface Nudge {
 *   category:   'TACTICAL' | 'PREDICTION' | 'MOMENTUM' | 'WICKET' | 'STAT';
 *   icon:       string;
 *   text:       string;
 *   timestamp:  Timestamp;
 *   confidence: number;
 * }
 */

import { initializeApp, getApps }       from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
  enableNetwork,
  disableNetwork,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { 
  getAuth, 
  GoogleAuthProvider, 
  onAuthStateChanged,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';

// ── CONFIG ─────────────────────────────────────────────────────────────────
// Reads from window.__ENV__ (set in index.html from .env.local values).
// Falls back to empty strings — the app will show "Offline" status.
const firebaseConfig = {
  apiKey:            window.__ENV__?.FIREBASE_API_KEY            || '',
  authDomain:        window.__ENV__?.FIREBASE_AUTH_DOMAIN        || '',
  projectId:         window.__ENV__?.FIREBASE_PROJECT_ID         || '',
  storageBucket:     window.__ENV__?.FIREBASE_STORAGE_BUCKET     || '',
  messagingSenderId: window.__ENV__?.FIREBASE_MESSAGING_SENDER_ID || '',
  appId:             window.__ENV__?.FIREBASE_APP_ID             || '',
};

const MATCH_ID = window.__ENV__?.MATCH_ID || 'ipl_2026_match_30';

// ── INIT (singleton — prevent duplicate Firebase apps) ────────────────────
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const db  = getFirestore(app);
const auth = getAuth(app);
const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();

// ── DOCUMENT REFERENCES ────────────────────────────────────────────────────
const matchRef     = doc(db, 'matches', MATCH_ID);
const liveStatsRef = doc(db, 'matches', MATCH_ID, 'live_stats', 'current');
const nudgesRef    = collection(db, 'matches', MATCH_ID, 'nudges');

// ── EXPORTS ────────────────────────────────────────────────────────────────
export {
  app,
  auth,
  googleProvider,
  onAuthStateChanged,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  collection,
  db,
  storage,
  storageRef,
  uploadBytes,
  getDownloadURL,
  matchRef,
  liveStatsRef,
  nudgesRef,
  onSnapshot,
  query,
  orderBy,
  limit,
  enableNetwork,
  disableNetwork,
  MATCH_ID,
};
