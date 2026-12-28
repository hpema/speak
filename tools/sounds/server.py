"""The sounds model for Speak: writes down the Arabic sounds in a try, and in the native recordings.

It runs next to the site, in its own Python (see README.md), and keeps an Arabic phoneme model in
memory so a try takes about half a second (on a CPU without AVX2, about as long as the try). The
site (speak/sounds.py) sends it a try and the paths of the phrase's native recordings; it answers
with the sounds it heard in each. Scoring is the site's.

It listens on 127.0.0.1 only, and reads recordings only under --audio-root.

	python -I server.py --model DIR --audio-root /path/to/sites [--warm DIR ...] [--port 8771] [--threads 2] [--int8]
"""

import argparse
import base64
import ctypes
import gc
import io
import json
import os
import platform
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import soundfile as sf
import soxr
import torch
from transformers import Wav2Vec2ForCTC

MAX_SECONDS = 12
MAX_BODY = 4 * 1024 * 1024
SKIP = {"|", "[UNK]", "[PAD]", "<s>", "</s>", "sil"}

ap = argparse.ArgumentParser()
ap.add_argument("--model", required=True)
ap.add_argument("--audio-root", required=True, action="append", help="recordings may be read only under here")
ap.add_argument("--port", type=int, default=8771)
ap.add_argument("--threads", type=int, default=2)
ap.add_argument("--warm", action="append", default=[], help="a folder of native recordings to read at start, so a first try is quick")
ap.add_argument("--int8", action="store_true", help="8-bit weights: a third of the memory, faster, same sounds in our tests")
args = ap.parse_args()

torch.set_num_threads(args.threads)
# A CPU without AVX2 (the server's i7-3770K, 28 Dec): oneDNN's 8-bit layers stop the process with an
# illegal instruction, and its convolutions take about 3 s each. PyTorch's own convolutions and the
# qnnpack 8-bit engine run there (a try in about the time it lasted). A CPU with AVX2 keeps the default.
CPU = torch.backends.cpu.get_cpu_capability()
NO_AVX2 = platform.machine().lower() in ("x86_64", "amd64") and CPU == "DEFAULT"
if NO_AVX2:
	torch.backends.mkldnn.enabled = False
	if args.int8 and "qnnpack" in torch.backends.quantized.supported_engines:
		torch.backends.quantized.engine = "qnnpack"
	elif args.int8:
		args.int8 = False  # no 8-bit engine this CPU can run: full-size weights, more memory
t0 = time.time()
NET = Wav2Vec2ForCTC.from_pretrained(args.model).eval()
if args.int8:
	NET = torch.quantization.quantize_dynamic(NET, {torch.nn.Linear}, dtype=torch.qint8)
	gc.collect()  # give back the full-size weights the 8-bit ones were made from (about 1 GB)
	try:
		ctypes.CDLL("libc.so.6").malloc_trim(0)
	except OSError:
		pass
VOCAB = json.load(open(os.path.join(args.model, "vocab.json"), encoding="utf8"))
INV = {i: t for t, i in VOCAB.items()}
DROP = [VOCAB[t] for t in ("[PAD]", "|", "sil") if t in VOCAB]
KEEP_COLS = [i for i in range(len(INV)) if i not in DROP]
ROOTS = [os.path.realpath(r) + os.sep for r in args.audio_root]
LOCK = threading.Lock()  # one try through the model at a time
CACHE = {}  # (path, mtime) -> (sounds, frames)
LOADED = round(time.time() - t0, 1)


def to16k(a, sr):
	if a.ndim > 1:
		a = a[:, 0]
	a = a.astype("float32")
	return soxr.resample(a, sr, 16000) if sr != 16000 else a


def listen(a):
	"""The sounds in a 16 kHz clip, and its sound-probability frames (blank frames dropped) for DTW."""
	a = (a - a.mean()) / np.sqrt(a.var() + 1e-7)
	with LOCK, torch.no_grad():
		lg = NET(torch.from_numpy(a).float().unsqueeze(0)).logits[0]
	lp = torch.log_softmax(lg, -1).numpy()
	ids = lp.argmax(-1)
	sounds, prev = [], -1
	for i in ids:
		i = int(i)
		if i != prev and INV.get(i) not in SKIP:
			sounds.append(INV[i])
		prev = i
	p = np.exp(lp)
	q = p[~np.isin(ids, DROP)][:, KEEP_COLS]
	q = q / np.clip(q.sum(-1, keepdims=True), 1e-9, None)
	return sounds, q.astype("float32")


def dtw(a, b):
	"""Average cost of the best frame-by-frame match of two tries (0 is the same sounds)."""
	if not len(a) or not len(b):
		return None
	c = -np.log(np.clip(a @ b.T, 1e-6, 1))
	n, m = c.shape
	d = np.full((n + 1, m + 1), np.inf)
	d[0, 0] = 0
	for i in range(1, n + 1):
		row, up = d[i], d[i - 1]
		for j in range(1, m + 1):
			row[j] = c[i - 1, j - 1] + min(up[j], row[j - 1], up[j - 1])
	return round(float(d[n, m] / (n + m)), 3)


def native(path):
	real = os.path.realpath(path)
	if not any(real.startswith(r) for r in ROOTS) or not os.path.isfile(real):
		raise ValueError("not a recording this server may read")
	key = (real, os.path.getmtime(real))
	if key not in CACHE:
		a, sr = sf.read(real, dtype="float32", always_2d=True)
		CACHE[key] = listen(to16k(a, sr))
	return CACHE[key]


def read_wav(raw):
	with wave.open(io.BytesIO(raw)) as w:
		if w.getsampwidth() != 2:
			raise ValueError("16-bit WAV only")
		n, sr, ch = w.getnframes(), w.getframerate(), w.getnchannels()
		if n / sr > MAX_SECONDS:
			raise ValueError(f"over {MAX_SECONDS} s")
		a = np.frombuffer(w.readframes(n), dtype="<i2").astype("float32") / 32768
	if ch > 1:
		a = a.reshape(-1, ch)
	return to16k(a, sr)


class Handler(BaseHTTPRequestHandler):
	def log_message(self, *a):  # quiet: no request lines in the log
		pass

	def answer(self, code, obj):
		body = json.dumps(obj, ensure_ascii=False).encode("utf8")
		self.send_response(code)
		self.send_header("Content-Type", "application/json")
		self.send_header("Content-Length", str(len(body)))
		self.end_headers()
		self.wfile.write(body)

	def do_GET(self):
		if self.path == "/health":
			return self.answer(200, {"ok": True, "model": os.path.basename(os.path.normpath(args.model)), "int8": args.int8, "cpu": CPU, "onednn": torch.backends.mkldnn.enabled, "int8_engine": torch.backends.quantized.engine if args.int8 else None, "loaded_s": LOADED, "cached": len(CACHE)})
		self.answer(404, {"error": "not found"})

	def do_POST(self):
		if self.path != "/hear":
			return self.answer(404, {"error": "not found"})
		size = int(self.headers.get("Content-Length") or 0)
		if size <= 0 or size > MAX_BODY:
			return self.answer(413, {"error": "too big"})
		t = time.time()
		try:
			req = json.loads(self.rfile.read(size))
			a = read_wav(base64.b64decode(req.get("wav") or "", validate=True))
			sounds, q = listen(a)
			t_try = time.time()
			refs = []
			for path in (req.get("refs") or [])[:4]:
				try:
					rs, rq = native(str(path))
					refs.append({"path": path, "sounds": rs, "dtw": dtw(q, rq)})
				except Exception as e:
					refs.append({"path": path, "error": str(e)[:200]})
		except Exception as e:
			return self.answer(400, {"error": str(e)[:200]})
		self.answer(200, {"sounds": sounds, "refs": refs, "ms": {"try": round((t_try - t) * 1000), "total": round((time.time() - t) * 1000)}})


def warm():
	"""Read every native recording in the --warm folders, one at a time, behind any real try."""
	t, n = time.time(), 0
	for d in args.warm:
		for name in sorted(os.listdir(d)) if os.path.isdir(d) else []:
			if name.endswith(".mp3"):
				try:
					native(os.path.join(d, name))
					n += 1
				except Exception as e:
					print(f"warm: {name}: {e}", flush=True)
	print(f"warm: read {n} native recordings in {round(time.time() - t)} s", flush=True)


if __name__ == "__main__":
	print(f"sounds model loaded in {LOADED} s; listening on 127.0.0.1:{args.port}", flush=True)
	if NO_AVX2:
		print(f"CPU without AVX2: oneDNN off, 8-bit {'on ' + torch.backends.quantized.engine if args.int8 else 'off'}", flush=True)
	if args.warm:
		threading.Thread(target=warm, daemon=True).start()
	ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()
