// The Speak page: phrases, Test me, Listening and Scenes, in five languages.
//
// Moved from the local page (C:\Data\project\gulf-arabic\speak-probe.html, 18 Dec 2026)
// with as few changes as possible. What changed for the desk:
//   - it draws into the island's shadow root, so every query goes through the page's
//     root `R`, and `R` is the scroll container (desk keeps the page box fixed);
//   - progress, tries and speaker checks are saved on the site (store.js, speak/api.py);
//     settings such as voice and speed, and your own recordings, stay on the device;
//   - recorded voices come from /files/speak-audio, made on the server (Speak Settings);
//   - printing opens its own window, since printing desk would print desk.
// Phrase ids never change: checks, progress and recorded audio are keyed on them.

import { LANGS, LESSONS, SCENES } from "../data/index.js";
import CSS from "./style.js";
import { makeStore, newId } from "./store.js";
import { ONE_LISTENER, SILENT_DB, levelWidth, makeMicCheck, meterOf, micErrorText, micPermission, openMic, recognise, recogniserErrorText, SOUND_DB } from "./mic.js";

const AUDIO_BASE = "/files/speak-audio";

const SHELL = `
<header>
  <div class="toprow">
    <nav class="modes" id="modes" aria-label="Modes">
      <button data-mode="phrases">Phrases</button>
      <button data-mode="say">Test me</button>
      <button data-mode="listen">Listening</button>
      <button data-mode="scenes">Scenes</button>
    </nav>
    <button id="optsBtn" aria-expanded="false" title="Language, voice and speed">Gulf Arabic &#9662;</button>
    <button id="micBtn" title="Check the microphone"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg> Mic<i class="dot"></i></button>
    <span class="sync" id="sync"></span>
  </div>
  <div id="opts">
  <div class="controls">
    <label>Learning <select id="learn"></select></label>
    <span class="also" id="also"></span>
  </div>
  <div class="controls">
    <label>Recogniser accent <select id="recLang"></select></label>
    <label>Voice <select id="voice"><option>loading...</option></select></label>
    <label>Speed <input id="rate" type="range" min="0.5" max="1.1" step="0.1" value="0.8"><span id="rateVal">0.8</span></label>
    <label class="only-phrases">Show
      <select id="filter">
        <option value="all">All phrases</option>
        <option value="none">Not checked yet</option>
        <option value="fix">Needs fix</option>
        <option value="ok">Speaker OK</option>
      </select>
    </label>
  </div>
  <div class="status" id="status">Loading your progress...</div>
  </div>
  <nav class="lessons only-phrases" id="lessonNav" aria-label="Lessons"></nav>
</header>

<main>
<div id="phrasesView">
  <div class="note">
    <b>How to use it.</b> Pick the language you are learning at the top, and tick the ones you want to hear beside it.
    Press <b>Listen</b> and follow the highlighted words; tap any word to hear it on its own. <b>Hear all</b> plays the phrase in each language you ticked, one after another.
    Press <b>Say it</b>, speak after the button turns red, then stop talking: it ends by itself.
    <b>Compare</b> plays the voice and then you. The score says whether the machine understood your words, not whether your accent is good.
    When you know a lesson, try it in <b>Test me</b>.
    <span class="one-listener"><br><br><b>On a phone,</b> the microphone serves one listener at a time, so <b>Say it</b> checks your words without recording them.
    Press <b>Record me</b> to record yourself for <b>Play mine</b> and <b>Compare</b>.</span>
    <br><br>
    <b>Nothing heard?</b> Press <b>Mic</b> at the top: it shows the sound coming in and tells you whether the microphone or the recogniser is the problem.
    <br><br>
    <b>The languages are not word for word.</b> Each one says the same thing its own way, and some Gulf phrases have no match elsewhere.
    Hover over a word in the grey rows to see what it means.
    <br><br>
    <b>Checking with a native speaker.</b> I wrote these phrases, and no native speaker has checked them yet, in any of the languages.
    Sit with a speaker of the language you are learning and press <b>Speaker OK</b> or <b>Needs fix</b> on each one, typing what they would say instead.
    Or send them the list with <b>Copy list for the speaker</b>. Each language keeps its own marks. They are saved on this site, so they show on every device you sign in on.
    <br><br>
    <b>What is saved where.</b> Your progress, your tries and the speaker marks are saved on this site. Your voice recordings, and choices such as voice and speed, stay on this device.
  </div>

  <details class="key">
    <summary id="keySum">Sound key</summary>
    <table id="keyTable"></table>
  </details>

  <h2>Checking with a speaker</h2>
  <div class="card tools-card">
    <div class="counts" id="counts"></div>
    <div class="tools" style="margin-top:8px">
      <button id="copySpeaker">Copy list for the speaker</button>
      <button id="copyCheck">Copy check results for Claude</button>
      <button id="printList">Print the list</button>
      <span class="tip" id="toolMsg"></span>
    </div>
  </div>

  <div id="phrases"></div>

  <section id="freeSection">
    <h2>Free talk</h2>
    <div class="card">
      <div class="row">
        <div>
          <div class="en" id="freeText">Say anything and see what the recogniser heard.</div>
          <div class="tip">Try what your speaker says, or test a sound you are unsure of.</div>
        </div>
        <div class="btns">
          <button class="primary" data-act="say" data-id="free">Say it</button>
          <button class="one-listener" data-act="record" data-id="free">Record me</button>
          <button data-act="mine" data-id="free" disabled>Play mine</button>
        </div>
      </div>
      <div class="result" id="res-free"></div>
    </div>
  </section>

  <section id="attemptsSection">
    <h2>Your attempts</h2>
    <div class="card">
      <div class="btns left" style="margin-bottom:8px">
        <button id="copyLog">Copy results</button>
        <span class="tip" id="copyMsg">This visit's tries. Every try is also saved on the site, where Claude can read them.</span>
      </div>
      <table>
        <thead><tr><th>Time</th><th>Accent</th><th>Phrase</th><th>Heard</th><th>Score</th></tr></thead>
        <tbody id="log"></tbody>
      </table>
    </div>
  </section>
</div>
<div id="testView" hidden></div>
<div id="scenesView" hidden></div>
</main>
<div id="micLive" hidden aria-live="polite">
  <span class="livetext"></span>
  <div class="meter"><i></i></div>
  <div class="stages"><span data-s="open">Mic open</span><span data-s="sound">Hears sound</span><span data-s="words">Hears words</span></div>
</div>`;

// Start the page in `hostEl`, an element inside the island's shadow root.
// Returns { destroy }; desk keeps the island alive when you go elsewhere in desk.
export function startSpeak(hostEl, opts = {}) {
	const user = opts.user || (window.frappe && window.frappe.session && window.frappe.session.user) || "Guest";
	const style = document.createElement("style");
	style.textContent = CSS;
	const R = document.createElement("div");
	R.className = "sp mode-phrases";
	R.innerHTML = `<div class="loading">Loading your progress...</div>`;
	hostEl.append(style, R);
	const shadow = R.getRootNode();
	const offs = [];
	const on = (target, type, fn, o) => {
		target.addEventListener(type, fn, o);
		offs.push(() => target.removeEventListener(type, fn, o));
	};
	let dead = false;
	let destroyHooks = [];

	let paintSync = () => {}; // drawn by run(), once the header exists
	const store = makeStore(user, (s) => paintSync(s));

	(async () => {
		const [aud] = await Promise.all([loadManifest(), store.boot()]);
		if (dead) return;
		run(aud);
	})().catch((e) => {
		if (!dead) R.innerHTML = `<div class="loading">The page could not start: ${String(e && e.message ? e.message : e).replace(/</g, "&lt;")}</div>`;
		console.error("speak: start failed", e);
	});


	function run(audioManifest) {
		R.innerHTML = SHELL;
		R.classList.toggle("phone-mic", ONE_LISTENER);

		// ---------- data ----------
		const LANG = {};
		LANGS.forEach((L) => (LANG[L.code] = L));
		const CODES = LANGS.map((L) => L.code);
		const EN = {},
			LESSON_OF = {};
		LESSONS.forEach((g, gi) =>
			g.items.forEach(([id, en]) => {
				EN[id] = en;
				LESSON_OF[id] = gi + 1;
			})
		);
		LANGS.forEach((L) => (L.hasTr = Object.values(L.phrases).some((r) => r[0].split(";").some((s) => (s.split("|")[1] || "").trim()))));

		// One phrase in one language: its words (text, transliteration, meaning), English, tip and accepted variants.
		function makeEntry(code, id, w, en, tip, alt) {
			const words = w.split(";").map((s) => {
				const [t = "", tr = "", gl = ""] = s.split("|").map((x) => x.trim());
				return { t, tr, gl };
			});
			return {
				id, code, words, en: en || EN[id] || "", tip: tip || "", alt: alt || [],
				text: words.map((x) => x.t).join(" "), tr: words.map((x) => x.tr).join(" ").trim(), hasTr: words.some((x) => x.tr),
			};
		}
		const ENTRY = {};
		function entry(code, id) {
			const k = code + ":" + id;
			if (k in ENTRY) return ENTRY[k];
			const r = LANG[code] && LANG[code].phrases[id];
			if (!r) return (ENTRY[k] = null);
			return (ENTRY[k] = makeEntry(code, id, r[0], r[1], r[2], r[3]));
		}
		// A scene line: a phrase from the bank, or the scene's own words.
		function sceneEntry(s, i) {
			const st = s.steps[i],
				ref = st.you || st.them;
			if (!ref.includes("|")) return entry(s.code, ref);
			const id = `scene-${s.id}-${i}`,
				k = s.code + ":" + id;
			return ENTRY[k] || (ENTRY[k] = makeEntry(s.code, id, ref, st.en, st.tip, []));
		}

		const $ = (s) => R.querySelector(s);
		const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
		// Edge's recogniser wrote English for Arabic speech in every test on 18 Dec 2026, whatever accent was asked for.
		const IS_EDGE = /\bEdg\//.test(navigator.userAgent);
		const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
		function readJSON(key, fallback) {
			try {
				const v = JSON.parse(localStorage.getItem(key) || "null");
				return v && typeof v === "object" ? v : fallback;
			} catch (e) {
				return fallback;
			}
		}
		function esc(s) {
			return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
		}
		function shuffle(a) {
			for (let i = a.length - 1; i > 0; i--) {
				const j = Math.floor(Math.random() * (i + 1));
				[a[i], a[j]] = [a[j], a[i]];
			}
			return a;
		}
		const pad = (n) => String(n).padStart(2, "0");
		const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
		const today = () => dayOf(new Date());
		const addDays = (n) => {
			const d = new Date();
			d.setDate(d.getDate() + n);
			return dayOf(d);
		};
		// The page is on screen: desk keeps it mounted, hidden, after you go elsewhere.
		const visible = () => R.isConnected && R.getClientRects().length > 0;
		const tell = (msg) => (window.frappe && window.frappe.msgprint ? window.frappe.msgprint(msg) : alert(msg));

		// ---------- settings (saved on this device) ----------
		const SET_KEY = "speak.settings.v1";
		const S = Object.assign(
			{ learn: "ar", also: ["hi", "gu"], rec: {}, voice: {}, rate: 0.8, mode: "phrases", speakPrompt: false, roundSize: 10, ticks: {}, lastCopy: "" },
			readJSON(SET_KEY, {})
		);
		if (!LANG[S.learn]) S.learn = "ar";
		if (!["phrases", "say", "listen", "scenes"].includes(S.mode)) S.mode = "phrases";
		S.also = (Array.isArray(S.also) ? S.also : []).filter((c) => LANG[c]);
		S.rec = S.rec || {};
		S.voice = S.voice || {};
		S.ticks = S.ticks || {};
		function saveSettings() {
			try {
				localStorage.setItem(SET_KEY, JSON.stringify(S));
			} catch (e) {
				/* private mode: settings last this visit */
			}
		}

		// ---------- recorded voices: /files/speak-audio/manifest.json and <voice>/<id>.mp3 ----------
		const AUD = audioManifest && Array.isArray(audioManifest.voices) ? audioManifest : { voices: [], clips: {} };
		AUD.clips = AUD.clips || {};
		const FILE_VOICES = {}; // language code -> recorded voices, the default first
		AUD.voices.forEach((v) => (FILE_VOICES[v.code] = FILE_VOICES[v.code] || []).push(v));
		const FILE = "file:"; // S.voice[code] = "file:<voice id>" picks a recorded voice
		// The first time a language has recorded voices, they become its voice. Later picks are kept.
		S.fileSeen = S.fileSeen || {};
		Object.keys(FILE_VOICES).forEach((c) => {
			if (!S.fileSeen[c]) {
				S.voice[c] = FILE + FILE_VOICES[c][0].id;
				S.fileSeen[c] = true;
			}
		});
		saveSettings();
		const L0 = () => LANG[S.learn];
		const alsoCodes = () => CODES.filter((c) => c !== S.learn && S.also.includes(c));

		let VOICES = {}; // language code (and "en") -> voices, best first
		let stream = null;
		// The Microphone check box, behind the Mic button. Its dot shows the permission.
		const MIC = makeMicCheck(R, {
			lang: () => $("#recLang").value,
			example: () => {
				const p = entry(S.learn, "g1");
				return { text: p.text, tr: p.hasTr ? p.tr : "", dir: L0().dir };
			},
			before: () => {
				stopSpeech();
				releaseMic();
			},
			report: (r) => reportMic(r),
			copy: (text, el) => copyText(text, el, "Copied. Paste it into the chat with Claude."),
			onPermission: (perm, forgot) => {
				const b = $("#micBtn");
				b.dataset.perm = forgot ? "forgot" : perm;
				b.title = { granted: "Microphone allowed. Press to check it.", denied: "Microphone blocked. Press to see how to allow it." }[perm] || "Check the microphone";
			},
		});
		function openMicCheck() {
			if (busy) return;
			MIC.open();
		}
		const myAudio = {}; // "language:id" -> blob URL of this session's latest recording
		const recKey = (id) => S.learn + ":" + id;
		let busy = false;

		// ---------- speaker checks (saved on the site, shared) ----------
		const VET = store.state.checks; // "ar:g1" -> { s, note, sig, at, by }
		const vk = (p) => `${p.code}:${p.id}`;
		const sig = (p) => p.words.map((w) => `${w.t}|${w.tr}|${w.gl}`).join(";") + "#" + p.en;
		function vetOf(p) {
			const v = VET[vk(p)];
			if (!v) return { s: "none", note: "" };
			if (v.sig !== sig(p)) return { s: "none", note: v.note || "", changed: true };
			return v;
		}
		function saveVet(p, patch, delay) {
			const cur = vetOf(p);
			const v = { s: cur.s, note: cur.note || "", ...patch, sig: sig(p), at: new Date().toISOString() };
			store.push({ t: "check", lang: p.code, phrase: p.id, s: v.s, note: v.note, sig: v.sig, at: v.at }, delay);
		}

		// ---------- test progress: steps of 1, 3, 7 and 21 days ----------
		// Key "say:ar:g1" (Test me) or "listen:ar:g1" (Listening): { lv, due, n, ok, last }.
		// A phrase is learned at lv 3 (said right on three separate days); a lesson when 80% of it is learned.
		const PROG = store.state.progress;
		const STEPS = [1, 3, 7, 21];
		function progOf(kind, code, id) {
			return PROG[`${kind}:${code}:${id}`] || null;
		}
		function applyVerdict(kind, code, id, verdict) {
			const k = `${kind}:${code}:${id}`;
			const p = Object.assign({ lv: 0, due: "", n: 0, ok: 0 }, PROG[k] || {});
			const isDue = !p.due || p.due <= today();
			p.n++;
			p.last = new Date().toISOString();
			if (verdict === "got") {
				p.ok++;
				if (isDue) {
					p.lv = Math.min(p.lv + 1, STEPS.length);
					p.due = addDays(STEPS[p.lv - 1]);
				}
			} else if (verdict === "close") {
				if (isDue) p.due = addDays(1);
			} else {
				p.lv = 0;
				p.due = addDays(1);
			}
			store.push({ t: "progress", key: k, data: p });
		}
		function stats(kind, code, ids) {
			const t = today();
			let learned = 0,
				due = 0,
				started = 0;
			ids.forEach((id) => {
				const p = progOf(kind, code, id);
				if (!p) return;
				started++;
				if (p.lv >= 3) learned++;
				if (p.due && p.due <= t) due++;
			});
			return { total: ids.length, learned, due, started, fresh: ids.length - started };
		}
		const lessonIds = (gi, code) => LESSONS[gi].items.map((x) => x[0]).filter((id) => entry(code, id));

		// ---------- attempts log (saved on the site, so Claude can read the pattern) ----------
		const ATT = store.state.attempts;
		function logAttempt(a) {
			store.push({ t: "attempt", cid: newId(), at: new Date().toISOString(), acc: $("#recLang").value, dev: navigator.userAgent, ...a });
		}
		function attemptsText(list) {
			const v = voiceFor(S.learn),
				fv = fileVoiceFor(S.learn);
			const lines = [
				`Browser: ${navigator.userAgent}`,
				`Voice: ${fv ? fileVoiceLabel(fv) : v ? v.name + " (" + v.lang + ")" : "none"}`,
				`Recogniser check: ${Object.entries(REC_AVAIL).map(([k, r]) => k + " " + r).join(", ") || "not available in this browser"}`,
				"",
			];
			list.forEach((a) => {
				const p = entry(a.code, a.id);
				const d = new Date(a.at);
				const what = p ? `${a.id} ${p.en} = ${p.text}${p.hasTr ? " (" + p.tr + ")" : ""}` : a.id;
				lines.push(
					`${dayOf(d)} ${pad(d.getHours())}:${pad(d.getMinutes())} | ${a.code} ${a.acc || ""} | ${a.kind}${a.scene ? ":" + a.scene : ""} | ${what} | heard: ${a.heard || "-"}${a.wrong ? " [listened as English]" : ""} | ${a.pct == null ? "-" : a.pct + "%"} | ${a.verdict || "-"}`
				);
			});
			return lines.join("\n");
		}

		// ---------- your recordings: first and latest try per phrase, kept on this device ----------
		const REC_DB = (() => {
			let dbp = null;
			const open = () =>
				dbp ||
				(dbp = new Promise((res, rej) => {
					if (!window.indexedDB) return rej(new Error("no IndexedDB"));
					const r = indexedDB.open("speak", 1);
					r.onupgradeneeded = () => r.result.createObjectStore("rec");
					r.onsuccess = () => res(r.result);
					r.onerror = () => rej(r.error);
				}));
			const runTx = (mode, fn) =>
				open().then(
					(db) =>
						new Promise((res, rej) => {
							const t = db.transaction("rec", mode),
								req = fn(t.objectStore("rec"));
							t.oncomplete = () => res(req && req.result);
							t.onerror = () => rej(t.error);
						})
				);
			return {
				get: (k) => runTx("readonly", (s) => s.get(k)),
				put: (k, v) => runTx("readwrite", (s) => s.put(v, k)),
				keys: () => runTx("readonly", (s) => s.getAllKeys()),
			};
		})();
		const REC_KEYS = new Set();
		async function saveRecording(code, id, blob) {
			if (!blob || !blob.size || id === "free") return;
			const k = `${code}:${id}`,
				now = new Date().toISOString();
			try {
				const old = await REC_DB.get(k);
				await REC_DB.put(k, { first: old ? old.first : blob, firstAt: old ? old.firstAt : now, latest: blob, latestAt: now });
				REC_KEYS.add(k);
			} catch (e) {
				/* storage refused: the recording still plays this session */
			}
		}
		async function storedUrl(code, id, which) {
			try {
				const r = await REC_DB.get(`${code}:${id}`);
				return r && r[which] ? { url: URL.createObjectURL(r[which]), at: r[which + "At"], same: r.firstAt === r.latestAt } : null;
			} catch (e) {
				return null;
			}
		}
		let currentAudio = null;
		function playUrl(url) {
			return new Promise((res) => {
				if (currentAudio) currentAudio.pause();
				const a = (currentAudio = new Audio(url));
				a.onended = a.onerror = a.onpause = () => res();
				a.play().catch(() => res());
			});
		}

		// ---------- header controls ----------
		function renderControls() {
			$("#learn").innerHTML = LANGS.map((L) => `<option value="${L.code}">${esc(L.name)}</option>`).join("");
			$("#also").innerHTML =
				`<span>Also hear</span>` + LANGS.map((L) => `<label data-code="${L.code}"><input type="checkbox" value="${L.code}"> ${esc(L.name)}</label>`).join("");
			$("#rate").value = S.rate;
			$("#rateVal").textContent = (+S.rate).toFixed(1);
		}
		function paintControls() {
			const L = L0();
			$("#learn").value = L.code;
			$("#also")
				.querySelectorAll("label[data-code]")
				.forEach((l) => {
					l.style.display = l.dataset.code === L.code ? "none" : "";
					l.querySelector("input").checked = S.also.includes(l.dataset.code);
				});
			const rec = $("#recLang");
			rec.innerHTML = L.locales.map(([loc, name]) => `<option value="${loc}">${esc(name)} (${loc})</option>`).join("");
			rec.value = L.locales.some((x) => x[0] === S.rec[L.code]) ? S.rec[L.code] : L.locales[0][0];
			$("#keySum").textContent = L.hasTr ? `Sound key: how to read the ${L.short} transliteration` : `Sound key: ${L.short} sounds`;
			$("#keyTable").innerHTML = L.key.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join("");
			$("#freeText").textContent = `Say anything in ${L.name} and see what the recogniser heard.`;
			$("#optsBtn").innerHTML = `${esc(L.name)} &#9662;`;
			R.querySelectorAll('[data-id="free"][data-act="mine"]').forEach((b) => (b.disabled = !myAudio[recKey("free")]));
			$("#modes")
				.querySelectorAll("button")
				.forEach((b) => b.classList.toggle("active", b.dataset.mode === S.mode));
			renderVoiceSelect();
			checkRecogniser();
		}

		// ---------- render the phrase list ----------
		function sameMeaning(a, b) {
			const f = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
			return f(a) === f(b);
		}
		function mainBlock(p) {
			const L = LANG[p.code];
			const chips =
				p.words.length > 1 || !sameMeaning(p.words[0].gl, p.en)
					? `<div class="wbw">${p.words.map((w, i) => `<span class="w chip" data-i="${i}"><b>${esc(w.tr || w.t)}</b> ${esc(w.gl)}</span>`).join("")}</div>`
					: "";
			return `<div class="blk" data-lang="${p.code}">
      <div class="tgt" dir="${L.dir}" lang="${p.code}">${p.words.map((w, i) => `<span class="w" data-i="${i}">${esc(w.t)}</span>`).join(" ")}</div>
      ${p.hasTr ? `<div class="trl">${p.words.map((w, i) => `<span class="w" data-i="${i}">${esc(w.tr)}</span>`).join(" ")}</div>` : ""}
      <div class="en">${esc(p.en)}</div>
      ${chips}
      ${p.tip ? `<div class="tip">${esc(p.tip)}</div>` : ""}
    </div>`;
		}
		function otherRow(code, id, mainEn) {
			const L = LANG[code],
				p = entry(code, id);
			if (!p) return `<div class="other none" data-lang="${code}"><span class="badge">${esc(L.short)}</span><span class="tip">no direct equivalent</span></div>`;
			const span = (key) => p.words.map((w, i) => `<span class="w" data-i="${i}" title="${esc(w.gl)}">${esc(w[key])}</span>`).join(" ");
			return `<div class="other" data-lang="${code}"${p.tip ? ` title="${esc(p.tip)}"` : ""}>
      <span class="badge">${esc(L.short)}</span>
      <button class="hear" data-act="hear" data-id="${id}" data-lang="${code}" title="Hear it in ${esc(L.name)}">&#9654;</button>
      <span class="otxt" dir="${L.dir}" lang="${code}">${span("t")}</span>
      ${p.hasTr ? `<span class="otr">${span("tr")}</span>` : ""}
      ${sameMeaning(p.en, mainEn) ? "" : `<span class="oen">${esc(p.en)}</span>`}
    </div>`;
		}
		function othersBlock(id, mainEn) {
			const rows = alsoCodes()
				.map((c) => otherRow(c, id, mainEn))
				.join("");
			return rows ? `<div class="others">${rows}</div>` : "";
		}
		function renderPhrases() {
			const root = $("#phrases");
			root.innerHTML = "";
			const L = L0(),
				also = alsoCodes();
			LESSONS.forEach((g, gi) => {
				const n = gi + 1;
				const sec = document.createElement("section");
				sec.className = "group";
				sec.id = `lesson-${n}`;
				let intro = L.intros && L.intros[n] ? `<p class="intro">${esc(L.intros[n])}</p>` : "";
				also.forEach((c) => {
					const t = LANG[c].intros && LANG[c].intros[n];
					if (t) intro += `<p class="intro also-intro"><b>${esc(LANG[c].short)}:</b> ${esc(t)}</p>`;
				});
				sec.innerHTML = `<h2>Lesson ${n} - ${esc(g.name)}</h2>${intro}`;
				g.items.forEach(([id, en]) => {
					const p = entry(L.code, id);
					const anyOther = also.some((c) => entry(c, id));
					if (!p && !anyOther) return; // nothing to show in any language picked
					const others = othersBlock(id, p ? p.en : en);
					const hearAll = anyOther ? `<button data-act="all" data-id="${id}">Hear all</button>` : "";
					const c = document.createElement("div");
					c.className = "card phrase" + (p ? "" : " missing");
					c.dataset.pid = id;
					if (p) {
						const mine = hasMine(id);
						c.innerHTML = `
          <div class="row">
            ${mainBlock(p)}
            <div class="btns">
              <button data-act="listen" data-id="${id}">Listen</button>
              <button class="primary" data-act="say" data-id="${id}">Say it</button>
              <button class="one-listener" data-act="record" data-id="${id}">Record me</button>
              <button data-act="mine" data-id="${id}"${mine ? "" : " disabled"}>Play mine</button>
              <button data-act="compare" data-id="${id}"${mine ? "" : " disabled"}>Compare</button>
              ${hearAll}
            </div>
          </div>
          ${others}
          <div class="result" id="res-${id}"></div>
          <div class="vet">
            <span class="vstat"></span>
            <button data-vet="ok" data-id="${id}">Speaker OK</button>
            <button data-vet="fix" data-id="${id}">Needs fix</button>
            <input class="vnote" data-id="${id}" placeholder="What the speaker would say instead, or a note">
          </div>`;
						paintVet(p, c);
					} else {
						c.innerHTML = `
          <div class="row">
            <div><div class="en">${esc(en)}</div><div class="tip">${esc(L.name)} has no set phrase for this one.</div></div>
            <div class="btns">${hearAll}</div>
          </div>
          ${others}`;
					}
					sec.appendChild(c);
				});
				root.appendChild(sec);
			});
		}
		const hasMine = (id) => !!myAudio[recKey(id)] || REC_KEYS.has(recKey(id));
		function refreshMineButtons() {
			$("#phrasesView")
				.querySelectorAll('[data-act="mine"], [data-act="compare"]')
				.forEach((b) => {
					if (b.dataset.id !== "free") b.disabled = !hasMine(b.dataset.id);
				});
		}
		// The view on screen: highlighting and word taps look for phrases only there.
		function viewRoot() {
			return S.mode === "phrases" ? $("#phrasesView") : S.mode === "scenes" ? $("#scenesView") : $("#testView");
		}
		function cardOf(id) {
			return viewRoot().querySelector(`.phrase[data-pid="${id}"]`);
		}
		function paintVet(p, card) {
			const c = card || $("#phrasesView").querySelector(`.phrase[data-pid="${p.id}"]`);
			if (!c || !c.querySelector(".vet")) return;
			const v = vetOf(p);
			c.classList.toggle("v-ok", v.s === "ok");
			c.classList.toggle("v-fix", v.s === "fix");
			c.querySelector('[data-vet="ok"]').className = v.s === "ok" ? "sel-ok" : "";
			c.querySelector('[data-vet="fix"]').className = v.s === "fix" ? "sel-fix" : "";
			c.querySelector(".vstat").textContent = v.s === "ok" ? "Speaker OK" : v.s === "fix" ? "Needs fix" : v.changed ? "Changed since checked" : "Not checked";
			const inp = c.querySelector(".vnote");
			if (shadow.activeElement !== inp) inp.value = v.note || "";
		}
		function updateCounts() {
			let ok = 0,
				fix = 0,
				none = 0;
			LESSONS.forEach((g) =>
				g.items.forEach(([id]) => {
					const p = entry(S.learn, id);
					if (!p) return;
					const s = vetOf(p).s;
					s === "ok" ? ok++ : s === "fix" ? fix++ : none++;
				})
			);
			$("#counts").innerHTML = `${esc(L0().name)}, checked by a native speaker: <b style="color:var(--good)">${ok} OK</b> &middot; <b style="color:var(--mid)">${fix} need a fix</b> &middot; ${none} not checked yet, of ${ok + fix + none} phrases.`;
		}
		function applyFilter() {
			const f = $("#filter").value;
			R.querySelectorAll("section.group").forEach((sec) => {
				let shown = 0,
					phrases = 0;
				sec.querySelectorAll(".phrase").forEach((c) => {
					const p = entry(S.learn, c.dataset.pid);
					const show = f === "all" || (!!p && vetOf(p).s === f);
					c.style.display = show ? "" : "none";
					if (show) shown++;
					if (show && p) phrases++;
				});
				sec.style.display = shown ? "" : "none";
				const b = R.querySelector(`#lessonNav [data-lesson="${sec.id}"]`);
				if (b) {
					b.disabled = !shown;
					b.querySelector(".cnt").textContent = phrases;
					const due = stats("say", S.learn, lessonIds(+sec.id.split("-")[1] - 1, S.learn)).due;
					b.querySelector(".due").textContent = due ? `${due} due` : "";
					b.title =
						`${phrases} ${L0().name} phrase${phrases === 1 ? "" : "s"}` +
						(f === "all" ? "" : ` (${$("#filter").selectedOptions[0].text.toLowerCase()})`) +
						(due ? `, ${due} due for Test me today` : "");
				}
			});
			spy();
		}

		// ---------- lesson buttons in the banner ----------
		function renderNav() {
			const nav = $("#lessonNav");
			LESSONS.forEach((g, gi) => {
				const b = document.createElement("button");
				b.dataset.lesson = `lesson-${gi + 1}`;
				b.innerHTML = `${gi + 1} ${esc(g.name)}<span class="cnt"></span><span class="due"></span>`;
				nav.appendChild(b);
			});
			nav.onclick = (e) => {
				const b = e.target.closest("button[data-lesson]");
				if (!b) return;
				const sec = R.querySelector("#" + b.dataset.lesson);
				sec.scrollIntoView({ behavior: "smooth", block: "start" });
				markLesson(b.dataset.lesson);
				// Text in a new script can load its font during a long scroll and move the
				// lesson a little: once the scroll ends, put the heading back under the banner.
				const settle = () => {
					R.removeEventListener("scrollend", settle);
					const off = sec.getBoundingClientRect().top - (R.getBoundingClientRect().top + head().offsetHeight + 8);
					if (Math.abs(off) > 2) R.scrollBy(0, off);
				};
				R.addEventListener("scrollend", settle);
			};
		}
		const head = () => R.querySelector("header");
		function setHeadHeight() {
			R.style.setProperty("--head-h", head().offsetHeight + "px");
		}
		let activeLesson = null;
		function markLesson(id) {
			if (id === activeLesson) return;
			activeLesson = id;
			const nav = $("#lessonNav");
			nav.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.lesson === id));
			const b = nav.querySelector(`[data-lesson="${id}"]`);
			if (b && (b.offsetLeft < nav.scrollLeft || b.offsetLeft + b.offsetWidth > nav.scrollLeft + nav.clientWidth)) {
				nav.scrollLeft = b.offsetLeft - 24;
			}
		}
		// The lesson whose heading has passed under the banner is the one being read.
		function spy() {
			if (S.mode !== "phrases" || !visible()) return;
			const line = R.getBoundingClientRect().top + head().offsetHeight + 24;
			let current = null;
			R.querySelectorAll("section.group").forEach((sec) => {
				if (sec.style.display === "none") return;
				if (!current || sec.getBoundingClientRect().top <= line) current = sec.id;
			});
			if (current) markLesson(current);
		}
		let spyQueued = false;
		on(
			R,
			"scroll",
			() => {
				if (spyQueued) return;
				spyQueued = true;
				requestAnimationFrame(() => {
					spyQueued = false;
					spy();
				});
			},
			{ passive: true }
		);
		on(window, "resize", () => {
			if (!visible()) return;
			setHeadHeight();
			spy();
		});

		// Keep the phrase you were reading in place when the cards are drawn again.
		function captureAnchor() {
			if (S.mode !== "phrases" || R.scrollTop < 5) return null;
			const line = R.getBoundingClientRect().top + head().offsetHeight;
			for (const c of $("#phrasesView").querySelectorAll(".phrase")) {
				if (c.style.display === "none") continue;
				const r = c.getBoundingClientRect();
				if (r.bottom > line) return { id: c.dataset.pid, top: r.top };
			}
			return null;
		}
		function restoreAnchor(a) {
			if (!a) return;
			const c = cardOf(a.id);
			if (c && c.style.display !== "none") R.scrollBy(0, c.getBoundingClientRect().top - a.top);
		}
		function redraw() {
			const a = captureAnchor();
			stopSpeech();
			paintControls();
			renderPhrases();
			updateCounts();
			updateStatus();
			applyFilter();
			showMode(true);
			setHeadHeight();
			restoreAnchor(a);
			spy();
		}

		// ---------- highlighting ----------
		function clearHighlights() {
			R.querySelectorAll(".w.on").forEach((e) => e.classList.remove("on"));
		}
		function highlight(id, code, i) {
			const c = cardOf(id);
			if (!c) return;
			c.querySelectorAll(`[data-lang="${code}"] .w`).forEach((el) => el.classList.toggle("on", +el.dataset.i === i));
		}

		// ---------- voices ----------
		function loadVoices() {
			const all = window.speechSynthesis ? speechSynthesis.getVoices() : [];
			VOICES = {};
			const sortFor = (prefs, base) => {
				const pref = prefs.map((x) => x.toLowerCase());
				const rank = (v) => {
					const i = pref.indexOf(v.lang.toLowerCase().replace("_", "-"));
					return (i === -1 ? 10 : i) + (/natural|online/i.test(v.name) ? 0 : 0.5);
				};
				return all.filter((v) => v.lang && v.lang.toLowerCase().split(/[-_]/)[0] === base).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
			};
			LANGS.forEach((L) => (VOICES[L.code] = sortFor(L.locales.map((x) => x[0]), L.voiceLang)));
			VOICES.en = sortFor(["en-GB", "en-US", "en-AU", "en-IE", "en-ZA"], "en");
			renderVoiceSelect();
			updateStatus();
		}
		function voiceFor(code) {
			const list = VOICES[code] || [];
			return list.find((v) => v.name === S.voice[code]) || list[0] || null;
		}
		// The recorded voice to use for a language, or null to use the browser's voice.
		function fileVoiceFor(code) {
			const files = FILE_VOICES[code] || [],
				want = S.voice[code] || "";
			if (!files.length) return null;
			if (want.startsWith(FILE)) return files.find((v) => FILE + v.id === want) || files[0];
			// A browser voice was picked: use it while this browser has it, else the recorded voice.
			return (VOICES[code] || []).some((v) => v.name === want) ? null : files[0];
		}
		// The clip for a phrase: from the chosen recorded voice, or with other = true from a second one
		// (a scene's other person). Only a clip whose words match the phrase today counts.
		function clipFor(p, other) {
			const files = FILE_VOICES[p.code] || [];
			let v = fileVoiceFor(p.code);
			if (!v) return null;
			if (other) v = files.find((x) => x.id !== v.id) || v;
			const fits = (x) => {
				const c = AUD.clips[x.id] && AUD.clips[x.id][p.id];
				return c && c.t === p.text ? c : null;
			};
			const pick = [v, ...files.filter((x) => x !== v)].find(fits);
			if (!pick) return null;
			const c = fits(pick);
			return {
				v: pick,
				c,
				url: `${AUDIO_BASE}/${encodeURIComponent(pick.id)}/${encodeURIComponent(p.id)}.${pick.ext || "mp3"}${c.h ? "?v=" + encodeURIComponent(c.h) : ""}`,
			};
		}
		function fileVoiceLabel(v) {
			return `${v.name} (${v.place}, ${String(v.gender || "").toLowerCase()}) - recorded`;
		}
		function renderVoiceSelect() {
			const L = L0(),
				list = VOICES[L.code] || [],
				files = FILE_VOICES[L.code] || [],
				sel = $("#voice");
			if (!list.length && !files.length) {
				sel.innerHTML = `<option value="">No ${esc(L.short)} voice found</option>`;
				return;
			}
			const rec = files.map((v) => `<option value="${esc(FILE + v.id)}">${esc(fileVoiceLabel(v))}</option>`).join("");
			const br = list.map((v) => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join("");
			sel.innerHTML = files.length ? `<optgroup label="Recorded: plays in any browser">${rec}</optgroup>` + (br ? `<optgroup label="This browser's voices">${br}</optgroup>` : "") : br;
			const fv = fileVoiceFor(L.code);
			sel.value = fv ? FILE + fv.id : voiceFor(L.code).name;
		}

		// Speak a list of words as one utterance and report which word is being spoken.
		// Uses the voice's word events; if the voice sends none, steps through the words on an estimate.
		let speakToken = 0;
		function speakWords(words, onWord, code, rateOverride) {
			return new Promise((resolve) => {
				if (!window.speechSynthesis) return resolve();
				const token = ++speakToken;
				speechSynthesis.cancel();
				clearHighlights();
				const text = words.join(" ");
				const starts = [];
				let pos = 0;
				words.forEach((w) => {
					starts.push(pos);
					pos += w.length + 1;
				});
				const u = new SpeechSynthesisUtterance(text);
				const v = voiceFor(code);
				if (v) {
					u.voice = v;
					u.lang = v.lang;
				} else {
					u.lang = LANG[code] ? LANG[code].locales[0][0] : "en-GB";
				}
				const rate = rateOverride || +$("#rate").value;
				u.rate = rate;
				let gotBoundary = false;
				const timers = [];
				const stopTimers = () => {
					timers.forEach(clearTimeout);
					timers.length = 0;
				};
				const live = () => token === speakToken;
				u.onstart = () => {
					if (!live()) return;
					onWord(0);
					let t = 0;
					words.forEach((w, i) => {
						if (i > 0)
							timers.push(
								setTimeout(() => {
									if (live() && !gotBoundary) onWord(i);
								}, t)
							);
						t += ((w.length + 2) * 85) / rate;
					});
				};
				u.onboundary = (e) => {
					if (!live() || (e.name && e.name !== "word")) return;
					if (!gotBoundary) {
						gotBoundary = true;
						stopTimers();
					}
					let i = 0;
					while (i + 1 < starts.length && starts[i + 1] <= e.charIndex) i++;
					onWord(i);
				};
				const finish = () => {
					stopTimers();
					if (live()) onWord(-1);
					resolve();
				};
				u.onend = finish;
				u.onerror = finish;
				speechSynthesis.speak(u);
			});
		}
		// Play a recorded clip, lighting each word as it is said. seg = [from, to, word] plays one word.
		// Resolves true once it played, false if the file would not play (then the browser voice is used).
		function playClip(k, onWord, rate, seg) {
			return new Promise((resolve) => {
				const token = ++speakToken;
				if (window.speechSynthesis) speechSynthesis.cancel();
				clearHighlights();
				if (currentAudio) currentAudio.pause();
				const a = (currentAudio = new Audio(k.url));
				a.preservesPitch = true;
				a.defaultPlaybackRate = a.playbackRate = rate;
				const w = k.c.w || [];
				let raf = 0,
					last = null,
					started = false,
					done = false;
				const live = () => token === speakToken && currentAudio === a;
				const tick = () => {
					if (done || !live()) return;
					const t = a.currentTime;
					if (seg && t >= seg[1]) {
						a.pause();
						return;
					}
					let i = seg ? seg[2] : 0;
					if (!seg) for (let j = 0; j < w.length; j++) if (w[j] && t >= w[j][0] - 0.03) i = j;
					if (i !== last) {
						last = i;
						onWord(i);
					}
					raf = requestAnimationFrame(tick);
				};
				const finish = (ok) => {
					if (done) return;
					done = true;
					cancelAnimationFrame(raf);
					if (ok && token === speakToken) onWord(-1);
					resolve(ok);
				};
				a.onplaying = () => {
					started = true;
					cancelAnimationFrame(raf);
					raf = requestAnimationFrame(tick);
				};
				a.onended = a.onpause = () => finish(true);
				a.onerror = () => finish(started);
				if (seg) a.currentTime = seg[0];
				a.play().catch(() => finish(started));
			});
		}
		async function speakPhrase(p, rate, other) {
			const k = clipFor(p, other),
				onWord = (i) => highlight(p.id, p.code, i);
			if (k && (await playClip(k, onWord, rate || +$("#rate").value))) return;
			return speakWords(
				p.words.map((w) => w.t),
				onWord,
				p.code,
				rate
			);
		}
		async function speakWord(p, i) {
			const k = clipFor(p),
				onWord = (j) => highlight(p.id, p.code, j === -1 ? -1 : i);
			const span = k && k.c.w && k.c.w[i];
			if (span && (await playClip(k, onWord, +$("#rate").value, [Math.max(0, span[0] - 0.04), span[1] + 0.06, i]))) return;
			return speakWords([p.words[i].t], onWord, p.code);
		}
		function speakEnglish(text) {
			return speakWords(text.split(/\s+/), () => {}, "en", 1);
		}

		// Hear all: the language you are learning first, then each one ticked, with a short gap.
		let chain = 0;
		function stopSpeech() {
			chain++;
			speakToken++;
			if (window.speechSynthesis) speechSynthesis.cancel();
			clearHighlights();
			if (currentAudio) currentAudio.pause();
		}
		async function hearAll(id) {
			const my = ++chain;
			const codes = [S.learn, ...alsoCodes()].filter((c) => entry(c, id));
			for (let k = 0; k < codes.length; k++) {
				if (k) await sleep(350);
				if (my !== chain) return;
				await speakPhrase(entry(codes[k], id));
				if (my !== chain) return;
			}
		}

		// ---------- status ----------
		const REC_AVAIL = {}; // locale -> what the browser says about recognising it
		function checkRecogniser() {
			const loc = $("#recLang").value;
			if (!SR || typeof SR.available !== "function" || loc in REC_AVAIL) return;
			REC_AVAIL[loc] = "checking";
			Promise.resolve(SR.available({ langs: [loc], processLocally: false }))
				.then((r) => {
					REC_AVAIL[loc] = String(r);
					updateStatus();
				})
				.catch((e) => {
					REC_AVAIL[loc] = "error " + e.name;
					updateStatus();
				});
		}
		function updateStatus() {
			if (dead) return;
			const parts = [];
			let missing = false;
			[S.learn, ...alsoCodes()].forEach((c) => {
				const L = LANG[c],
					list = VOICES[c] || [],
					n = list.length,
					fv = fileVoiceFor(c);
				if (fv) {
					// Phrases whose words changed since the audio was made fall back to the browser's voice.
					const ids = Object.keys(L.phrases),
						have = ids.filter((id) => clipFor(entry(c, id))).length;
					parts.push(
						`<b class="ok">${esc(L.short)}: recorded voice${(FILE_VOICES[c] || []).length > 1 ? "s" : ""}</b>` +
							(have < ids.length ? ` <b class="no">(${have} of ${ids.length} phrases)</b>` : "")
					);
					return;
				}
				if (!n) {
					missing = true;
					parts.push(`<b class="no">${esc(L.short)}: no voice</b>`);
					return;
				}
				let s = `<b class="ok">${esc(L.short)}: ${n} voice${n > 1 ? "s" : ""}</b>`;
				if (c === "ar") s += `, ${list.filter((v) => L.locales.some((x) => x[0].toLowerCase() === v.lang.toLowerCase())).length} of them Gulf`;
				parts.push(s);
			});
			if (missing) parts.push(`Edge has online voices for all five languages`);
			if (!SR) parts.push(`<b class="no">no speech recognition in this browser</b> (recording still works; try Chrome)`);
			else if (IS_EDGE && S.learn !== "fr" && S.learn !== "es") parts.push(`<b class="no">Edge's recogniser only writes English: use Chrome for Say it</b>`);
			else {
				const loc = $("#recLang").value,
					r = REC_AVAIL[loc];
				parts.push(
					r && r !== "checking"
						? r === "unavailable"
							? `<b class="no">recogniser says ${loc} is unavailable</b>`
							: `<b class="ok">recogniser: ${esc(loc)} ${esc(r)}</b>`
						: `<b class="ok">speech recognition available</b>`
				);
			}
			parts.push(window.MediaRecorder ? `<b class="ok">recording available</b>` : `<b class="no">no recording</b>`);
			$("#status").innerHTML = parts.join(" &middot; ");
		}
		paintSync = (s) => {
			const el = R.querySelector("#sync");
			if (!el) return;
			let text = "",
				bad = false;
			if (s.waiting && s.error) {
				text = `${s.waiting} change${s.waiting === 1 ? "" : "s"} not saved on the site yet (${s.error}). Kept on this device; it tries again by itself.`;
				bad = true;
			} else if (s.waiting) text = "Saving...";
			else if (s.from === "cache") {
				text = `The site is out of reach: showing your last saved copy (${s.error}).`;
				bad = true;
			} else if (s.from === "site") text = "Saved on the site";
			el.textContent = text;
			el.classList.toggle("bad", bad);
		};

		// ---------- text matching ----------
		function normArabic(s) {
			return (s || "")
				.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)) // Arabic-Indic digits
				.replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0)) // Persian digits
				.replace(/[\u064B-\u0652\u0670\u0640]/g, "") // harakat, dagger alef, tatweel
				.replace(/[إأآٱ]/g, "ا")
				.replace(/ة/g, "ه")
				.replace(/ى/g, "ي")
				.replace(/چ/g, "ك")
				.replace(/گ/g, "ق")
				.replace(/ڤ/g, "ف")
				.replace(/[^\u0621-\u064A0-9\s]/g, " ") // drop punctuation and Latin letters
				.replace(/\s+/g, " ")
				.trim();
		}
		// Hindi, Gujarati, French, Spanish: drop accents and punctuation, unify digits and a few spellings.
		function normOther(s) {
			return (s || "")
				.normalize("NFD")
				.replace(/[\u0300-\u036f]/g, "") // Latin accents
				.replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966)) // Devanagari digits
				.replace(/[\u0AE6-\u0AEF]/g, (d) => String(d.charCodeAt(0) - 0x0ae6)) // Gujarati digits
				.replace(/[\u093C\u0ABC]/g, "") // nukta dot
				.replace(/\u0901/g, "\u0902")
				.replace(/\u0A81/g, "\u0A82") // chandrabindu as anusvara
				.toLowerCase()
				.replace(/['’`]/g, " ")
				.replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
				.replace(/\s+/g, " ")
				.trim();
		}
		const normFor = (code) => (code === "ar" ? normArabic : normOther);
		// Did the recogniser answer in the language's own script? English letters for Arabic mean it listened as English.
		const SCRIPT = { ar: /[\u0600-\u06FF]/, hi: /[\u0900-\u097F]/, gu: /[\u0A80-\u0AFF]/ };
		function inScript(code, text) {
			const re = SCRIPT[code];
			if (!re) return true;
			return re.test(text) || !/[A-Za-z]/.test(text);
		}
		function lev(a, b) {
			const m = a.length,
				n = b.length;
			if (!m) return n;
			if (!n) return m;
			let prev = Array.from({ length: n + 1 }, (_, j) => j);
			for (let i = 1; i <= m; i++) {
				const cur = [i];
				for (let j = 1; j <= n; j++) {
					cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
				}
				prev = cur;
			}
			return prev[n];
		}
		function sim(a, b) {
			const L = Math.max(a.length, b.length);
			return L ? 1 - lev(a, b) / L : 1;
		}
		// Share of target words found (fuzzily) in what was heard, or whole-string similarity, whichever is higher.
		function score(target, heard, code) {
			const norm = normFor(code);
			const t = norm(target),
				h = norm(heard);
			if (!t || !h) return 0;
			const tw = t.split(" "),
				hw = h.split(" ");
			let found = 0;
			tw.forEach((w) => {
				if (hw.some((x) => sim(w, x) >= 0.75)) found++;
			});
			const words = found / tw.length;
			const whole = sim(t.replace(/ /g, ""), h.replace(/ /g, ""));
			return Math.max(words, whole);
		}
		function bestScore(p, alts) {
			const targets = [p.text].concat(p.alt);
			let best = 0,
				bestText = alts[0] ? alts[0].text : "";
			alts.forEach((a) =>
				targets.forEach((t) => {
					const s = score(t, a.text, p.code);
					if (s > best) {
						best = s;
						bestText = a.text;
					}
				})
			);
			return { best, bestText };
		}
		// The recogniser's view of one try: a score and a suggested verdict, or none if it listened as the wrong language.
		function judge(p, alts) {
			const usable = alts.filter((a) => inScript(p.code, a.text));
			if (!usable.length) return { pct: null, heard: alts[0].text, wrong: true, suggest: null };
			const { best, bestText } = bestScore(p, usable);
			const pct = Math.round(best * 100);
			return { pct, heard: bestText, wrong: false, suggest: pct >= 85 ? "got" : pct >= 50 ? "close" : "missed" };
		}
		function wrongScriptHtml(heard) {
			const L = L0();
			return `<div class="verdict bad">It heard English letters, so it listened as English, not ${esc(L.name)}.</div>
    <div class="heard">${esc(heard)}</div>
    <div class="tip">${
			IS_EDGE
				? `Edge's speech recogniser writes English whatever accent you pick (tested 18 Dec), so it cannot check your ${esc(L.name)}. Open this page in Chrome to practise speaking. Mark yourself for now.`
				: `The recogniser in this browser did not switch to ${esc(L.name)}. Try another accent under Recogniser accent, or open this page in Chrome. Mark yourself for now.`
		}</div>`;
		}
		function judgeHtml(j, alts, dir) {
			if (j.wrong) return wrongScriptHtml(j.heard);
			const cls = j.pct >= 85 ? "good" : j.pct >= 50 ? "mid" : "bad";
			const words = j.pct >= 85 ? "It understood you." : j.pct >= 50 ? "Partly understood." : "Not understood.";
			return (
				`<div class="verdict ${cls}">${words} ${j.pct}%</div>
    <div class="tip">It heard:</div><div class="heard" dir="${dir}">${esc(j.heard)}</div>` +
				(alts.length > 1
					? `<div class="alts" dir="${dir}">Other guesses: ${alts
							.filter((a) => a.text !== j.heard)
							.map((a) => esc(a.text))
							.join(" | ")}</div>`
					: "")
			);
		}

		// ---------- recording + recognition ----------
		async function getStream() {
			if (stream && stream.active) return stream;
			stream = await openMic();
			MIC.markAllowed();
			return stream;
		}
		function releaseMic() {
			if (stream) stream.getTracks().forEach((t) => t.stop());
			stream = null;
		}
		// The bar at the foot of the page while the microphone is open: the level where the page
		// has the sound itself, and how far the recogniser has come.
		const LIVE = {
			el: $("#micLive"),
			open(text, withMeter) {
				this.el.hidden = false;
				this.el.querySelector(".meter").hidden = !withMeter;
				this.el.querySelector(".meter i").style.width = "0";
				this.el.querySelector(".stages").hidden = !SR;
				this.el.querySelectorAll(".stages span").forEach((x) => x.classList.remove("on"));
				this.say(text);
			},
			say(text) {
				const t = this.el.querySelector(".livetext");
				if (t.textContent !== text) t.textContent = text;
			},
			level(db) {
				const i = this.el.querySelector(".meter i");
				i.style.width = levelWidth(db);
				i.classList.toggle("hot", db > SOUND_DB);
			},
			stage(x) {
				this.el.querySelector(`.stages [data-s="${x}"]`).classList.add("on");
				this.say({ open: "Microphone open. Speak now.", sound: "Sound is coming through.", words: "Hearing words." }[x]);
			},
			close() {
				this.el.hidden = true;
			},
		};
		function startRecorder(s) {
			const chunks = [];
			let recorder = null;
			if (window.MediaRecorder) {
				recorder = new MediaRecorder(s);
				recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
				recorder.start();
			}
			return () =>
				new Promise((res) => {
					if (!recorder || recorder.state === "inactive") return res(null);
					recorder.onstop = () => res(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
					recorder.stop();
				});
		}
		// One try. Resolves { alts, error, detail, blob, peak, stages }.
		// A computer records you and runs the recogniser together. A phone gives the microphone to
		// one of them only (see mic.js), so there the recogniser has it alone and blob is null.
		async function captureSpeech(onInterim) {
			const alone = ONE_LISTENER && SR;
			let stopRec = async () => null,
				meter = null;
			LIVE.open("Opening the microphone...", !alone);
			try {
				if (alone) {
					if (stream) {
						releaseMic();
						await sleep(250);
					}
				} else {
					const s = await getStream();
					stopRec = startRecorder(s);
					meter = meterOf(s, (db) => LIVE.level(db));
				}
				if (!SR) {
					LIVE.say("Recording. Speak now.");
					await sleep(4000);
					return { alts: null, error: "no-recogniser", blob: await stopRec(), peak: meter && meter.peak };
				}
				const r = await recognise($("#recLang").value, { onInterim, onStage: (x) => LIVE.stage(x) });
				if (r.alts) MIC.markAllowed();
				return { ...r, blob: await stopRec(), peak: meter && meter.peak };
			} catch (e) {
				return { alts: null, error: "mic " + e.name, detail: e.message || "", blob: null };
			} finally {
				if (meter) meter.stop();
				if (ONE_LISTENER) releaseMic();
				LIVE.close();
				MIC.readPermission();
			}
		}
		// Phones: a recording on its own, for Play mine and Compare. Press again to stop.
		let stopRecording = null;
		async function recordMe(id, btn) {
			if (stopRecording) return stopRecording();
			if (busy) return;
			busy = true;
			const key = recKey(id),
				code = S.learn;
			stopSpeech();
			LIVE.open("Opening the microphone...", true);
			LIVE.el.querySelector(".stages").hidden = true;
			let meter = null;
			try {
				const s = await getStream();
				const stop = startRecorder(s);
				meter = meterOf(s, (db, peak) => {
					LIVE.level(db);
					LIVE.say(peak > SOUND_DB ? "Recording. Press Stop when you are done." : "Recording. Speak now.");
				});
				btn.classList.add("rec");
				btn.textContent = "Stop";
				await new Promise((res) => {
					const t = setTimeout(res, 10000);
					stopRecording = () => {
						clearTimeout(t);
						res();
					};
				});
				keepMine(code, id, key, await stop());
			} catch (e) {
				const res = $("#res-" + id);
				res.className = "result show";
				res.innerHTML = problemHtml({ error: "mic " + e.name, detail: e.message || "" });
				reportTry("record", { error: "mic " + e.name, detail: e.message || "" });
			}
			stopRecording = null;
			if (meter) meter.stop();
			releaseMic();
			LIVE.close();
			MIC.readPermission();
			btn.classList.remove("rec");
			btn.textContent = "Record me";
			busy = false;
		}
		function keepMine(code, id, key, blob) {
			if (!blob || !blob.size) return;
			if (myAudio[key]) URL.revokeObjectURL(myAudio[key]);
			myAudio[key] = URL.createObjectURL(blob);
			saveRecording(code, id, blob);
			if (key === recKey(id)) R.querySelectorAll(`[data-id="${id}"][data-act="mine"], [data-id="${id}"][data-act="compare"]`).forEach((b) => (b.disabled = false));
		}
		// A try that failed is saved too: without it, a phone that hears nothing leaves no trace.
		function reportMic(r) {
			store.push({ t: "mic", cid: newId(), at: new Date().toISOString(), lang: S.learn, acc: $("#recLang").value, dev: navigator.userAgent, ...r });
		}
		async function reportTry(source, r) {
			const perm = await micPermission();
			reportMic({
				source,
				permission: perm,
				ok: false,
				problem: r.error,
				mic: "",
				peak: r.peak == null ? null : Math.round(r.peak),
				heard: "",
				details: { message: r.detail || "", stages: r.stages || null, oneListener: ONE_LISTENER },
			});
		}
		const MIC_LINK = `<div class="btns left" style="margin-top:8px"><button data-mic="open">Check the microphone</button></div>`;
		function problemHtml(r) {
			const error = r.error;
			if (error === "no-recogniser") return `<div class="tip">Recorded (no recogniser in this browser). Listen back and mark yourself.</div>`;
			if (error === "nothing") {
				let why = "Speak a little louder and closer to the mic, right after pressing Say it.";
				if (r.peak != null && r.peak <= SILENT_DB) why = "Your microphone sent only silence. It may be muted, or another app may hold it.";
				else if (r.stages && r.stages.sound) why = "Sound reached the recogniser, but it could not make out words. Try again, a little slower.";
				else if (ONE_LISTENER) why = "No sound reached the recogniser. Speak right after the bar says the microphone is open.";
				return `<div class="verdict bad">Nothing heard.</div><div class="tip">${why}</div>${MIC_LINK}`;
			}
			if (error.startsWith("mic "))
				return `<div class="verdict bad">${esc(micErrorText(error.slice(4), r.detail))}</div><div class="tip">${esc(error.slice(4))}${r.detail ? ": " + esc(r.detail) : ""}</div>${MIC_LINK}`;
			return `<div class="verdict bad">Recogniser error: ${esc(error)}</div><div class="tip">${recogniserErrorText(error)}</div>${MIC_LINK}`;
		}

		// Say it on the phrase list.
		async function sayIt(id, btn) {
			if (busy) return;
			busy = true;
			const key = recKey(id),
				code = S.learn,
				dir = L0().dir;
			const res = $("#res-" + id);
			res.className = "result show";
			res.innerHTML = `<div class="tip">Listening... speak now.</div>`;
			btn.className = "rec";
			btn.textContent = "Listening...";
			stopSpeech();
			const r = await captureSpeech((t) => {
				res.innerHTML = `<div class="tip">Hearing...</div><div class="heard" dir="${dir}">${esc(t)}</div>`;
			});
			keepMine(code, id, key, r.blob);
			if (!r.alts) {
				res.innerHTML = problemHtml(r);
				addLog(id, "(" + r.error + ")", null);
				if (r.error !== "no-recogniser") reportTry("say", r);
			} else if (id === "free") {
				res.innerHTML =
					`<div class="tip">It heard:</div><div class="heard" dir="${dir}">${esc(r.alts[0].text)}</div>` +
					(r.alts.length > 1
						? `<div class="alts" dir="${dir}">Other guesses: ${r.alts
								.slice(1)
								.map((a) => esc(a.text))
								.join(" | ")}</div>`
						: "");
				addLog(id, r.alts[0].text, null);
			} else {
				const p = entry(code, id),
					j = judge(p, r.alts);
				res.innerHTML = judgeHtml(j, r.alts, dir);
				addLog(id, j.heard + (j.wrong ? " (listened as English)" : ""), j.pct);
				logAttempt({ kind: "practise", code, id, heard: j.heard, pct: j.pct, wrong: j.wrong || undefined });
			}
			busy = false;
			btn.className = "primary";
			btn.textContent = "Say it";
		}
		async function playMine(id) {
			const key = recKey(id);
			if (myAudio[key]) return playUrl(myAudio[key]);
			const s = await storedUrl(S.learn, id, "latest");
			if (s) {
				myAudio[key] = s.url;
				return playUrl(s.url);
			}
		}

		// ---------- attempt log on the phrase list (this visit) ----------
		const LOG = [];
		function addLog(id, heard, pct) {
			const p = id === "free" ? null : entry(S.learn, id);
			const row = {
				time: new Date().toLocaleTimeString(),
				accent: $("#recLang").value,
				phrase: p ? (p.hasTr ? `${p.text} (${p.tr})` : p.text) : `free talk (${L0().short})`,
				heard,
				pct,
			};
			LOG.push(row);
			const tr = document.createElement("tr");
			tr.innerHTML = `<td>${row.time}</td><td>${row.accent}</td><td>${esc(row.phrase)}</td><td class="arc" dir="auto">${esc(heard)}</td><td>${pct === null ? "-" : pct + "%"}</td>`;
			$("#log").prepend(tr);
		}
		async function copyText(text, msgEl, okMsg) {
			try {
				await navigator.clipboard.writeText(text);
				if (msgEl) msgEl.textContent = okMsg;
				return true;
			} catch (e) {
				if (msgEl) msgEl.textContent = "Copy failed. Try again, or select the text by hand.";
				return false;
			}
		}
		$("#copyLog").onclick = () => {
			const v = voiceFor(S.learn),
				fv = fileVoiceFor(S.learn);
			const headText =
				`Browser: ${navigator.userAgent}\nLearning: ${L0().name}\nVoice: ${fv ? fileVoiceLabel(fv) : v ? v.name + " (" + v.lang + ")" : "none"}\n` +
				`Recogniser check: ${Object.entries(REC_AVAIL).map(([k, r]) => k + " " + r).join(", ") || "not available in this browser"}\n`;
			const body = LOG.map((r) => `${r.time} | ${r.accent} | ${r.phrase} | heard: ${r.heard} | ${r.pct === null ? "-" : r.pct + "%"}`).join("\n");
			copyText(headText + body, $("#copyMsg"), "Copied. Paste it into the chat.");
		};

		// ---------- exports for the speaker and for Claude ----------
		$("#copySpeaker").onclick = () => {
			const L = L0();
			const lines =
				L.code === "ar"
					? ["Gulf Arabic phrases to check", "Everyday Gulf Arabic (UAE-leaning) for work and travel. For each one: would a Gulf speaker say it this way? If not, what would you say?", ""]
					: [`${L.name} phrases to check`, `Everyday ${L.name} for work and travel. For each one: would a native speaker say it this way? If not, what would you say?`, ""];
			let n = 0;
			const add = (p) => {
				n++;
				lines.push(`${n}. ${p.en}`, p.text);
				if (p.hasTr) lines.push(p.tr);
				lines.push("");
			};
			LESSONS.forEach((g) => {
				const rows = g.items.map(([id]) => entry(L.code, id)).filter(Boolean);
				if (!rows.length) return;
				lines.push(g.name.toUpperCase());
				rows.forEach(add);
			});
			SCENES.filter((s) => s.code === L.code).forEach((s) => {
				const own = s.steps.map((st, i) => (st.them && st.them.includes("|") ? sceneEntry(s, i) : null)).filter(Boolean);
				if (!own.length) return;
				lines.push(`SCENE: ${s.name.toUpperCase()} (what the other person says)`);
				own.forEach(add);
			});
			copyText(lines.join("\n"), $("#toolMsg"), `Copied ${n} phrases. Paste into WhatsApp or an email to your speaker.`);
		};
		$("#copyCheck").onclick = () => {
			const L = L0();
			const ok = [],
				fix = [],
				notes = [],
				none = [];
			LESSONS.forEach((g) =>
				g.items.forEach(([id]) => {
					const p = entry(L.code, id);
					if (!p) return;
					const v = vetOf(p);
					const label = `${p.id} ${p.text}${p.hasTr ? ` (${p.tr})` : ""} = ${p.en}`;
					if (v.s === "ok") {
						ok.push(p.id);
						if (v.note) notes.push(`- ${label} -> note: ${v.note}`);
					} else if (v.s === "fix") fix.push(`- ${label} -> ${v.note || "(no note)"}`);
					else {
						none.push(p.id);
						if (v.note) notes.push(`- ${label} -> note: ${v.note}`);
					}
				})
			);
			const text = [
				`Speaker check results (${L.name}), ${new Date().toLocaleString()}`,
				`OK (${ok.length}): ${ok.join(", ") || "none"}`,
				`Needs fix (${fix.length}):`,
				...(fix.length ? fix : ["none"]),
				`Other notes (${notes.length}):`,
				...(notes.length ? notes : ["none"]),
				`Not checked (${none.length}): ${none.join(", ") || "none"}`,
			].join("\n");
			copyText(text, $("#toolMsg"), "Copied. Paste it into the chat with Claude.");
		};
		// Printing desk would print desk: the list goes to a window of its own.
		function printPage(title, inner, msgEl) {
			const w = window.open("", "_blank");
			if (!w) {
				if (msgEl) msgEl.textContent = "The browser blocked the print window. Allow pop-ups for this site and try again.";
				return;
			}
			w.document.write(
				`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head>` +
					`<body style="margin:0"><div class="sp print"><main>${inner}</main></div></body></html>`
			);
			w.document.close();
			w.focus();
			w.onafterprint = () => w.close();
			setTimeout(() => w.print(), 300);
		}
		$("#printList").onclick = () => {
			clearHighlights();
			const L = L0();
			printPage(`${L.name} phrases`, `<h2>${esc(L.name)} phrases</h2>` + $("#phrases").innerHTML, $("#toolMsg"));
		};

		// ---------- modes: Phrases, Test me, Listening, Scenes ----------
		let ROUND = null,
			SCENE = null,
			ASK = null; // ASK: the question on screen, for the keyboard
		function showMode(reset) {
			const m = S.mode;
			R.classList.remove("mode-phrases", "mode-say", "mode-listen", "mode-scenes");
			R.classList.add("mode-" + m);
			$("#modes")
				.querySelectorAll("button")
				.forEach((b) => b.classList.toggle("active", b.dataset.mode === m));
			$("#phrasesView").hidden = m !== "phrases";
			$("#testView").hidden = !(m === "say" || m === "listen");
			$("#scenesView").hidden = m !== "scenes";
			if (reset) ASK = null;
			if (reset || (ROUND && ROUND.kind !== m)) {
				ROUND = null;
			}
			if (reset || m !== "scenes") {
				SCENE = null;
			}
			if (m === "say" || m === "listen") {
				if (!ROUND) renderTestHome(m);
			} else if (m === "scenes") {
				if (!SCENE) renderScenesHome();
			} else applyFilter();
			setHeadHeight();
		}
		$("#modes").onclick = (e) => {
			const b = e.target.closest("button[data-mode]");
			if (!b || b.dataset.mode === S.mode) return;
			stopSpeech();
			ASK = null;
			S.mode = b.dataset.mode;
			saveSettings();
			ROUND = null;
			SCENE = null;
			showMode(false);
			R.scrollTop = 0;
		};

		// One question: you see the English and say it from memory. Resolves { verdict, j }.
		// opts: { kind: "say" | "scene", scene, cue }
		function askToSay(box, p, o) {
			return new Promise((resolve) => {
				const L = LANG[p.code],
					dir = L.dir;
				let j = null,
					blobUrl = null,
					answered = false;
				box.innerHTML = `
      <div class="prompt">${o.cue ? `<small>Say it in ${esc(L.name)}:</small>` : ""}${esc(p.en)}</div>
      <div class="btns left">
        <button class="primary" data-a="say">Say it<kbd>Space</kbd></button>
        <button data-a="dunno">I don't know</button>
        ${o.kind === "say" ? `<button data-a="prompt">Hear the English</button>` : ""}
      </div>
      <div class="result"></div>
      <div class="revealbox" hidden>
        <div class="phrase" data-pid="${p.id}">${mainBlock(p)}${o.kind === "say" ? othersBlock(p.id, p.en) : ""}</div>
        <div class="btns left" style="margin-top:8px">
          <button data-a="hear">Hear it</button>
          <button data-a="me" hidden>Hear me</button>
          <button data-a="first" hidden>My first try</button>
        </div>
      </div>
      <div class="verdicts" hidden>
        <span class="q">How did you do?</span>
        <button data-v="got">Got it<kbd>1</kbd></button>
        <button data-v="close">Close<kbd>2</kbd></button>
        <button data-v="missed">Missed<kbd>3</kbd></button>
      </div>`;
				const q = (s) => box.querySelector(s);
				const res = q(".result"),
					promptEl = q(".prompt");
				const alive = () => box.contains(promptEl);
				const reveal = async (suggest) => {
					answered = true;
					q('[data-a="say"]').disabled = true;
					q('[data-a="dunno"]').disabled = true;
					q(".revealbox").hidden = false;
					q(".verdicts").hidden = false;
					if (suggest) {
						const b = q(`[data-v="${suggest}"]`);
						b.classList.add("suggest");
						b.insertAdjacentHTML("beforeend", "<small>suggested</small>");
					}
					if (blobUrl) q('[data-a="me"]').hidden = false;
					const first = await storedUrl(p.code, p.id, "first");
					if (first && !first.same && alive()) {
						q('[data-a="first"]').hidden = false;
						q('[data-a="first"]').dataset.url = first.url;
						q('[data-a="first"]').title = "Recorded " + first.at.slice(0, 10);
					}
					// Play the right version, then your try.
					const my = ++chain;
					await speakPhrase(p);
					if (my !== chain || !blobUrl) return;
					await sleep(350);
					if (my === chain) playUrl(blobUrl);
				};
				const say = async () => {
					if (busy || answered) return;
					busy = true;
					const btn = q('[data-a="say"]');
					btn.className = "rec";
					btn.firstChild.textContent = "Listening...";
					stopSpeech();
					res.className = "result show";
					res.innerHTML = `<div class="tip">Listening... speak now.</div>`;
					const r = await captureSpeech((t) => {
						res.innerHTML = `<div class="tip">Hearing...</div><div class="heard" dir="${dir}">${esc(t)}</div>`;
					});
					busy = false;
					btn.className = "primary";
					btn.firstChild.textContent = "Say it";
					if (!alive()) return;
					if (r.blob && r.blob.size) {
						blobUrl = URL.createObjectURL(r.blob);
						await saveRecording(p.code, p.id, r.blob);
					}
					if (!r.alts) {
						res.innerHTML = problemHtml(r);
						if (r.error !== "no-recogniser") reportTry("say", r);
						j = { pct: null, heard: "(" + r.error + ")", wrong: false, suggest: null };
					} else {
						j = judge(p, r.alts);
						res.innerHTML = judgeHtml(j, r.alts, dir);
					}
					reveal(j.suggest);
				};
				const dunno = () => {
					if (answered) return;
					stopSpeech();
					j = { pct: null, heard: "(I don't know)", wrong: false, suggest: "missed" };
					reveal("missed");
				};
				const verdict = (v) => {
					if (!answered) return;
					stopSpeech();
					logAttempt({ kind: o.kind, code: p.code, id: p.id, scene: o.scene, heard: j.heard, pct: j.pct, wrong: j.wrong || undefined, verdict: v });
					ASK = null;
					resolve({ verdict: v, j });
				};
				box.onclick = async (e) => {
					const a = e.target.closest("[data-a]"),
						v = e.target.closest("[data-v]");
					if (v) return verdict(v.dataset.v);
					if (!a) return;
					const act = a.dataset.a;
					if (act === "say") say();
					if (act === "dunno") dunno();
					if (act === "prompt") speakEnglish(p.en);
					if (act === "hear") {
						stopSpeech();
						speakPhrase(p);
					}
					if (act === "me" && blobUrl) {
						stopSpeech();
						playUrl(blobUrl);
					}
					if (act === "first" && a.dataset.url) {
						stopSpeech();
						playUrl(a.dataset.url);
					}
				};
				ASK = { say, verdict, answered: () => answered };
				if (o.kind === "say" && S.speakPrompt) speakEnglish(p.en);
			});
		}

		// One listening question: the voice says it, you work out the meaning, then mark yourself.
		function askToUnderstand(box, p) {
			return new Promise((resolve) => {
				let answered = false;
				box.innerHTML = `
      <div class="prompt"><small>Listen. What does it mean?</small>&#9654; ${esc(LANG[p.code].name)}</div>
      <div class="btns left">
        <button data-a="play">Play again</button>
        <button data-a="slow">Slower</button>
        <button class="primary" data-a="show">Show the meaning<kbd>Space</kbd></button>
      </div>
      <div class="revealbox" hidden><div class="phrase" data-pid="${p.id}">${mainBlock(p)}</div></div>
      <div class="verdicts" hidden>
        <span class="q">Did you understand it?</span>
        <button data-v="got">Got it<kbd>1</kbd></button>
        <button data-v="close">Partly<kbd>2</kbd></button>
        <button data-v="missed">Missed<kbd>3</kbd></button>
      </div>`;
				const q = (s) => box.querySelector(s);
				const show = () => {
					if (answered) return;
					answered = true;
					q('[data-a="show"]').disabled = true;
					q(".revealbox").hidden = false;
					q(".verdicts").hidden = false;
				};
				const verdict = (v) => {
					if (!answered) return;
					stopSpeech();
					logAttempt({ kind: "listen", code: p.code, id: p.id, verdict: v });
					ASK = null;
					resolve({ verdict: v });
				};
				box.onclick = (e) => {
					const a = e.target.closest("[data-a]"),
						v = e.target.closest("[data-v]");
					if (v) return verdict(v.dataset.v);
					if (!a) return;
					if (a.dataset.a === "play") {
						stopSpeech();
						speakPhrase(p);
					}
					if (a.dataset.a === "slow") {
						stopSpeech();
						speakPhrase(p, 0.6);
					}
					if (a.dataset.a === "show") show();
				};
				ASK = { say: show, verdict, answered: () => answered };
				stopSpeech();
				speakPhrase(p);
			});
		}

		// ---------- Test me and Listening ----------
		const KIND = {
			say: {
				title: "Test me: say it from memory",
				explain:
					"You see the English and say it from memory. Then you hear the right version and your own try, and mark how you did; the recogniser suggests a mark when it can. Phrases you get right come back after 1, 3, 7 and 21 days, and a miss brings a phrase back tomorrow. A phrase counts as learned once it reaches the 7-day step (right on three separate days), and a lesson once 80% of its phrases are learned.",
			},
			listen: {
				title: "Listening: understand it by ear",
				explain:
					"The voice says a phrase with no text. Work out what it means, say it to yourself, then show the meaning and mark how you did. Listening keeps its own progress, separate from Test me, on the same 1, 3, 7 and 21 day steps.",
			},
		};
		function renderTestHome(kind) {
			const L = L0(),
				view = $("#testView"),
				K = KIND[kind];
			const ticks = S.ticks[kind] || LESSONS.map((g, gi) => gi + 1);
			let all = [];
			const rows = LESSONS.map((g, gi) => {
				const ids = lessonIds(gi, L.code),
					st = stats(kind, L.code, ids);
				all = all.concat(ids);
				const done = ids.length && st.learned / ids.length >= 0.8;
				return `<tr><td><input type="checkbox" data-lesson="${gi + 1}"${ticks.includes(gi + 1) ? " checked" : ""}${ids.length ? "" : " disabled"}></td>
      <td>${gi + 1} ${esc(g.name)} ${done ? `<span class="done">learned</span>` : ""}</td>
      <td>${ids.length}</td><td>${st.learned}</td><td>${st.due || ""}</td><td>${st.fresh || ""}</td></tr>`;
			}).join("");
			const tot = stats(kind, L.code, all);
			const fresh = ATT.filter((a) => a.at > (S.lastCopy || "")).length;
			view.innerHTML = `
    <h2>${K.title}</h2>
    <div class="card">
      <p style="margin-top:0">${K.explain}</p>
      <div class="bigline">${esc(L.name)}: ${tot.learned} of ${tot.total} learned &middot; ${tot.due} due today</div>
      <div class="tip">${tot.started} started, ${tot.fresh} not tried yet. A round takes the phrases due first, then new ones in lesson order.</div>
      <div class="tools" style="margin:12px 0">
        <button class="primary" id="startRound">Start a round</button>
        <label>Round of <select id="roundSize">${[5, 10, 20].map((n) => `<option${n === S.roundSize ? " selected" : ""}>${n}</option>`).join("")}</select> phrases</label>
        ${kind === "say" ? `<label><input type="checkbox" id="speakPrompt"${S.speakPrompt ? " checked" : ""}> Speak the English prompt aloud</label>` : ""}
      </div>
      <table class="lessontab">
        <thead><tr><th></th><th>Lesson (tick to include)</th><th>Phrases</th><th>Learned</th><th>Due today</th><th>Not tried</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="tools" style="margin-top:12px">
        <button id="copyAttempts">Copy results for Claude</button>
        <span class="tip" id="attMsg">${fresh} new ${fresh === 1 ? "try" : "tries"} since you last copied. Every try is saved on the site too, so Claude can read them there.</span>
      </div>
    </div>`;
			view.querySelector("#startRound").onclick = () => startRound(kind);
			view.querySelector("#roundSize").onchange = (e) => {
				S.roundSize = +e.target.value;
				saveSettings();
			};
			const sp = view.querySelector("#speakPrompt");
			if (sp)
				sp.onchange = (e) => {
					S.speakPrompt = e.target.checked;
					saveSettings();
				};
			view.querySelectorAll("input[data-lesson]").forEach(
				(cb) =>
					(cb.onchange = () => {
						S.ticks[kind] = [...view.querySelectorAll("input[data-lesson]:checked")].map((x) => +x.dataset.lesson);
						saveSettings();
					})
			);
			view.querySelector("#copyAttempts").onclick = async () => {
				const list = ATT.filter((a) => a.at > (S.lastCopy || ""));
				const use = list.length ? list : ATT.slice(-100);
				if (!use.length) {
					$("#attMsg").textContent = "Nothing to copy yet.";
					return;
				}
				if (await copyText(attemptsText(use), $("#attMsg"), `Copied ${use.length} ${use.length === 1 ? "try" : "tries"}. Paste it into the chat.`)) {
					S.lastCopy = new Date().toISOString();
					saveSettings();
				}
			};
		}
		function pickRound(kind, code, lessons, size) {
			const t = today();
			const ids = [];
			lessons.forEach((n) => lessonIds(n - 1, code).forEach((id) => ids.push(id)));
			const due = [],
				fresh = [],
				rest = [];
			ids.forEach((id) => {
				const p = progOf(kind, code, id);
				if (!p) fresh.push(id);
				else if (p.due && p.due <= t) due.push([id, p]);
				else rest.push([id, p]);
			});
			due.sort((a, b) => a[1].due.localeCompare(b[1].due) || a[1].lv - b[1].lv);
			rest.sort((a, b) => (a[1].last || "").localeCompare(b[1].last || ""));
			return shuffle([...due.map((x) => x[0]), ...fresh, ...rest.map((x) => x[0])].slice(0, size));
		}
		async function startRound(kind) {
			const code = S.learn;
			const lessons = S.ticks[kind] || LESSONS.map((g, gi) => gi + 1);
			const queue = pickRound(kind, code, lessons, S.roundSize);
			if (!queue.length) {
				tell("Tick at least one lesson first.");
				return;
			}
			const base = queue.length;
			const round = (ROUND = { kind, code, queue: queue.slice(), i: 0, results: [], again: new Set() });
			const view = $("#testView");
			view.innerHTML = `<h2>${KIND[kind].title}</h2>
    <div class="card">
      <div class="roundhead"><span id="roundPos"></span><span id="roundLesson"></span><span class="grow"></span><button id="endRound">End round</button></div>
      <div id="askBox"></div>
    </div>`;
			view.querySelector("#endRound").onclick = () => {
				stopSpeech();
				ASK = null;
				if (ROUND === round) {
					ROUND = null;
					showRoundSummary(round);
				}
			};
			while (ROUND === round && round.i < round.queue.length) {
				const id = round.queue[round.i],
					p = entry(code, id);
				const retry = round.i >= base;
				$("#roundPos").textContent = retry ? `Once more: ${round.i - base + 1} of ${round.queue.length - base}` : `Phrase ${round.i + 1} of ${base}`;
				$("#roundLesson").textContent = `Lesson ${LESSON_OF[id]} - ${LESSONS[LESSON_OF[id] - 1].name}`;
				const r = kind === "say" ? await askToSay($("#askBox"), p, { kind: "say" }) : await askToUnderstand($("#askBox"), p);
				if (ROUND !== round) return;
				applyVerdict(kind, code, id, r.verdict);
				round.results.push({ id, verdict: r.verdict, heard: r.j ? r.j.heard : "", pct: r.j ? r.j.pct : null, retry });
				if (r.verdict === "missed" && !retry && !round.again.has(id)) {
					round.again.add(id);
					round.queue.push(id);
				}
				round.i++;
			}
			if (ROUND === round) {
				ROUND = null;
				showRoundSummary(round);
			}
		}
		function showRoundSummary(round) {
			const view = $("#testView"),
				firsts = round.results.filter((r) => !r.retry);
			const n = (v) => firsts.filter((r) => r.verdict === v).length;
			const label = { got: ["vg", "Got it"], close: ["vc", round.kind === "say" ? "Close" : "Partly"], missed: ["vm", "Missed"] };
			const rows = round.results
				.map((r) => {
					const p = entry(round.code, r.id);
					return `<tr><td>${esc(p.en)}${r.retry ? " <span class='tip'>(once more)</span>" : ""}</td><td dir="auto">${esc(p.text)}${p.hasTr ? `<div class="tip">${esc(p.tr)}</div>` : ""}</td>
      ${round.kind === "say" ? `<td dir="auto">${esc(r.heard || "")}${r.pct != null ? ` <span class="tip">${r.pct}%</span>` : ""}</td>` : ""}
      <td class="${label[r.verdict][0]}">${label[r.verdict][1]}</td></tr>`;
				})
				.join("");
			const what = round.kind === "say" ? "from memory" : "understood";
			view.innerHTML = `<h2>Round done</h2>
    <div class="card">
      <div class="bigline">${n("got")} of ${firsts.length} ${what}</div>
      <div class="tip">${n("close")} ${round.kind === "say" ? "close" : "partly"}, ${n("missed")} missed. Missed phrases come back tomorrow; the ones you got come back in a few days.</div>
      ${rows ? `<table style="margin-top:10px"><thead><tr><th>English</th><th>${esc(LANG[round.code].name)}</th>${round.kind === "say" ? "<th>Heard</th>" : ""}<th>You</th></tr></thead><tbody>${rows}</tbody></table>` : ""}
      <div class="tools" style="margin-top:12px">
        <button class="primary" id="again">Another round</button>
        <button id="back">Back to the lessons</button>
        <button id="copyRound">Copy this round for Claude</button>
        <span class="tip" id="roundMsg"></span>
      </div>
    </div>`;
			view.querySelector("#again").onclick = () => startRound(round.kind);
			view.querySelector("#back").onclick = () => renderTestHome(round.kind);
			view.querySelector("#copyRound").onclick = () => copyText(attemptsText(ATT.slice(-round.results.length)), $("#roundMsg"), "Copied. Paste it into the chat.");
		}

		// ---------- Scenes ----------
		function renderScenesHome() {
			const L = L0(),
				view = $("#scenesView");
			const list = SCENES.filter((s) => s.code === L.code);
			if (!list.length) {
				const has = [...new Set(SCENES.map((s) => LANG[s.code].name))].join(", ");
				view.innerHTML = `<h2>Scenes</h2><div class="card">Scenes are only in ${esc(has || "Gulf Arabic")} so far. Switch Learning to ${esc(has || "Gulf Arabic")} to use them.</div>`;
				return;
			}
			view.innerHTML =
				`<h2>Scenes</h2>
    <p class="intro" style="margin:0 0 12px">Short conversations. The voice plays the other person and you answer from memory, using phrases from the lessons.
      The other person's lines are new and not yet checked by a speaker: <b>Print</b> a scene to go through it with yours.</p>` +
				list
					.map((s) => {
						const mine = s.steps.filter((st) => st.you).length;
						const last = PROG[`scene:${s.code}:${s.id}`];
						return `<div class="card"><div class="row">
        <div><div class="bigline">${esc(s.name)}</div><div class="tip">${esc(s.intro)}</div>
          <div class="tip">${s.steps.length} lines, ${mine} of them yours.${last ? ` Last time: ${last.right} of ${last.total} right, ${last.day}.` : ""}</div></div>
        <div class="btns"><button class="primary" data-scene="${s.id}" data-a="play">Start</button><button data-scene="${s.id}" data-a="print">Print</button></div>
      </div></div>`;
					})
					.join("");
			view.querySelectorAll("[data-scene]").forEach(
				(b) =>
					(b.onclick = () => {
						const s = SCENES.find((x) => x.id === b.dataset.scene && x.code === L.code);
						if (b.dataset.a === "play") playScene(s);
						else printScene(s);
					})
			);
		}
		async function playScene(s) {
			const runScene = (SCENE = { s });
			const view = $("#scenesView");
			view.innerHTML = `<h2>Scene: ${esc(s.name)}</h2>
    <p class="intro" style="margin:0 0 8px">${esc(s.intro)}</p>
    <div id="sceneLog"></div>
    <div class="tools" style="margin-top:12px"><button id="endScene">End scene</button></div>`;
			view.querySelector("#endScene").onclick = () => {
				stopSpeech();
				ASK = null;
				SCENE = null;
				renderScenesHome();
			};
			const log = view.querySelector("#sceneLog");
			let right = 0,
				total = 0;
			for (let i = 0; i < s.steps.length; i++) {
				if (SCENE !== runScene) return;
				const st = s.steps[i],
					p = sceneEntry(s, i);
				const b = document.createElement("div");
				if (st.them) {
					b.className = "bubble them phrase";
					b.dataset.pid = p.id;
					b.innerHTML = `<span class="who">Them</span><button data-a="again">&#9654; Again</button> <button data-a="words">Show the words</button>
        <div class="said" hidden>${mainBlock(p)}</div>`;
					b.onclick = (e) => {
						const a = e.target.closest("[data-a]");
						if (!a) return;
						if (a.dataset.a === "again") {
							stopSpeech();
							speakPhrase(p, null, true);
						}
						if (a.dataset.a === "words") {
							b.querySelector(".said").hidden = false;
							a.remove();
						}
					};
					log.appendChild(b);
					b.scrollIntoView({ block: "nearest", behavior: "smooth" });
					const my = ++chain;
					await speakPhrase(p, null, true); // the other person: the second recorded voice, if there is one
					if (my === chain) await sleep(300);
				} else {
					b.className = "bubble you";
					b.innerHTML = `<span class="who">You</span><div class="askbox"></div>`;
					log.appendChild(b);
					b.scrollIntoView({ block: "nearest", behavior: "smooth" });
					const r = await askToSay(b.querySelector(".askbox"), p, { kind: "scene", scene: s.id, cue: true });
					if (SCENE !== runScene) return;
					total++;
					if (r.verdict === "got") right++;
					b.querySelector(".verdicts").innerHTML = `<span class="${r.verdict === "got" ? "vg" : r.verdict === "close" ? "vc" : "vm"}">${r.verdict === "got" ? "Got it" : r.verdict === "close" ? "Close" : "Missed"}</span>`;
					b.querySelectorAll('[data-a="say"], [data-a="dunno"]').forEach((x) => x.remove());
				}
			}
			if (SCENE !== runScene) return;
			store.push({ t: "progress", key: `scene:${s.code}:${s.id}`, data: { right, total, day: today() } });
			const end = document.createElement("div");
			end.className = "card";
			end.innerHTML = `<div class="bigline">Scene done: ${right} of ${total} right</div>
    <div class="tools" style="margin-top:8px"><button class="primary" data-a="again">Play it again</button><button data-a="back">Back to scenes</button>
    <button data-a="copy">Copy this scene for Claude</button><span class="tip"></span></div>`;
			end.onclick = (e) => {
				const a = e.target.closest("[data-a]");
				if (!a) return;
				if (a.dataset.a === "again") playScene(s);
				if (a.dataset.a === "back") {
					SCENE = null;
					renderScenesHome();
				}
				if (a.dataset.a === "copy") copyText(attemptsText(ATT.slice(-total)), end.querySelector(".tip"), "Copied. Paste it into the chat.");
			};
			log.appendChild(end);
			end.scrollIntoView({ block: "nearest", behavior: "smooth" });
		}
		function printScene(s) {
			const L = LANG[s.code];
			const rows = s.steps
				.map((st, i) => {
					const p = sceneEntry(s, i);
					return `<tr><td><b>${st.them ? "Them" : "You"}</b></td><td class="ar" lang="${s.code}">${esc(p.text)}</td><td>${esc(p.tr)}</td><td>${esc(p.en)}</td><td style="width:22%"></td></tr>`;
				})
				.join("");
			printPage(
				`${L.name} scene: ${s.name}`,
				`<h2>${esc(L.name)} scene: ${esc(s.name)}</h2><p>${esc(s.intro)}</p>
    <p>For the speaker: would people say it this way? Write what you would say instead in the last column.</p>
    <table class="scene-table"><thead><tr><th></th><th>${esc(L.name)}</th><th>Sounds like</th><th>English</th><th>Your version</th></tr></thead><tbody>${rows}</tbody></table>`
			);
		}

		// ---------- wiring ----------
		on(R, "click", async (e) => {
			if (e.target.closest('[data-mic="open"]')) return openMicCheck();
			const vb = e.target.closest("button[data-vet]");
			if (vb) {
				const p = entry(S.learn, vb.dataset.id);
				const cur = vetOf(p).s;
				saveVet(p, { s: cur === vb.dataset.vet ? "none" : vb.dataset.vet }); // click again to undo
				paintVet(p);
				updateCounts();
				applyFilter();
				if (vb.dataset.vet === "fix" && vetOf(p).s === "fix") cardOf(p.id).querySelector(".vnote").focus();
				return;
			}
			const word = e.target.closest(".phrase .w");
			if (word) {
				const p = entry(word.closest("[data-lang]").dataset.lang, word.closest(".phrase").dataset.pid);
				chain++;
				if (p) speakWord(p, +word.dataset.i);
				return;
			}
			const b = e.target.closest("button[data-act]");
			if (!b) return;
			const id = b.dataset.id,
				act = b.dataset.act,
				p = id === "free" ? null : entry(S.learn, id);
			if (act === "listen" && p) {
				chain++;
				speakPhrase(p);
			}
			if (act === "hear") {
				chain++;
				speakPhrase(entry(b.dataset.lang, id));
			}
			if (act === "all") hearAll(id);
			if (act === "say") sayIt(id, b);
			if (act === "record") recordMe(id, b);
			if (act === "mine") {
				stopSpeech();
				playMine(id);
			}
			if (act === "compare" && p) {
				const my = ++chain;
				await speakPhrase(p);
				if (my === chain) {
					await sleep(400);
					if (my === chain) playMine(id);
				}
			}
		});
		// Keyboard for tests: Space says it (or shows the meaning), 1 2 3 mark it.
		// Keys reach the document from desk too, so only act while this page is on screen,
		// and look through the shadow boundary for the element that really has focus.
		on(document, "keydown", (e) => {
			if (!ASK || MIC.isOpen() || e.ctrlKey || e.altKey || e.metaKey || !visible()) return;
			const t = e.composedPath ? e.composedPath()[0] : e.target;
			if (t && t.closest && t.closest("input, select, textarea, [contenteditable]")) return;
			if (e.key === " " && !ASK.answered()) {
				e.preventDefault();
				ASK.say();
			} else if (ASK.answered() && ["1", "2", "3"].includes(e.key)) {
				e.preventDefault();
				ASK.verdict({ 1: "got", 2: "close", 3: "missed" }[e.key]);
			}
		});
		on(R, "input", (e) => {
			if (!e.target.classList.contains("vnote")) return;
			saveVet(entry(S.learn, e.target.dataset.id), { note: e.target.value }, 1500);
		});
		on(R, "change", (e) => {
			if (e.target.classList.contains("vnote")) paintVet(entry(S.learn, e.target.dataset.id));
		});
		$("#micBtn").onclick = openMicCheck;
		MIC.readPermission();
		$("#learn").onchange = (e) => {
			S.learn = e.target.value;
			saveSettings();
			redraw();
		};
		$("#also").onchange = (e) => {
			if (!e.target.matches("input[type=checkbox]")) return;
			S.also = [...$("#also").querySelectorAll("input:checked")].map((i) => i.value);
			saveSettings();
			redraw();
		};
		$("#recLang").onchange = (e) => {
			S.rec[S.learn] = e.target.value;
			saveSettings();
			checkRecogniser();
			updateStatus();
		};
		$("#voice").onchange = (e) => {
			if (e.target.value) {
				S.voice[S.learn] = e.target.value;
				saveSettings();
				updateStatus();
			}
		};
		$("#rate").oninput = (e) => {
			$("#rateVal").textContent = (+e.target.value).toFixed(1);
			S.rate = +e.target.value;
			saveSettings();
		};
		$("#filter").onchange = applyFilter;
		// On a phone the language, voice and speed controls fold away behind one button,
		// so the banner that stays on screen is only the modes and the lessons.
		$("#optsBtn").onclick = () => {
			// Keep the phrase you were reading just under the banner as it grows or shrinks.
			const before = head().offsetHeight,
				a = captureAnchor();
			const open = R.classList.toggle("opts-open");
			$("#optsBtn").setAttribute("aria-expanded", String(open));
			setHeadHeight();
			if (a) {
				a.top += head().offsetHeight - before;
				restoreAnchor(a);
			}
			spy();
		};

		// Leaving the page in desk: stop talking and let go of the microphone. Desk hides the page
		// some time after the route changes, so watch for the page itself losing its size.
		const gone = new ResizeObserver(() => {
			if (dead || visible()) return;
			MIC.close();
			if (stopRecording) stopRecording();
			stopSpeech();
			releaseMic();
		});
		gone.observe(R);
		destroyHooks.push(() => gone.disconnect());
		destroyHooks.push(() => {
			MIC.close();
			stopSpeech();
			releaseMic();
		});

		renderControls();
		paintControls();
		renderNav();
		renderPhrases();
		updateCounts();
		applyFilter();
		showMode(false);
		setHeadHeight();
		spy();
		loadVoices();
		if (window.speechSynthesis) on(speechSynthesis, "voiceschanged", loadVoices);
		paintSync(store.status());
		REC_DB.keys()
			.then((ks) => {
				(ks || []).forEach((k) => REC_KEYS.add(k));
				refreshMineButtons();
			})
			.catch(() => {});
		// For tests and for a look from the console: the page's state, read-only use.
		R.__speak = { S, store, AUD, entry, clipFor, stats };
	}

	async function loadManifest() {
		try {
			const r = await fetch(AUDIO_BASE + "/manifest.json", { cache: "no-cache", credentials: "same-origin" });
			if (!r.ok) return null;
			return await r.json();
		} catch (e) {
			return null;
		}
	}

	return {
		root: R,
		destroy() {
			if (dead) return;
			dead = true;
			destroyHooks.forEach((f) => {
				try {
					f();
				} catch (e) {
					/* keep going */
				}
			});
			offs.forEach((f) => f());
			store.destroy();
			R.remove();
			style.remove();
		},
	};
}
