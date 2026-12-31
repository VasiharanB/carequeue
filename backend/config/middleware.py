from django.conf import settings


def private_api(get_response):
    """Patient data must not stay in a browser or proxy cache on a shared computer."""

    def middleware(request):
        response = get_response(request)
        if request.path.startswith("/api/"):
            response["Cache-Control"] = "no-store"
        if settings.PUBLIC_DEMO:
            response["X-Robots-Tag"] = "noindex"  # A made-up clinic should not turn up in searches.
        return response

    return middleware
