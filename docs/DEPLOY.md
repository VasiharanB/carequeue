# Put the demo online for free

The live link uses [Render](https://render.com). Its free plan can run the whole app, and
[its docs](https://render.com/docs/free) do not ask for a payment card. Checked on 30 December 2026.

## What you do

1. Make sure the newest code is on GitHub, on `main`, with `render.yaml` in the main folder.
2. Go to <https://dashboard.render.com/register> and choose **GitHub**. Sign in with the
   account that owns the repository. Allow Render to read the CareQueue repository only.
3. Open <https://dashboard.render.com/blueprints>, choose **New Blueprint Instance**, and pick
   the repository.
4. Check that the plan says **Free**, then choose **Apply** or **Deploy Blueprint**.
5. Wait for the first build. The address looks like `https://carequeue.onrender.com`, or
   similar if that name is taken.

There are no keys to copy. Render makes the secret key itself. If it asks for a card, stop:
the free plan should not need one.

## What the link gives people

- `/` is the patient website, `/staff` is the clinic's side, and `/demo` shows both.
- Every visitor gets a made-up clinic of their own, so nobody sees what another person types
  and a reset affects only the person who pressed it. A clinic is deleted within a day or so
  of its last use, once new visitors arrive.
- Nobody can create an account, and the pages ask for no phone number or password.
- Gemini is always off here, even if a key is set. The app shows its standard wording. Show
  live Gemini from your own computer.
- Search engines are asked not to list it, because it looks like a real clinic.

## Limits of the free plan

- It sleeps after 15 minutes without visitors, and takes about a minute to wake. **Open the
  link a few minutes before you show it.**
- Everything resets when it sleeps or restarts. That is fine for made-up data.
- It is small: 0.1 of a processor and 512 MB of memory. It suits a few visitors at a time.
- It can go offline for the rest of the month if the free hours or data run out.

## How it works

`Dockerfile.demo` puts the app, PostgreSQL and Redis in one container. Render's free
database is deleted after 30 days or so, and this avoids that. The database and Redis
listen inside the container only. Pushing to `main` updates the link.

Try the same thing on your own computer:

```
docker build -f Dockerfile.demo -t carequeue-demo .
docker run --rm -p 8000:8000 -e SECRET_KEY=any-long-text-for-this-test carequeue-demo
```

Never use this setup for real patients.
