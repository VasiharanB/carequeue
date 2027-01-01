# Used by Dockerfile.demo, the live link. Starts Redis and, without a hosted database, PostgreSQL.
set -e
redis-server --bind 127.0.0.1 --save "" --maxmemory 32mb --daemonize yes >/dev/null
if [ -z "$DATABASE_URL" ]; then
  rm -f "$PGDATA/postmaster.pid"
  pg_ctl -w -l /tmp/pg.log start >/dev/null
fi
python manage.py migrate --noinput -v 0
case "$LIVE_CLINIC" in true|1|yes) python manage.py setup_clinic ;; esac
exec daphne -b 0.0.0.0 -p "${PORT:-8000}" config.asgi:application
