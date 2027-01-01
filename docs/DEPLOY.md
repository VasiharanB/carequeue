# Put CareQueue online for free

The live link uses [Render](https://render.com) for the app and [Neon](https://neon.com) for the
database. Neither asks for a payment card on its free plan. Checked on 1 January 2027.

## Why two services

Render's free plan erases everything in the app when it sleeps or restarts, and deletes its own
free database after 30 days (plus 14 days of grace). Neon's free database has no end date. Without
Neon the app still opens, but every booking and account is lost when it sleeps.

## 1. The database

1. Sign up at <https://neon.com> and create a project. Choose **AWS Singapore**, close to the app.
2. Press **Connect** and copy the connection string. It begins with `postgresql://`.

## 2. The app

1. Make sure the newest code is on GitHub, on `main`.
2. New service: open <https://dashboard.render.com/blueprints>, choose **New Blueprint Instance** and
   pick the repository. Check that the plan says **Free**.
3. Existing service: open it and choose **Environment**.

## 3. The private settings

Type these on Render only. They must never be in GitHub, a chat or a screenshot.

| Name | Value |
| --- | --- |
| `DATABASE_URL` | The Neon connection string |
| `GEMINI_API_KEY` | A key from <https://aistudio.google.com/apikey>. Leave it out to keep AI off |
| `DOCTOR_PHONES` | Three mobile numbers with commas between: Vasiharan, Shameem, Sivaram |
| `FIRST_PATIENT` | `Name,mobile number` of one patient with an account |
| `STAFF_PASSWORD` | 10 or more characters. Opens every staff account |
| `PATIENT_PASSWORD` | 10 or more characters. That patient signs in with their number and this |

These three are optional, for **Continue with Google**:

| Name | Value |
| --- | --- |
| `GOOGLE_CLIENT_ID` | From Google, see below |
| `GOOGLE_CLIENT_SECRET` | From Google, see below |
| `STAFF_GOOGLE` | Which address opens which staff account: `vasiharan:name@gmail.com, reception:name@gmail.com` |

To get the first two, open [Google Auth Platform](https://console.cloud.google.com/auth/overview), make a
project, and set the audience to **External**. Press **Publish app** under **Audience**. Under **Clients**, create
a **Web application** with this redirect address: `https://<your address>/api/auth/google/done`. The Android app
uses the same client. Any other Google account becomes a patient. The app keeps the person's name and
Google's number for them, not their email address.

Choose **Save and deploy**. To change a password later, change it here. Everyone with the old one
is signed out.

To see what the server found, sign in at `/staff` as `admin` and open **Admin**. The **Setup** box
says which settings are missing, without showing any value.

## Limits of the free plans

- The app sleeps after 15 minutes without visitors and takes about a minute to wake. **Open the link a
  few minutes before you show it.**
- It is small: 0.1 of a processor and 512 MB of memory. It suits a few visitors at a time.
- Render gives 750 hours a month. Neon gives 1 GB of storage and 100 compute hours a month, and sleeps
  by itself when nobody uses it.

## Who can see what

- Everyone: doctors' names, free times, and the board with tokens only.
- A signed-in patient: their own visits.
- Signed-in staff: patient names and phone numbers, and the doctors' numbers.
- Search engines are asked not to list the site, because it looks like a real clinic.

## How it works

`Dockerfile.demo` holds the app and Redis. At each start it updates the database, brings the doctors and
accounts in line with the settings, and keeps every visit. Try it on your own computer, without Neon:

```
docker build -f Dockerfile.demo -t carequeue-live .
docker run --rm -p 8000:8000 -e SECRET_KEY=any-long-text-for-this-test -e STAFF_PASSWORD=choose-one-here carequeue-live
```

Never use this setup for real patients.
