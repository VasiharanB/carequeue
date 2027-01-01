set -e
python manage.py migrate --noinput
case "$LIVE_CLINIC" in true|1|yes) python manage.py setup_clinic ;; esac
case "$DEMO_MODE" in true|1|yes) python manage.py seed_demo --if-empty ;; esac
exec daphne -b 0.0.0.0 -p "${PORT:-8000}" config.asgi:application
