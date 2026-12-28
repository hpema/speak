# Copyright (c) 2026, Hemant Pema and contributors
# For license information, please see license.txt

"""Speech recognition on the site, with Azure.

The page records a try itself and sends it here, with the phrase it expects. tools/recognise.mjs
hands both to Azure through Microsoft's Speech SDK: its phrase list makes Azure readier to hear
the expected words, which is what a one-word answer needs (the browser's recogniser drops those
as noise). The SDK is the one the audio maker already installs; the key reaches the script in its
environment, never on its command line, and never comes back to the page.
"""

import json
import os
import re
import subprocess
import time

import frappe
from frappe import _

from speak.audio import app_root, find_node, sdk_installed
from speak.speak.doctype.speak_settings.speak_settings import azure_credentials

LOCALE_RE = re.compile(r"^(ar|hi|gu|fr|es|en)-[A-Z]{2}$")
MAX_SECONDS = 12
MAX_HINTS = 12
NODE_CACHE = "speak:node"


def script_path() -> str:
	return os.path.join(app_root(), "tools", "recognise.mjs")


def available() -> bool:
	"""Whether this site can recognise on the server: a key, a region and the Speech SDK."""
	try:
		settings = frappe.get_single("Speak Settings")
		key = settings.get_password("azure_key", raise_exception=False)
		return bool(key and settings.azure_region and sdk_installed())
	except Exception:
		return False


def _node() -> str:
	# find_node runs every candidate's --version; once an hour is enough.
	node = frappe.cache.get_value(NODE_CACHE)
	if node and os.path.exists(node):
		return node
	node, version = find_node()
	if not node:
		frappe.throw(_("Recognition needs Node.js 20 or later on the server; it found {0}.").format(version))
	frappe.cache.set_value(NODE_CACHE, node, expires_in_sec=3600)
	return node


def wav_seconds(wav: bytes) -> float:
	"""Length of a PCM WAV, from its header. Raises ValueError if it is not one."""
	if len(wav) < 44 or wav[:4] != b"RIFF" or wav[8:12] != b"WAVE":
		raise ValueError("not a WAV file")
	rate = int.from_bytes(wav[24:28], "little")
	block = int.from_bytes(wav[32:34], "little")
	if not rate or not block:
		raise ValueError("not a PCM WAV file")
	return (len(wav) - 44) / (rate * block)


def recognise_wav(wav: bytes, locale: str, hints: list[str] | None = None) -> dict:
	"""Azure's hearing of one recording: {status, alts, ms} or {error}."""
	if not LOCALE_RE.match(locale or ""):
		raise ValueError("bad locale")
	if wav_seconds(wav) > MAX_SECONDS:
		raise ValueError("recording too long")
	if not sdk_installed():
		frappe.throw(_("The Azure Speech library is not installed for this app. On the server: bench setup requirements --node speak"))
	key, region = azure_credentials()
	args = [_node(), script_path(), "--lang", locale]
	for h in (hints or [])[:MAX_HINTS]:
		h = str(h).strip()[:120]
		if h:
			args += ["--hint", h]
	env = dict(os.environ, SPEAK_AZURE_KEY=key, SPEAK_AZURE_REGION=region)
	t0 = time.monotonic()
	try:
		p = subprocess.run(args, input=wav, env=env, cwd=os.path.dirname(script_path()), capture_output=True, timeout=25)
	except subprocess.TimeoutExpired:
		return {"error": _("Azure did not answer in time.")}
	text = (p.stdout or b"").decode("utf8", "replace").replace(key, "***")
	line = next((x for x in reversed(text.splitlines()) if x.startswith("{")), "")
	try:
		res = json.loads(line)
	except ValueError:
		err = (p.stderr or b"").decode("utf8", "replace").replace(key, "***").strip().splitlines()
		return {"error": (err[-1] if err else _("The recogniser stopped without an answer."))[:300]}
	res.setdefault("ms", {})["total"] = round((time.monotonic() - t0) * 1000)
	return res
