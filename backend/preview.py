"""Serve the built frontend and API on one origin for the hosted demo."""

from collections import deque
from time import monotonic
from pathlib import Path

from fastapi import FastAPI
from starlette.responses import JSONResponse, PlainTextResponse
from starlette.staticfiles import StaticFiles

from .main import app as api

# ponytail: one process shares these rolling budgets. Use a persistent store
# if limits must survive restarts or be shared across multiple workers.
budgets = {
    "judge": (30, deque()),
    "counsel": (25, deque()),
    "voice": (48, deque()),
}
metered_routes = {
    "/api/argue": "judge",
    "/api/counsel/check": "counsel",
    "/api/counsel": "counsel",
    "/api/voice/transcribe": "voice",
    "/api/voice/speak": "voice",
}
day = 86400


site = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@site.get("/healthz")
def health():
    return PlainTextResponse("ok")


site.mount("/api", api)
site.mount("/", StaticFiles(directory=Path(__file__).resolve().parents[1] / "frontend/dist", html=True))


async def app(scope, receive, send):
    if scope["type"] == "websocket":
        await send({"type": "websocket.close", "code": 1008})
        return
    if scope["type"] == "http" and scope["method"] == "POST":
        group = metered_routes.get(scope["path"].rstrip("/"))
        if group:
            limit, requests = budgets[group]
            now = monotonic()
            while requests and now - requests[0] >= day:
                requests.popleft()
            if len(requests) >= limit:
                retry_after = str(int(requests[0] + day - now) + 1)
                response = JSONResponse(
                    {"detail": f"The public demo has reached its {group} request limit. Try again later."},
                    status_code=429,
                    headers={"Retry-After": retry_after},
                )
                await response(scope, receive, send)
                return
            requests.append(now)
    await site(scope, receive, send)
