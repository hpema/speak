#!/usr/bin/env bash
# Sets up the sounds model for Speak: its own Python, with CPU-only PyTorch, and the Arabic phoneme model.
# About 1.5 GB for the Python and 1.3 GB for the model. Safe to run again: it keeps what is already there.
#
#   bash setup.sh [DIR]        DIR defaults to ~/speak-sounds
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DIR="${1:-$HOME/speak-sounds}"
REPO=MostafaMaroof/wav2vec2-arabic-phoneme-asr
REV=8570af2d170af98abacb7fca98ffedef2bf07edb # the revision tested on 26 Dec 2026
M="$DIR/models/mm-wav2vec2-arabic-phoneme"

mkdir -p "$M"
[ -x "$DIR/venv/bin/python" ] || python3 -m venv "$DIR/venv"
"$DIR/venv/bin/pip" install -q --upgrade pip
"$DIR/venv/bin/pip" install -q torch==2.16.0 --index-url https://download.pytorch.org/whl/cpu
"$DIR/venv/bin/pip" install -q -r "$HERE/requirements.txt"
for f in config.json model.safetensors processor_config.json tokenizer_config.json vocab.json added_tokens.json README.md; do
	# Into a .part file first, so a download cut short is picked up again, never taken as done.
	[ -s "$M/$f" ] || { curl -fsSL --retry 3 -C - -o "$M/$f.part" "https://huggingface.co/$REPO/resolve/$REV/$f" && mv "$M/$f.part" "$M/$f"; }
done
"$DIR/venv/bin/python" -I -c "import torch, transformers; print('ready: torch', torch.__version__, 'transformers', transformers.__version__)"
echo "model in $M"
