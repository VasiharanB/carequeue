# CareQueue

CareQueue helps clinic patients recover their day when the doctor runs late. It
compares the new estimate with the time a patient must leave, their transport
and their other appointments, then shows choices that are really available.
Nothing changes until the patient asks and the clinic confirms.

**Live:** <https://carequeue-7bqh.onrender.com> (a free server, so the first page can take a minute).
**Android app:** the same pages and the same clinic. See [docs/ANDROID.md](docs/ANDROID.md).

A student project by Vasiharan B. **It is not a real clinic and gives no medical care.** The three
doctors are the project's own team, with assumed specialties and hours. Most patients are assumed too.
It has not been tested with patients or used in a hospital.

## The clinic

| Doctor | Department | Hours |
| --- | --- | --- |
| Dr. Vasiharan B | General medicine, Room 2 | Mon to Sat, 9 AM to 1 PM and 2 to 4 PM |
| Dr. Mohammed Shameem S | Bones and joints, Room 5 | Mon to Fri, 10 AM to 1 PM and 2 to 5 PM |
| Dr. Sivaram S | Eye care, Room 6 | Mon, Wed, Fri and Sat, 8 AM to 1 PM and 2 to 5 PM |

It runs on the real date and time, and visits are kept.

- **Anyone** can look at doctors, free times and the live board, make an account and book.
- **Assumed patients** fill the next two weeks. They check in by themselves. Until a staff member uses
  a doctor's queue that day, they are also seen one after another, so the board shows a clinic at work.
- **A person with an account** is only ever called by staff.
- **Google sign-in** is an extra choice for patients and staff. Only addresses in a private list open a staff
  account. It shows once the settings in [docs/DEPLOY.md](docs/DEPLOY.md) are in place.
- **Alerts go both ways.** Delays, calls and answers reach the patient. Bookings, cancellations, arrivals,
  "running late" and requests reach the doctor and the front desk.
- **Phone numbers and patient names** reach signed-in staff only. The numbers and passwords are private
  settings, never in this repository.

## Run it on your computer

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/). Copy `.env.example` to
`.env`, choose a `STAFF_PASSWORD` of 10 or more characters, then:

```
docker compose up --build
```

Open <http://localhost:8000>. The first start takes a few minutes. Press Ctrl+C to stop.
`docker compose down -v` also deletes the visits.

| Page | Who it is for |
| --- | --- |
| `/` | The clinic's website: doctors, free times, the live board, booking and your visit |
| `/privacy` | What is kept, where, and what goes to Gemini |
| `/signin` | The one sign-in page, with a choice between patient and staff. Patients use their phone number |
| `/staff` | Staff. Usernames: `reception`, `admin`, `vasiharan`, `shameem`, `sivaram` |

## Try the whole flow

1. **Patient:** choose a doctor and a time, create an account, and book. Add the time you must leave.
2. **Reception:** open **Check-in**, find the patient and check them in. Or the patient scans the
   code shown there.
3. **Reception:** under a doctor, choose **Delay notice**, read both messages and approve. The
   patient's page shows the new time and what it clashes with.
4. **Patient:** pick a later time or ask for help. The old place stays until reception confirms.
5. **Reception or the doctor:** call the next token, then finish the visit.

## How it is built

React, TypeScript and Tailwind CSS talk to Django REST Framework. PostgreSQL
holds the records. Django Channels and Redis send live updates.

```
backend/clinic/people.py             The doctors, their hours and the staff accounts
backend/clinic/services/live.py      Assumed patients, and what moves on by itself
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

## AI help from Gemini

The app works without AI. With a key in the private setting `GEMINI_API_KEY`, six helpers switch on.
[docs/GEMINI_SETUP.md](docs/GEMINI_SETUP.md) shows where to put it. One person can make 40 calls a day and
the whole site 200, so visitors cannot use up the key.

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
under each answer shows exactly what was sent. Names, phone numbers and visit details are never sent.

More: [AI report](docs/AI_IMPLEMENTATION_REPORT.md),
[Gemini setup](docs/GEMINI_SETUP.md), [Windows guide](docs/RUN_ON_WINDOWS.md).

## Tests

With the database and Redis running:

```
cd backend && DEBUG=true python manage.py test
cd frontend && npm run build
```

`e2e/live.mjs` books, checks in, calls and finishes a visit in a real browser, on the real clock. Run it
in clinic hours with `STAFF_PASSWORD` set.

The other scripts need **practice mode**, a separate made-up clinic with a movable clock, started with the
practice stand-in above. `e2e/story.mjs` plays a delay from start to end, `e2e/ai.mjs` the AI help (set
`AI_REQUESTS_PER_MINUTE=60`), and `e2e/desktop.mjs` the layout from 320 to 1440 pixels. Install Chrome and
set `CHROME` to its path. Practice mode keeps its own database, so your visits
are safe. It has one-tap sign-in buttons and a page that shows both sides, `/demo`.

## Work on the code

Updating an older copy? Docker runs the new migrations by itself. The old demo clinic is then removed.

You need Python 3.13, Node 22 (24 for the Android app), PostgreSQL 16 and Redis 7. Create a PostgreSQL
user and database, both named `carequeue`, with the password `carequeue`.
Set `DEBUG=true`, `LIVE_CLINIC=true` and a `STAFF_PASSWORD`, then:

```
cd backend
pip install -r requirements.txt
python manage.py migrate
python manage.py setup_clinic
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

- Alerts arrive while CareQueue is open, or still running behind other apps. After that they wait in the
  Alerts list. There is no SMS, and no push to a closed app.
- The Tamil wording has not been checked by a Tamil speaker.
- The staff app is in English only.
- Of the six AI helpers, the delay draft is confirmed with real Gemini in the live site's log. The
  developer has since tried several helpers on the live link by hand and found them working, without a record
  of each one. The automated tests use a fake provider and the practice stand-in, never real Gemini.
- Google sign-in is tested against a stand-in for Google. On the live link a real Google account has come back
  to the site, but opening a staff account that way is not confirmed yet.
- The Android app installs and starts on a simulated Android 14 phone. Its pages, Back button, voice and
  read-aloud have not been checked on a phone.
- Voice input in the browser has not been tried on real phones.
- No password reset, and phone numbers are not checked by SMS.
- Admins can switch accounts on and off, but cannot add doctors or departments on screen.
- No user research, usability test or load test has been run.

Real use would need privacy, security, clinical and regulatory review first.

## Put it online

[docs/DEPLOY.md](docs/DEPLOY.md) has the steps for Render and a free lasting database, and lists every
private setting.

## The look

A hospital website: deep teal, white cards, drawn doctors, and amber only for a delay or an
overlap. Red is kept for emergencies and clinical priority. The type is Figtree, with Noto Sans
Tamil for Tamil.

### Designed in Figma first

The work went from a site map to grey wireframes, then a design system, then finished pages and a clickable
phone flow. The names in these design pictures are made up.

Wireframes settle what comes first on each page, with no colour or pictures to lean on:

![Website wireframes: home, doctors, a visit and the staff board](docs/images/figma-wireframes-web.png)

![Phone wireframes: home, doctors, a doctor, a visit and a delay](docs/images/figma-wireframes-phone.png)

The same pages with the design system:

![Website designs in Figma](docs/images/figma-screens-web.png)

![Phone designs in Figma](docs/images/figma-screens-phone.png)

### The working app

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

On a phone: sign-in for everyone, a booked visit, a delay arriving as an alert, and a doctor's own queue.

![Four phone screens](docs/images/phone.png)

![My visit](docs/images/my-visit.png)

![A delay and the choices on one page](docs/images/delay-and-options.png)

![Every queue on one board](docs/images/staff-board.png)

Checked in Chrome only, at 320 to 1440 pixels, with larger text and in Tamil. Real phones,
Safari, Firefox and screen readers have not been checked.

## Credits

The doctors' portraits are original drawings, not photos. The clinic picture was made with Figma
AI. Line icons are from [Lucide](https://lucide.dev) (ISC licence) and the department pictures from
[Health Icons](https://healthicons.org) (CC0). The idea grew from the Prince Spark Academy CareQueue
starter kit. The design and code were made with Claude, directed by Vasiharan B.
