"""The only file that talks to Gemini. Everything else sees `ask()`."""

import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as Late
from dataclasses import dataclass
from functools import lru_cache

from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from pydantic import BaseModel, ValidationError

from ...models import AiUsage

log = logging.getLogger("clinic.ai")
pool = ThreadPoolExecutor(max_workers=4, thread_name_prefix="ai")


class Unavailable(Exception):
    """No usable reply. `reason` is a short code the apps turn into words."""

    def __init__(self, reason, cause=""):
        super().__init__(reason)
        self.reason = reason
        self.cause = cause  # Google's own error code, for the server log only


@dataclass(frozen=True)
class Task:
    name: str
    instruction: str
    schema: type[BaseModel]
    max_tokens: int
    typed: bool = True  # False when nothing in the request was typed by a person


@lru_cache(maxsize=2)
def client(key, base_url, timeout):
    """Made on first use, so starting the app or running tests never needs it."""
    from google import genai
    from google.genai import types

    return genai.Client(
        vertexai=False,
        api_key=key,
        http_options=types.HttpOptions(
            base_url=base_url or None,
            timeout=timeout,
            retry_options=types.HttpRetryOptions(attempts=1),
            # The library passes our limit on to Google, which refuses one under 10 seconds.
            headers={"X-Server-Timeout": str(max(10, -(-timeout // 1000)))},
        ),
    )


class Gemini:
    def __init__(self):
        # A practice stand-in must never receive a real key.
        key = "practice" if settings.GEMINI_BASE_URL else settings.GEMINI_API_KEY
        self.client = client(key, settings.GEMINI_BASE_URL, settings.AI_TIMEOUT_MS)

    def generate(self, task, payload):
        from google.genai import errors, types

        try:
            reply = self.client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=json.dumps(payload, ensure_ascii=False),
                config=types.GenerateContentConfig(
                    system_instruction=task.instruction,
                    response_mime_type="application/json",
                    response_json_schema=task.schema.model_json_schema(),
                    max_output_tokens=task.max_tokens,
                    candidate_count=1,
                    store=False,
                ),
            )
        except errors.APIError as error:
            codes = {429: "quota", 408: "timeout", 504: "timeout", 401: "not_configured", 403: "not_configured",
                     404: "model_unavailable"}
            wrong_key = error.code == 400 and "api key" in (error.message or "").lower()
            raise Unavailable("not_configured" if wrong_key else codes.get(error.code, "provider_error"),
                              f"{error.code} {error.status}"
                              + ("" if task.typed else f" {' '.join((error.message or '').split())[:200]}")) from None
        if not reply.candidates:
            raise Unavailable("blocked")
        finish = reply.candidates[0].finish_reason
        if finish not in (None, types.FinishReason.STOP):
            raise Unavailable("invalid_reply" if finish == types.FinishReason.MAX_TOKENS else "blocked")
        return reply.text or ""


def configured():
    """Why AI cannot be used, or None when it can."""
    if not (settings.AI_ENABLED and (settings.DEMO_MODE or settings.LIVE_CLINIC)):
        return "ai_disabled"
    if not (settings.GEMINI_MODEL and (settings.GEMINI_API_KEY or settings.GEMINI_BASE_URL)):
        return "not_configured"
    if not (settings.GEMINI_BASE_URL or settings.GEMINI_API_KEY.isascii()):
        return "not_configured"  # Such as a shortened key, copied with its dots
    return None


def spend():
    """Counts one call, or refuses when the whole site has used its calls for today."""
    with transaction.atomic():
        AiUsage.objects.get_or_create(date=timezone.localdate())
        if not AiUsage.objects.filter(date=timezone.localdate(), calls__lt=settings.AI_REQUESTS_PER_DAY).update(
            calls=F("calls") + 1
        ):
            raise Unavailable("quota")


def make():
    """Tests replace this with a fake."""
    return Gemini()


def ask(task, payload):
    """One call, one deadline, no retries. Returns a parsed reply or raises Unavailable."""
    reason = configured()
    if reason:
        raise Unavailable(reason)
    began = time.monotonic()
    status, cause = "ok", ""
    try:
        spend()
        provider = make()
        # The HTTP client limits each step. This limits the whole wait.
        text = pool.submit(provider.generate, task, payload).result(timeout=settings.AI_TIMEOUT_MS / 1000)
        if not text.strip():
            raise Unavailable("invalid_reply")
        return task.schema.model_validate_json(text)
    except Unavailable as error:
        status, cause = error.reason, error.cause
        raise
    except Late:
        status = "timeout"
        raise Unavailable(status) from None
    except ValidationError:
        status = "invalid_reply"
        raise Unavailable(status) from None
    except Exception as error:  # Any other library failure must not reach the page.
        status = "timeout" if "timeout" in type(error).__name__.lower() else "provider_error"
        cause = type(error).__name__
        raise Unavailable(status) from None
    finally:
        # Never the question, the payload or the reply.
        log.info("task=%s status=%s ms=%d%s", task.name, status, (time.monotonic() - began) * 1000,
                 f" cause={cause}" if cause else "")


def refused(task):
    """The reply had the right shape but broke a rule or disagreed with the facts."""
    log.info("task=%s status=refused", task.name)
    return "invalid_reply"


def reply(locale, data, *, source="local", reason=None, sent=None, **extra):
    """The one response shape. `sent` is exactly what left the server, so people can look."""
    return {
        "source": source,
        # True when a practice stand-in answered instead of Google.
        "simulated": source != "local" and bool(settings.GEMINI_BASE_URL),
        "reason_code": reason,
        "locale": locale,
        "data": data,
        "sent": sent,
        **extra,
    }
