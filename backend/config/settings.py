import os
import sys
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = Path(os.environ.get("FRONTEND_DIST", BASE_DIR.parent / "frontend" / "dist"))


def flag(name, default):
    return os.environ.get(name, default).lower() in ("1", "true", "yes")


DEBUG = flag("DEBUG", "false")
# Demo mode adds fictional accounts, a movable clock and a reset button.
DEMO_MODE = flag("DEMO_MODE", "false")
TESTING = "test" in sys.argv
# A demo that is open to anyone on the internet. Each visitor gets a made-up clinic of their
# own, nobody can create an account, and Gemini stays off whatever else is set.
PUBLIC_DEMO = flag("PUBLIC_DEMO", "false") and not TESTING
if PUBLIC_DEMO and not DEMO_MODE:
    raise ImproperlyConfigured("PUBLIC_DEMO needs DEMO_MODE=true.")

# Optional help from Gemini. Off by default, and only ever used in demo mode.
AI_ENABLED = flag("AI_ENABLED", "false")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.1-flash-lite").strip()
AI_TIMEOUT_MS = int(os.environ.get("AI_TIMEOUT_MS") or 6500)
AI_REQUESTS_PER_MINUTE = int(os.environ.get("AI_REQUESTS_PER_MINUTE") or 8)
# Set only to use the practice stand-in (practice_ai.py). Replies are then marked as simulated.
GEMINI_BASE_URL = os.environ.get("GEMINI_BASE_URL", "").strip()
if TESTING or PUBLIC_DEMO:
    AI_ENABLED, GEMINI_API_KEY, GEMINI_BASE_URL = False, "", ""

SECRET_KEY = os.environ.get("SECRET_KEY", "")
if not SECRET_KEY:
    if not (DEBUG or TESTING):
        raise ImproperlyConfigured("Set SECRET_KEY, or DEBUG=true for local development.")
    SECRET_KEY = "local-development-only-not-a-secret-0123456789"

ALLOWED_HOSTS = os.environ.get("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
if os.environ.get("RENDER_EXTERNAL_HOSTNAME"):
    ALLOWED_HOSTS.append(os.environ["RENDER_EXTERNAL_HOSTNAME"])
CSRF_TRUSTED_ORIGINS = [o for o in os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",") if o]

INSTALLED_APPS = [
    "daphne",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.staticfiles",
    "django.contrib.postgres",
    "rest_framework",
    "channels",
    "clinic",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.middleware.common.CommonMiddleware",
    "config.middleware.private_api",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
ASGI_APPLICATION = "config.asgi.application"
TEMPLATES = []

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_DB", "carequeue"),
        "USER": os.environ.get("POSTGRES_USER", "carequeue"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "carequeue"),
        "HOST": os.environ.get("POSTGRES_HOST", "127.0.0.1"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
    }
}

REDIS_URL = os.environ.get("REDIS_URL", "redis://127.0.0.1:6379/0")
if TESTING:
    CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
else:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            # The channel layer waits on Redis for messages. Newer Redis clients end a
            # quiet wait after a few seconds by default, which would drop live updates.
            "CONFIG": {"hosts": [{"address": REDIS_URL, "socket_timeout": None}]},
        }
    }
    CACHES = {
        "default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": REDIS_URL}
    }

AUTH_USER_MODEL = "clinic.User"
if PUBLIC_DEMO:
    # The only accounts are made up and their password is printed in the app, so slow hashing
    # would protect nothing and make every new visitor wait.
    PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["clinic.api.auth.BearerAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_THROTTLE_RATES": {"login": "1000/min" if TESTING else "20/min", "demo": "300/min", "website": "600/min"},
    "EXCEPTION_HANDLER": "clinic.api.errors.handler",
}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "loggers": {
        "clinic.ai": {"handlers": ["console"], "level": "WARNING" if TESTING else "INFO", "propagate": False},
        # These libraries can log request details, so they stay quiet.
        **{name: {"level": "CRITICAL", "propagate": False} for name in ("google_genai", "httpx", "httpx2", "httpcore", "httpcore2")},
    },
}

LANGUAGE_CODE = "en"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = False
USE_TZ = True

STATIC_URL = "/static/"
WHITENOISE_ROOT = FRONTEND_DIST if FRONTEND_DIST.exists() else None
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# The demo page shows the patient and staff apps side by side in frames.
X_FRAME_OPTIONS = "SAMEORIGIN"
HTTPS = flag("HTTPS", "false")
if HTTPS:
    SECURE_SSL_REDIRECT = True
    SECURE_REDIRECT_EXEMPT = [r"^api/health$"]
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_HSTS_SECONDS = 3600
