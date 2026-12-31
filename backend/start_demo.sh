# Used by Dockerfile.demo. Starts the local database and Redis, then the app.
set -e
rm -f "$PGDATA/postmaster.pid"
redis-server --bind 127.0.0.1 --save "" --maxmemory 32mb --daemonize yes >/dev/null
pg_ctl -w -l /tmp/pg.log start >/dev/null
exec daphne -b 0.0.0.0 -p "${PORT:-8000}" config.asgi:application
