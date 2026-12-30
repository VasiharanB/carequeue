# Set up Gemini

AI is off until you turn it on. Use it only for this private demo, with made-up
data. Google's terms say users must be 18 or older, do not allow clinical use or
medical advice, and tell you not to send personal or confidential information to
the free service. Read the [current terms](https://ai.google.dev/gemini-api/terms) first.

## 1. Get a key

1. Sign in at <https://aistudio.google.com/apikey> and create a key.
2. If the page offers restrictions, allow only the Gemini API.
3. Do not paste the key into a chat, a document, a screenshot or GitHub.

## 2. Put it in `.env`

In the project folder, copy `.env.example` to `.env` and edit these lines:

```
AI_ENABLED=true
GEMINI_API_KEY=your-key-here
```

Git and Docker both ignore `.env`. The key goes only to the Django server. It never
reaches the browser.

| Setting | Default | What it does |
| --- | --- | --- |
| `AI_ENABLED` | `false` | Must be true, together with `DEMO_MODE` |
| `GEMINI_API_KEY` | empty | Your key |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | Google lists its shutdown as 7 May 2027 and suggests `gemini-3.5-flash-lite` after it |
| `AI_TIMEOUT_MS` | `6500` | The longest anyone waits. There are no retries |
| `AI_REQUESTS_PER_MINUTE` | `8` | Per signed-in person. Admin analysis gets half |

## 3. Start and check

```
docker compose up --build -d
docker compose exec app python manage.py ai_check
```

The check makes one small call with a made-up doctor. "Gemini answered, and the
reply passed every check" is the proof that the live connection works. Otherwise
it prints one of these reasons:

| Reason | What to do |
| --- | --- |
| `ai_disabled` | Set `AI_ENABLED=true` and `DEMO_MODE=true`, then start again |
| `not_configured` | The key is missing, wrong or restricted |
| `model_unavailable` | Try `GEMINI_MODEL=gemini-3.5-flash-lite` |
| `quota` | Wait, or look at your limits in AI Studio |
| `timeout` | Check the internet, or raise `AI_TIMEOUT_MS` |
| `invalid_reply` | Gemini answered but broke a rule. Try once more |

## Turn it off or go back

Set `AI_ENABLED=false` and run `docker compose up -d`. Every screen keeps working.

AI added no database tables, so there is **no migration to run** and nothing to
undo in the data. To remove the feature completely, go back to the version before
it. Your data still works there.

## Practise without a key

```
docker compose -f docker-compose.yml -f docker-compose.practice.yml up --build
```

A stand-in program answers with fixed replies. Every answer is marked "Practice AI,
not Gemini". Never present it as Gemini.
