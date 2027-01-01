import os
import re
import sys
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlsplit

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

# The live link: one lasting clinic on the real clock, with the doctors in clinic/people.py.
LIVE_CLINIC = flag("LIVE_CLINIC", "false") and not TESTING
if LIVE_CLINIC and DEMO_MODE:
    raise ImproperlyConfigured("Choose LIVE_CLINIC or DEMO_MODE, not both.")
# Private settings for the live clinic. They are never in the code, and only signed-in staff see the numbers.
DOCTOR_PHONES = [p.strip() for p in os.environ.get("DOCTOR_PHONES", "").split(",")]
FIRST_PATIENT = os.environ.get("FIRST_PATIENT", "").strip()  # "Name,phone"
STAFF_PASSWORD = os.environ.get("STAFF_PASSWORD", "").strip()
PATIENT_PASSWORD = os.environ.get("PATIENT_PASSWORD", "").strip()

# Optional help from Gemini. The live clinic uses it as soon as there is a key. Elsewhere it needs AI_ENABLED.
AI_ENABLED = flag("AI_ENABLED", "true" if LIVE_CLINIC else "false")
# A pasted key can bring quotes, line breaks or invisible characters with it.
GEMINI_API_KEY = "".join(c for c in os.environ.get("GEMINI_API_KEY", "") if c.isprintable() and not c.isspace()).strip("\"'")
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.1-flash-lite").strip()
# Sign-in with Google, next to the phone number and password. STAFF_GOOGLE says which address opens
# which staff account, such as "vasiharan:name@gmail.com, reception:desk@gmail.com".
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET", "").strip()
def google_address(address):
    """One form for one account. Gmail ignores dots and capitals, so a person may write theirs either way."""
    name, _, place = address.strip().lower().partition("@")
    return f"{name.replace('.', '')}@gmail.com" if place in ("gmail.com", "googlemail.com") else f"{name}@{place}"


# A pasted list can bring quotes, line breaks or invisible characters with it.
STAFF_GOOGLE = {
    google_address(address): username.lower()
    for username, mark, address in (
        "".join(c for c in pair if c.isprintable() and c not in " \"'").partition(":")
        for pair in re.split(r"[,;\n]", os.environ.get("STAFF_GOOGLE", ""))
    ) if mark
}
AI_TIMEOUT_MS = int(os.environ.get("AI_TIMEOUT_MS") or 12000)
AI_REQUESTS_PER_MINUTE = int(os.environ.get("AI_REQUESTS_PER_MINUTE") or 8)
# Anyone can make an account on the live link, so one person and the whole site have daily limits.
AI_REQUESTS_PER_PERSON_A_DAY = int(os.environ.get("AI_REQUESTS_PER_PERSON_A_DAY") or 40)
AI_REQUESTS_PER_DAY = int(os.environ.get("AI_REQUESTS_PER_DAY") or 200)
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
# Where the pages inside the Android app say they come from. Every Capacitor app uses this address.
ANDROID_APP_ORIGIN = "https://localhost"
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
    "config.middleware.android_app",
    "django.middleware.common.CommonMiddleware",
    "config.middleware.private_api",
    "clinic.services.live.keep_going",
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

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
if DATABASE_URL and not TESTING:
    # A hosted PostgreSQL, such as Neon. It sleeps when idle, so a kept connection is checked before use.
    _url = urlsplit(DATABASE_URL)
    if _url.scheme not in ("postgres", "postgresql") or not _url.hostname:
        raise ImproperlyConfigured("DATABASE_URL must look like postgresql://user:password@host/name")
    DATABASES["default"] |= {
        "NAME": unquote(_url.path.lstrip("/")), "USER": unquote(_url.username or ""),
        "PASSWORD": unquote(_url.password or ""), "HOST": _url.hostname, "PORT": str(_url.port or 5432),
        "OPTIONS": {**dict(parse_qsl(_url.query)), "pool": {"min_size": 1, "max_size": 8, "timeout": 20}},
        "CONN_HEALTH_CHECKS": True,
        "DISABLE_SERVER_SIDE_CURSORS": True,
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
if LIVE_CLINIC:
    # As strong as the default, and much quicker on a small server.
    PASSWORD_HASHERS = ["django.contrib.auth.hashers.ScryptPasswordHasher",
                        "django.contrib.auth.hashers.PBKDF2PasswordHasher"]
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
        "clinic.setup": {"handlers": ["console"], "level": "ERROR" if TESTING else "INFO", "propagate": False},
        "clinic.live": {"handlers": ["console"], "level": "INFO", "propagate": False},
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
