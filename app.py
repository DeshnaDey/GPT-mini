"""
Flask API server for the trained GPT model.
Exposes POST /generate which streams generated text character-by-character.
The Next.js frontend in `frontend/` calls this via a rewrite from /api/generate.
"""

import os
import torch
from torch.nn import functional as F
from flask import Flask, request, Response, stream_with_context, jsonify
from flask_cors import CORS

# Import model + vocab + helpers from gpt.py. Because gpt.py wraps its
# training loop in `if __name__ == '__main__':`, this import is cheap —
# it only builds the vocab from input.txt and defines the classes.
from gpt import (
    GPTLanguageModel,
    encode,
    decode,
    stoi,
    itos,
    device,
    block_size,
    vocab_size,
)

CHECKPOINT = 'model.pt'

if not os.path.exists(CHECKPOINT):
    raise SystemExit(
        f"\nNo trained weights found at '{CHECKPOINT}'.\n"
        f"Train the model first:  python gpt.py\n"
    )

print(f"Loading model from {CHECKPOINT} onto {device}...")
model = GPTLanguageModel().to(device)
model.load_state_dict(torch.load(CHECKPOINT, map_location=device))
model.eval()
print(f"Loaded {sum(p.numel() for p in model.parameters()) / 1e6:.2f}M parameters.")

app = Flask(__name__)
CORS(app)  # allow the Next.js dev server (any origin) during development


@app.route('/health')
def health():
    return jsonify(status='ok', device=str(device), vocab_size=vocab_size)


@app.route('/generate', methods=['POST'])
def generate():
    data = request.get_json(force=True)
    prompt = data.get('prompt', '') or '\n'
    max_tokens = int(data.get('max_tokens', 500))
    temperature = float(data.get('temperature', 1.0))

    # Encode prompt, dropping any characters the model has never seen.
    prompt_ids = [stoi[c] for c in prompt if c in stoi]
    if not prompt_ids:
        prompt_ids = [stoi.get('\n', 0)]
    idx = torch.tensor([prompt_ids], dtype=torch.long, device=device)

    @stream_with_context
    def token_stream():
        nonlocal idx
        with torch.no_grad():
            for _ in range(max_tokens):
                idx_cond = idx[:, -block_size:]
                logits, _ = model(idx_cond)
                logits = logits[:, -1, :] / max(temperature, 1e-6)
                probs = F.softmax(logits, dim=-1)
                idx_next = torch.multinomial(probs, num_samples=1)
                idx = torch.cat((idx, idx_next), dim=1)
                yield itos[idx_next.item()]

    return Response(token_stream(), mimetype='text/plain; charset=utf-8')


if __name__ == '__main__':
    # threaded=True so the long-running streaming endpoint doesn't
    # block other requests (e.g. reloading the page).
    app.run(host='127.0.0.1', port=5000, debug=False, threaded=True)
