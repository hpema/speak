// Copyright (c) 2026, Hemant Pema and contributors
// For license information, please see license.txt

frappe.ui.form.on("Speak Settings", {
	refresh(frm) {
		// While the audio is being made, keep the status line fresh.
		clearTimeout(frm.__audio_timer);
		if (/^(Making|Queued)/.test(frm.doc.audio_status || "")) {
			frm.__audio_timer = setTimeout(() => !frm.is_dirty() && frm.reload_doc(), 15000);
		}
	},

	async make_audio(frm) {
		if (frm.is_dirty()) await frm.save();
		const r = await frappe.call({ method: "speak.audio.make_audio", freeze: true });
		await frm.reload_doc();
		if (r && r.message) frappe.show_alert({ message: r.message, indicator: "blue" }, 8);
	},

	async check_key(frm) {
		// The check reads the saved key, so save a freshly pasted one first.
		if (frm.is_dirty()) await frm.save();
		const r = await frappe.call({
			method: "speak.speak.doctype.speak_settings.speak_settings.check_key",
			freeze: true,
			freeze_message: __("Asking Azure..."),
		});
		await frm.reload_doc();
		if (r && r.message) frappe.show_alert({ message: r.message, indicator: "green" }, 8);
	},
});
