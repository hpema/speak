# Copyright (c) 2026, Hemant Pema and contributors
# For license information, please see license.txt

"""What the Speak page reads and writes on the site.

The page keeps working from its own copy and sends changes in batches, so a
dropped connection on a phone loses nothing: `sync` takes the waiting changes
in order and can be sent again safely. Progress and attempts belong to the
signed-in user; speaker checks are shared by everyone on the site.
"""

import base64
import hashlib
import json
import re
import time

import frappe
from frappe.utils import convert_utc_to_system_timezone, get_datetime, now_datetime

LANGS = {"ar", "hi", "gu", "fr", "es"}
KINDS = {"practise", "say", "listen", "scene", "walk"}
VERDICTS = {"", "got", "close", "missed"}
STATUSES = {"none", "ok", "fix"}
MIC_SOURCES = {"microphone", "recogniser", "say", "record", "walk"}
ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,80}$")
KEY_RE = re.compile(r"^(say|listen|scene):([a-z]{2}):([A-Za-z0-9_-]{1,80})$")
CID_RE = re.compile(r"^[a-z0-9]{12,32}$")
MAX_OPS = 500
BOOT_ATTEMPTS = 2000
DAY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
PARTS = {"phrases", "say", "listen", "scenes", "walk"}
GOALS = {15, 30, 45, 60, 90, 120}
SESSION_DAYS = 62  # sessions listed one by one in boot; older days come as a total a day
GOAL_KEY = "speak_goal"


def _user():
	user = frappe.session.user
	if not user or user == "Guest":
		frappe.throw("Sign in to save your practice.", frappe.PermissionError)
	return user


def _iso(dt):
	return dt.isoformat() if dt else ""


@frappe.whitelist(methods=["GET", "POST"])
def boot():
	"""Everything the page needs at the start: your progress, the speaker checks and your recent tries."""
	user = _user()
	progress = {}
	for r in frappe.get_all(
		"Speak Progress", filters={"user": user}, fields=["progress_key", "state"], limit_page_length=0
	):
		try:
			progress[r.progress_key] = json.loads(r.state or "{}")
		except ValueError:
			continue
	checks = {}
	for r in frappe.get_all(
		"Speak Check",
		fields=["lang", "phrase", "status", "note", "sig", "checked_by", "checked_at"],
		limit_page_length=0,
	):
		checks[f"{r.lang}:{r.phrase}"] = {
			"s": r.status or "none",
			"note": r.note or "",
			"sig": r.sig or "",
			"at": _iso(r.checked_at),
			"by": r.checked_by or "",
		}
	rows = frappe.get_all(
		"Speak Attempt",
		filters={"user": user},
		fields=[
			"name", "tried_at_utc", "kind", "lang", "item", "scene", "heard",
			"scored", "score", "wrong_script", "verdict", "accent",
		],
		order_by="tried_at desc, creation desc",
		limit_page_length=BOOT_ATTEMPTS,
	)
	attempts = []
	for r in reversed(rows):
		a = {"cid": r.name, "at": r.tried_at_utc, "kind": r.kind, "code": r.lang, "id": r.item, "acc": r.accent or ""}
		if r.scene:
			a["scene"] = r.scene
		if r.heard:
			a["heard"] = r.heard
		a["pct"] = r.score if r.scored else None
		if r.wrong_script:
			a["wrong"] = True
		if r.verdict:
			a["verdict"] = r.verdict
		attempts.append(a)
	from speak.recognition import available
	from speak.sounds import available as sounds_available

	sessions, older = _sessions(user)
	return {
		"user": user,
		"progress": progress,
		"checks": checks,
		"attempts": attempts,
		"sessions": sessions,
		"older": older,
		"goal": _goal_list(user),
		"recogniser": available(),
		"sounds": sounds_available(),
	}


def _sessions(user):
	"""Practice sessions of the last SESSION_DAYS days one by one, and the days before as a total each."""
	if not frappe.db.table_exists("Speak Session"):  # a migrate not run yet
		return [], {}
	from frappe.query_builder.functions import Sum
	from frappe.utils import add_days, getdate

	cutoff = add_days(getdate(), -SESSION_DAYS)
	rows = frappe.get_all(
		"Speak Session",
		filters={"user": user, "day": [">=", cutoff]},
		fields=["name", "day", "started_utc", "ended_utc", "seconds", "parts"],
		order_by="started_utc asc",
		limit_page_length=0,
	)
	sessions = []
	for r in rows:
		try:
			parts = json.loads(r.parts or "{}")
		except ValueError:
			parts = {}
		sessions.append({"sid": r.name, "day": str(r.day), "start": r.started_utc, "end": r.ended_utc, "seconds": r.seconds or 0, "parts": parts})
	T = frappe.qb.DocType("Speak Session")
	totals = (
		frappe.qb.from_(T)
		.select(T.day, Sum(T.seconds).as_("seconds"))
		.where((T.user == user) & (T.day < cutoff))
		.groupby(T.day)
		.run(as_dict=True)
	)
	return sessions, {str(r.day): int(r.seconds or 0) for r in totals}


def _goal_list(user):
	try:
		goals = json.loads(frappe.defaults.get_user_default(GOAL_KEY, user) or "[]")
	except ValueError:
		return []
	return goals if isinstance(goals, list) else []


RECOGNISE_PER_MINUTE = 30


@frappe.whitelist(methods=["POST"])
def recognise(audio, locale, hints=None):
	"""Hear one try on the site, with Azure. audio is the try as a 16 kHz mono WAV in base64;
	hints are the phrase and the variants it may be. Returns {status, alts, ms} or {error}.
	Nothing is kept: the recording is passed to Azure and dropped."""
	from speak.recognition import recognise_wav

	user = _user()
	key = frappe.cache.make_key(f"speak:recognise:{user}:{int(time.time() // 60)}")  # this site's own
	if frappe.cache.incr(key) > RECOGNISE_PER_MINUTE:
		return {"error": "too many tries this minute"}
	frappe.cache.expire(key, 120)
	if isinstance(hints, str):
		hints = json.loads(hints or "[]")
	if not isinstance(hints, list):
		hints = []
	try:
		wav = base64.b64decode(audio or "", validate=True)
		res = recognise_wav(wav, locale, [str(h) for h in hints])
	except (ValueError, TypeError) as e:
		return {"error": f"bad recording: {e}"}
	if res.get("error"):
		frappe.log_error(title="Speak: recognition failed", message=str(res)[:2000])
		return {"error": res["error"], "ms": res.get("ms")}
	alts = [a for a in res.get("alts") or [] if str(a.get("text") or "").strip()]
	return {"status": res.get("status"), "alts": alts, "ms": res.get("ms")}


def _too_many(what: str) -> bool:
	"""Count one try for this user this minute; True once over the limit."""
	key = frappe.cache.make_key(f"speak:{what}:{_user()}:{int(time.time() // 60)}")  # this site's own
	n = frappe.cache.incr(key)
	frappe.cache.expire(key, 120)
	return n > RECOGNISE_PER_MINUTE


@frappe.whitelist(methods=["POST"])
def sounds(audio, id):
	"""How close one try's sounds are to the phrase's native recordings (Arabic). audio is the try
	as a 16 kHz mono WAV in base64; id the phrase. Returns {pct, raw, heard, native, steps, key_wrong,
	voice, dtw, ms} or {error}. Nothing is kept: the recording goes to the sounds model and is dropped."""
	from speak.recognition import wav_seconds, MAX_SECONDS
	from speak.sounds import hear

	if _too_many("sounds"):
		return {"error": "too many tries this minute"}
	pid = str(id or "")
	if not pid.replace("-", "").isalnum() or len(pid) > 20:
		return {"error": "no such phrase"}
	try:
		wav = base64.b64decode(audio or "", validate=True)
		if wav_seconds(wav) > MAX_SECONDS:
			return {"error": f"the try is over {MAX_SECONDS} seconds"}
	except (ValueError, TypeError) as e:
		return {"error": f"bad recording: {e}"}
	res = hear(wav, pid)
	if res.get("error"):
		frappe.log_error(title="Speak: sounds check failed", message=str(res)[:2000])
	return res


@frappe.whitelist(methods=["POST"])
def sync(ops):
	"""Save the page's waiting changes, in order. Sending the same batch twice changes nothing.

	A change that does not make sense is skipped, not refused, so one bad entry
	cannot hold back everything after it on the phone.
	"""
	user = _user()
	if isinstance(ops, str):
		ops = json.loads(ops)
	if not isinstance(ops, list):
		frappe.throw("ops must be a list")
	if len(ops) > MAX_OPS:
		frappe.throw(f"Send at most {MAX_OPS} changes at a time.")
	done = skipped = 0
	for op in ops:
		try:
			if not isinstance(op, dict):
				raise ValueError("not an object")
			t = op.get("t")
			if t == "attempt":
				_attempt(user, op)
			elif t == "progress":
				_progress(user, op)
			elif t == "check":
				_check(user, op)
			elif t == "mic":
				_mic(user, op)
			elif t == "session":
				_session(user, op)
			elif t == "goal":
				_goal(user, op)
			else:
				raise ValueError(f"unknown change {t!r}")
			done += 1
		except (ValueError, frappe.ValidationError) as e:
			# ValidationError: the site's tables are behind the code (a migrate not run yet).
			skipped += 1
			frappe.log_error(title="Speak: skipped a change", message=f"{e}\n\n{json.dumps(op)[:2000]}")
	return {"done": done, "skipped": skipped}


def _when(iso):
	"""The device's ISO time in UTC, as the site's own time for the Datetime field."""
	try:
		dt = get_datetime(str(iso).replace("Z", "+00:00"))
	except Exception:
		dt = None
	if not dt:
		return now_datetime(), ""
	if dt.tzinfo:
		dt = convert_utc_to_system_timezone(dt).replace(tzinfo=None)
	return dt, str(iso)[:40]


def _attempt(user, op):
	cid = str(op.get("cid") or "")
	if not CID_RE.match(cid):
		raise ValueError("bad cid")
	if frappe.db.exists("Speak Attempt", cid):
		return
	kind, lang, item = op.get("kind"), op.get("code"), str(op.get("id") or "")
	if kind not in KINDS or lang not in LANGS or not ID_RE.match(item):
		raise ValueError("bad kind, language or phrase")
	verdict = op.get("verdict") or ""
	if verdict not in VERDICTS:
		raise ValueError("bad verdict")
	scene = str(op.get("scene") or "")
	if scene and not ID_RE.match(scene):
		raise ValueError("bad scene")
	pct = op.get("pct")
	scored = isinstance(pct, (int, float)) and not isinstance(pct, bool)
	at, at_utc = _when(op.get("at"))
	frappe.get_doc(
		{
			"doctype": "Speak Attempt",
			"user": user,
			"tried_at": at,
			"tried_at_utc": at_utc,
			"kind": kind,
			"lang": lang,
			"item": item,
			"scene": scene,
			"heard": str(op.get("heard") or "")[:500],
			"scored": 1 if scored else 0,
			"score": max(0, min(100, int(pct))) if scored else 0,
			"wrong_script": 1 if op.get("wrong") else 0,
			"verdict": verdict,
			"accent": str(op.get("acc") or "")[:20],
			"device": str(op.get("dev") or "")[:140],
		}
	).insert(ignore_permissions=True, set_name=cid, ignore_if_duplicate=True)


def _session(user, op):
	"""One practice session, saved again and again as it grows: the longest copy wins."""
	sid = str(op.get("sid") or "")
	if not CID_RE.match(sid):
		raise ValueError("bad session id")
	day = str(op.get("day") or "")
	if not DAY_RE.match(day):
		raise ValueError("bad day")
	seconds = op.get("seconds")
	if not isinstance(seconds, int) or isinstance(seconds, bool) or not 0 < seconds <= 86400:
		raise ValueError("bad seconds")
	parts = op.get("parts") or {}
	if not isinstance(parts, dict) or any(k not in PARTS or not isinstance(v, int) or isinstance(v, bool) or v < 0 for k, v in parts.items()):
		raise ValueError("bad parts")
	started, started_utc = _when(op.get("start"))
	ended, ended_utc = _when(op.get("end"))
	values = {
		"day": day,
		"seconds": seconds,
		"started": started,
		"ended": ended,
		"started_utc": started_utc,
		"ended_utc": ended_utc,
		"parts": json.dumps(parts, separators=(",", ":"), sort_keys=True),
		"device": str(op.get("dev") or "")[:140],
	}
	was = frappe.db.get_value("Speak Session", sid, ["user", "seconds"], as_dict=True)
	if was:
		if was.user != user:
			raise ValueError("not your session")
		if seconds >= (was.seconds or 0):
			frappe.db.set_value("Speak Session", sid, values, update_modified=True)
		return
	frappe.get_doc({"doctype": "Speak Session", "user": user, **values}).insert(ignore_permissions=True, set_name=sid, ignore_if_duplicate=True)


def _goal(user, op):
	"""The daily goal: a list of {from: day, min: minutes}, each holding from its day on."""
	goals = op.get("list")
	if not isinstance(goals, list) or not 0 < len(goals) <= 50:
		raise ValueError("bad goal list")
	clean = []
	for g in goals:
		if not isinstance(g, dict) or not DAY_RE.match(str(g.get("from") or "")) or g.get("min") not in GOALS:
			raise ValueError("bad goal")
		clean.append({"from": g["from"], "min": g["min"]})
	clean.sort(key=lambda g: g["from"])
	frappe.defaults.set_user_default(GOAL_KEY, json.dumps(clean, separators=(",", ":")), user)


def _progress(user, op):
	key = str(op.get("key") or "")
	m = KEY_RE.match(key)
	if not m or m.group(2) not in LANGS:
		raise ValueError("bad key")
	data = op.get("data")
	if not isinstance(data, dict):
		raise ValueError("bad data")
	state = json.dumps(data, separators=(",", ":"), sort_keys=True)
	if len(state) > 2000:
		raise ValueError("data too long")
	kind, lang, item = m.groups()
	level = data.get("lv") if kind != "scene" else 0
	due = data.get("due") if kind != "scene" else None
	values = {
		"kind": kind,
		"lang": lang,
		"item": item,
		"level": int(level) if isinstance(level, (int, float)) else 0,
		"due": due if isinstance(due, str) and re.match(r"^\d{4}-\d{2}-\d{2}$", due) else None,
		"state": state,
	}
	# One row per user and key, named from both, so a repeat never makes a second row.
	name = hashlib.sha1(f"{user}\n{key}".encode()).hexdigest()[:16]
	if frappe.db.exists("Speak Progress", name):
		frappe.db.set_value("Speak Progress", name, values)
	else:
		frappe.get_doc({"doctype": "Speak Progress", "user": user, "progress_key": key, **values}).insert(
			ignore_permissions=True, set_name=name, ignore_if_duplicate=True
		)


def _check(user, op):
	lang, phrase = op.get("lang"), str(op.get("phrase") or "")
	if lang not in LANGS or not ID_RE.match(phrase):
		raise ValueError("bad language or phrase")
	status = op.get("s") or "none"
	if status not in STATUSES:
		raise ValueError("bad status")
	values = {
		"status": status,
		"note": str(op.get("note") or "")[:2000],
		"sig": str(op.get("sig") or "")[:4000],
		"checked_by": user,
		"checked_at": _when(op.get("at"))[0],
	}
	name = f"{lang}:{phrase}"
	if frappe.db.exists("Speak Check", name):
		doc = frappe.get_doc("Speak Check", name)
		if all((doc.get(k) or "") == (v or "") for k, v in values.items() if k not in ("checked_by", "checked_at")):
			return
		doc.update(values)
		doc.save(ignore_permissions=True)
	else:
		frappe.get_doc({"doctype": "Speak Check", "lang": lang, "phrase": phrase, **values}).insert(
			ignore_permissions=True, set_name=name, ignore_if_duplicate=True
		)


def _mic(user, op):
	"""A microphone check, or a try that failed. Results only: the page never sends sound."""
	cid = str(op.get("cid") or "")
	if not CID_RE.match(cid):
		raise ValueError("bad cid")
	if frappe.db.exists("Speak Mic Report", cid):
		return
	source, lang = op.get("source"), op.get("lang")
	if source not in MIC_SOURCES or lang not in LANGS:
		raise ValueError("bad source or language")
	peak = op.get("peak")
	measured = isinstance(peak, (int, float)) and not isinstance(peak, bool)
	details = op.get("details") if isinstance(op.get("details"), dict) else {}
	at, at_utc = _when(op.get("at"))
	frappe.get_doc(
		{
			"doctype": "Speak Mic Report",
			"user": user,
			"reported_at": at,
			"reported_at_utc": at_utc,
			"source": source,
			"works": 1 if op.get("ok") else 0,
			"problem": str(op.get("problem") or "")[:140],
			"permission": str(op.get("permission") or "")[:20],
			"mic": str(op.get("mic") or "")[:140],
			"has_peak": 1 if measured else 0,
			"peak": max(-120, min(0, int(peak))) if measured else 0,
			"heard": str(op.get("heard") or "")[:500],
			"lang": lang,
			"accent": str(op.get("acc") or "")[:20],
			"device": str(op.get("dev") or "")[:500],
			"details": json.dumps(details, indent=1, ensure_ascii=False)[:4000],
		}
	).insert(ignore_permissions=True, set_name=cid, ignore_if_duplicate=True)
