"""Serve the built frontend and API on one origin for the hosted demo."""

from pathlib import Path

from fastapi import FastAPI
from starlette.responses import PlainTextResponse
from starlette.staticfiles import StaticFiles

from .main import app as api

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
    await site(scope, receive, send)
