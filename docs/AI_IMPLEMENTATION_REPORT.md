# CareQueue AI implementation report

30 December 2026. Prepared with Claude for Vasiharan B.

**In short:** all six features are built and pass their automated tests. **No reply from
the real Gemini service has been tested**, because no key was available. A test with a
deliberately wrong key did reach Google and was handled correctly.

**Since then** (1 January 2027) the app became a hospital website with one lasting clinic instead of a
demo. Gemini now switches on as soon as the server has a key, and there are daily limits for each
person and for the whole site. What is sent did not change: no names, numbers or visit details. The
screenshots below show the practice clinic that the AI tests use.

At 2:14 PM that day the delay draft worked with real Gemini on the live link, twice: 4.6 seconds on the first
call after a start, then 0.6 seconds. Later the
same day the developer tried several helpers on the live link by hand and found them working. Which ones was not
recorded, so the table below keeps its results from the first test.

## 1. Scope and status

- **Starting point:** `carequeue-new-look.zip`, 88 files, SHA-256
  `401039ff5b7d95eb50e429b12fba86b471580b110d277fbbd98e7bab474f6405`. The working copy matched it.
- **Baseline:** 58 of 58 server tests, the frontend build and the browser story passed before
  this work.
- **Tested on:** Linux, Python 3.13, Node 22, PostgreSQL 16, Redis 7, Chromium, and a clean
  Docker Compose build.

| Feature | Status | Fake provider | Local fallback | Live Gemini |
| --- | --- | --- | --- | --- |
| A1 Explain my options | Implemented and tested | Passed | Passed | Not run |
| A2 Bilingual delay draft | Implemented and tested | Passed | Passed | Not run |
| A3 Ask CareQueue | Implemented and tested | Passed | Passed | Not run |
| B1 Feedback themes | Implemented and tested | Passed | Passed | Not run |
| B2 Voice input and read-aloud | Partial: screens tested, real speech not | Simulated browser speech | Passed | Not needed |
| C1 Explain today's numbers | Implemented and tested | Passed | Passed | Not run |

## 2. What changed

**Dependencies:** `google-genai==3.12.0` (the official SDK) and `pydantic==2.14.4`. No new
frontend packages. **Database:** no new tables or columns, so no migration.

| Files | Why |
| --- | --- |
| `backend/clinic/services/ai/` | Provider, five tasks, word checks, local wording, made-up feedback sample |
| `backend/clinic/api/views_ai.py`, `urls.py` | Five endpoints with strict input |
| `backend/clinic/api/views_staff.py` | The report's figures moved into one method so both pages share them. Its reply is unchanged |
| `backend/config/settings.py`, `.env.example`, `docker-compose.yml` | Settings, off by default, and quiet logging for the SDK |
| `backend/practice_ai.py`, `docker-compose.practice.yml` | A labelled stand-in for rehearsing |
| `backend/clinic/management/commands/ai_check.py` | One opt-in live check with made-up data |
| `frontend/src/lib/ai.ts`, `voice.ts` | One request at a time, dropping outdated answers. Speech in and out |
| `frontend/src/patient/` `Explain`, `Ask`, `Dictate`, `AiBits` | Patient screens |
| `frontend/src/staff/` `Queues`, `Insights`, `AiSource`, `Report` | Staff and admin screens |
| `backend/clinic/tests/test_ai.py`, `e2e/ai.mjs` | 40 server tests and a browser run |

### Endpoints

All are `POST` under `/api/`. They need a signed-in person, refuse unknown fields and are
never cached. Access is checked before any AI call.

| Route | Who | Fields |
| --- | --- | --- |
| `my/visits/<id>/recovery/explain` | The patient, own visit | `locale`, `focus` |
| `my/assistant` | Patient, own visits | `locale`, `question` (300), `visit_id` |
| `staff/doctors/<id>/delay/draft` | Reception, or that doctor | `minutes` (5 to 240), `reason`, `tone` |
| `staff/ai/feedback` | Admin | `period`, `reviewed` |
| `staff/ai/operations` | Admin | `period` (today), `question` |

### How one request moves

1. Django checks the session, role, hospital and ownership, and the per-person limit.
2. It works out the facts and builds a small list of abstract values.
3. Gemini gets one call, with a schema, a token limit and a deadline. No retries and no tools.
4. Django checks the reply against the facts, reads the facts again, and drops the reply if
   anything changed.
5. The app inserts names and times, and says who wrote the answer.

`source` is `gemini` when a checked reply shaped the answer and `local` when it did not. The brief's `mixed` value was not needed and is not used. `simulated` is true when the
stand-in answered. `sent` is the exact payload, shown under "What did the AI see?".

### Real examples

The payload for Kavya's options, shortened to one option:

```json
{"locale": "en", "focus": "leave_by", "options": [
  {"ref": "option_a", "kind": "stay",
   "points": ["finish", "clash_commitment_1_possible", "focus_clear", "keeps_place"],
   "must_include": ["finish", "clash_commitment_1_possible"]}]}
```

A valid reply:

```json
{"explanations": [
  {"ref": "option_a", "points": ["finish", "clash_commitment_1_possible", "focus_clear"]}]}
```

For a delay notice the whole payload is `{"tone": "calm"}`. For a question it is
`{"locale": "ta", "question": "எனக்கு முன் எத்தனை பேர் இருக்கிறார்கள்?"}`.

## 3. Each feature

| | Problem | What Gemini does | What Django does | Who decides |
| --- | --- | --- | --- | --- |
| **A1** Options page, opened from the delay screen | Which choice suits my day? | Picks which checked statements to show for the patient's focus | Works out every statement, requires the warnings, keeps the order | The patient |
| **A2** Delay notice page | Writing clearly in two languages quickly | Writes a courteous opening and a next step in English and Tamil | Inserts doctor, minutes and reason. Refuses numbers, causes, promises, names and medical words | Staff compare, edit, tick and send |
| **A3** "Ask" at the top of patient pages | Simple questions while waiting | Names the topic of the question | Answers from the live visit. Opens only pages this patient can use | The patient acts on the usual pages |
| **B1** Admin overview | What do comments have in common? | Gives each comment one theme and mood | Counts, percentages, exclusions | An admin reads comments first and can correct themes |
| **B2** Inside Ask | Typing is hard for some people | Nothing | Nothing. The browser handles speech | The patient checks the words and presses Send |
| **C1** Admin overview | What should I look at first? | Picks up to three measured facts and a question to look into | Every number, ties and missing values | The admin |

**When AI is missing:** A1 shows all required statements locally. A2 keeps the staff member's
text and offers the standard wording. A3 matches common words to a topic. B1 keeps the counts and
allows sorting by hand. C1 lists the main numbers in a fixed order.

### Remaining risks

- Live wording quality, in Tamil most of all, is unknown until a real key is used.
- The approved word list for questions is narrow on purpose. Unusual questions get a local
  answer even with AI on. It lowers risk but does not make text anonymous.
- A person could still tick "names nobody" on a comment that does name someone.
- Word checks can refuse a good draft or, less likely, miss a bad one. That is why staff approve.
- In A1 most statements are required, so Gemini changes only the last one or two. This was
  chosen for safety and limits how much the AI adds.

### Small additions beyond the brief

1. **What did the AI see?** shows the exact payload under every AI answer.
2. **A practice stand-in** allows rehearsal without a key, and is labelled as not Gemini.
3. **Read before sending:** real comments go to Gemini only after an admin has read that exact list.

## 4. Setup and rollback

See [GEMINI_SETUP.md](GEMINI_SETUP.md) and [RUN_ON_WINDOWS.md](RUN_ON_WINDOWS.md).

The model stays `gemini-3.1-flash-lite`, as the brief proposed. Google's pages listed it as a
stable model, with shutdown planned for 7 May 2027. New projects are pointed to 3.5 Flash-Lite,
which is one setting away. These pages were read as stored copies, not live, so check them again before the demo.

## 5. Tests

| Check | Command | Result |
| --- | --- | --- |
| Server tests | `python manage.py test --noinput --parallel 4` | 98 of 98 passed: 58 existing, 40 new |
| Missing migrations | `python manage.py makemigrations --check` | None needed |
| Django check, in Docker | `python manage.py check` | No issues |
| Types and build | `npm run build` | Passed |
| Lint | `npm run lint` | No errors. A few warnings remain, most from before |
| Original story, AI off | `node e2e/story.mjs` | Passed |
| Original story, stand-in on, Docker | `node e2e/story.mjs` | Passed |
| AI run, stand-in, local and Docker | `node e2e/ai.mjs` | Passed |
| AI run, AI off | `EXPECT=local node e2e/ai.mjs` | Passed |
| Wrong key against Google | one draft request | Refused as `not_configured`, standard wording shown |
| Stand-in stopped, in place of an outage | `python manage.py ai_check` | Refused as `provider_error`, standard wording kept |
| Live reply with a real key | `python manage.py ai_check` | Not run at the time. On 1 January 2027 two delay drafts worked on the live link |

**Covered:** each switch off, quota, timeout, blocked and broken replies, invented or dropped
statements, wrong people and hospitals, limits, change while waiting, no estimate, no free times,
a visit already called, missed visits, medical and instruction-like text, "yes", empty and repeated
feedback, ties, missing data, keyboard sending, 320 and 390 pixel phones, Tamil with large text,
live updates without extra AI calls, and denied or silent microphones.

**Found and fixed during testing:** the feedback form was refused when nothing had been reviewed
yet, the stand-in answered number questions as if they were patient questions, and the Ask button
was cut off on a 320 pixel phone with large Tamil text.

**Still to do by hand:**

- Run `ai_check` and each feature with a real key.
- Try the microphone and voices on real phones. The browser test replaced the speech engine.
- Have a fluent Tamil speaker check every Tamil sentence, including the new ones.
- Listen with a screen reader. Labels and live messages are in place but nobody has listened.
- Follow the Windows guide on a Windows computer.
- Interviews and a usability test. None have been done.

### Screens

These use the stand-in, as the label on each one says.

![Options explained for leaving by noon](images/explain-options.png)

![A draft beside the message, before approval](images/delay-draft.png)

![Questions in Tamil](images/ask-tamil.png)

![Admin insights and themes](images/admin-insights.png)

## 6. Credits

Vasiharan B set the product direction, the planning report, the feature list and the limits for
the AI. Claude wrote the code, tests, Tamil drafts and this report. The idea grew from the Prince
Spark Academy CareQueue starter kit.

Sources: [structured outputs](https://ai.google.dev/gemini-api/docs/structured-output),
[models](https://ai.google.dev/gemini-api/docs/models),
[deprecations](https://ai.google.dev/gemini-api/docs/deprecations),
[API keys](https://ai.google.dev/gemini-api/docs/api-key),
[terms](https://ai.google.dev/gemini-api/terms).
