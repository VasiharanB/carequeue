# Run CareQueue on Windows

These steps use PowerShell and Docker Desktop. They have been run on Linux with the
same Docker files, not yet on a Windows computer.

## 1. Install once

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/). Keep
   **Use WSL 2** selected, and restart if it asks.
2. Open Docker Desktop and wait until it says the engine is running.

## 2. Open the project

1. Right-click the zip and choose **Extract All**.
2. Open the extracted `carequeue` folder, the one that contains `docker-compose.yml`.
3. Click the address bar, type `powershell` and press Enter.

## 3. Choose your private settings

```powershell
Copy-Item .env.example .env
notepad .env
```

Put a password of 10 or more characters after `STAFF_PASSWORD=`. The other lines can stay empty. For AI,
put your key after `GEMINI_API_KEY=`. Save and close.

## 4. Start

```powershell
docker compose up --build -d
```

The first start takes a few minutes. Then open <http://localhost:8000>, and <http://localhost:8000/staff>
for the staff pages. Sign in there as `reception` or `admin` with your password.

With a Gemini key, check it once:

```powershell
docker compose exec app python manage.py ai_check
```

See [GEMINI_SETUP.md](GEMINI_SETUP.md) if the check gives a reason instead.

## 5. Rehearse without a key

```powershell
docker compose -f docker-compose.yml -f docker-compose.practice.yml up --build
```

## Useful commands

```powershell
docker compose ps                                       # What is running
docker compose logs app --tail 50                       # Recent messages
docker compose exec app python manage.py test --noinput # All server tests
docker compose down                                     # Stop, keep the data
docker compose down -v                                  # Stop and delete every visit
```

## If something goes wrong

| What you see | Try |
| --- | --- |
| "Cannot connect to the Docker daemon" | Open Docker Desktop and wait for it to start |
| "Port 8000 is already allocated" | Close the other program, or change `127.0.0.1:8000:8000` to `127.0.0.1:8080:8000` in `docker-compose.yml` and open port 8080 |
| "no configuration file provided" | You are in the wrong folder. Go to the one with `docker-compose.yml` |
| The page is old after an update | Run `docker compose up --build` again and press Ctrl+F5 |
| AI still says it is off | Check that the file is named `.env`, not `.env.txt`, then run `docker compose up -d` |
