# Copyright (c) 2026, Hemant Pema and contributors
# For license information, please see license.txt

"""Recorded phrase audio.

tools/make-audio.mjs makes one MP3 per phrase from Azure's neural voices into the site's public
files, /files/speak-audio/<voice>/<id>.mp3, with manifest.json beside them listing each clip's
words and word timings. The page reads the manifest; a clip whose words no longer match its phrase
is ignored, and running the maker again remakes only what is missing or changed.

The key reaches the maker in its environment, never on its command line, and every line it prints
is masked again here before it is logged or shown.
"""

import os
import shutil
import subprocess
import time

import frappe
from frappe import _
from frappe.utils import now_datetime
from frappe.utils.background_jobs import is_job_enqueued

from speak.speak.doctype.speak_settings.speak_settings import azure_credentials

FOLDER = "speak-audio"
JOB_ID = "speak-make-audio"


def audio_dir() -> str:
	# Absolute: the maker runs in the tools folder, where a site-relative path would land wrongly.
	return os.path.abspath(frappe.get_site_path("public", "files", FOLDER))


def audio_url() -> str:
	return f"/files/{FOLDER}"


def script_path() -> str:
	return os.path.realpath(os.path.join(frappe.get_app_path("speak"), "..", "tools", "make-audio.mjs"))


MIN_NODE = 20
SDK = "microsoft-cognitiveservices-speech-sdk"


def app_root() -> str:
	return os.path.realpath(os.path.join(frappe.get_app_path("speak"), ".."))


def sdk_installed() -> bool:
	# bench installs the app's root package.json (get-app, update, setup requirements --node);
	# the maker in tools/ finds it by walking up to the app's node_modules.
	return os.path.isdir(os.path.join(app_root(), "node_modules", SDK))


def _version(path: str) -> tuple[int, ...] | None:
	try:
		out = subprocess.run([path, "--version"], capture_output=True, text=True, timeout=15).stdout
		return tuple(int(x) for x in out.strip().lstrip("v").split(".")[:3])
	except Exception:
		return None


def _node_candidates() -> list[str]:
	"""Where Node.js may be, most wanted first.

	The worker runs under supervisor, which loads no shell profile, so `node` on its PATH is often
	the system's (Node 18 on Ubuntu 24.04) while the terminal's, from nvm, is newer. So: a path set
	as `speak_node` in site or bench config, nvm's default, the newest nvm install, then PATH.
	"""
	out = []

	def add(p):
		if p and os.path.isfile(p) and os.path.realpath(p) not in {os.path.realpath(x) for x in out}:
			out.append(p)

	add(frappe.conf.get("speak_node"))
	versions = os.path.join(os.environ.get("NVM_DIR") or os.path.expanduser("~/.nvm"), "versions", "node")
	installed = []
	if os.path.isdir(versions):
		for name in os.listdir(versions):
			try:
				installed.append((tuple(int(x) for x in name.lstrip("v").split(".")), name))
			except ValueError:
				continue
		installed.sort(reverse=True)
	try:
		with open(os.path.join(os.path.dirname(os.path.dirname(versions)), "alias", "default")) as f:
			alias = f.read().strip().lstrip("v")
	except OSError:
		alias = ""
	if alias and alias[0].isdigit():
		want = tuple(int(x) for x in alias.split(".") if x.isdigit())
		add(next((os.path.join(versions, n, "bin", "node") for v, n in installed if v[: len(want)] == want), None))
	for _v, name in installed:
		add(os.path.join(versions, name, "bin", "node"))
	add(shutil.which("node"))
	add("/usr/local/bin/node")
	add("/usr/bin/node")
	return out


def find_node() -> tuple[str | None, str]:
	"""The first Node.js of MIN_NODE or later, and its version; or None and what was found instead."""
	seen = []
	for p in _node_candidates():
		v = _version(p)
		if v and v[0] >= MIN_NODE:
			return p, ".".join(map(str, v))
		if v:
			seen.append(f"{'.'.join(map(str, v))} at {p}")
	return None, ", ".join(seen) or _("none")


def set_status(text: str):
	frappe.db.set_single_value("Speak Settings", "audio_status", text, update_modified=False)
	frappe.db.commit()


@frappe.whitelist()
def make_audio(only: str | None = None, redo: int = 0) -> str:
	"""Start making the audio in the background: whatever is missing or whose words changed."""
	frappe.only_for("System Manager")
	azure_credentials()  # no key, no job
	if is_job_enqueued(JOB_ID):
		return _("The audio is already being made. The status below updates as it goes.")
	frappe.enqueue(
		"speak.audio.run_generator",
		queue="long",
		timeout=3 * 3600,
		job_id=JOB_ID,
		deduplicate=True,
		enqueue_after_commit=True,
		only=only,
		redo=int(redo or 0),
	)
	set_status(_("Queued at {0}. It starts as soon as a worker is free.").format(now_datetime().strftime("%H:%M")))
	return _("Started. The status in Recorded voices updates every few seconds; reload to see it.")


def run_generator(only: str | None = None, ids: str | None = None, redo: int = 0, debug: int = 0, pace: float | None = None):
	"""Run the maker and keep Speak Settings' audio status up to date. Also callable from bench execute."""
	key, region = azure_credentials()
	node, version = find_node()
	if not node:
		msg = _(
			"Stopped: the audio maker needs Node.js {0} or later, and the worker found {1}. "
			"Install a newer one (nvm install 24), or set speak_node in site_config.json to its path."
		).format(MIN_NODE, version)
		set_status(msg)
		frappe.throw(msg)
	if not sdk_installed():
		msg = _(
			"Stopped: the Azure Speech library is not installed for this app. "
			"On the server, in the bench folder, run: bench setup requirements --node speak"
		)
		set_status(msg)
		frappe.throw(msg)
	script = script_path()
	args = [node, script, "--out", audio_dir()]
	if only:
		args += ["--only", only]
	if ids:
		args += ["--ids", ids]
	if int(redo or 0):
		args.append("--redo")
	if int(debug or 0):
		args.append("--debug")
	if pace:
		args += ["--pace", str(pace)]

	env = dict(os.environ, SPEAK_AZURE_KEY=key, SPEAK_AZURE_REGION=region)
	started = now_datetime()
	t0 = time.monotonic()
	todo = made = failed = 0
	last_line = error_line = ""
	last_status = 0.0
	set_status(_("Making the audio with Node {0}: started {1}.").format(version, started.strftime("%H:%M")))

	p = subprocess.Popen(
		args, env=env, cwd=os.path.dirname(script), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True
	)
	for raw in p.stdout:
		line = raw.rstrip("\n").replace(key, "***")
		print(line)
		parts = line.split()
		if line.startswith("PLAN ") and len(parts) >= 2:
			todo = int(parts[1])
		elif line.startswith("CLIP "):
			made += 1
		elif line.startswith("RETRY ") and "giving up" in line:
			failed += 1
		if not line.startswith(("PLAN ", "CLIP ", "DONE ", "  ")):
			last_line = line
		# Node ends a crash with its version ("Node.js v18.19.1"); the line that says why is earlier.
		if not error_line and (line.startswith("ERROR ") or "Error:" in line or line.startswith("Error ")):
			error_line = line
		if time.monotonic() - last_status > 10 and todo:
			left = max(todo - made - failed, 0)
			per = (time.monotonic() - t0) / max(made + failed, 1)
			set_status(
				_("Making the audio: {0} of {1} clips, about {2} minutes left (started {3}).").format(
					made, todo, round(left * per / 60), started.strftime("%H:%M")
				)
			)
			last_status = time.monotonic()
	code = p.wait()

	mins = round((time.monotonic() - t0) / 60, 1)
	if code == 0 and not todo:
		set_status(_("{0}: nothing to make, every clip is current.").format(now_datetime().strftime("%Y-%m-%d %H:%M")))
	elif code == 0:
		set_status(
			_("{0}: made {1} of {2} clips in {3} minutes, {4} failed.").format(
				now_datetime().strftime("%Y-%m-%d %H:%M"), made, todo, mins, failed
			)
		)
	else:
		set_status(
			_("Stopped {0} after {1} of {2} clips: {3}").format(
				now_datetime().strftime("%Y-%m-%d %H:%M"), made, todo, error_line or last_line or _("see the worker log")
			)
		)
