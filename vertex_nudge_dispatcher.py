"""
vertex_nudge_dispatcher.py
──────────────────────────────────────────────────────────────────────────────
Event-Driven Vertex AI ↔ Firestore Bridge.

This script runs as a continuous background process (e.g., in a Docker container
on Google Cloud Run). It uses Firestore watch streams (`on_snapshot`) to instantly
react to live match updates.

To save costs and avoid rate limits, it only queries the Gemini AI when:
  - A wicket falls
  - An over is completed
  - (Optional throttle fallback every N balls)

It writes the result directly back into the 'nudges' subcollection for the
frontend to ingest instantly.

Dependencies:
    pip install google-cloud-firestore google-generativeai python-dotenv
"""

import os
import sys
import json
import time
import queue
import threading
import argparse
from datetime import datetime
from dotenv import load_dotenv

# Fix Windows cp1252 print encoding issues
if sys.stdout.encoding != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8')

# ── LOAD ENVIRONMENT VERIABLES ────────────────────────────────────────────────
load_dotenv()

# Set up authentication for local runs if not on GCP
# export GOOGLE_APPLICATION_CREDENTIALS="path/to/your/service-account.json"
project_id     = os.getenv("VITE_FIREBASE_PROJECT_ID", "your_project_id")
gemini_api_key = os.getenv("GEMINI_API_KEY", "")

try:
    from google.cloud import firestore
    import google.generativeai as genai
except ImportError as e:
    print(f"[FATAL] Missing dependency: {e}. Run 'pip install -r requirements.txt'")
    sys.exit(1)

# Configure Gemini
if gemini_api_key:
    genai.configure(api_key=gemini_api_key)
else:
    print("[WARNING] GEMINI_API_KEY not set. Operating in mock mode.")

db = firestore.Client(project=project_id) if project_id and project_id != "your_project_id" else None

# Thread-safe queue to process AI requests sequentially, preventing race conditions
ai_task_queue = queue.Queue()

# Memory state to detect triggers (over completion or wicket)
last_processed_balls = -1
last_processed_wickets = -1

# ── PROMPT ENGINEERING (THE "COACH PROMPT") ─────────────────────────────────
def build_coach_prompt(stats: dict) -> str:
    """
    Constructs a highly specific tactical prompt for the Gemini AI.
    """
    runs = stats.get('score', 0)
    wickets = stats.get('wickets', 0)
    overs = stats.get('overs', 0.0)
    target = stats.get('target', 0)
    
    rrr_text = "N/A"
    balls_bowled = int(overs) * 6 + round((overs % 1) * 10)
    balls_left = 120 - balls_bowled
    
    if target > 0 and balls_left > 0:
        rrr_text = f"{((target - runs) / balls_left * 6):.2f}"

    return f"""
    You are an elite IPL cricket coach for the FIELDING captain (Bowling side).
    
    [MATCH STATE]
    Score: {runs}/{wickets} in {overs} overs.
    Required Run Rate (RRR): {rrr_text}
    Run Rate: {stats.get('runRate', 0)}
    Venue: Narendra Modi Stadium (Massive boundaries, favors slower bouncers)
    
    [YOUR ROLE]
    Based on the game state, provide exactly ONE highly specific tactical instruction.
    
    [RULES]
    1. Maximum 15 words.
    2. Name specific zones (e.g. "cow corner", "blockhole") or bowler types.
    3. Output pure JSON format ONLY:
    {{
       "nudgeText": "Your exact 10-15 word string",
       "nudgeType": "tactical",
       "confidence": 85
    }}
    """

# ── AI EXECUTION THREAD ───────────────────────────────────────────────────────
def process_ai_queue(match_id: str):
    """
    Background worker that fetches from the task queue, calls Gemini, and writes back.
    """
    global db
    while True:
        stats = ai_task_queue.get()
        if stats is None: break  # Poison pill to stop thread
        
        try:
            print(f"[{datetime.now().strftime('%H:%M:%S')}] 🧠 Sending state to Vertex AI...")
            prompt = build_coach_prompt(stats)
            
            nudge_data = None
            # If in mock mode (detectable by mock_stats presence) or no API key, skip real AI
            if gemini_api_key and "target" not in stats.get("mock_flag", {}):
                # Real AI call
                model = genai.GenerativeModel("gemini-1.5-flash")
                response = model.generate_content(prompt)
                nudge_data = json.loads(response.text)
            else:
                # Mock fallback
                import random
                time.sleep(1.5)
                nudge_data = {
                    "nudgeText": "Push point deep, use slower off-cutters into the pitch.",
                    "nudgeType": "tactical",
                    "confidence": random.randint(78, 94)
                }
            
            # Write back to Firestore natively
            if db:
                print(f"  ✅ Received insight: '{nudge_data['nudgeText']}'")
                nudge_doc = {
                    "text": nudge_data.get("nudgeText", "Keep pressure tight."),
                    "category": nudge_data.get("nudgeType", "tactical").upper(),
                    "icon": "💡" if nudge_data.get("nudgeType") == "tactical" else "🚨",
                    "type": nudge_data.get("nudgeType", "tactical"),
                    "confidence": nudge_data.get("confidence", 80),
                    "generatedBy": "Gemini-1.5-Flash",
                    "matchId": match_id,
                    "timestamp": firestore.SERVER_TIMESTAMP,
                }
                
                # Push to the 'nudges' subcollection so the UI feed picks it up
                db.collection("matches").doc(match_id).collection("nudges").add(nudge_doc)
                
                # (Optional) Update a dedicated field on the live document per user prompt requirements
                # db.collection("matches").doc(match_id).update({"ai_nudge": nudge_doc.get("text")})
                
            else:
               print(f"  [MOCK DB WRITE] {nudge_data}")
                
        except Exception as e:
            print(f"  ❌ AI Pipeline Error: {e}")
            
        finally:
            ai_task_queue.task_done()

# ── FIRESTORE LISTENER ────────────────────────────────────────────────────────
def on_snapshot(col_snapshot, changes, read_time, match_id):
    """
    Callback fired instantly when the live match document is updated.
    """
    global last_processed_balls, last_processed_wickets
    
    for doc in col_snapshot:
        stats = doc.to_dict()
        if not stats: continue
        
        overs = stats.get('overs', 0.0)
        wickets = stats.get('wickets', 0)
        
        total_balls = int(overs) * 6 + round((overs % 1) * 10)
        
        # Trigger Condition 1: Over is completed (balls divisible by 6)
        is_over_end = (total_balls % 6 == 0 and total_balls > 0)
        
        # Trigger Condition 2: Wicket falls
        is_wicket = (wickets > last_processed_wickets and last_processed_wickets != -1)
        
        # Prevent double-triggering on the exact same ball state
        if total_balls <= last_processed_balls and not is_wicket:
            continue
            
        print(f"📡 Snapshot update: Score {stats.get('score')}/{wickets} in {overs} ov")

        trigger_reason = None
        if is_wicket: trigger_reason = "Wicket fell!"
        elif is_over_end: trigger_reason = "End of over."
        
        # Always trigger on ball 1 for initialization
        if trigger_reason or total_balls == 1:
            print(f"  ⚡ Triggering AI Engine: {trigger_reason or 'Match Start'}")
            # Clone state deeply enough to drop into Queue
            ai_task_queue.put(dict(stats))
            
        last_processed_balls = total_balls
        last_processed_wickets = wickets

# ── MAIN EXECUTION ──────────────────────────────────────────────────────────
def main(match_id="ipl_2026_match_30", mock=False):
    print(f"🏏 AI Tactical Watcher initializing for '{match_id}'...")
    
    if mock: print("   [Mode: Offline / Mock Firebase]")
    else:    print("   [Mode: Live Firestore Listener]")
        
    # Start the background worker thread for AI generation
    worker = threading.Thread(target=process_ai_queue, args=(match_id,), daemon=True)
    worker.start()

    if not mock and db:
        # Create the watch listener directly on the document
        doc_ref = db.collection("matches").doc(match_id).collection("live_stats").doc("current")
        
        # Verify the path exists to avoid silent listener death
        if not doc_ref.get().exists:
            print(f"[ERROR] Document {doc_ref.path} does not exist yet. Please run match sync first.")
            print("To create mock structure, fallback will wait...")

        watch = doc_ref.on_snapshot(
            lambda doc_snap, changes, read_time: on_snapshot(doc_snap, changes, read_time, match_id)
        )
        
        print("🎧 Listening for live updates from Firestore. Press Ctrl+C to abort.")
        try:
            # Block main thread forever
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            print("\nShutting down watcher...")
    else:
        print("\n[MOCK MODE] Simulating a Wicket Event in 3 seconds...")
        time.sleep(3)
        mock_stats = {
            "score": 124, "wickets": 4, "overs": 15.0, "runRate": 8.26, "target": 215,
            "mock_flag": {"target": True} # Internal signal to trigger mock fallback
        }
        class MockDoc:
            def __init__(self, data):
                self.data = data
            def to_dict(self):
                return self.data
                
        # Fake a snapshot call
        on_snapshot([MockDoc(mock_stats)], None, None, match_id)
        ai_task_queue.join()
        print("Mock test complete.")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--match-id", default="ipl_2026_match_30", help="Match document ID to watch")
    parser.add_argument("--mock", action="store_true", help="Run without real GCP connection")
    args = parser.parse_args()
    
    main(match_id=args.match_id, mock=args.mock)
