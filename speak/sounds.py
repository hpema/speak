# Copyright (c) 2026, Hemant Pema and contributors
# For license information, please see license.txt

"""How close a try's sounds are to the native recordings: Arabic only.

A recogniser (Chrome's, Azure's) guesses the words and forgives the accent. This compares sounds:
the sounds model (tools/sounds/server.py, an Arabic phoneme model running next to the site) writes
down the sounds in the try and in the phrase's two native recordings, and here they are lined up.
Where the two natives say it differently, either way counts, and a sound only one of them says is
optional. The score is how many of the natives' sounds you matched. A key Arabic sound (ح ع خ غ ق and
the heavy ط ص ض ظ) said differently from the natives holds the score at 75%, so a try cannot pass
without it. A soft final h or catch, and a breath or "um" before or after the phrase, cost half.

Sounds are in the model's Halabi set: H is ح, E is ع, x is خ, g is غ, T S D Z the heavy ones, < is ء,
aa ii uu long vowels, A I U vowels darkened by a heavy sound, and a doubled letter a doubled sound.
"""

import base64
import json
import os

import frappe
import requests

HEALTH_CACHE = "speak:sounds:up"
KEY = {"H", "E", "x", "g", "q", "T", "S", "D", "Z"}
KEY_CAP = 75
VOWELS = {"a", "i", "u", "A", "I", "U", "aa", "ii", "uu", "AA", "II", "UU", "AH"}
ONSET = {"<", "h"}  # a catch or breath before the first vowel costs little


def url() -> str:
	return (frappe.conf.get("speak_sounds_url") or "http://127.0.0.1:8771").rstrip("/")


def available() -> bool:
	"""Whether the sounds model answers. Asked at most every 30 s."""
	up = frappe.cache.get_value(HEALTH_CACHE)
	if up is not None:
		return bool(up)
	try:
		ok = requests.get(url() + "/health", timeout=0.5).json().get("ok") is True
	except Exception:
		ok = False
	frappe.cache.set_value(HEALTH_CACHE, 1 if ok else 0, expires_in_sec=30)
	return ok


def native_paths(pid: str) -> list[dict]:
	"""The phrase's native Arabic recordings on this site: [{voice, path}]."""
	root = frappe.get_site_path("public", "files", "speak-audio")
	try:
		with open(os.path.join(root, "manifest.json"), encoding="utf8") as f:
			m = json.load(f)
	except (OSError, ValueError):
		return []
	out = []
	for v in m.get("voices") or []:
		if v.get("code") != "ar" or pid not in ((m.get("clips") or {}).get(v["id"]) or {}):
			continue
		path = os.path.realpath(os.path.join(root, v["id"], f"{pid}.mp3"))
		if path.startswith(os.path.realpath(root) + os.sep) and os.path.isfile(path):
			out.append({"voice": v["id"], "path": path})
	return out


def _family(s: str) -> str:
	return s[0].lower() if s in VOWELS else s


def base(s: str) -> str:
	"""A doubled sound's single form: ss -> s. Long vowels stay as they are."""
	return s[0] if len(s) == 2 and s[0] == s[1] and s not in VOWELS else s


SAME_AS = {"sh": "$", "th": "^"}  # the model writes ش and ث both ways
WEAK = {"h", "<"}  # a soft final h or catch: dropping one costs half


def tidy(sounds: list[str]) -> list[str]:
	"""One spelling per sound: sh is $, a sound written twice in a row is one doubled (or long) sound."""
	out = []
	for s in sounds:
		s = SAME_AS.get(s, s)
		if out:
			p = out[-1]
			if p in VOWELS and s in VOWELS and _family(p) == _family(s) and p[0] == s[0]:
				out[-1] = p[0] * 2  # a a, aa a, a aa: one long vowel
				continue
			if p not in VOWELS and s not in VOWELS and base(p) == base(s) and len(base(s)) == 1:
				out[-1] = base(s) * 2  # l l, ll l: one doubled sound
				continue
		out.append(s)
	return out


def sub_cost(want: str, got: str) -> float:
	if want == got:
		return 0.0
	if want in VOWELS and got in VOWELS:
		return 0.4 if _family(want) == _family(got) else 0.6  # length or colour; another vowel
	if base(want) == base(got):
		return 0.5  # doubled or not
	return 1.0


def _slot_sub(slot: tuple, got: str) -> float:
	return min(sub_cost(t, got) for t in slot if t is not None)


def _slot_del(slot: tuple) -> float:
	if None in slot:
		return 0.0  # one native says it, the other does not
	return 0.5 if all(t in WEAK for t in slot) else 1.0


def line_up(slots: list[tuple], got: list[str]) -> tuple[float, list[dict]]:
	"""Weighted edit distance between the natives' sounds (a slot holds what either native says there)
	and yours, with the steps that get there."""
	n, m = len(slots), len(got)
	ins = [0.3 if g in ONSET else 1.0 for g in got]
	d = [[0.0] * (m + 1) for _ in range(n + 1)]
	for i in range(1, n + 1):
		d[i][0] = d[i - 1][0] + _slot_del(slots[i - 1])
	for j in range(1, m + 1):
		d[0][j] = d[0][j - 1] + ins[j - 1]
	for i in range(1, n + 1):
		for j in range(1, m + 1):
			d[i][j] = min(d[i - 1][j] + _slot_del(slots[i - 1]), d[i][j - 1] + ins[j - 1], d[i - 1][j - 1] + _slot_sub(slots[i - 1], got[j - 1]))
	steps, i, j = [], n, m
	while i or j:
		if i and j and abs(d[i][j] - (d[i - 1][j - 1] + _slot_sub(slots[i - 1], got[j - 1]))) < 1e-9:
			slot, g = slots[i - 1], got[j - 1]
			want = min((t for t in slot if t is not None), key=lambda t: sub_cost(t, g))
			steps.append({"want": want, "got": g, "slot": slot, "cost": sub_cost(want, g)})
			i, j = i - 1, j - 1
		elif i and abs(d[i][j] - (d[i - 1][j] + _slot_del(slots[i - 1]))) < 1e-9:
			slot = slots[i - 1]
			steps.append({"want": next(t for t in slot if t is not None), "got": None, "slot": slot, "cost": _slot_del(slot)})
			i -= 1
		else:
			steps.append({"want": None, "got": got[j - 1], "slot": None, "cost": ins[j - 1]})
			j -= 1
	steps.reverse()
	# A breath, a click or an "um" before or after the phrase is not a wrong sound: half price.
	cost = d[n][m]
	for run in (steps, steps[::-1]):
		for s in run:
			if s["want"] is not None:
				break
			if s["cost"] == 1.0:
				s["cost"] = 0.5
				cost -= 0.5
	return cost, steps


def slots_of(a: list[str], b: list[str] | None = None) -> list[tuple]:
	"""The natives' sounds as slots: where the two recordings agree one sound, where they differ either,
	and a sound only one of them says is optional."""
	if not b:
		return [(t,) for t in a]
	_, steps = line_up([(t,) for t in a], b)
	out = []
	for s in steps:
		w, g = s["want"], s["got"]
		if w is not None and g is not None:
			out.append((w,) if w == g else (w, g))
		else:
			out.append((w if w is not None else g, None))
	return out


def judge(slots: list[tuple], got: list[str]) -> dict:
	"""Score one try against the natives' slots."""
	need = sum(1 for s in slots if None not in s)
	if not need:
		return {"pct": 0, "raw": 0, "steps": [], "key_wrong": []}
	cost, steps = line_up(slots, got)
	raw = max(0, round(100 * (1 - cost / need)))
	key_wrong, shown = [], []
	for s in steps:
		slot = s["slot"]
		key = bool(slot and None not in slot and all(base(t) in KEY for t in slot))
		if key and (s["got"] is None or all(base(s["got"]) != base(t) for t in slot)):
			key_wrong.append({"want": s["want"], "got": s["got"]})
		if slot and None in slot and s["got"] is None:
			continue  # an optional sound you left out: nothing to show
		shown.append({"want": s["want"], "got": s["got"], "key": key, "same": s["cost"] == 0})
	pct = min(raw, KEY_CAP) if key_wrong else raw
	return {"pct": pct, "raw": raw, "steps": shown, "key_wrong": key_wrong}


AGREE = 70  # natives that agree less than this are scored one at a time: one of them was misheard


def score(natives: list[dict], got: list[str]) -> dict | None:
	"""natives: [{voice, sounds}]. Both together where they agree well enough, else the better one alone."""
	natives = [dict(n, sounds=tidy(n["sounds"])) for n in natives if n.get("sounds")]
	got = tidy(got)
	if not natives:
		return None
	tries = []
	if len(natives) >= 2:
		a, b = natives[0], natives[1]
		agree = judge(slots_of(a["sounds"]), b["sounds"])["raw"]
		if agree >= AGREE:
			j = judge(slots_of(a["sounds"], b["sounds"]), got)
			j.update(voice="both", native=a["sounds"], agree=agree)
			tries.append(j)
	if not tries:
		for n in natives:
			j = judge(slots_of(n["sounds"]), got)
			j.update(voice=n["voice"], native=n["sounds"])
			tries.append(j)
	return max(tries, key=lambda j: (j["pct"], j["raw"]))


def hear(wav: bytes, pid: str) -> dict:
	"""One try against the phrase's native recordings. Returns the score and the steps, or {error}."""
	refs = native_paths(pid)
	if not refs:
		return {"error": "this phrase has no native recording on the site yet"}
	try:
		r = requests.post(url() + "/hear", json={"wav": base64.b64encode(wav).decode(), "refs": [x["path"] for x in refs]}, timeout=20)
		res = r.json()
	except requests.RequestException:
		frappe.cache.delete_value(HEALTH_CACHE)
		return {"error": "the sounds model is not running on the site"}
	except ValueError:
		return {"error": "the sounds model gave no answer"}
	if res.get("error"):
		return {"error": res["error"]}
	outs = res.get("refs") or []
	natives = [{"voice": ref["voice"], "sounds": out.get("sounds")} for ref, out in zip(refs, outs) if not out.get("error")]
	best = score(natives, res.get("sounds") or [])
	if best is None:
		return {"error": "the native recordings could not be read", "ms": res.get("ms")}
	dtws = [out.get("dtw") for out in outs if out.get("dtw") is not None]
	return {"heard": tidy(res.get("sounds") or []), "raw_heard": res.get("sounds") or [], "ms": res.get("ms"), "dtw": min(dtws) if dtws else None, **best}
