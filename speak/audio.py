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


def node_path() -> str | None:
	return shutil.which("node") or next(
		(p for p in ("/usr/local/bin/node", "/usr/bin/node") if os.path.exists(p)), None
	)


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
	node = node_path()
	if not node:
		set_status(_("Stopped: Node.js was not found on the server."))
		frappe.throw(_("Node.js was not found on the server."))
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
	last_line = ""
	last_status = 0.0
	set_status(_("Making the audio: started {0}.").format(started.strftime("%H:%M")))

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
				now_datetime().strftime("%Y-%m-%d %H:%M"), made, todo, last_line or _("see the worker log")
			)
		)
