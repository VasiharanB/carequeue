import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from django.urls import path  # noqa: E402

from clinic.consumers import UpdatesConsumer  # noqa: E402

# The socket authenticates with a token in its first message, not a cookie,
# so another website cannot open one on a signed-in person's behalf.
application = ProtocolTypeRouter(
    {
        "http": django_app,
        "websocket": URLRouter([path("ws/updates", UpdatesConsumer.as_asgi())]),
    }
)
