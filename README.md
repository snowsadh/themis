<h1 align="center">Themis</h1>

Themis is a browser-based moot court simulator where two players argue opposite sides of real Indian cases.  Play against your friend or an AI opponent. You take a side, present your argument and respond to questions from the bench. Every action you take can and will affect your hidden scoreboard matrix in realtime. The judge might press your counsel, interrupt, or pass the floor.

<p align="center"><a href="docs/screenshots/hearing.png"><img src="docs/screenshots/hearing-preview.png" width="720" alt="Snow at the lectern during rebuttals against Phoenix"></a></p>

## Is this for me?

If you're a law student grinding moots, or just someone who finds courtroom drama interesting, then yesss.

## How to play

1. Pick a case from the library and read what the two sides disagree about. There are 56 archive cases, and you can add your own proposition as a PDF, DOCX or text file.
2. Choose petitioner or respondent, set your speaking time and pick an opponent. Phoenix and Maya use the shared OpenAI connection. If you bring your own key, you can choose your opponent’s name and voice.
3. Argue your opening, rebut the other side and make your closing submission. Your notes stay available while the judge or your opponent is speaking.
4. After the hearing, you can go back to any round, see what you said alongside the judge’s feedback and download the transcript. Your score reflects how you argued the case. You can read the actual court’s decision on the review page.

| Case library | Hearing review |
| --- | --- |
| [![The D.K. Basu case on the docket above the case folders](docs/screenshots/library-preview.png)](docs/screenshots/library.png) | [![Snow and Phoenix’s final scores and feedback on Snow’s closing argument](docs/screenshots/review-preview.png)](docs/screenshots/review.png) |

*The screenshots use a scripted hearing. Click any image to view it at full size.*

## Inference and turn control

The judge was trained on individual submissions with a specific view of the hearing. Inference uses the same prompt format: the case summary, issue and authorities, the speaker’s side, the latest opposing argument, any pending bench question and the current submission. This keeps the input size independent of the number of completed turns. The deployed model has a 2,048-token context window, with 512 tokens reserved for the ruling. The runtime checks the formatted input before generation. [Training prompt](backend/prompts.py) · [Inference runtime](space/app.py)

Each ruling carries both an assessment and a turn decision. For example, when the judge returns `speaker_switch: false`, the same side retains the floor and the ruling becomes the bench question for its next submission. That context also determines whether **Bench Handling** is a valid score. An opening argument gets `null` for that criterion, so a player who hasn’t faced a question yet gets neither credit nor a penalty for answering one. The backend validates these conditions before the browser records the exchange. [Ruling validation](backend/judge.py) · [Score aggregation](frontend/src/store/gameStore.js)

OpenAI counsel works from the player-facing brief and recent transcript. Fish Audio handles dictation and playback per turn, and the text counsel submits is the same text the judge assesses, whether it was typed or dictated. If inference fails after the opponent has spoken, the browser retains that submission for retry. The player hears one argument and the judge scores that argument once. [Submission and retry handling](frontend/src/hooks/useJudge.js)

## Judge training and evaluation

The judge adapts **Llama 3.2 3B Instruct** using rank-16 quantized low-rank adaptation (QLoRA) with Unsloth. The published corpus contains 504 annotated turns from 56 cases. Training targets pair a written ruling and coaching notes with criterion scores and a speaker-switch decision. The deployed Hugging Face Space serves the merged weights with greedy decoding.

The recorded evaluation compared the base and adapted models on **51 held-out turns**. The evaluation parser accepted **0/51** base responses and **51/51** adapted responses. With no parseable base scores, a numerical comparison of scoring error was unavailable. The table reports the adapted model’s mean absolute error against the dataset’s synthetic targets on the −3 to +3 scale. Manual review on separate cases was a distinct evaluation.

| Scoring criterion | Mean absolute error (points) |
| --- | ---: |
| Legal Application | 1.7255 |
| Issue Relevance | 0.9608 |
| Argument Flow | 0.5490 |
| Bench Handling | 1.0000 |

Agreement with the targets was closest on argument flow and weakest on legal application, the criterion that asks whether counsel used the law correctly on the facts.

[Model](https://huggingface.co/snowsadh/themis-judge-3b) · [LoRA adapter](https://huggingface.co/snowsadh/themis-judge-lora) · [Dataset](https://huggingface.co/datasets/snowsadh/multiturn-legal-argumentation) · [Evaluation details](docs/themis-inference-audit-2026-11-05.md#context-length-and-evaluation-evidence)

## Project structure

```text
Themis
├── utils/
│   ├── data/               Source judgments, case summaries and example turns
│   └── scripts/            Case extraction and dataset preparation
├── space/app.py            Loads the trained weights and runs judge inference
├── backend/
│   ├── prompts.py          Training-format judge input and counsel instructions
│   ├── judge_runtime.py    Model connection and context-window checks
│   ├── judge.py            Counsel generation and ruling validation
│   └── voice.py            Turn transcription and character playback
├── frontend/src/
│   ├── components/         Case library, hearing setup, courtroom and review
│   ├── hooks/              Submission, dictation and speech sequencing
│   └── store/gameStore.js  Accepted turns, score history and tab recovery
└── tests/                  Backend tests and the browser suite’s inference fixture
```

## How to set up

Use **Python 3.11+** and **Node.js 22.12+**. From the repository root:

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci --include=dev
test -f .env || cp .env.example .env
```

Configure the judge in `.env`. The default Space requires a Hugging Face token with read access, or you can connect your own compatible inference server. Two players on one device need only the judge. Add an OpenAI key for the shared opponent and a Fish Audio key for hosted speech. [Model setup](docs/model-setup.md) · [Configuration and verification commands](docs/running-themis.md)

```sh
# Terminal 1 · from the repository root, with the virtual environment active
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# Terminal 2 · from the repository root
npm --prefix frontend run dev -- --host 127.0.0.1
```

Open [the local courtroom](http://127.0.0.1:5173). To exercise a complete hearing without provider credentials, run the [browser test suite with its local inference fixture](docs/running-themis.md#verification).

## Graphics inspired by

[@dino999z](https://x.com/dino999z?lang=en)
