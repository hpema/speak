// The name of the recorded English for a phrase, shared by the page and tools/make-audio.mjs.
// One clip per English text, whatever language it belongs to, so the name comes from the text:
// "en" and an 8-digit FNV-1a hash of it. Changing this renames every English clip.
export function englishText(text) {
	return String(text || "").trim();
}

export function englishClipId(text) {
	const s = englishText(text);
	let h = 0x811c9dc5;
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return "en" + h.toString(16).padStart(8, "0");
}

// What the English voice is given: a slash reads as "or", not as "slash".
export function englishSpoken(text) {
	return englishText(text).replace(/\s*\/\s*/g, ", or ");
}
