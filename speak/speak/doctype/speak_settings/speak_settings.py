# Copyright (c) 2026, Hemant Pema and contributors
# For license information, please see license.txt

import re

import frappe
import requests
from frappe import _
from frappe.model.document import Document
from frappe.utils import now_datetime

# The five languages the app teaches, by locale prefix.
LANGUAGES = ("ar", "hi", "gu", "fr", "es")


class SpeakSettings(Document):
	# begin: auto-generated types
	# This code is auto-generated. Do not modify anything in this block.

	from typing import TYPE_CHECKING

	if TYPE_CHECKING:
		from frappe.types import DF

		audio_status: DF.SmallText | None
		azure_key: DF.Password | None
		azure_region: DF.Data | None
		key_status: DF.SmallText | None
	# end: auto-generated types

	def validate(self):
		# "South Africa North" and "southafricanorth" are the same region; Azure wants the second.
		self.azure_region = re.sub(r"[^a-z0-9]", "", (self.azure_region or "").lower())


def azure_credentials() -> tuple[str, str]:
	"""The saved key and region. Server-side only: never send the key to a browser."""
	settings = frappe.get_single("Speak Settings")
	key = settings.get_password("azure_key", raise_exception=False)
	if not key or not settings.azure_region:
		frappe.throw(_("Add the Azure key and region in Speak Settings first."))
	return key, settings.azure_region


def list_voices(key: str, region: str) -> list[dict]:
	r = requests.get(
		f"https://{region}.tts.speech.microsoft.com/cognitiveservices/voices/list",
		headers={"Ocp-Apim-Subscription-Key": key},
		timeout=20,
	)
	if r.status_code in (401, 403):
		frappe.throw(
			_("Azure refused the key for region {0}. Check that the key and the region come from the same Speech resource.").format(region)
		)
	r.raise_for_status()
	return r.json()


@frappe.whitelist()
def check_key() -> str:
	"""Ask Azure for its voice list with the saved key, and record what it said."""
	frappe.only_for("System Manager")
	key, region = azure_credentials()
	try:
		voices = list_voices(key, region)
	except requests.RequestException as e:
		frappe.throw(_("Could not reach Azure in region {0}: {1}").format(region, type(e).__name__))
	ours = [v for v in voices if v.get("Locale", "").split("-")[0] in LANGUAGES]
	gulf = [v for v in ours if v.get("Locale") in ("ar-AE", "ar-SA", "ar-KW", "ar-QA", "ar-BH", "ar-OM")]
	status = _("{0}: the key works in {1}. Azure offers {2} voices, {3} in our five languages, {4} of them Gulf Arabic.").format(
		now_datetime().strftime("%Y-%m-%d %H:%M"), region, len(voices), len(ours), len(gulf)
	)
	frappe.db.set_single_value("Speak Settings", "key_status", status)
	return status
