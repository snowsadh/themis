"""Readiness and context checks against the runtime serving the judge."""

from contextlib import closing
from urllib.parse import urlparse

import httpx
from gradio_client import Client


JUDGE_OUTPUT_TOKENS = 512


class RuntimeCheckError(RuntimeError):
    pass


class ContextLimitError(RuntimeCheckError):
    pass


def model_headers(provider):
    return {"Authorization": f"Bearer {provider[3]}"} if provider[3] else {}


def check_model_id(provider):
    url = provider[1].removesuffix("/completions") + "/models"
    try:
        response = httpx.get(url, headers=model_headers(provider), timeout=8)
        response.raise_for_status()
        models = response.json()["data"]
        if not any(model["id"] == provider[2] for model in models):
            raise RuntimeCheckError("The judge server does not advertise THEMIS_MODEL. Check the served model name.")
    except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
        raise RuntimeCheckError("Could not verify the configured judge. Check its address and credentials.") from exc


def check_context(provider, prompt):
    """Use the server tokenizer. Some compatible servers only expose completions."""
    root = provider[1].removesuffix("/completions").removesuffix("/v1")
    headers = model_headers(provider)
    try:
        response = httpx.post(root + "/tokenize", json={"model": provider[2], "prompt": prompt}, headers=headers, timeout=8)
        if response.status_code in (404, 405):
            return False
        if response.status_code in (400, 422):
            response = httpx.post(root + "/tokenize", json={"content": prompt, "add_special": True}, headers=headers, timeout=8)
        response.raise_for_status()
        data = response.json()
        count = data.get("count")
        if count is None:
            count = len(data["tokens"])
        ceiling = min(2048, data.get("max_model_len") or 2048)
        if count + JUDGE_OUTPUT_TOKENS > ceiling:
            raise ContextLimitError(f"This judge prompt uses {count} tokens. Shorten the brief or argument to fit {ceiling - JUDGE_OUTPUT_TOKENS} input tokens.")
        return True
    except (httpx.HTTPError, TypeError, KeyError, ValueError) as exc:
        raise RuntimeCheckError("The judge server could not check the input length.") from exc


SPACE_JUDGE = "Hugging Face judge"


def call_space(provider, prompt, endpoint):
    _, url, model, key = provider
    parsed = urlparse(url)
    if parsed.scheme != "https" or not (parsed.hostname or "").endswith(".hf.space"):
        raise RuntimeCheckError("Set THEMIS_SPACE_URL to the HTTPS address of your Hugging Face Space.")
    timeout = 100 if endpoint == "/judge" else 20
    try:
        client = Client(
            url, token=key or None, verbose=False, analytics_enabled=False, download_files=False,
            httpx_kwargs={"timeout": httpx.Timeout(timeout, connect=8)},
        )
        with closing(client):
            job = client.submit(prompt, api_name=endpoint)
            try:
                result = job.result(timeout=timeout)
            except TimeoutError:
                job.cancel()
                raise
    except Exception as exc:
        raise RuntimeCheckError("The judge Space could not respond. Check Space status, Hugging Face access and GPU quota.") from exc
    if not isinstance(result, dict) or result.get("model") != model:
        raise RuntimeCheckError("The Space returned a different model than THEMIS_MODEL.")
    count, limit = result.get("tokens"), result.get("limit")
    if type(count) is not int or type(limit) is not int or count < 0 or limit <= 0:
        raise RuntimeCheckError("The Space returned an invalid input length.")
    if count > limit:
        raise ContextLimitError(f"This judge prompt uses {count} tokens. Shorten the brief or argument to fit {limit} input tokens.")
    return result


def check_ready(provider, prompt):
    if provider[0] == SPACE_JUDGE:
        call_space(provider, prompt, "/check")
        return True
    check_model_id(provider)
    return check_context(provider, prompt)
