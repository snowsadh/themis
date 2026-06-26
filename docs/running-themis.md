# Running Themis

## Run locally

Prerequisites: Python 3.11+ and Node.js 22.12+ (tested with Python 3.14 and Node 26). Commands below use a POSIX shell, from the repository root.

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
test -f .env || cp .env.example .env
npm --prefix frontend ci --include=dev
```

Edit `.env` to connect a model (see below). If `.env` already exists, preserve it and copy only the missing settings. The backend loads the root `.env` regardless of the working directory; environment variables take precedence. Restart it after changing server settings.

Start the backend:

```bash
source .venv/bin/activate
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In another terminal, start the frontend:

```bash
NODE_ENV=development npm --prefix frontend run dev -- --host 127.0.0.1
```

Open [Themis](http://127.0.0.1:5173). Vite proxies `/api` to the backend, so the browser does not contain a hard-coded localhost WebSocket address. The API's [health endpoint](http://127.0.0.1:8000/health) reports configuration, **not a successful model inference**. Open settings from the case library or pause the hearing and choose “Connection settings” to inspect the judge, counsel and voice connections. The main game keeps these advanced controls out of the way.

## Connect your fine-tuned judge

The private Hugging Face Space serves the merged Themis weights on free ZeroGPU. The root `.env.example` includes its address and model ID. A local backend can use the owner’s existing Hugging Face login. On another machine, set `THEMIS_API_KEY` to a Hugging Face token with read access to the Space. Add `OPENAI_API_KEY` for opposing counsel and `FISH_API_KEY` for voice. Restart the backend after editing `.env`.

The Space checks the brief on CPU and runs the trained judge once per submission. Verify it with `python -m scripts.check_model`. The check uses two generations from the account’s GPU quota. [Judge Space](https://huggingface.co/spaces/snowsadh/themis-judge) · [Space source](../space/app.py)

To use a compatible raw completions server instead, configure:

```dotenv
THEMIS_SPACE_URL=
THEMIS_BASE_URL=http://127.0.0.1:8080/v1
THEMIS_MODEL=themis
THEMIS_API_KEY=
```

Use the model name advertised by your inference server; an adapter must actually be loaded there. `THEMIS_BASE_URL` ends with `/v1` (or the provider's equivalent API root), not `/chat/completions`. Hosted services may require an API key. The judge receives the historical plain-text training prefix at `/completions`. Counsel uses `/chat/completions`.

For a GPU host, vLLM supports preloading LoRA adapters and addressing them by their served name. Follow the [official LoRA serving instructions](https://docs.vllm.ai/en/stable/features/lora/) for your base model, adapter and hardware. A base Llama model without the trained adapter is not the fine-tuned Themis judge.

The request follows the checked-in training data: `case_summary`, `legal_issue`, `relevant_laws`, `side`, `opposing_last_argument`, `current_argument`, and `judge_last_response` when answering a pending bench question. The model must return:

```json
{
  "delta_scores": {
    "legal_application": 2,
    "issue_relevance": 1,
    "argument_flow": 2,
    "bench_handling": null
  },
  "judge_response": "Counsel, explain why a narrower safeguard would not suffice.",
  "speaker_switch": false,
  "judge_notes": "Relevant submission, but necessity needs closer analysis."
}
```

Scores are integers from −3 to +3. `bench_handling` is null for unprompted submissions. `speaker_switch: false` requests a follow-up; the same side keeps the floor until the judge switches speakers. Missing, out-of-range, non-integer or otherwise malformed model responses trigger the fallback or a retryable error; they never become made-up scores. The historical prompt formatter lives in `backend/prompts.py`. Before starting, the app checks the advertised model name. When the runtime exposes `/tokenize`, it checks the brief at setup and the actual prompt before each judge call against the 2,048-token training window, reserving 512 for the reply.

### Opposing counsel

In solo setup, choose Phoenix Wright (AI) or Maya Fey (AI) to use the shared OpenAI connection, or choose BYOK setup to bring your own API key for OpenAI and choose a speaker name and voice. The app sends a short test request to the selected opponent before you enter. If the check fails, you can change keys or switch to two players. The fine-tuned judge still scores arguments from both sides.

```dotenv
OPENAI_API_KEY=your-key
OPENAI_MODEL=gpt-4o-mini
```

Alternatively, enter a key and model in Connection settings. The override stays in memory until reload or “Clear override.” You can also enable “Allow OpenAI to judge if the configured judge fails.” That option is off by default in the app. The score breakdown and transcript show which provider assessed each submission. Calls use your API balance. [OpenAI Chat Completions](https://developers.openai.com/api/reference/typescript/resources/chat/subresources/completions/subresources/messages)

**Keep keys on the server, never in `VITE_` environment variables.** Browser overrides should only be used with a trusted backend over localhost or HTTPS. `.env` is ignored by Git. Neither health responses nor validation errors echo keys.

For the separate Server counsel option, configure an instruction model:

```dotenv
COUNSEL_BASE_URL=http://127.0.0.1:8080/v1
COUNSEL_MODEL=your-general-instruction-model
COUNSEL_API_KEY=
```

Two local players need only a judge. The original `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, and optional full `OPENROUTER_BASE_URL` remain available for opposing counsel when its primary configuration is absent.

Arguments and brief context go to the selected counsel and judge providers. The app has no server-side transcript storage.

### Voice

Set `FISH_API_KEY` in the backend’s `.env` and restart it. “Use microphone” records up to two minutes at a time. Fish Audio transcribes the recording and adds the text to your editable draft. New and resumed hearings open on a silent briefing. Choose “Begin opening arguments” or “Continue hearing” when ready. Use “Listen to ruling” to hear one judge response. “Read turns aloud” starts enabled for a new hearing. Once you begin, counsel and the judge speak in sequence. You can mute playback in the briefing or during the hearing. The tab remembers your choice when you reload. If Fish playback fails, the app tries browser speech. Phoenix uses Ethan with Warm Grandmother as judge. Maya uses Sarah with Warm Mature Male as judge. Two-player hearings use the older male judge by default and honor `FISH_JUDGE_VOICE_ID`. Counsel may supply an optional delivery cue for Fish. The transcript and judge receive the plain argument. The default playback model is `s3-pro`, which you can change with `FISH_TTS_MODEL`. [Fish Audio transcription](https://docs.fish.audio/api-reference/endpoint/openapi-v1/speech-to-text), [Fish Audio playback](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech)

Without a Fish Audio key, the app offers the browser’s built-in dictation and playback where supported. Microphone capture needs permission and a secure origin such as localhost or HTTPS.

## How hearings work

- Search the archive, inspect a brief’s facts, questions, side positions and authorities, then choose “Take this case.” Or import your own proposition and review the extracted text.
- Choose “Two players” on this device, or “Solo practice.” Solo players may take either side. The petitioner always opens. New hearings start with a two-minute speaking clock. Choose one, three or five minutes, or select Untimed during setup. The sandglass pauses for rulings and recesses. You can still submit after time expires.
- Submit with the button or Ctrl/⌘+Enter. Enter alone inserts a line break. The brief, court record, and personal notes are available from the sidebar. For two players, the notes switch to the active side on handoff. Notes stay in the tab for the hearing. Drafts keep everything typed or dictated. Submission is enabled up to 6,000 characters, subject to the judge’s input budget.
- The judge scores each submission and either asks a question or hands over. Read the response, inspect the opposing submission or scores, then press the continue button. Solo counsel never races through multiple rulings. Every round includes both sides. The live lead meter starts comparing scores once both sides have been assessed.
- Failed requests pause the hearing, preserve drafts and scores, and let you retry. A failed assessment of opposing counsel preserves its generated argument for retry. “Withdraw request” cancels waiting in the browser and preserves the turn; an inference already running on a provider may still finish and be billed.
- At the end of round three, read the scorecard, review feedback by round, expand assessments in the transcript, download the hearing, or print the scorecard and record. Equal rounded overall scores produce a draw.

Four criteria match the dataset: legal application, issue relevance, argument flow, and bench handling. For each side, the app averages each criterion over its assessed submissions (excluding nulls), then takes the mean of those criterion averages. Overall = `(mean + 3) / 6 * 100`, rounded. Scores therefore compare average quality rather than rewarding extra follow-up turns. They are practice feedback, not calibrated marks or judicial findings. Related brief passages use keyword overlap and are labelled accordingly; they are not verified retrieved authorities.

## Case library and bring your own case

The 56 archive files use the existing case IDs, legal issues, authorities and reconstructed positions from `utils/data/cases.json`. The judge receives its original case summary. The library, hearing desk and opposing counsel use the player-facing facts in `frontend/src/data/archiveBriefs.json`. Each archive entry also contains a short dispute headline and a historical outcome based on the checked-in judgment in `utils/data/scraped.json`. The review page shows that outcome with a link to the original judgment. Five fictional quick drills remain available when the archive backend is offline.

“Bring your own case” accepts up to four PDF, DOCX or UTF-8 TXT files, or pasted text. The backend holds uploaded files in memory while it extracts the text. Review and edit the full extraction, then add a title, questions for the bench, and any optional authorities. The browser saves the reviewed case for future visits. Choose “Edit case file” in its preview to revise the same file. The configured inference provider receives the reviewed case when you play.

Limits and expected edges:

- Each upload: 10 MiB; PDF: 100 pages; extracted text: 120,000 characters. Larger extractions are rejected, not silently truncated.
- Playable facts: 30,000 characters. All case fields together: 60,000 characters. Issues: 1–20; authorities: up to 50; each list entry: 1,000 characters. The UI asks you to narrow oversized material before play.
- Text-based PDFs work; scanned PDFs need OCR beforehand. Encrypted, corrupt and unsupported files receive recoverable errors. Pages with no extracted text are called out.
- DOCX includes body paragraphs, tables, footnotes and endnotes. Images, comments, headers and footers are not imported and are called out for review. Complex formatting is flattened to plain text.
- Multiple documents retain filename separators. Review clarifications and annexures carefully; Themis does not silently summarise or select them for you.

There is no live Indian Kanoon API integration. Empty search results offer an external Kanoon search link. Completed archive hearings link to the judgment. This keeps the core journey independent of an additional API account.

## Verification

With the Python virtual environment activated:

```bash
python -m unittest discover -s tests -p 'test_*.py' -v
npm --prefix frontend run lint
npm --prefix frontend run build
cd frontend
npx playwright install chromium
npm run test:e2e
```

Playwright starts isolated frontend, backend and deterministic inference servers on ports **5175, 8013 and 8012**. These tests exercise real browser → backend → inference HTTP requests, including local/solo hearings and recovery. They spend no API credit and **do not validate live model quality or credentials**. Keep those ports free. `tests/inference_fixture.py` is test-only and is never imported by application code.

## Deployment and current limits

`npm --prefix frontend run build` produces `frontend/dist`. Serve it over HTTPS and reverse-proxy `/api/*` to FastAPI, stripping `/api`. The Vite proxy is development-only. For a separate API origin, set `VITE_API_BASE` at build time and `ALLOWED_ORIGINS` on the backend. Never put keys in either frontend setting. The legacy `/ws` endpoint remains available and uses the same assessment schema; the UI uses HTTP for independent, cancellable submissions.

This is a local/private practice application. Before offering a public endpoint backed by a shared paid key, add authenticated access, quotas/rate limits and deployment monitoring. There is no online multiplayer, login, saved account history or server-side match authority. Reloading the same tab restores the hearing, drafts and personal notes. Leaving the hearing clears this session. Dictation and voice depend on browser support and permissions. You can always type your arguments.

Remaining project work:

1. Measure a full hearing against the available daily GPU quota. The automated browser tests use a stand-in judge.
2. Independently review the archive summaries and authorities. Scanned-document OCR, live Kanoon search and persistent saved hearings are not implemented.

The original illustrated courtroom, cast and CSS transitions take visual-novel inspiration from Ace Attorney without using its characters or assets. See [art direction and generation prompts](art-direction.md). Existing training scripts and source data are preserved.
