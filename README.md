# GPT from scratch — Tiny Shakespeare

A character-level decoder-only Transformer plus a streaming chat UI.
Based on Andrej Karpathy's [Let's build GPT](https://youtu.be/kCc8FmEb1nY) lecture.

The stack:

- **PyTorch** for the model (`gpt.py`)
- **Flask** as a thin JSON / streaming API (`app.py`)
- **Next.js 14** (App Router, TypeScript) for the chat UI (`frontend/`)

## Project layout

```
GPT/
├── app.py                # Flask API server (POST /generate, streams text)
├── bigram.py             # bigram baseline (no attention)
├── gpt.py                # Transformer model + training script
├── input.txt             # tiny Shakespeare (you download this)
├── model.pt              # trained weights (produced by gpt.py)
├── requirements.txt
├── frontend/             # Next.js chat UI
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx      # the chat component
│   │   └── globals.css
│   ├── next.config.js    # rewrites /api/* → http://127.0.0.1:5000/*
│   ├── package.json
│   └── tsconfig.json
└── README.md
```

## Prerequisites

- Python 3.10+
- Node.js 18+ (for the Next.js frontend)

## Setup

```bash
# (optional) Python virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Python deps
pip install -r requirements.txt

# tiny Shakespeare (~1 MB)
curl -O https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt

# Frontend deps
cd frontend
npm install
cd ..
```

## 1. Train the model

```bash
python gpt.py
```

Prints train/val loss every 500 steps, then writes:
- `model.pt`  — model weights, loaded by the chat UI
- `more.txt`  — 10,000-char Shakespeare sample

Default config (`n_embd=384`, `n_layer=6`, `n_head=6`, `block_size=256`) takes ~15 min on an A100 and is painfully slow on CPU. On CPU/Mac, shrink the hyperparameters at the top of `gpt.py`:

```python
batch_size  = 16
block_size  = 64
max_iters   = 2000
n_embd      = 128
n_head      = 4
n_layer     = 4
dropout     = 0.0
```

Trains in a few minutes and still produces recognizable Shakespeare.

## 2. Run the chat UI (two terminals)

**Terminal A** — Flask backend on `:5000`:

```bash
python app.py
```

**Terminal B** — Next.js frontend on `:3000`:

```bash
cd frontend
npm run dev
```

Open <http://localhost:3000>.

Type a prompt (e.g. `ROMEO:` or `To be, or not to be,`) and the model continues it character-by-character with a typewriter stream.

The browser calls `/api/generate`; `next.config.js` rewrites that to `http://127.0.0.1:5000/generate`, so the chunked response streams cleanly without any CORS hop. Set `BACKEND_URL` if you want to point the rewrite at a different host.

This is a **text-continuation model**, not a chatbot — it won't answer questions, it'll just keep writing in Shakespeare's tongue from wherever your prompt left off.

## Device

All Python scripts auto-detect CUDA → Apple MPS → CPU.

## Production build of the frontend

```bash
cd frontend
npm run build
npm start          # serves on :3000
```

The Flask backend stays the same. Keep both running behind whatever reverse proxy you like.
