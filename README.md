# CareQueue

CareQueue helps clinic patients recover their day when the doctor runs late. It
compares the new estimate with the time a patient must leave, their transport
and their other appointments, then shows choices that are really available.
Nothing changes until the patient asks and the clinic confirms.

A portfolio project by Vasiharan B. **Every clinic, person and visit in it is
made up.** It has not been tested with patients or used in a hospital.

## Run it

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```
docker compose up --build
```

Then open <http://localhost:8000/demo>. The first start takes a few minutes.
Press Ctrl+C to stop. `docker compose down -v` also deletes the data.

| Page | Who it is for |
| --- | --- |
| `/demo` | Patient phone and staff screen side by side, for presenting |
| `/` | The clinic's website: doctors, free times, the live board, booking and your visit |
| `/staff` | Reception, doctors and admin |

The sign-in pages have one-tap demo buttons. To type a sign-in instead, use
`patient`, `reception`, `doctor.a`, `doctor.b`, `doctor.c`, `doctor.d` or
`admin`, with the password `carequeue-demo`.

## The demo story

The demo clinic always starts at 9:48 AM. Kavya has token 15 with Dr. Arun Kumar at
10:00, a blood test at 11:00, and must leave by noon.

1. **Phone:** choose **Follow my turn**, continue as Kavya, and check in with `CARE24`.
2. **Staff:** continue as Reception, choose **Delay notice** under Dr. Arun Kumar, read
   both messages, tick the box and approve.
3. **Phone:** the delay appears by itself, with the clash marked on the day strip.
   The choices are on the same page. Pick 11:30 AM, then **Send request**. The old place stays.
4. **Staff:** open **Requests** and confirm. The phone updates, and the day fits again.

**Start the story again** resets it. **10 minutes later** moves the clinic clock.

Another path: on the phone choose **Ask for help**. Reception records the time
the lab agreed to, Dr. Arun Kumar must agree, then Kavya decides.

## How it is built

React, TypeScript and Tailwind CSS talk to Django REST Framework. PostgreSQL
holds the records. Django Channels and Redis send live updates.

```
backend/clinic/models.py             Data, and the rules the database enforces
backend/clinic/services/estimate.py  Waiting time ranges
backend/clinic/services/recovery.py  Time budget, clashes and options
backend/clinic/services/booking.py   Booking and safe rescheduling
backend/clinic/services/queue.py     Queue, delays, clinical priority
backend/clinic/services/coordinate.py  "Can the test go first?"
backend/clinic/api/                  What each role may see and do
backend/clinic/services/ai/          Optional Gemini help, its checks and local wording
backend/practice_ai.py               Stand-in for rehearsing without a key
frontend/src/patient/                The website (English and Tamil)
frontend/src/staff/                  Staff app (English)
```

Decisions worth knowing:

- **A move is one step.** The old slot is released in the same database
  transaction that saves the new one. If the new slot has gone, nothing changes.
- **Double booking is refused by the database**, not only by the code.
- **Live messages carry no patient data.** They only say "something changed".
  The app then asks the API, which checks what that person may see.
- **Estimates are plain arithmetic, shown as a range.** AI may explain them. It never sets them.
- **Reception cannot set medical priority** or answer for a doctor. Only a doctor
  given that permission can, and each decision is logged by token, without names.

## Optional AI help

AI is **off** until you turn it on, and the whole demo works without it.

1. Copy `.env.example` to `.env`.
2. Put your own key from [Google AI Studio](https://aistudio.google.com/apikey)
   after `GEMINI_API_KEY=`, and set `AI_ENABLED=true`.
3. Run `docker compose up --build` again.

To check the key with one small call, using made-up data:

```
docker compose exec app python manage.py ai_check
```

Never put the key in the code, a chat or a screenshot. To turn AI off, set
`AI_ENABLED=false` and start again.

To rehearse with no key and no internet, use the practice stand-in. It is not
Gemini, and the app says so on every answer:

```
docker compose -f docker-compose.yml -f docker-compose.practice.yml up --build
```

| Feature | Where | What leaves the server |
| --- | --- | --- |
| Explain my options | Patient, options page | Option types, statement names, the chosen focus, language |
| Draft a delay notice | Staff, delay page | The word for the tone, such as "calm" |
| Ask CareQueue | Patient, **Ask** at the top | The question, only if every word is on an approved list |
| Speak or listen | Patient, inside Ask CareQueue | Nothing extra. The browser turns speech into text first |
| Themes in feedback | Admin, **Overview** | Comments a person has read, without names or IDs |
| Explain today's numbers | Admin, **Overview** | Hospital totals for today, without doctor names |

Django keeps every time, name, choice and decision. It checks each reply against
its own facts and uses local wording if the reply is missing, late or wrong. AI
help cannot book, move, cancel, send or approve anything. **What did the AI see?**
under each answer shows exactly what was sent. Use fictional data only.

More: [AI report](docs/AI_IMPLEMENTATION_REPORT.md),
[Gemini setup](docs/GEMINI_SETUP.md), [Windows guide](docs/RUN_ON_WINDOWS.md).

## Tests

With the database and Redis running:

```
cd backend && DEBUG=true python manage.py test
cd frontend && npm run build
```

`e2e/story.mjs` plays the whole demo in a real browser, and `e2e/ai.mjs` plays the
AI help. Start the demo, install Chrome, set `CHROME` to its path, and run
`node e2e/story.mjs`. For `ai.mjs`, set `AI_REQUESTS_PER_MINUTE=60` and use the
practice stand-in, or set `EXPECT=local` to check every screen with AI off. `e2e/desktop.mjs` checks the website
layout, page widths from 320 to 1440 pixels, and booking. All three scripts reset the demo data.

## Work on the code

Updating an older copy? Migration 0003 adds a portrait and languages to each doctor. Docker runs
it by itself. Otherwise run `migrate`, then `seed_demo` to get the four named doctors.

You need Python 3.13, Node 22, PostgreSQL 16 and Redis 7. Create a PostgreSQL
user and database, both named `carequeue`, with the password `carequeue`.
Set `DEBUG=true` and `DEMO_MODE=true`, then:

```
cd backend
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

In a second terminal, run `npm install` and `npm run dev` in `frontend`.

## Done and not done

**Works now:** an open website with doctors, free times and a live board that shows tokens only,
accounts and four roles, booking, QR or code check-in, a queue per
doctor, live updates, delay notices, time budget, recovery options, rescheduling
with consent, test-first requests, walk-ins, missed calls, clinical priority,
feedback, daily numbers, clinic rules, activity log, Tamil and English for
patients, larger text, and messages read aloud where the phone has a voice.

**Not done yet:**

- Alerts reach the phone only while the app is open. There is no SMS or push.
- The Tamil wording has not been checked by a Tamil speaker.
- The staff app is in English only.
- The Gemini code has not been run with a real key yet. It was tested with a fake
  provider and with the practice stand-in.
- No Android package (Capacitor). Voice input depends on the browser and has not
  been tried on real phones.
- No password reset or phone number check.
- Admins can switch accounts on and off, but cannot add doctors or departments on screen.
- No user research, usability test or load test has been run.

Real use would need privacy, security, clinical and regulatory review first.

## Put it online

[docs/DEPLOY.md](docs/DEPLOY.md) has the steps for a free public demo. `PUBLIC_DEMO=true`
gives each visitor a made-up clinic of their own, refuses new accounts and keeps Gemini off.
`e2e/public.mjs` checks this in a browser.

## The look

A hospital website: deep teal, white cards, drawn doctors, and amber only for a delay or an
overlap. Red is kept for emergencies and clinical priority. The type is Figtree, with Noto Sans
Tamil for Tamil. It was planned in Figma first: a site map, wireframes, a design system, then the
pages.

![The home page](docs/images/home.png)

- **Look first, sign in last.** Doctors, free times and the board are open to anyone. Signing in
  at the last step keeps the time and the plans already chosen.
- **The board shows tokens only.** The open pages never receive a patient's name.
- **Queue position:** the room, the people before you, then you. "3 people before you" is
  always in words too.
- **Your day:** one row for each appointment, on one time line, with the time you must leave.
  Only the part that overlaps turns amber, and a sentence says the same thing.
- **Choices look equal:** every option has the same outlined button, so none looks advised.
- **Staff** get one board with every doctor's queue, and the next step at the bottom of each.

![My visit](docs/images/my-visit.png)

![A delay and the choices on one page](docs/images/delay-and-options.png)

![Every queue on one board](docs/images/staff-board.png)

Checked in Chrome only, at 320 to 1440 pixels, with larger text and in Tamil. Real phones,
Safari, Firefox and screen readers have not been checked.

## Credits

The four doctors are original drawings of made-up people. The clinic picture was made with Figma
AI. Line icons are from [Lucide](https://lucide.dev) (ISC licence) and the department pictures from
[Health Icons](https://healthicons.org) (CC0). The idea grew from the Prince Spark Academy CareQueue
starter kit. The design and code were made with Claude, directed by Vasiharan B.
