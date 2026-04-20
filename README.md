<<<<<<< HEAD
# IPL Command Center — Firebase Setup Guide

## Folder Structure
```
AI Project/
├── index.html                  ← Main app (Firebase-connected)
├── src/
│   ├── lib/
│   │   └── firebase.js         ← Firebase init + exports
│   └── context/
│       └── matchContext.js     ← MatchContext + useLiveMatch hook
├── .env.example                ← Credential template (copy → .env.local)
├── firestore.rules             ← Paste into Firebase Console
└── README.md                   ← This file
```

## Step 1 — Create Your Firebase Project
1. Go to https://console.firebase.google.com
2. Click **Add project** → Name it `ipl-command-center`
3. Enable **Firestore Database** (Start in **Test mode** initially)
4. Register a Web App → Copy the `firebaseConfig` object

## Step 2 — Set Your Credentials
Copy `.env.example` to `.env.local` and fill in your values:
```bash
copy .env.example .env.local
```
Then edit `.env.local` with your Firebase credentials.

> ⚠️ Never commit `.env.local` to Git. It's already in `.gitignore`.

## Step 3 — Seed Firestore with Match Data
In the Firebase Console → Firestore, create this document:

**Collection:** `matches`  
**Document ID:** `match_ipl_2025_gt_lsg`

```json
{
  "homeTeam": "Gujarat Titans",
  "awayTeam": "Lucknow Super Giants",
  "venue": "Narendra Modi Stadium, Ahmedabad",
  "matchNumber": 34,
  "season": 2025,
  "status": "live"
}
```

Then create a **sub-collection** `live_stats` with document ID `current`:
```json
{
  "score": 124,
  "wickets": 4,
  "overs": 14.3,
  "runRate": 8.55,
  "reqRunRate": 0,
  "partnership": 41,
  "partnershipBalls": 32,
  "lastBalls": ["·", "4", "·", "6", "·", "1"],
  "winProbGT": 62,
  "winProbLSG": 38,
  "orpScore": 72,
  "wicketThreat": 38,
  "pressureIndex": 61,
  "fanSentiment": 84,
  "updatedAt": "SERVER_TIMESTAMP"
}
```

Then create a **sub-collection** `nudges`:
Each document has:
```json
{
  "category": "TACTICAL",
  "icon": "💡",
  "text": "Bring in Rashid Khan — off-spin dominates this end.",
  "timestamp": "SERVER_TIMESTAMP",
  "confidence": 87
}
```

## Step 4 — Deploy Security Rules
Copy the contents of `firestore.rules` into:
Firebase Console → Firestore → Rules tab → Publish

## Step 5 — Test Real-Time
1. Open `index.html` in a browser (served via HTTP, not file://)
2. In Firebase Console, manually edit `winProbGT` in `live_stats/current`
3. Watch the Win Probability Bar animate instantly — **no page refresh!**

## Firebase SDK Version
Using **Firebase JS SDK v10.12.0** (modular/tree-shakeable) via CDN.
All imports use the modular `firebase/app` and `firebase/firestore` syntax.
=======
# Cricket-intelligence-2026
A high-performance Real-Time Cricket Analytics Dashboard built with the MERN stack and Spring Boot. Features AI-driven win probabilities, ball-by-ball intelligence, and predictive pressure indexing.
>>>>>>> fb6655256624ef1de4b4229dd0f8ebbe4142c075
