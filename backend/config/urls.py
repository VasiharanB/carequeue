from django.conf import settings
from django.http import FileResponse, HttpResponse
from django.urls import include, path, re_path

from clinic.services.demo_space import give_cookie


def spa(request):
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        return HttpResponse("The web app is not built yet. Run: npm run build", status=503)
    return give_cookie(request, FileResponse(index.open("rb"), content_type="text/html"))


urlpatterns = [
    path("api/", include("clinic.api.urls")),
    re_path(r"^(?!api/|ws/|assets/|static/).*$", spa),
]
