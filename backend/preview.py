"""Serve the built frontend and API on one origin for the private preview."""

from base64 import b64encode
from hmac import compare_digest
import os
from pathlib import Path

from fastapi import FastAPI
from starlette.responses import PlainTextResponse, Response
from starlette.staticfiles import StaticFiles

from .main import app as api

password = os.environ["THEMIS_PREVIEW_PASSWORD"]
if not password:
    raise RuntimeError("Set THEMIS_PREVIEW_PASSWORD to start the preview.")
authorization = b"Basic " + b64encode(f"snow:{password}".encode())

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
    if scope["type"] == "http" and scope["path"] != "/healthz":
        header = dict(scope["headers"]).get(b"authorization", b"")
        if not compare_digest(header, authorization):
            response = Response(status_code=401, headers={
                "WWW-Authenticate": 'Basic realm="Themis preview", charset="UTF-8"',
            })
            await response(scope, receive, send)
            return
    await site(scope, receive, send)
