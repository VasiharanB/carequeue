from django.conf import settings
from django.http import HttpResponse


def private_api(get_response):
    """Patient data must not stay in a browser or proxy cache on a shared computer."""

    def middleware(request):
        response = get_response(request)
        if request.path.startswith("/api/"):
            response["Cache-Control"] = "no-store"
        if settings.PUBLIC_DEMO or settings.LIVE_CLINIC:
            response["X-Robots-Tag"] = "noindex"  # Not a real clinic, so it should not turn up in searches.
        return response

    return middleware


def android_app(get_response):
    """The Android app's pages live inside the app, so their calls come from another origin.

    Only that origin is let in, and no cookies: the app signs in with a token.
    """

    def middleware(request):
        if not request.path.startswith("/api/"):
            return get_response(request)
        ours = request.headers.get("Origin") == settings.ANDROID_APP_ORIGIN
        if ours and request.method == "OPTIONS" and "Access-Control-Request-Method" in request.headers:
            response = HttpResponse(status=204)
            response["Access-Control-Allow-Methods"] = "GET, POST, PATCH, PUT, DELETE"
            response["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
            response["Access-Control-Max-Age"] = "7200"
        else:
            response = get_response(request)
        if ours:
            response["Access-Control-Allow-Origin"] = settings.ANDROID_APP_ORIGIN
        response["Vary"] = ", ".join(filter(None, [response.get("Vary"), "Origin"]))
        return response

    return middleware
