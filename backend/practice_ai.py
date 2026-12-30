"""A practice stand-in for Gemini, for rehearsing the demo with no key and no internet.

It speaks the same web protocol, so the app's real Gemini code runs unchanged.
It is not an AI: it picks from fixed answers. The app marks its replies as practice.

Run: python practice_ai.py [port]. Then start the app with AI_ENABLED=true and
GEMINI_BASE_URL=http://127.0.0.1:9100
"""

import json
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DRAFTS = [
    ("Thank you for waiting with us today.", "இன்று எங்களுடன் காத்திருப்பதற்கு நன்றி.",
     "Open CareQueue to compare your options, or ask reception for help.",
     "CareQueue-இல் உங்கள் விருப்பங்களைப் பாருங்கள், அல்லது வரவேற்பில் உதவி கேளுங்கள்."),
    ("We are sorry about the change to your day.", "உங்கள் நாளில் ஏற்பட்ட மாற்றத்திற்கு வருந்துகிறோம்.",
     "You can review your options in CareQueue, or speak with reception.",
     "உங்கள் விருப்பங்களை CareQueue-இல் பார்க்கலாம், அல்லது வரவேற்பில் பேசலாம்."),
]
TOPICS = [
    ("missed_turn", "missed_rejoin", r"miss|தவற"),
    ("reschedule_process", "cancel_how", r"cancel|ரத்து"),
    ("reschedule_process", "reschedule_how", r"another time|reschedule|postpone|வேறு நேர"),
    ("check_in", "check_in_how", r"check|arriv|பதிவ"),
    ("recovery", "step_out", r"outside|step out|வெளி"),
    ("recovery", "compare_options", r"option|choice|விருப்ப"),
    ("delay", "delay_plans", r"plan|affect|திட்ட|பாதி"),
    ("delay", "delay_now", r"late|delay|தாமத"),
    ("queue_status", "people_ahead", r"ahead|how many|எத்தனை"),
    ("queue_status", "when_seen", r"when|how long|எப்போ|எவ்வளவு"),
    ("language_help", "change_language", r"tamil|language|மொழி"),
    ("reception", "ask_reception", r"help|staff|desk|உதவ"),
]
THEMES = [
    ("wait_updates", r"wait|late|time|when|நேர|காத்திரு|தாமத"), ("language", r"tamil|english|language|தமிழ்|மொழி"),
    ("check_in", r"check|code|qr|scan"), ("accessibility", r"text|wheelchair|chair|ramp|hear|read"),
    ("staff_help", r"staff|desk|reception|help|ஊழிய|உதவ"),
]
count = 0


def reply(data):
    global count
    count += 1
    if "tone" in data:
        return dict(zip(("opening_en", "opening_ta", "next_en", "next_ta"), DRAFTS[count % len(DRAFTS)], strict=True))
    if "question" in data and "facts" not in data:
        for intent, key, pattern in TOPICS:
            if re.search(pattern, data["question"]):
                return {"intent": intent, "explanation_key": key}
        return {"intent": "unsupported", "explanation_key": "unsupported"}
    if "options" in data:
        chosen = []
        for option in data["options"]:
            extra = [p for p in option["points"] if p not in option["must_include"]]
            extra.sort(key=lambda p: p != "focus_clear")
            chosen.append({"ref": option["ref"], "points": option["must_include"] + extra[:1]})
        return {"explanations": chosen}
    if "comments" in data:
        def sort(text):
            theme = next((name for name, pattern in THEMES if re.search(pattern, text, re.I)), "other")
            good = re.search(r"thank|kind|good|easy|clear|helped|நன்றி", text, re.I)
            return {"theme": theme, "sentiment": "positive" if good else "negative"}
        return {"items": [{"ref": c["ref"], **sort(c["text"])} for c in data["comments"]]}
    if "facts" in data:
        picks = [f for f in data["facts"] if f["evidence"] == data["question"]]
        picks += [f for f in data["facts"] if f not in picks and f["value"]]
        return {"insights": [{"evidence": f["evidence"], "check": f["checks"][0]} for f in picks[:3]]}
    return {}


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        text = json.dumps(reply(json.loads(body["contents"][0]["parts"][0]["text"])), ensure_ascii=False)
        data = {"candidates": [{"content": {"role": "model", "parts": [{"text": text}]}, "finishReason": "STOP"}]}
        out = json.dumps(data).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 9100
    print(f"Practice stand-in on port {port}. This is not Gemini.", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
