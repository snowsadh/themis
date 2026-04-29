from .judge_runtime import JUDGE_OUTPUT_TOKENS, ContextLimitError, RuntimeCheckError, SPACE_JUDGE, call_space, check_context
from .prompts import COUNSEL_SYSTEM, JUDGE_SYSTEM, judge_prompt
import json
import os
from dotenv import load_dotenv
import re
from urllib import error, request
from http.client import HTTPException as HTTPClientException
from typing import Optional
from pathlib import Path
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, ValidationError

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

TOKEN_RE = re.compile(r"[a-z0-9]+")
STOPWORDS = {
    "the", "and", "for", "with", "this", "that", "from", "have", "has", "had",
    "were", "was", "are", "is", "be", "to", "of", "in", "on", "at", "by",
    "an", "a", "as", "it", "its", "or", "if", "can", "may", "will", "would",
    "should", "could", "do", "does", "did", "not", "but", "we", "they", "you",
    "your", "our", "their", "his", "her", "there", "here", "case", "court",
}

def normalize_text(text: Optional[str]) -> str:
    return (text or "").strip().lower()


def tokenize(text: Optional[str]):
    return [token for token in TOKEN_RE.findall(normalize_text(text)) if token not in STOPWORDS]


def build_case_chunks(selected_case):
    if not selected_case:
        return []

    chunks = []
    case_title = selected_case.get("title", "Selected Case")

    facts = selected_case.get("facts")
    if facts:
        chunks.append({
            "case_title": case_title,
            "chunk_type": "facts",
            "label": "Facts",
            "text": str(facts).strip(),
        })

    for index, issue in enumerate(selected_case.get("issues", []) or [], start=1):
        issue_text = str(issue).strip()
        if issue_text:
            chunks.append({
                "case_title": case_title,
                "chunk_type": "issues",
                "label": f"Issue {index}",
                "text": issue_text,
            })

    for index, precedent in enumerate(selected_case.get("precedents", []) or [], start=1):
        precedent_text = str(precedent).strip()
        if precedent_text:
            chunks.append({
                "case_title": case_title,
                "chunk_type": "precedents",
                "label": f"Precedent {index}",
                "text": precedent_text,
            })

    return chunks


def build_retrieval_query(argument, history):
    query_parts = [argument or ""]
    for turn in (history or [])[-6:]:
        turn_text = turn.get("argument") or turn.get("text") or ""
        if turn_text:
            query_parts.append(turn_text)
    return " \n".join(part for part in query_parts if part).strip()


def match_chunk_terms(query_tokens, chunk_text):
    chunk_tokens = tokenize(chunk_text)
    if not query_tokens or not chunk_tokens:
        return []

    query_set = set(query_tokens)
    chunk_set = set(chunk_tokens)
    return sorted(query_set & chunk_set)


def retrieve_case_evidence(selected_case, argument, history, limit=4):
    case_chunks = build_case_chunks(selected_case)
    if not case_chunks:
        return []

    query_text = build_retrieval_query(argument, history)
    query_tokens = tokenize(query_text)
    scored_chunks = []

    for chunk in case_chunks:
        matched_terms = match_chunk_terms(query_tokens, chunk["text"])
        scored_chunks.append({
            "case_title": chunk["case_title"],
            "chunk_type": chunk["chunk_type"],
            "label": chunk["label"],
            "text": chunk["text"],
            "match_count": len(matched_terms),
            "matched_terms": matched_terms,
        })

    scored_chunks.sort(key=lambda item: (-item["match_count"], item["chunk_type"], item["label"]))

    top_chunks = scored_chunks[:limit]
    if top_chunks and all(item["match_count"] == 0 for item in top_chunks):
        return scored_chunks[:min(2, len(scored_chunks))]

    return top_chunks


CRITERIA = ("legal_application", "issue_relevance", "argument_flow", "bench_handling")


class JudgeUnavailable(RuntimeError):
    pass


class DeltaScores(BaseModel):
    model_config = ConfigDict(extra="ignore")
    legal_application: StrictInt = Field(ge=-3, le=3)
    issue_relevance: StrictInt = Field(ge=-3, le=3)
    argument_flow: StrictInt = Field(ge=-3, le=3)
    bench_handling: Optional[StrictInt] = Field(ge=-3, le=3)


class Evaluation(BaseModel):
    delta_scores: DeltaScores
    judge_response: str = Field(min_length=1, max_length=3000)
    speaker_switch: StrictBool
    judge_notes: str = Field(default="", max_length=3000)


def openai_provider(options, label):
    key = options.get("openai_key") or os.getenv("OPENAI_API_KEY")
    if key:
        return (
            label,
            "https://api.openai.com/v1/chat/completions",
            options.get("openai_model") or os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            key,
        )


def providers(options=None, counsel=False):
    options = options or {}
    candidates = []
    prefix = "COUNSEL" if counsel else "THEMIS"
    url, model = os.getenv(f"{prefix}_BASE_URL"), os.getenv(f"{prefix}_MODEL")
    space_url = os.getenv("THEMIS_SPACE_URL")
    if not counsel and space_url and model:
        candidates.append((SPACE_JUDGE, space_url, model, os.getenv("THEMIS_API_KEY", "")))
    elif url and model:
        candidates.append(("Fine-tuned judge" if not counsel else "AI counsel", url.rstrip("/") + ("/chat/completions" if counsel else "/completions"), model, os.getenv(f"{prefix}_API_KEY", "")))
    # Preserve compatibility with the original OpenRouter configuration.
    if not candidates and counsel and os.getenv("OPENROUTER_API_KEY"):
        candidates.append(("OpenRouter", os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1/chat/completions"), os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini"), os.getenv("OPENROUTER_API_KEY")))
    fallback = openai_provider(options, "OpenAI fallback")
    if options.get("allow_fallback", False) and fallback:
        candidates.append(fallback)
    return candidates


def configuration_status():
    return {
        "judge_configured": bool(providers()),
        "counsel_configured": bool(providers(counsel=True)),
        "primary_judge_configured": bool(providers({"allow_fallback": False})),
        "primary_counsel_configured": bool(providers({"allow_fallback": False}, counsel=True)),
        "fine_tuned_configured": bool(providers()),
        "openai_configured": bool(os.getenv("OPENAI_API_KEY")),
        "openai_model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
    }


def completion(provider, model_input, max_tokens=900):
    label, url, model, key = provider
    if label == SPACE_JUDGE:
        text = call_space(provider, model_input, "/judge").get("text")
        if not isinstance(text, str) or not text.strip():
            raise JudgeUnavailable("The judge Space returned an empty ruling.")
        return text
    headers = {"Content-Type": "application/json"}
    if key:
        headers["Authorization"] = f"Bearer {key}"
    is_openai = label in {"OpenAI", "OpenAI fallback"}
    raw = label == "Fine-tuned judge"
    if raw:
        check_context(provider, model_input)
        payload = {"model": model, "prompt": model_input, "max_tokens": JUDGE_OUTPUT_TOKENS, "temperature": 0, "stop": ["<|eot_id|>"]}
    elif is_openai:
        payload = {"model": model, "messages": model_input, "max_completion_tokens": max_tokens}
    else:
        payload = {"model": model, "messages": model_input, "max_tokens": max_tokens, "temperature": 0.2}
    try:
        req = request.Request(url, data=json.dumps(payload).encode(), headers=headers, method="POST")
        try:
            configured_timeout = float(os.getenv("MODEL_TIMEOUT_SECONDS", "90"))
            timeout = max(5, min(120, configured_timeout))
        except ValueError:
            timeout = 90
        with request.urlopen(req, timeout=45 if is_openai else timeout) as response:
            data = json.loads(response.read(1_000_000))
        choice = data["choices"][0]
        content = choice["text"] if raw else choice["message"]["content"]
        if not isinstance(content, str) or not content.strip():
            raise ValueError("Empty response")
        return content.strip()
    except (error.URLError, OSError, HTTPClientException, ValueError, KeyError, IndexError, TypeError) as exc:
        # Provider bodies can contain secrets or user submissions. Never expose them.
        raise JudgeUnavailable(f"{label} could not respond. Check its connection, model and credentials.") from exc


def parse_evaluation(text):
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    result = Evaluation.model_validate_json(text)
    if not result.judge_response.strip():
        raise ValueError("Empty feedback")
    return result.model_dump()


def evaluate_argument(role, argument, history, selected_case=None, options=None):
    case = selected_case or {}
    side = role.lower()
    previous = history[-1] if history else None
    pending_question = previous and previous.get("role") == "Judge" and previous.get("speaker") == side and previous.get("interrupt")
    model_input = {
        "case_summary": case.get("facts", ""),
        "legal_issue": " ".join(case.get("issues", [])),
        "relevant_laws": ", ".join(case.get("precedents", [])),
        "side": side,
        "opposing_last_argument": next((t["argument"] for t in reversed(history) if t["role"].lower() not in (side, "judge")), None),
        "current_argument": argument,
        "petitioner_stand": case.get("petitioner_stand", ""),
        "respondent_stand": case.get("respondent_stand", ""),
    }
    if pending_question:
        model_input["opposing_last_argument"] = None
        model_input["judge_last_response"] = previous["argument"]
    messages = [{"role": "system", "content": JUDGE_SYSTEM}, {"role": "user", "content": json.dumps(model_input)}]
    candidates = providers(options)
    for index, provider in enumerate(candidates):
        try:
            prompt = judge_prompt(model_input) if provider[0] in ("Fine-tuned judge", SPACE_JUDGE) else messages
            result = parse_evaluation(completion(provider, prompt))
            if pending_question and result["delta_scores"]["bench_handling"] is None:
                raise ValueError("Missing follow-up assessment")
            if not pending_question and result["delta_scores"]["bench_handling"] is not None:
                raise ValueError("Unexpected follow-up assessment")
            return {**result, "provider": provider[0], "model": provider[2], "fallback_used": index > 0 or provider[0] == "OpenAI fallback",
                    "evidence": retrieve_case_evidence(case, argument, history)}
        except ContextLimitError:
            raise
        except RuntimeCheckError as exc:
            if index + 1 == len(candidates):
                raise JudgeUnavailable(str(exc)) from exc
        except (JudgeUnavailable, ValidationError, ValueError):
            continue
    raise JudgeUnavailable("The judge is unavailable or returned an invalid assessment. Check advanced connection settings and retry. Your submission has not been scored.")


def counsel_history(history, budget=12000):
    """Keep complete recent turns that fit; never cut a submission in half."""
    recent = []
    used = 0
    for turn in reversed(history):
        size = len(turn.get("argument", ""))
        if used + size > budget:
            break
        recent.append(turn)
        used += size
    return list(reversed(recent))


def counsel_providers(choice, options):
    if choice == "configured":
        return providers(options, counsel=True)
    if choice == "personal" and not options.get("openai_key"):
        raise JudgeUnavailable("Enter your API key in BYOK setup to use this opponent.")
    selected = options if choice == "personal" else {"openai_model": options.get("openai_model")}
    provider = openai_provider(selected, "OpenAI")
    return [provider] if provider else []


def check_counsel(choice, options):
    for provider in counsel_providers(choice, options):
        try:
            completion(provider, [{"role": "user", "content": "Reply OK."}], max_tokens=16)
            return {"provider": provider[0]}
        except JudgeUnavailable:
            continue
    if choice == "personal":
        raise JudgeUnavailable("Your API key could not run this model. Check the key and its balance, or play with a friend.")
    raise JudgeUnavailable("The shared opponent is unavailable. Choose BYOK setup or play with a friend on this device.")


def generate_counsel(role, history, selected_case, options=None, provider_choice="configured", speaker_name=""):
    messages = [
        {"role": "system", "content": COUNSEL_SYSTEM},
        {"role": "user", "content": json.dumps({"side": role, "speaker_name": speaker_name, "case": selected_case, "history": counsel_history(history)})},
    ]
    candidates = counsel_providers(provider_choice, options or {})
    for provider in candidates:
        try:
            text = completion(provider, messages)
            if len(text) > 6000 or text.startswith(("{", "```")):
                continue
            # An optional leading delivery cue belongs only in the voice request.
            cue = re.match(r"^\[(calm|confident|concerned|firm)\]\s*", text, re.I)
            delivery = cue[1].lower() if cue else None
            argument = text[cue.end():].strip() if cue else text
            if argument:
                return {"text": argument, "provider": provider[0], "delivery": delivery}
        except JudgeUnavailable:
            continue
    raise JudgeUnavailable("AI counsel could not prepare an argument. Check its model and credentials in Connection settings, then retry.")
