# Set up Gemini

The app works without AI. It switches on when the server finds your key. Google's terms say users must
be 18 or older, do not allow clinical use or medical advice, and tell you not to send personal or
confidential information to the free service. CareQueue sends no names, numbers or visit details.
Read the [current terms](https://ai.google.dev/gemini-api/terms) first.

## 1. Get a key

1. Sign in at <https://aistudio.google.com/apikey> and create a key.
2. If the page offers restrictions, allow only the Gemini API.
3. Do not paste the key into a chat, a document, a screenshot or GitHub.

## 2. Give it to the server

**On the live link:** in Render, open the carequeue service, then **Environment**. Add `GEMINI_API_KEY`
with your key and choose **Save and deploy**.

**On your computer:** in the project folder, copy `.env.example` to `.env` and put the key after
`GEMINI_API_KEY=`. Git and Docker both ignore `.env`.

The key goes only to the Django server. It never reaches the browser or the Android app.

| Setting | Default | What it does |
| --- | --- | --- |
| `AI_ENABLED` | `true` | `false` turns AI off and keeps the key |
| `GEMINI_API_KEY` | empty | Your key |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | Google lists its shutdown as 7 May 2027 and suggests `gemini-3.5-flash-lite` after it |
| `AI_TIMEOUT_MS` | `12000` | The longest anyone waits. There are no retries |
| `AI_REQUESTS_PER_MINUTE` | `8` | Per signed-in person. Admin analysis gets half |
| `AI_REQUESTS_PER_PERSON_A_DAY` | `40` | Per signed-in person |
| `AI_REQUESTS_PER_DAY` | `200` | For the whole site. After that the app uses its own wording until midnight |

## 3. Check it

**On the live link:** sign in at `/staff` as `reception`, open **Delay notice** under a doctor and choose
**Draft with Gemini**. Nothing is sent to patients until you approve. A draft marked as Gemini's is the
proof that the live connection works. **Admin** shows how many calls were used today.

**On your computer:**

```
docker compose up --build -d
docker compose exec app python manage.py ai_check
```

The check makes one small call with a made-up doctor. "Gemini answered, and the
reply passed every check" is the proof. Otherwise
it prints one of these reasons:

| Reason | What to do |
| --- | --- |
| `ai_disabled` | Set `AI_ENABLED=true`, then start again |
| `not_configured` | The key is missing, wrong or restricted |
| `model_unavailable` | Try `GEMINI_MODEL=gemini-3.5-flash-lite` |
| `quota` | Wait, or look at your limits in AI Studio |
| `timeout` | Check the internet, or raise `AI_TIMEOUT_MS` |
| `provider_error` | Google refused or was down. The server log's `cause=` shows its error code |
| `invalid_reply` | Gemini answered but broke a rule. Try once more |

## Turn it off or go back

Set `AI_ENABLED=false` and run `docker compose up -d`. Every screen keeps working.

The only thing AI keeps in the database is how many calls were made each day.

## Practise without a key

```
docker compose -f docker-compose.yml -f docker-compose.practice.yml up --build
```

A stand-in program answers with fixed replies. Every answer is marked "Practice AI,
not Gemini". Never present it as Gemini.
