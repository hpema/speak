// Progress, tries and speaker checks, kept on the site (speak/api.py).
//
// The page works from its own copy and every change goes into an outbox first.
// The outbox is sent in order and kept in this browser until the site has it, so
// a phone that drops its connection loses nothing; it is sent again on the next
// change, every 30 seconds, and when the page opens. The last copy from the site
// is kept too, so the page still opens with your progress when the site is out of reach.

function readJSON(key, fallback) {
	try {
		const v = JSON.parse(localStorage.getItem(key) || "null");
		return v && typeof v === "object" ? v : fallback;
	} catch (e) {
		return fallback;
	}
}
function writeJSON(key, v) {
	try {
		localStorage.setItem(key, JSON.stringify(v));
		return true;
	} catch (e) {
		return false;
	}
}

// One call to speak.api; resolves its message, throws on a failed request.
export async function callApi(method, args) {
	return call(method, args);
}
async function call(method, args) {
	const r = await fetch("/api/method/speak.api." + method, {
		method: "POST",
		credentials: "same-origin",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
			"X-Frappe-CSRF-Token": (window.frappe && window.frappe.csrf_token) || "",
		},
		body: JSON.stringify(args || {}),
	});
	let body = null;
	try {
		body = await r.json();
	} catch (e) {
		/* not JSON: an error page */
	}
	if (!r.ok) {
		const msg = (body && (body.exception || body._error_message)) || `${r.status} ${r.statusText}`;
		throw new Error(String(msg).split("\n")[0].slice(0, 200));
	}
	return body ? body.message : null;
}

export function makeStore(user, onState) {
	// Keyed by user, so two people on one device keep their own.
	const CACHE = `speak.cache.v1:${user}`;
	const OUT = `speak.outbox.v1:${user}`;
	const state = { progress: {}, checks: {}, attempts: [], sessions: {}, older: {}, goal: [], recogniser: false, sounds: false, from: "none", error: "" };
	let out = readJSON(OUT, []);
	if (!Array.isArray(out)) out = [];
	let sending = null,
		timer = 0,
		lastError = "";

	const status = () => ({ waiting: out.length, error: lastError, from: state.from });
	const tell = () => onState && onState(status());

	function applyLocal(op) {
		if (op.t === "progress") state.progress[op.key] = op.data;
		else if (op.t === "check") state.checks[`${op.lang}:${op.phrase}`] = { s: op.s, note: op.note, sig: op.sig, at: op.at, by: user };
		else if (op.t === "attempt") {
			if (!state.attempts.some((a) => a.cid === op.cid)) state.attempts.push(Object.assign({}, op));
			if (state.attempts.length > 2000) state.attempts.splice(0, state.attempts.length - 2000);
		} else if (op.t === "session") {
			const was = state.sessions[op.sid];
			if (!was || (op.seconds || 0) >= (was.seconds || 0)) state.sessions[op.sid] = { sid: op.sid, day: op.day, start: op.start, end: op.end, seconds: op.seconds, parts: op.parts || {} };
		} else if (op.t === "goal") state.goal = op.list.slice();
	}
	function keepCache() {
		writeJSON(CACHE, { progress: state.progress, checks: state.checks, attempts: state.attempts.slice(-500), sessions: state.sessions, older: state.older, goal: state.goal, recogniser: state.recogniser, sounds: state.sounds });
	}

	async function flush() {
		if (sending) return sending;
		if (!out.length) return;
		sending = (async () => {
			while (out.length) {
				const batch = out.slice(0, 200);
				try {
					await call("sync", { ops: batch });
				} catch (e) {
					lastError = e.message || String(e);
					tell();
					return;
				}
				out.splice(0, batch.length);
				writeJSON(OUT, out);
				lastError = "";
			}
			keepCache();
			tell();
		})().finally(() => {
			sending = null;
		});
		return sending;
	}
	function flushSoon(ms) {
		clearTimeout(timer);
		timer = setTimeout(flush, ms == null ? 800 : ms);
	}
	const every = setInterval(() => out.length && flush(), 30000);

	return {
		state,
		status,
		// Send what is waiting, then read everything back. Falls back to the last copy.
		async boot() {
			await flush();
			try {
				const m = await call("boot");
				state.progress = m.progress || {};
				state.checks = m.checks || {};
				state.attempts = m.attempts || [];
				state.sessions = {};
				(m.sessions || []).forEach((x) => (state.sessions[x.sid] = x));
				state.older = m.older || {};
				state.goal = m.goal || [];
				state.recogniser = !!m.recogniser;
				state.sounds = !!m.sounds;
				state.from = "site";
				keepCache();
			} catch (e) {
				const c = readJSON(CACHE, null);
				if (c) {
					state.progress = c.progress || {};
					state.checks = c.checks || {};
					state.attempts = c.attempts || [];
					state.sessions = c.sessions || {};
					state.older = c.older || {};
					state.goal = c.goal || [];
					state.recogniser = !!c.recogniser;
					state.sounds = !!c.sounds;
				}
				state.from = c ? "cache" : "none";
				lastError = e.message || String(e);
			}
			out.forEach(applyLocal); // not on the site yet: keep them on screen
			tell();
		},
		// op: { t: "progress", key, data } | { t: "attempt", cid, ... } | { t: "check", lang, phrase, s, note, sig, at }
		//   | { t: "session", sid, day, start, end, seconds, parts, dev } | { t: "goal", list: [{ from, min }] }
		push(op, delay) {
			applyLocal(op);
			// Typing a note sends one change per key: keep only the latest for that phrase.
			const last = out[out.length - 1];
			// A growing session is saved every 30 seconds: keep only its latest while it waits.
			if (op.t === "check" && last && last.t === "check" && last.lang === op.lang && last.phrase === op.phrase && !sending) out[out.length - 1] = op;
			else if (op.t === "session" && last && last.t === "session" && last.sid === op.sid && !sending) out[out.length - 1] = op;
			else out.push(op);
			writeJSON(OUT, out);
			tell();
			flushSoon(delay);
		},
		flush,
		destroy() {
			clearTimeout(timer);
			clearInterval(every);
		},
	};
}

export const newId = () =>
	Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join("") + Date.now().toString(36);
