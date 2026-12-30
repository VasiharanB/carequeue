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
| `/` | Patient app, made for phones |
| `/staff` | Reception, doctors and admin |

The sign-in pages have one-tap demo buttons. To type a sign-in instead, use
`patient`, `reception`, `doctor.a`, `doctor.b`, `doctor.c`, `doctor.d` or
`admin`, with the password `carequeue-demo`.

## The demo story

The demo clinic always starts at 9:48 AM. Kavya has token 15 with Doctor A at
10:00, a blood test at 11:00, and must leave by noon.

1. **Phone:** continue as Kavya, open the visit, and check in with `CARE24`.
2. **Staff:** continue as Reception, choose **Write a delay notice**, read both
   messages, tick the box and approve.
3. **Phone:** the delay appears by itself, with the clash marked on the day strip.
   Choose **See my options**, then 11:30 AM, then **Send request**. The old place stays.
4. **Staff:** open **Requests** and confirm. The phone updates, and the day fits again.

**Start the story again** resets it. **10 minutes later** moves the clinic clock.

Another path: on the phone choose **Ask for help**. Reception records the time
the lab agreed to, Doctor A must agree, then Kavya decides.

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
frontend/src/patient/                Patient app (English and Tamil)
frontend/src/staff/                  Staff app (English)
```

Decisions worth knowing:

- **A move is one step.** The old slot is released in the same database
  transaction that saves the new one. If the new slot has gone, nothing changes.
- **Double booking is refused by the database**, not only by the code.
- **Live messages carry no patient data.** They only say "something changed".
  The app then asks the API, which checks what that person may see.
- **Estimates are plain arithmetic, shown as a range.** No AI decides anything.
- **Reception cannot set medical priority** or answer for a doctor. Only a doctor
  given that permission can, and each decision is logged by token, without names.

## Tests

With the database and Redis running:

```
cd backend && DEBUG=true python manage.py test
cd frontend && npm run build
```

`e2e/story.mjs` plays the whole demo in a real browser. Start the demo, install
Chrome, set `CHROME` to its path, and run `node e2e/story.mjs`.

## Work on the code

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

**Works now:** accounts and four roles, booking, QR or code check-in, a queue per
doctor, live updates, delay notices, time budget, recovery options, rescheduling
with consent, test-first requests, walk-ins, missed calls, clinical priority,
feedback, daily numbers, clinic rules, activity log, Tamil and English for
patients, larger text, and messages read aloud where the phone has a voice.

**Not done yet:**

- Alerts reach the phone only while the app is open. There is no SMS or push.
- The Tamil wording has not been checked by a Tamil speaker.
- The staff app is in English only.
- Delay messages use fixed templates. Gemini is not connected.
- No voice input, and no Android package (Capacitor).
- No password reset or phone number check.
- Admins can switch accounts on and off, but cannot add doctors or departments on screen.
- No user research, usability test or load test has been run.

Real use would need privacy, security, clinical and regulatory review first.

## The look

The queue is drawn as a kolam, the dot-and-line pattern drawn at doorways in
Tamil Nadu. Each dot is a person, one line runs around everyone, and the gold
dot is you. The same information is always written in words too, and the line
is still when a phone asks for less motion. Anek Tamil sets English and Tamil
in one typeface.

## Credits

The idea grew from the Prince Spark Academy CareQueue starter kit. The design and
code were made with Claude, directed by Vasiharan B.
