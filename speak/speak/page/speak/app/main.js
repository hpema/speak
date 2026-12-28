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
import { callApi, makeStore, newId } from "./store.js";
import { englishClipId, englishText } from "./clipname.js";
import { IDLE_MS, dashboardHtml, dayKey, dayPickText, dayTotals, makeClock, withGoal } from "./practice.js";
import { ONE_LISTENER, SILENT_DB, levelWidth, makeMicCheck, meterOf, micErrorText, micPermission, openMic, recognise, recogniserErrorText, recordTurn, SOUND_DB } from "./mic.js";

const AUDIO_BASE = "/files/speak-audio";

const SHELL = `
<header>
  <div class="toprow">
    <nav class="modes" id="modes" aria-label="Modes">
      <button data-mode="phrases">Phrases</button>
      <button data-mode="say">Test me</button>
      <button data-mode="listen">Listening</button>
      <button data-mode="scenes">Scenes</button>
      <button data-mode="walk">Walk</button>
      <button data-mode="time" title="Practice time" aria-label="Practice time"><svg class="clk" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span class="tw">Time</span><small class="todaymin"></small></button>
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
    <label>Recogniser <select id="engine"><option value="sounds">Sounds, on the site</option><option value="site">Azure, on the site</option><option value="browser">This browser's</option></select></label>
    <label>Recogniser accent <select id="recLang"></select></label>
    <label>Voice <select id="voice"><option>loading...</option></select></label>
    <label>Speed <input id="rate" type="range" min="0.5" max="1.1" step="0.1" value="0.8"><span id="rateVal">0.8</span></label>
    <label title="A try at or above this passes: in Say it, Test me, Scenes and Walk">Pass mark <select id="passMark"><option value="60">60%</option><option value="70">70%</option><option value="80">80%</option><option value="90">90%</option><option value="100">100%</option></select></label>
    <label title="After a try below the pass mark, the phrase plays slowly, then at your speed"><input type="checkbox" id="slowMiss"> Slowly after a miss</label>
    <label class="only-phrases">Show
      <select id="filter">
        <option value="all">All phrases</option>
        <option value="none">Not checked yet</option>
        <option value="fix">Needs fix</option>
        <option value="ok">Speaker OK</option>
        <option value="hard">Hard ones</option>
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
<div id="walkView" hidden></div>
<div id="timeView" hidden></div>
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
			{ learn: "ar", also: ["hi", "gu"], rec: {}, voice: {}, rate: 0.8, mode: "phrases", speakPrompt: false, roundSize: 10, lessons: null, lastCopy: "" },
			readJSON(SET_KEY, {})
		);
		if (!LANG[S.learn]) S.learn = "ar";
		if (!["phrases", "say", "listen", "scenes", "walk", "time"].includes(S.mode)) S.mode = "phrases";
		if (!["repeat", "memory"].includes(S.walkStyle)) S.walkStyle = "repeat";
		if (!["lesson", "shuffle"].includes(S.walkOrder)) S.walkOrder = "lesson";
		if (typeof S.walkEnglish !== "boolean") S.walkEnglish = true;
		if (![60, 70, 80, 90, 100].includes(S.walkPass)) S.walkPass = 80; // Walk moves on at this score
		if (![0, 2, 3, 5, 10].includes(S.walkTries)) S.walkTries = 0; // 0: as many tries as it takes
		if (typeof S.slowMiss !== "boolean") S.slowMiss = true; // after a try below the pass mark: slowly, then at your speed
		// Chrome's own recogniser where it can hear the language (Edge cannot do Arabic); Azure on the site otherwise.
		if (!["sounds", "site", "browser"].includes(S.engine)) S.engine = SR && !IS_EDGE ? "browser" : "site";
		S.also = (Array.isArray(S.also) ? S.also : []).filter((c) => LANG[c]);
		S.rec = S.rec || {};
		S.voice = S.voice || {};
		// One set of ticked lessons for Test me, Listening and Walk (null: all of them). Each kept its
		// own before 28 Dec: Walk's carry over first, as the one used most and the key to its Continue.
		if (!Array.isArray(S.lessons)) {
			const t = S.ticks || {};
			S.lessons = t.walk || t.say || t.listen || null;
		}
		delete S.ticks;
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
		AUD.voices.forEach((v) => v.code !== "en" && (FILE_VOICES[v.code] = FILE_VOICES[v.code] || []).push(v));
		const EN_FILE = AUD.voices.find((v) => v.code === "en") || null; // the voice that reads each phrase's English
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
			if (WALK) pauseWalk();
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
			refreshHard();
		}

		// ---------- the hard ones ----------
		// A phrase is hard when two of its last three tries at saying it, in Say it, Test me, Scenes
		// or Walk, came in below the pass mark. It leaves the list once two of its last three reach it.
		// Worked out from the tries kept on the site, so the phone and the computer agree.
		const HARD_KINDS = new Set(["practise", "say", "scene", "walk"]);
		const passMark = () => S.walkPass;
		// Whether a try reached the pass mark: its score, or with no score (I don't know, a failed
		// recogniser) the verdict you gave. Nothing heard is no try at the words.
		function reached(a) {
			if (a.pct != null) return a.pct >= passMark();
			if (a.verdict === "got") return true;
			if (a.verdict === "close" || a.verdict === "missed") return false;
			return null;
		}
		// Phrase id -> its last three tries, oldest first.
		function lastThree(code) {
			const by = {};
			store.state.attempts.forEach((a) => {
				if (a.code !== code || !HARD_KINDS.has(a.kind)) return;
				const ok = reached(a);
				if (ok != null) (by[a.id] = by[a.id] || []).push({ t: Date.parse(a.at) || 0, ok, pct: a.pct });
			});
			Object.values(by).forEach((l) => {
				l.sort((x, y) => x.t - y.t);
				l.splice(0, Math.max(0, l.length - 3));
			});
			return by;
		}
		// The hard ones among ids, the hardest first: three misses before two, then the lowest best score.
		function hardOnes(code, ids) {
			const by = lastThree(code),
				out = [];
			ids.forEach((id) => {
				const l = by[id],
					p = entry(code, id);
				if (!p || !l) return;
				const misses = l.filter((x) => !x.ok).length;
				if (misses >= 2) out.push({ id, p, misses, of: l.length, best: Math.max(...l.map((x) => x.pct || 0)) });
			});
			return out.sort((x, y) => y.misses - x.misses || x.best - y.best);
		}
		const allIds = (code) => LESSONS.flatMap((g, gi) => lessonIds(gi, code));
		const tickedLessons = () => (Array.isArray(S.lessons) ? S.lessons : LESSONS.map((g, gi) => gi + 1));
		const tickedIds = () => tickedLessons().flatMap((n) => lessonIds(n - 1, S.learn));
		const hardText = (h) => `${h.misses} of your last ${h.of} tries came in below ${passMark()}%${h.best ? `; best ${h.best}%` : ""}.`;
		const HARD_RULE = () =>
			`A phrase is hard when two of its last three tries, anywhere in the app, came in below the pass mark (${passMark()}%). It leaves the list once two of its last three reach it.`;
		// Show which phrases are hard: a line on each phrase card, and the counts in Test me and Walk.
		function refreshHard() {
			const hard = new Map(hardOnes(S.learn, allIds(S.learn)).map((h) => [h.id, h]));
			$("#phrasesView")
				.querySelectorAll(".phrase[data-pid]")
				.forEach((c) => {
					const line = c.querySelector(".hardline");
					if (!line) return;
					const h = hard.get(c.dataset.pid);
					c.classList.toggle("is-hard", !!h);
					line.hidden = !h;
					line.textContent = h ? "Hard: " + hardText(h) : "";
				});
			paintHard();
			paintTestHard();
		}
		function setPass(v) {
			S.walkPass = v;
			saveSettings();
			$("#passMark").value = String(v);
			const wp = $("#walkView #walkPass");
			if (wp) wp.value = String(v);
			refreshHard();
			if ($("#filter").value === "hard") applyFilter();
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
			const eng = $("#engine"),
				siteOpt = eng.querySelector('[value="site"]');
			siteOpt.disabled = !store.state.recogniser;
			siteOpt.textContent = store.state.recogniser ? "Azure, on the site" : "Azure (not set up on this site)";
			const soundsOpt = eng.querySelector('[value="sounds"]');
			soundsOpt.disabled = !store.state.sounds || L.code !== "ar";
			soundsOpt.textContent = L.code !== "ar" ? "Sounds (Arabic only)" : store.state.sounds ? "Sounds, on the site" : "Sounds (not running on this site)";
			eng.value = siteEngine() || "browser";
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
              <button data-act="slow" data-id="${id}">Slowly</button>
              <button class="primary" data-act="say" data-id="${id}">Say it</button>
              <button class="one-listener" data-act="record" data-id="${id}">Record me</button>
              <button data-act="mine" data-id="${id}"${mine ? "" : " disabled"}>Play mine</button>
              <button data-act="compare" data-id="${id}"${mine ? "" : " disabled"}>Compare</button>
              ${hearAll}
            </div>
          </div>
          ${others}
          <div class="result" id="res-${id}"></div>
          <div class="hardline" hidden></div>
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
			refreshHard();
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
			return S.mode === "phrases" ? $("#phrasesView") : S.mode === "scenes" ? $("#scenesView") : S.mode === "walk" ? $("#walkView") : $("#testView");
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
			const hard = f === "hard" ? new Set(hardOnes(S.learn, allIds(S.learn)).map((h) => h.id)) : null;
			R.querySelectorAll("section.group").forEach((sec) => {
				let shown = 0,
					phrases = 0;
				sec.querySelectorAll(".phrase").forEach((c) => {
					const p = entry(S.learn, c.dataset.pid);
					const show = f === "all" || (!!p && (hard ? hard.has(p.id) : vetOf(p).s === f));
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
		// The recorded English for a phrase's English text, or null to use the browser's voice.
		function englishClip(text) {
			const t = englishText(text),
				id = englishClipId(t),
				c = EN_FILE && AUD.clips[EN_FILE.id] && AUD.clips[EN_FILE.id][id];
			if (!c || c.t !== t) return null;
			return { v: EN_FILE, c, url: `${AUDIO_BASE}/${encodeURIComponent(EN_FILE.id)}/${id}.mp3${c.h ? "?v=" + encodeURIComponent(c.h) : ""}` };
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
		// Slowly, then at your speed: after a try below the pass mark (Slowly after a miss), and the Slowly button.
		const SLOW = 0.75;
		const slowRate = (rate) => Math.max(0.5, Math.round((rate || +$("#rate").value) * SLOW * 100) / 100);
		async function speakSlowThenFull(p) {
			const my = ++chain;
			await speakPhrase(p, slowRate());
			if (my !== chain) return false;
			await sleep(400);
			if (my !== chain) return false;
			await speakPhrase(p);
			return my === chain;
		}
		async function speakWord(p, i) {
			const k = clipFor(p),
				onWord = (j) => highlight(p.id, p.code, j === -1 ? -1 : i);
			const span = k && k.c.w && k.c.w[i];
			if (span && (await playClip(k, onWord, +$("#rate").value, [Math.max(0, span[0] - 0.04), span[1] + 0.06, i]))) return;
			return speakWords([p.words[i].t], onWord, p.code);
		}
		async function speakEnglish(text) {
			const k = englishClip(text);
			if (k && (await playClip(k, () => {}, 1))) return;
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
			if (useSounds()) parts.push(`<b class="ok">recogniser: the sounds model on the site, against the native recordings</b>`);
			else if (useSite()) parts.push(`<b class="ok">recogniser: Azure on the site, ${esc($("#recLang").value)}</b>`);
			else if (!SR) parts.push(`<b class="no">no speech recognition in this browser</b> (recording still works; try Chrome)`);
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
		// Letter by letter against the phrase (spaces aside): khams for khamsa is 75%, not a whole word found.
		// Accepted other spellings come in as their own targets.
		function score(target, heard, code) {
			const norm = normFor(code);
			const t = norm(target).replace(/ /g, ""),
				h = norm(heard).replace(/ /g, "");
			if (!t || !h) return 0;
			return sim(t, h);
		}
		// The phrase and every way it may be written: Gulf ch (چ) comes back from a recogniser as ك, ج or تش.
		function targetsOf(p) {
			const t = [p.text].concat(p.alt);
			return t.concat(t.filter((x) => /چ/.test(x)).flatMap((x) => [x.replace(/چ/g, "ج"), x.replace(/چ/g, "تش")]));
		}
		function bestScore(p, alts) {
			const targets = targetsOf(p);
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
		function judge(p, alts, pass = 85) {
			const usable = alts.filter((a) => inScript(p.code, a.text));
			if (!usable.length) return { pct: null, heard: alts[0].text, wrong: true, suggest: null };
			const { best, bestText } = bestScore(p, usable);
			const pct = Math.round(best * 100);
			return { pct, pass, heard: bestText, wrong: false, suggest: pct >= pass ? "got" : pct >= 50 ? "close" : "missed" };
		}
		function wrongScriptHtml(heard) {
			const L = L0();
			if (useSite())
				// Azure's Arabic model also knows English, and writes English words for a try it cannot make out.
				return `<div class="verdict bad">Azure could not make out ${esc(L.name)} words: it wrote English.</div>
    <div class="heard">${esc(heard)}</div>
    <div class="tip">Nothing to switch: say it again after the beep, a little slower and clearer.</div>`;
			return `<div class="verdict bad">It heard English letters, so it listened as English, not ${esc(L.name)}.</div>
    <div class="heard">${esc(heard)}</div>
    <div class="tip">${
			IS_EDGE
				? `Edge's speech recogniser writes English whatever accent you pick (tested 18 Dec), so it cannot check your ${esc(L.name)}. Open this page in Chrome to practise speaking. Mark yourself for now.`
				: `The recogniser in this browser did not switch to ${esc(L.name)}. Try another accent under Recogniser accent, or open this page in Chrome. Mark yourself for now.`
		}</div>`;
		}
		// A try's verdict: from the sounds model when it heard the try, else from the words a recogniser wrote.
		function judgeTry(p, r, pass = passMark()) {
			if (!r.sounds) return judge(p, r.alts, pass);
			const pct = r.sounds.pct;
			return { pct, pass, heard: soundsText(r.sounds.heard), wrong: false, sounds: r.sounds, suggest: pct >= pass ? "got" : pct >= 50 ? "close" : "missed" };
		}
		// The sounds model's Halabi set, written the way the lessons write Arabic.
		const SOUND = { H: "ḥ", E: "ʿ", x: "kh", g: "gh", q: "q", T: "ṭ", S: "ṣ", D: "ḍ", Z: "ẓ", "<": "ʾ", $: "sh", sh: "sh", "^": "th", th: "th", "*": "dh", aa: "ā", ii: "ī", uu: "ū", A: "a", AA: "ā", AH: "a", I: "i", II: "ī", U: "u", UU: "ū" };
		const LONG = /^(aa|ii|uu|AA|II|UU)$/;
		const soundBase = (x) => (x && x.length === 2 && x[0] === x[1] && !LONG.test(x) ? x[0] : x);
		function soundName(x) {
			if (!x) return "";
			if (SOUND[x]) return SOUND[x];
			const b = soundBase(x);
			return b !== x ? (SOUND[b] || b).repeat(2) : x;
		}
		const soundsText = (list) => (list || []).map(soundName).join(" ");
		const KEY_TIP = {
			H: ["ḥ", "ح", "breathe it out hard from deep in the throat, like fogging a mirror; a plain h is too light"],
			E: ["ʿ", "ع", "squeeze the throat as the vowel starts: it is a sound of its own, not a plain vowel"],
			x: ["kh", "خ", "scrape the back of the mouth, like the ch in Scottish loch; not a k"],
			g: ["gh", "غ", "a gargle at the back of the mouth, like a French r"],
			q: ["q", "ق", "further back than k, deep in the throat"],
			T: ["ṭ", "ط", "a heavy t: tongue low and back, and the vowel beside it goes dark"],
			S: ["ṣ", "ص", "a heavy s: tongue low and back, and the vowel beside it goes dark"],
			D: ["ḍ", "ض", "a heavy d: tongue low and back, and the vowel beside it goes dark"],
			Z: ["ẓ", "ظ", "a heavy dh: tongue low and back, and the vowel beside it goes dark"],
		};
		function soundsHtml(j) {
			const s = j.sounds,
				pass = j.pass || 85;
			const cls = j.pct >= pass ? "good" : j.pct >= 50 ? "mid" : "bad";
			const words = j.pct >= pass ? "Your sounds match the native." : j.pct >= 50 ? "Close: some sounds differ." : "Many sounds differ.";
			const cell = (x, st) => `<span class="snd${st.same ? "" : " off"}${st.key ? " key" : ""}">${x ? esc(soundName(x)) : "&nbsp;"}</span>`;
			const cols = (s.steps || []).map((st) => `<span class="sndcol">${cell(st.want, st)}${cell(st.got, st)}</span>`).join("");
			const tips = [];
			// A tip per key sound once the try is near the phrase; for another word altogether they would be noise.
			(s.raw >= 50 ? s.key_wrong || [] : []).forEach((k) => {
				const t = KEY_TIP[soundBase(k.want)];
				if (!t) return;
				const line = `${t[0]} (${t[1]}): ${k.got ? "you said " + soundName(k.got) : "it was missing"}. ${t[2][0].toUpperCase() + t[2].slice(1)}.`;
				if (!tips.includes(line)) tips.push(line);
			});
			const who = String(s.voice || "").split("-")[2] || "";
			return `<div class="verdict ${cls}">${words} ${j.pct}%</div>
    <div class="sndgrid"><span class="sndlab"><span>${esc(who.replace(/Neural$/, "") || "Native")}</span><span>You</span></span>${cols}</div>
    ${tips.map((t) => `<div class="tip sndtip">${esc(t)}</div>`).join("")}${
				(s.key_wrong || []).length && s.raw > s.pct ? `<div class="tip">The other sounds come to ${s.raw}%, but a key sound has to be right to pass.</div>` : ""
			}`;
		}
		function judgeHtml(j, alts, dir) {
			if (j.sounds) return soundsHtml(j);
			if (j.wrong) return wrongScriptHtml(j.heard);
			const pass = j.pass || 85;
			const cls = j.pct >= pass ? "good" : j.pct >= 50 ? "mid" : "bad";
			const words = j.pct >= pass ? "It understood you." : j.pct >= 50 ? "Partly understood." : "Not understood.";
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
		// ---------- the site's recogniser ----------
		// Azure, through speak.api.recognise: the page records the try itself and sends it. It hears
		// one-word answers the browser's recogniser drops, and works in any browser, Edge included.
		// The sounds model (Arabic only) compares your sounds with the native recordings, where Azure
		// and the browser guess the words. Both on the site work the same way: the page records the try.
		const siteEngine = () => (S.engine === "sounds" && store.state.sounds && S.learn === "ar" ? "sounds" : S.engine === "site" && store.state.recogniser ? "site" : null);
		const useSite = () => !!siteEngine();
		const useSounds = () => siteEngine() === "sounds";
		let hearCtx = null; // one AudioContext for every try: a phone may refuse a new one later on
		function audioCtx() {
			const AC = window.AudioContext || window.webkitAudioContext;
			if (!AC) return null;
			if (!hearCtx || hearCtx.state === "closed") hearCtx = new AC();
			if (hearCtx.state === "suspended") hearCtx.resume().catch(() => {});
			return hearCtx;
		}
		// One try heard by the site. Resolves like recognise(): { alts, error, stages, ... }, plus the
		// recording as blob and how long the site took (ms).
		async function hearOnSite(p, { onStage, onLevel, onLive, max = 7000, control } = {}) {
			let st;
			try {
				st = await getStream();
			} catch (e) {
				return { alts: null, error: "mic " + e.name, detail: e.message || "" };
			}
			const t = await recordTurn(st, { onStage, onLevel, onLive, max, control, ctx: audioCtx() || undefined });
			const track = st.getAudioTracks()[0],
				set = track && track.getSettings ? track.getSettings() : {};
			t.mic = { ec: set.echoCancellation, ns: set.noiseSuppression, agc: set.autoGainControl, rate: set.sampleRate };
			if (t.aborted) return { alts: null, error: "aborted", stages: t.stages };
			if (t.error) return { alts: null, error: t.error, stages: t.stages, peak: t.peak };
			const base = { stages: t.stages, peak: t.peak, blob: t.blob, seconds: t.seconds, liveMs: t.liveMs, mic: t.mic };
			if (!t.speech) return { alts: null, error: "nothing", ...base };
			if (onStage) onStage("checking");
			if (useSounds() && p && p.id) return soundsTry(p, t, base, onStage);
			if (useSounds() && !store.state.recogniser)
				return { alts: null, error: "site", detail: "the sounds check compares you with a phrase; for free speech set Recogniser to this browser's", ...base };
			let res = null,
				err = "";
			for (let k = 0; k < 2 && !res; k++) {
				try {
					res = await callApi("recognise", { audio: t.wav, locale: $("#recLang").value, hints: p ? targetsOf(p) : [] });
				} catch (e) {
					err = e.message || String(e);
					if (!k) await sleep(800); // a phone in a mall drops a request now and then: once more
				}
			}
			if (!res) return { alts: null, error: "network", detail: err, ...base };
			if (res.error) return { alts: null, error: "site", detail: res.error, ms: res.ms, ...base };
			const alts = [];
			(res.alts || []).forEach((a) =>
				[a.text, a.lexical].forEach((x) => x && !alts.some((y) => y.text === x) && alts.push({ text: x, conf: a.conf }))
			);
			if (!alts.length) return { alts: null, error: "nothing", ms: res.ms, ...base, stages: { ...t.stages, sound: true } };
			t.stages.words = true;
			if (onStage) onStage("words");
			return { alts, error: null, ms: res.ms, ...base };
		}
		// The recorded try to the sounds model, with one more go if the request is lost.
		async function soundsTry(p, t, base, onStage) {
			let res = null,
				err = "";
			for (let k = 0; k < 2 && !res; k++) {
				try {
					res = await callApi("sounds", { audio: t.wav, id: p.id });
				} catch (e) {
					err = e.message || String(e);
					if (!k) await sleep(800);
				}
			}
			if (!res) return { alts: null, error: "network", detail: err, ...base };
			if (res.error) return { alts: null, error: "site", detail: res.error, ms: res.ms, ...base };
			if (!(res.heard || []).length) return { alts: null, error: "nothing", ms: res.ms, ...base, stages: { ...t.stages, sound: true } };
			t.stages.words = true;
			if (onStage) onStage("words");
			return { alts: [{ text: soundsText(res.heard) }], sounds: res, error: null, ms: res.ms, ...base };
		}
		// One try, heard by whichever recogniser is set.
		function hear(p, o) {
			return useSite() ? hearOnSite(p, o) : recognise($("#recLang").value, o);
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
				const el = this.el.querySelector(`.stages [data-s="${x}"]`);
				if (el) el.classList.add("on");
				this.say({ live: "Microphone ready...", open: "Microphone open. Speak now.", sound: "Sound is coming through.", checking: "Checking on the site...", words: "Hearing words." }[x]);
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
		async function captureSpeech(onInterim, p) {
			if (useSite()) {
				LIVE.open("Opening the microphone...", true);
				try {
					const r = await hearOnSite(p, {
						max: 10000,
						onStage: (x) => x !== "open" && LIVE.stage(x),
						onLevel: (db) => LIVE.level(db),
						onLive: async (ctx) => {
							await sleep(250); // let the phone finish switching its sound over
							await tone("cue", ctx);
							LIVE.stage("open");
						},
					});
					if (r.alts) MIC.markAllowed();
					return r;
				} finally {
					if (ONE_LISTENER) releaseMic();
					LIVE.close();
					MIC.readPermission();
				}
			}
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
			}, id === "free" ? null : entry(code, id));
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
					j = judgeTry(p, r);
				res.innerHTML = judgeHtml(j, r.alts, dir);
				addLog(id, j.heard + (j.wrong ? " (listened as English)" : ""), j.pct);
				logAttempt({ kind: "practise", code, id, heard: j.heard, pct: j.pct, wrong: j.wrong || undefined });
				if (S.slowMiss && j.suggest !== "got") speakSlowThenFull(p);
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
		let WALK = null; // the walk running, if any
		let ROUND = null,
			SCENE = null,
			ASK = null; // ASK: the question on screen, for the keyboard
		function showMode(reset) {
			const m = S.mode;
			R.classList.remove("mode-phrases", "mode-say", "mode-listen", "mode-scenes", "mode-walk", "mode-time");
			R.classList.add("mode-" + m);
			$("#modes")
				.querySelectorAll("button")
				.forEach((b) => b.classList.toggle("active", b.dataset.mode === m));
			$("#phrasesView").hidden = m !== "phrases";
			$("#testView").hidden = !(m === "say" || m === "listen");
			$("#scenesView").hidden = m !== "scenes";
			$("#walkView").hidden = m !== "walk";
			$("#timeView").hidden = m !== "time";
			if (m !== "walk" && WALK) stopWalk();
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
			} else if (m === "walk") {
				if (!WALK) renderWalkHome();
			} else if (m === "time") renderTime();
			else applyFilter();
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
          <button data-a="slow">Hear it slowly</button>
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
					// Play the right version (slowly first, after a miss), then your try.
					const my = ++chain;
					if (S.slowMiss && suggest !== "got") {
						await speakPhrase(p, slowRate());
						if (my !== chain) return;
						await sleep(400);
						if (my !== chain) return;
					}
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
					}, p);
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
						j = judgeTry(p, r);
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
					if (act === "slow") {
						stopSpeech();
						speakSlowThenFull(p);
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
			const ticks = tickedLessons();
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
        ${kind === "say" ? `<button id="hardRound">The hard ones</button>` : ""}
        <label>Round of <select id="roundSize">${[5, 10, 20].map((n) => `<option${n === S.roundSize ? " selected" : ""}>${n}</option>`).join("")}</select> phrases</label>
        ${kind === "say" ? `<label><input type="checkbox" id="speakPrompt"${S.speakPrompt ? " checked" : ""}> Speak the English prompt aloud</label>` : ""}
      </div>
      <div class="tip" style="margin-bottom:6px">The lessons you tick are the same in Test me, Listening and Walk.</div>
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
			const hb = view.querySelector("#hardRound");
			if (hb) hb.onclick = () => startRound(kind, true);
			paintTestHard();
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
						S.lessons = [...view.querySelectorAll("input[data-lesson]:checked")].map((x) => +x.dataset.lesson);
						saveSettings();
						paintTestHard();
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
		// The Test me button for the hard ones in the lessons ticked there, with how many.
		function paintTestHard() {
			const b = $("#testView #hardRound");
			if (!b) return;
			const n = hardOnes(S.learn, tickedIds()).length;
			b.textContent = n ? `The hard ones (${n})` : "No hard ones";
			b.disabled = !n;
			b.title = HARD_RULE();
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
		async function startRound(kind, hard) {
			const code = S.learn;
			const lessons = tickedLessons();
			// The hard ones: the hardest, a round's worth, in a mixed order.
			const queue = hard
				? shuffle(
						hardOnes(code, tickedIds())
							.slice(0, S.roundSize)
							.map((h) => h.id)
					)
				: pickRound(kind, code, lessons, S.roundSize);
			if (!queue.length) {
				tell(hard ? "No hard ones in the lessons you ticked." : "Tick at least one lesson first.");
				return;
			}
			const base = queue.length;
			const round = (ROUND = { kind, code, hard: !!hard, queue: queue.slice(), i: 0, results: [], again: new Set() });
			const view = $("#testView");
			view.innerHTML = `<h2>${KIND[kind].title}${hard ? ": the hard ones" : ""}</h2>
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
			view.querySelector("#again").onclick = () => startRound(round.kind, round.hard);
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

		// ---------- Walk: hands-free, round and round the lessons ----------
		// It plays a phrase, beeps, listens while you say it, plays a tone for how it went, and
		// moves on, until you stop it. Made for walking about with the screen on: it keeps the
		// screen awake, and pauses while the screen is off, since the browser's recogniser stops then.
		// Tries are saved as kind "walk" and leave Test me progress alone.
		const WALK_STYLES = {
			repeat: ["Repeat after me", "You hear the English, then the phrase, and say it straight back. Below your score you hear it again and go again."],
			memory: ["From memory", "You hear the English and say it in the language, then hear the right version. Below your score you go again."],
		};
		const TONES = {
			cue: [[880, 0.16]],
			got: [[660, 0.1], [990, 0.16]],
			close: [[700, 0.18]],
			missed: [[330, 0.25]],
			nothing: [[300, 0.1], [300, 0.1]],
		};
		let toneCtx = null;
		// A short tune; while the mic is open, played on the recording's own AudioContext (ctx).
		function tone(kind, ctx) {
			const AC = window.AudioContext || window.webkitAudioContext;
			if (!AC) return sleep(0);
			if (!ctx) {
				if (!toneCtx || toneCtx.state === "closed") toneCtx = new AC();
				ctx = toneCtx;
			}
			if (ctx.state !== "running") ctx.resume().catch(() => {}); // suspended, or interrupted by the phone
			let t = ctx.currentTime + 0.02;
			TONES[kind].forEach(([f, d]) => {
				const o = ctx.createOscillator(),
					g = ctx.createGain();
				o.frequency.value = f;
				g.gain.setValueAtTime(0.0001, t);
				g.gain.exponentialRampToValueAtTime(0.25, t + 0.015);
				g.gain.exponentialRampToValueAtTime(0.0001, t + d);
				o.connect(g).connect(ctx.destination);
				o.start(t);
				o.stop(t + d + 0.02);
				t += d + 0.05;
			});
			return sleep((t - ctx.currentTime) * 1000 + 60);
		}
		function walkQueue() {
			const ids = tickedIds();
			return S.walkOrder === "shuffle" ? shuffle(ids) : ids;
		}
		// The hard ones in the lessons ticked for Walk, the hardest first.
		const hardQueue = () => hardOnes(S.learn, tickedIds()).map((h) => h.id);
		// Where the last walk got to, kept on this device, so Continue picks it up. It belongs to the
		// lessons and order ticked then; tick others and Start begins afresh (tick them back to continue).
		const walkKey = () => tickedLessons().join(",") + ":" + S.walkOrder;
		function savedSpot() {
			const a = S.walkAt;
			return a && a.code === S.learn && a.key === walkKey() && a.id ? a : null;
		}
		// The queue and place to continue at: the same phrase, found again in today's lessons.
		function spotQueue(a) {
			const queue = a.queue ? a.queue.filter((id) => entry(S.learn, id)) : walkQueue();
			let i = queue.indexOf(a.id);
			if (i < 0) i = Math.max(0, Math.min(a.i || 0, queue.length - 1));
			return { queue, i };
		}
		function keepSpot(w) {
			if (WALK !== w || w.hard || !w.queue[w.i]) return; // a walk of the hard ones leaves Continue as it was
			S.walkAt = { code: w.code, key: w.key, id: w.queue[w.i], i: w.i, round: w.round, at: new Date().toISOString(), queue: w.order === "shuffle" ? w.queue : undefined };
			saveSettings();
		}
		function paintWalkStart() {
			const el = $("#walkView .walkgo");
			if (!el) return;
			const a = savedSpot();
			if (!a) {
				el.innerHTML = `<button class="primary big" id="walkStart">Start</button>`;
			} else {
				const { queue, i } = spotQueue(a),
					d = new Date(a.at),
					id = queue[i];
				el.innerHTML = `<button class="primary big" id="walkGo">Continue</button><button id="walkStart">Start again</button>
          <div class="tip">From phrase ${i + 1} of ${queue.length}, lesson ${LESSON_OF[id]} ${esc(LESSONS[LESSON_OF[id] - 1].name)}${a.round > 1 ? `, round ${a.round}` : ""}: where you stopped ${dayOf(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}.</div>`;
				el.querySelector("#walkGo").onclick = () => startWalk(true);
			}
			el.querySelector("#walkStart").onclick = () => startWalk(false);
		}
		// The next step after a walk: the phrases that keep coming in below the pass mark.
		function paintHard() {
			const el = $("#walkView .walkhard");
			if (!el) return;
			const list = hardOnes(S.learn, tickedIds()),
				dir = L0().dir;
			const how = "In a walk of the hard ones each phrase plays slowly, then at your speed, and the walk ends when none is left.";
			if (!list.length) {
				el.innerHTML = `<div class="tip"><b>The hard ones:</b> none in the lessons you ticked. ${HARD_RULE()}</div>`;
				return;
			}
			el.innerHTML = `<div class="btns left"><button id="walkHard">The hard ones (${list.length})</button></div>
        <details class="hardlist"><summary>Which ones</summary>${list
					.map((h) => `<div class="hardrow"><span>${esc(h.p.en)}</span><span dir="${dir}">${esc(h.p.text)}</span><span class="tip">${esc(hardText(h))}</span></div>`)
					.join("")}</details>
        <div class="tip">${HARD_RULE()} ${how}</div>`;
			el.querySelector("#walkHard").onclick = () => startWalk(false, true);
		}
		function renderWalkHome(last) {
			const L = L0(),
				view = $("#walkView");
			const ticks = tickedLessons();
			const lessons = LESSONS.map((g, gi) => {
				const n = lessonIds(gi, L.code).length;
				return `<label class="lessonpick"><input type="checkbox" data-lesson="${gi + 1}"${ticks.includes(gi + 1) ? " checked" : ""}${n ? "" : " disabled"}> ${gi + 1} ${esc(g.name)} <span class="tip">${n}</span></label>`;
			}).join("");
			view.innerHTML = `
    <h2>Walk: hands-free practice</h2>
    ${last ? walkSummary(last) : ""}
    <div class="card">
      <div class="btns left walkgo" style="margin-bottom:12px"></div>
      <div class="walkhard"></div>
      <div class="walkopts">
        ${Object.entries(WALK_STYLES)
					.map(([k, [name, tip]]) => `<label class="walkstyle"><input type="radio" name="walkStyle" value="${k}"${S.walkStyle === k ? " checked" : ""}> <b>${name}</b><span class="tip">${tip}</span></label>`)
					.join("")}
        <label><input type="checkbox" id="walkEnglish"${S.walkEnglish ? " checked" : ""}> Hear the English first in Repeat after me</label>
        <label>Move on at <select id="walkPass">${[60, 70, 80, 90, 100].map((v) => `<option value="${v}"${S.walkPass === v ? " selected" : ""}>${v}%</option>`).join("")}</select></label>
        <label>Tries <select id="walkTries">${[
					[0, "as many as it takes"],
					[2, "2 at most"],
					[3, "3 at most"],
					[5, "5 at most"],
					[10, "10 at most"],
				]
					.map(([v, t]) => `<option value="${v}"${S.walkTries === v ? " selected" : ""}>${t}</option>`)
					.join("")}</select></label>
        <label>Order <select id="walkOrder"><option value="lesson"${S.walkOrder === "lesson" ? " selected" : ""}>Lesson by lesson</option><option value="shuffle"${S.walkOrder === "shuffle" ? " selected" : ""}>Shuffled</option></select></label>
      </div>
      <div class="lessonpicks">${lessons}</div>
      <div class="tip" style="margin-top:6px">The lessons you tick are the same in Test me, Listening and Walk.</div>
      <p class="tip" style="margin:14px 0 0">Press Start and keep the phone in your hand with the screen on. It plays a phrase, beeps, and listens while you say it.
        A rising tone means it understood you, one middle note means close, a low note means missed, and two short low notes mean it heard nothing.
        Below the score you set, it plays the phrase again (slowly, then at your speed, with Slowly after a miss ticked at the top) and you go again, until you reach it or the tries you allow run out; Next skips one you cannot get. The score counts letters, so a word half said is half the score. It goes round and round the lessons you tick until you press Stop, and pauses if it hears nothing three times in a row. These tries do not change your Test me progress.</p>
      <div class="tip" style="margin-top:8px">Wired earphones work best. Bluetooth earbuds switch to phone-call sound while the microphone is open, so the voice sounds flatter.</div>
    </div>`;
			view.querySelectorAll('input[name="walkStyle"]').forEach(
				(r) =>
					(r.onchange = () => {
						S.walkStyle = r.value;
						saveSettings();
					})
			);
			view.querySelector("#walkEnglish").onchange = (e) => {
				S.walkEnglish = e.target.checked;
				saveSettings();
			};
			view.querySelector("#walkPass").onchange = (e) => setPass(+e.target.value);
			view.querySelector("#walkTries").onchange = (e) => {
				S.walkTries = +e.target.value;
				saveSettings();
			};
			view.querySelector("#walkOrder").onchange = (e) => {
				S.walkOrder = e.target.value;
				saveSettings();
				paintWalkStart();
			};
			view.querySelectorAll("input[data-lesson]").forEach(
				(cb) =>
					(cb.onchange = () => {
						S.lessons = [...view.querySelectorAll("input[data-lesson]:checked")].map((x) => +x.dataset.lesson);
						saveSettings();
						paintWalkStart();
						paintHard();
					})
			);
			paintWalkStart();
			paintHard();
		}
		function walkSummary(w) {
			const t = w.tally,
				mins = Math.max(1, Math.round((Date.now() - w.started) / 60000));
			const left = w.hard ? hardQueue().length : 0;
			return `<div class="card"><div class="bigline">${w.hard ? "The hard ones" : "Walk"} done: ${t.tries} ${t.tries === 1 ? "try" : "tries"} in ${mins} min</div>
      <div class="tip">${t.got} understood, ${t.close} close, ${t.missed} missed, ${t.nothing} with nothing heard${t.paused ? `; paused ${t.paused} ${t.paused === 1 ? "time" : "times"} when the screen went off` : ""}.</div>
      ${w.hard ? `<div class="tip">${left ? `${left} still hard.` : "None of the hard ones is left in the lessons you ticked."}</div>` : ""}</div>`;
		}
		function startWalk(resume, hard) {
			if (!SR && !useSite()) return tell("This browser has no speech recogniser. Use Chrome, or set Recogniser to Azure on the site.");
			const spot = !hard && resume === true && savedSpot();
			const { queue, i } = spot ? spotQueue(spot) : { queue: hard ? hardQueue() : walkQueue(), i: 0 };
			if (!queue.length) return tell(hard ? "No hard ones in the lessons you ticked." : "Tick at least one lesson first.");
			stopSpeech();
			releaseMic();
			tone("cue"); // a tap starts the sound, so later tones may play by themselves
			const w = (WALK = {
				code: S.learn,
				style: S.walkStyle,
				english: S.walkStyle === "memory" || S.walkEnglish,
				pass: S.walkPass,
				tries: S.walkTries,
				hard: !!hard,
				queue,
				i,
				round: (spot && spot.round) || 1,
				key: walkKey(),
				order: S.walkOrder,
				step: 0,
				paused: false,
				wake: null,
				lock: null,
				rec: {},
				started: Date.now(),
				tally: { tries: 0, got: 0, close: 0, missed: 0, nothing: 0, paused: 0 },
			});
			drawWalk(w);
			keepAwake(w);
			mediaKeys(w);
			runWalk(w);
		}
		async function keepAwake(w) {
			const el = () => $("#walkView .walkawake");
			if (!navigator.wakeLock) {
				if (el()) el().textContent = "This browser cannot keep the screen on: set a longer screen timeout in the phone's settings.";
				return;
			}
			try {
				if (w.lock && !w.lock.released) return;
				w.lock = await navigator.wakeLock.request("screen");
				if (WALK !== w) return w.lock.release();
				if (el()) el().textContent = "The screen stays on while it runs.";
			} catch (e) {
				if (el()) el().textContent = "Could not keep the screen on (" + e.name + "): set a longer screen timeout.";
			}
		}
		// Earbud and lock-screen buttons, where the phone sends them to the page.
		function mediaKeys(w) {
			const ms = navigator.mediaSession;
			if (!ms) return;
			const set = (a, f) => {
				try {
					ms.setActionHandler(a, f);
				} catch (e) {}
			};
			set("pause", () => WALK === w && pauseWalk());
			set("play", () => WALK === w && resumeWalk());
			set("nexttrack", () => WALK === w && walkNext());
			set("previoustrack", () => WALK === w && walkBack());
		}
		function clearMediaKeys() {
			const ms = navigator.mediaSession;
			if (ms) ["pause", "play", "nexttrack", "previoustrack"].forEach((a) => {
				try {
					ms.setActionHandler(a, null);
				} catch (e) {}
			});
		}
		function drawWalk(w) {
			$("#walkView").innerHTML = `
    <h2>Walk: ${esc(WALK_STYLES[w.style][0])}${w.hard ? ", the hard ones" : ""}</h2>
    <div class="card walk">
      <div class="roundhead"><span class="walkpos"></span><span class="grow"></span><span class="walktally"></span></div>
      <div class="walkstage">Starting...</div>
      <div class="stages walkstages"><span data-s="open">Mic open</span><span data-s="sound">Hears sound</span><span data-s="words">Hears words</span></div>
      <div class="walkphrase"></div>
      <div class="walkheard"></div>
      <div class="walkbtns">
        <button data-w="back">Back</button>
        <button data-w="again">Again</button>
        <button data-w="next">Next</button>
        <button class="primary" data-w="pause">Pause</button>
        <button data-w="stop">Stop</button>
      </div>
      <div class="tip walkawake"></div>
    </div>`;
			$("#walkView .walkbtns").onclick = (e) => {
				const b = e.target.closest("[data-w]");
				if (!b || WALK !== w) return;
				const a = b.dataset.w;
				if (a === "pause") w.paused ? resumeWalk() : pauseWalk();
				if (a === "back") walkBack();
				if (a === "again") walkAgain();
				if (a === "next") walkNext();
				if (a === "stop") stopWalk();
			};
		}
		const walkEl = (s) => $("#walkView " + s);
		function walkSays(text) {
			const el = walkEl(".walkstage");
			if (el) el.textContent = text;
		}
		function paintWalkTally(w) {
			const t = w.tally;
			walkEl(".walktally").innerHTML = `<span class="vg">${t.got}</span> &middot; <span class="vc">${t.close}</span> &middot; <span class="vm">${t.missed + t.nothing}</span>`;
		}
		// Cut the phrase in progress short: speech, the recogniser and any wait.
		function cutStep(w) {
			w.step++;
			stopSpeech();
			if (w.rec.abort) w.rec.abort();
			if (w.wake) w.wake();
		}
		function pauseWalk(byScreen, why) {
			const w = WALK;
			if (!w || w.paused) return;
			w.paused = true;
			w.byScreen = !!byScreen;
			if (byScreen) w.tally.paused++;
			cutStep(w);
			walkSays(byScreen ? "Paused: the screen went off. It goes on when you turn it back on." : why || "Paused.");
			const b = walkEl('[data-w="pause"]');
			if (b) b.textContent = "Go on";
			if (navigator.mediaSession) navigator.mediaSession.playbackState = "paused";
		}
		function resumeWalk() {
			const w = WALK;
			if (!w || !w.paused) return;
			w.paused = false;
			const b = walkEl('[data-w="pause"]');
			if (b) b.textContent = "Pause";
			if (navigator.mediaSession) navigator.mediaSession.playbackState = "playing";
			if (w.wake) w.wake();
		}
		function walkNext() {
			const w = WALK;
			if (!w) return;
			w.i++;
			cutStep(w);
			if (w.paused) resumeWalk();
		}
		function walkAgain() {
			const w = WALK;
			if (!w) return;
			cutStep(w);
			if (w.paused) resumeWalk();
		}
		// The phrase before this one. On the first phrase of a round it plays that one again.
		function walkBack() {
			const w = WALK;
			if (!w) return;
			w.i = Math.max(0, w.i - 1);
			cutStep(w);
			if (w.paused) resumeWalk();
		}
		function stopWalk() {
			const w = WALK;
			if (!w) return;
			WALK = null;
			cutStep(w);
			if (w.lock && !w.lock.released) w.lock.release().catch(() => {});
			clearMediaKeys();
			if (S.mode === "walk") renderWalkHome(w);
		}
		on(document, "visibilitychange", () => {
			if (!WALK) return;
			if (document.visibilityState === "hidden") pauseWalk(true);
			else {
				keepAwake(WALK); // the browser lets go of the screen when it is hidden
				if (WALK.paused && WALK.byScreen) resumeWalk();
			}
		});
		// ---------- Walk's player ----------
		// A phone is hard on a page's sound. Another app's sound (the phone's own voice, the
		// recogniser's beep) pauses it, and Chrome may start it again later, in the middle of your
		// turn, where the recogniser hears the recording instead of you. So Walk downloads each
		// recording before its turn, tells a pause it made from one it did not, and stops every
		// recording dead before it listens. Each phrase's steps are timed and saved on the site
		// (Mic reports, source "walk").
		const WALK_FILES = new Map(); // clip url -> promise of a copy on the phone (an object URL), or null
		function walkFetch(url) {
			if (!WALK_FILES.has(url)) {
				const pr = fetch(url, { credentials: "same-origin" })
					.then((r) => (r.ok ? r.blob() : null))
					.then((b) => (b && b.size ? URL.createObjectURL(b) : null))
					.catch(() => null)
					.then((u) => {
						if (!u && WALK_FILES.get(url) === pr) WALK_FILES.delete(url); // try again next time
						return u;
					});
				WALK_FILES.set(url, pr);
				if (WALK_FILES.size > 40) {
					const [old, opr] = WALK_FILES.entries().next().value;
					WALK_FILES.delete(old);
					opr.then((u) => u && URL.revokeObjectURL(u));
				}
			}
			return WALK_FILES.get(url);
		}
		// The recordings a phrase needs in Walk: its English, when that is heard first, and the phrase.
		function walkClips(w, id) {
			const p = entry(w.code, id);
			if (!p) return { p: null, en: null, ph: null };
			return { p, en: w.english ? englishClip(p.en) : null, ph: clipFor(p) };
		}
		function walkPrefetch(k) {
			[k.en, k.ph].forEach((c) => c && walkFetch(c.url));
		}
		// Stop a recording dead: none of its events can run later, and it cannot start again.
		// A Walk recording still playing reports "stopped", so nothing waits on it for ever.
		function killAudio(a) {
			if (!a) return;
			const end = a.walkEnd;
			a.walkEnd = null;
			a.onplaying = a.onpause = a.onended = a.onerror = null;
			try {
				a.pause();
				a.removeAttribute("src");
				a.load();
			} catch (e) {
				/* gone already */
			}
			if (currentAudio === a) currentAudio = null;
			if (end) end("stopped");
		}
		// Play one recording. Resolves "ended" once it played to the end, "failed" if it would not
		// load or play, "interrupted" if the phone took the sound away and did not give it back, or
		// "stopped" when Walk cut it short (Pause, Again, Next, Stop).
		async function walkPlay(k, rate, what, log, onWord) {
			const token = ++speakToken;
			if (window.speechSynthesis) speechSynthesis.cancel();
			killAudio(currentAudio);
			let src = await Promise.race([walkFetch(k.url), sleep(150).then(() => "wait")]);
			if (src === "wait") {
				const el = walkEl(".walkstage"),
					was = el ? el.textContent : "";
				walkSays("Loading the voice...");
				log(what + " loading");
				src = await Promise.race([walkFetch(k.url), sleep(8000).then(() => "slow")]);
				if (token === speakToken) walkSays(was);
			}
			if (token !== speakToken) return "stopped";
			if (!src || src === "slow") {
				log(what + (src ? " took over 8 s to load" : " would not load"));
				return "failed";
			}
			return new Promise((resolve) => {
				const a = (currentAudio = new Audio(src));
				a.preservesPitch = true;
				a.defaultPlaybackRate = a.playbackRate = rate;
				const marks = k.c.w || [];
				let done = false,
					began = false,
					raf = 0,
					last = null,
					stall = 0,
					retry = 0;
				const mine = () => token === speakToken && currentAudio === a;
				const end = (how) => {
					if (done) return;
					done = true;
					a.walkEnd = null;
					clearTimeout(cap);
					clearTimeout(stall);
					clearTimeout(retry);
					cancelAnimationFrame(raf);
					killAudio(a);
					if (onWord) onWord(-1);
					log(what + " " + how);
					resolve(how);
				};
				// No recording runs on past its length and a moment for one interruption.
				const cap = setTimeout(() => end(began ? "interrupted" : "failed (never started)"), ((k.c.d || 5) / rate) * 1000 + 9000);
				const tick = () => {
					if (done || !mine()) return;
					if (onWord) {
						let i = 0;
						for (let j = 0; j < marks.length; j++) if (marks[j] && a.currentTime >= marks[j][0] - 0.03) i = j;
						if (i !== last) onWord((last = i));
					}
					raf = requestAnimationFrame(tick);
				};
				a.onplaying = () => {
					log(what + (began ? " playing again" : " playing"));
					began = true;
					clearTimeout(stall);
					clearTimeout(retry);
					cancelAnimationFrame(raf);
					raf = requestAnimationFrame(tick);
				};
				a.onended = () => end("ended");
				a.onerror = () => end("failed");
				a.onpause = () => {
					if (done || a.ended) return; // at the end, pause comes just before ended
					if (!mine()) return end("stopped");
					// Not ours: the phone gave the sound to something else for a moment. Ask for it back
					// once; if it stays away, give up on this recording rather than let it play later.
					log(`${what} paused by the phone at ${a.currentTime.toFixed(1)} s`);
					clearTimeout(stall);
					clearTimeout(retry);
					retry = setTimeout(() => !done && a.paused && a.play().catch(() => {}), 700);
					stall = setTimeout(() => end("interrupted"), 5000);
				};
				a.walkEnd = end;
				a.play().catch((e) => {
					// A pause from outside before the sound began also cancels play(): the pause
					// handler above has already asked for the sound back, so leave it to that.
					if (e.name === "AbortError" && !done && mine() && a.paused) return log(`${what} start cut off by the phone`);
					end(`failed (${e.name})`);
				});
			});
		}
		// The browser's own voice, for what has no recording. It gets a time limit and is silenced
		// after it, so a phone voice that is slow to start cannot speak in your turn.
		async function walkTts(words, code, rate, what, log, onWord) {
			log(what + " browser voice");
			const how = await Promise.race([
				speakWords(words, onWord || (() => {}), code, rate).then(() => "ended"),
				sleep(3000 + words.join(" ").length * 110).then(() => "cut at the time limit"),
			]);
			speakToken++;
			if (window.speechSynthesis) speechSynthesis.cancel();
			log(what + " " + how);
			return how;
		}

		const WALK_STUCK_MS = 120000; // no single step (a play, a try) takes this long; a pause cuts the phrase, so it never counts
		async function runWalk(w) {
			while (WALK === w) {
				if (w.paused) {
					await new Promise((res) => (w.wake = res));
					w.wake = null;
					continue;
				}
				if (w.i >= w.queue.length) {
					w.queue = w.hard ? hardQueue() : walkQueue();
					w.i = 0;
					w.round++;
					if (!w.queue.length) {
						stopWalk(); // every hard one reached the pass mark
						break;
					}
				}
				const step = ++w.step;
				let dog = 0;
				w.beat = Date.now();
				const how = await Promise.race([walkOne(w, step).then(() => "done"), new Promise((res) => (dog = setInterval(() => Date.now() - w.beat > WALK_STUCK_MS && res("stuck"), 2000)))]);
				clearInterval(dog);
				if (WALK !== w) break;
				if (how === "stuck" && w.step === step) {
					// Something never answered. Say so, save what it got to, and go on with the next one.
					if (w.cur) w.cur.fail("stuck for 2 minutes");
					cutStep(w);
					w.i++;
					walkSays("That one got stuck: moving on.");
					await sleep(1500);
					continue;
				}
				if (w.fails >= 5) {
					const why = w.lastFail;
					stopWalk();
					return tell(`Walk stopped: five phrases in a row went wrong (${why}). The Mic reports on the site show each step.`);
				}
				if (w.step === step) w.i++;
			}
		}
		// One phrase. Every await checks it was not cut short (Pause, Again, Next, Stop).
		async function walkOne(w, step) {
			const alive = () => WALK === w && w.step === step;
			const wait = (ms) =>
				new Promise((res) => {
					const t = setTimeout(res, ms);
					w.wake = () => {
						clearTimeout(t);
						res();
					};
				});
			const id = w.queue[w.i],
				k = walkClips(w, id),
				p = k.p,
				L = LANG[w.code];
			const memory = w.style === "memory";
			// The step log for the site: milliseconds since the phrase began, and what happened.
			const rep = (w.cur = { t0: Date.now(), tl: [], issues: [], heard: [], sent: false });
			const log = (s) => rep.tl.push(`${Date.now() - rep.t0} ${s}`);
			rep.fail = (why) => {
				rep.issues.push(why);
				w.fails = (w.fails || 0) + 1;
				w.lastFail = why;
				rep.send(why);
			};
			rep.send = (how) => {
				if (rep.sent) return;
				rep.sent = true;
				log(how);
				reportMic({
					source: "walk",
					ok: !rep.issues.length,
					problem: rep.issues.join(", "),
					mic: "",
					peak: null,
					heard: rep.heard.join(" | "),
					details: {
						id,
						style: w.style,
						round: w.round,
						english: k.en ? "recorded" : w.english ? "browser voice" : "off",
						phrase: k.ph ? k.ph.v.id : "browser voice",
						oneListener: ONE_LISTENER,
						steps: rep.tl,
					},
				});
			};
			log(`${id} ${p ? p.en : "(no such phrase)"}`);
			keepSpot(w);
			walkPrefetch(k);
			const nextId = w.queue[w.i + 1];
			if (nextId) walkPrefetch(walkClips(w, nextId));
			let bad = ""; // a fault that, five phrases in a row, stops the walk
			try {
				if (!p) throw new Error(`no phrase ${id} in ${w.code}`);
				walkEl('[data-w="back"]').disabled = w.i === 0;
				walkEl(".walkpos").textContent = `${w.i + 1} of ${w.queue.length} · lesson ${LESSON_OF[id]} ${LESSONS[LESSON_OF[id] - 1].name}${w.round > 1 ? ` · round ${w.round}` : ""}`;
				const box = walkEl(".walkphrase");
				box.innerHTML = memory
					? `<div class="prompt">${esc(p.en)}</div><div class="phrase" data-pid="${p.id}" hidden>${mainBlock(p)}</div>`
					: `<div class="phrase" data-pid="${p.id}">${mainBlock(p)}</div>`;
				const reveal = () => box.querySelector(".phrase").removeAttribute("hidden");
				walkEl(".walkheard").innerHTML = "";
				paintWalkTally(w);
				if (navigator.mediaSession && window.MediaMetadata)
					try {
						navigator.mediaSession.metadata = new MediaMetadata({ title: p.en, artist: "Speak: " + L.name });
					} catch (e) {}
				const rate = +$("#rate").value,
					onWord = (i) => highlight(p.id, p.code, i);
				// The phrase, with one more go if the phone cut it off.
				const sayPhrase = async (what, speed = rate) => {
					w.beat = Date.now();
					let how = "";
					for (let n = 0; n < 2 && alive(); n++) {
						how = k.ph ? await walkPlay(k.ph, speed, what, log, onWord) : await walkTts(p.words.map((x) => x.t), p.code, speed, what, log, onWord);
						if (how !== "interrupted" || !alive()) break;
						rep.issues.push(what + " interrupted");
						walkSays("The sound was cut off: once more...");
					}
					return how;
				};
				// Slowly, then at your speed: the hard ones from the first listen, any phrase after a miss.
				const sayTwice = async (what, says) => {
					walkSays(says);
					const how = await sayPhrase(what + " slowly", slowRate(rate));
					if (!alive() || how !== "ended") return how;
					await wait(400);
					if (!alive()) return "stopped";
					walkSays("At your speed:");
					return sayPhrase(what);
				};
				const listen = async (n) => {
					killAudio(currentAudio); // nothing may play while it listens
					if (window.speechSynthesis) speechSynthesis.cancel();
					if (useSite())
						try {
							await getStream(); // open before the beep, so a word said straight after it is kept whole
						} catch (e) {
							/* hear() reports it */
						}
					w.beat = Date.now();
					const turn = n === 1 ? "Your turn: say it now." : n === 2 ? "Your turn again: say it now." : `Your turn again (try ${n}): say it now.`;
					if (!useSite()) {
						await wait(250);
						if (!alive()) return null;
						await tone("cue");
						if (!alive()) return null;
						walkSays(turn);
					} else walkSays("Getting the microphone ready...");
					walkEl(".walkstages").querySelectorAll("span").forEach((x) => x.classList.remove("on"));
					if (n > 1) walkEl(".walkheard").innerHTML = "";
					log(`listening (${n})${useSite() ? " for the site" : ""}`);
					const r = await hear(p, {
						max: 7000,
						control: w.rec,
						onLive: async (ctx) => {
							if (!alive()) return;
							await sleep(250); // let the phone finish switching its sound over
							await tone("cue", ctx);
							log("beep");
							if (alive()) walkSays(turn);
						},
						onStage: (x) => {
							log("mic " + x);
							const el = walkEl(`.walkstages [data-s="${x}"]`);
							if (el) el.classList.add("on");
							if (x === "checking" && alive()) walkSays("Checking...");
						},
						onInterim: (t) => alive() && (walkEl(".walkheard").innerHTML = `<div class="heard" dir="${L.dir}">${esc(t)}</div>`),
					});
					w.rec.abort = null;
					w.beat = Date.now();
					if (useSite() && ONE_LISTENER) releaseMic(); // earbuds go back to full sound for the next phrase
					if (r.liveMs != null) log(`the mic gave sound after ${r.liveMs} ms`);
					if (r.mic && n === 1) log(`mic processing: echo cancelling ${r.mic.ec}, noise suppression ${r.mic.ns}, auto gain ${r.mic.agc}, ${r.mic.rate} Hz`);
					if (r.seconds != null) log(`sent ${r.seconds.toFixed(1)} s${r.ms ? `, the site took ${r.ms.total} ms` : ""}`);
					if (!alive()) return null;
					let j = null,
						kind = "nothing";
					const failed = !!(r.error && r.error !== "nothing");
					if (r.alts) {
						j = judgeTry(p, r, w.pass);
						kind = j.suggest || "missed";
						walkEl(".walkheard").innerHTML = judgeHtml(j, r.alts, L.dir) + (kind === "got" ? "" : `<div class="tip">It moves on at ${w.pass}%.</div>`);
						rep.heard.push(r.alts[0].text);
					} else {
						walkEl(".walkheard").innerHTML =
							r.error === "nothing" ? `<div class="verdict bad">Nothing heard.</div>` : `<div class="verdict bad">Recogniser error: ${esc(r.error)}</div><div class="tip">${recogniserErrorText(r.error)}</div>`;
						if (failed) {
							rep.issues.push("recogniser " + r.error);
							reportTry("say", r);
						}
					}
					log(`try ${n}: ${failed ? "error " + r.error : kind}${j ? ` ${j.pct}% "${r.alts[0].text}"` : ""}${r.sounds ? ` (sounds vs ${r.sounds.voice === "both" ? "both natives" : String(r.sounds.voice).split("-")[2]}, raw ${r.sounds.raw}%, dtw ${r.sounds.dtw}, key wrong ${(r.sounds.key_wrong || []).map((k) => k.want + ">" + (k.got || "none")).join(" ") || "none"}, model heard: ${(r.sounds.raw_heard || []).join(" ")})` : ""}`);
					w.tally.tries++;
					w.tally[kind]++;
					paintWalkTally(w);
					logAttempt({ kind: "walk", code: w.code, id, heard: j ? j.heard : "(" + r.error + ")", pct: j ? j.pct : null, wrong: (j && j.wrong) || undefined });
					walkSays(failed ? "The recogniser failed." : { got: "Understood.", close: "Close.", missed: "Missed.", nothing: "Nothing heard." }[kind]);
					await tone(kind);
					return { kind, failed };
				};

				if (w.english) {
					walkSays(memory ? `Say it in ${L.name}...` : "In English...");
					const how = k.en ? await walkPlay(k.en, 1, "English", log) : await walkTts(p.en.split(/\s+/), "en", 1, "English", log);
					if (!alive()) return;
					if (how !== "ended" && how !== "stopped") rep.issues.push("English " + how); // go on: the phrase matters more
				}
				if (!memory) {
					if (w.english) await wait(350);
					if (!alive()) return;
					let how;
					if (w.hard) how = await sayTwice("phrase", "Listen, slowly...");
					else {
						walkSays("Listen...");
						how = await sayPhrase("phrase");
					}
					if (!alive()) return;
					if (how !== "ended") {
						// Never listen for a phrase you did not hear.
						rep.issues.push((bad = "phrase " + how));
						walkSays("The recording would not play: moving on.");
						await wait(1500);
						return;
					}
				}
				// Try after try, with the phrase again in between, until it scores the pass mark or the tries run out.
				let quiet = 0;
				for (let n = 1; ; n++) {
					const r = await listen(n);
					if (!r) return;
					if (r.failed) {
						bad = rep.issues[rep.issues.length - 1];
						reveal();
						await wait(3000); // a failing recogniser must not race round the list
						return;
					}
					quiet = r.kind === "nothing" ? quiet + 1 : 0;
					const more = r.kind !== "got" && (!w.tries || n < w.tries);
					if (more && quiet >= 3) {
						// Nobody is speaking: the phone may be in a pocket. Wait for the walker, not round and round.
						log("nothing heard three times: paused");
						pauseWalk(false, "Paused: nothing heard three times in a row. Press Go on when you are ready.");
						return;
					}
					if (!more && !(memory && n === 1)) break;
					reveal();
					await wait(300);
					if (!alive()) return;
					let how;
					if ((S.slowMiss || w.hard) && (r.kind === "close" || r.kind === "missed")) how = await sayTwice("phrase again", memory ? "The right version, slowly:" : "Once more, slowly:");
					else {
						walkSays(memory ? "The right version:" : "Once more:");
						how = await sayPhrase("phrase again");
					}
					if (!alive()) return;
					if (how !== "ended") {
						rep.issues.push("phrase again " + how);
						break;
					}
					if (!more) break;
				}
				await wait(900);
			} catch (e) {
				const msg = (e && e.message) || String(e);
				log("error " + msg);
				walkSays(`Something went wrong (${msg}): moving on.`);
				rep.fail("error: " + msg);
				await sleep(2000);
				return;
			} finally {
				if (!rep.sent) {
					if (bad) {
						w.fails = (w.fails || 0) + 1;
						w.lastFail = bad;
					} else if (alive()) w.fails = 0;
					rep.send(WALK !== w ? "stopped" : w.paused ? (w.byScreen ? "paused: the screen went off" : "paused") : w.step !== step ? "cut short (Again or Next)" : "done");
				}
			}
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
			if (act === "slow" && p) speakSlowThenFull(p);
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
		$("#engine").onchange = (e) => {
			S.engine = e.target.value;
			saveSettings();
			updateStatus();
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
		$("#passMark").value = String(S.walkPass);
		$("#passMark").onchange = (e) => setPass(+e.target.value);
		$("#slowMiss").checked = S.slowMiss;
		$("#slowMiss").onchange = (e) => {
			S.slowMiss = e.target.checked;
			saveSettings();
		};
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
			if (WALK) stopWalk();
			MIC.close();
			if (stopRecording) stopRecording();
			stopSpeech();
			releaseMic();
		});
		gone.observe(R);
		destroyHooks.push(() => gone.disconnect());
		destroyHooks.push(() => {
			if (WALK) stopWalk();
			MIC.close();
			stopSpeech();
			releaseMic();
		});

		// ---------- practice time ----------
		// Every bit of time in use counts (practice.js says what counts). A touch, a key or a scroll
		// anywhere marks the page in use; desk pages around it do not count, as the page is not on screen.
		let lastUse = Date.now();
		["pointerdown", "keydown", "wheel", "touchstart", "input"].forEach((t) => on(document, t, () => (lastUse = Date.now()), { capture: true, passive: true }));
		on(window, "scroll", () => (lastUse = Date.now()), { capture: true, passive: true });
		const soundOn = () => !!(currentAudio && !currentAudio.paused && !currentAudio.ended) || !!(window.speechSynthesis && speechSynthesis.speaking);
		const inUse = () => !dead && visible() && document.visibilityState === "visible" && S.mode !== "time" && (!!(WALK && !WALK.paused) || soundOn() || busy || Date.now() - lastUse < IDLE_MS);
		const CLOCK = makeClock({ store, inUse, part: () => (WALK ? "walk" : S.mode), onTick: paintToday });
		destroyHooks.push(() => CLOCK.stop());
		on(document, "visibilitychange", () => document.visibilityState === "hidden" && CLOCK.save());
		on(window, "pagehide", () => CLOCK.save());
		if (!store.state.goal.length) store.push({ t: "goal", list: withGoal([], dayKey(new Date()), 60) }); // an hour a day, from the first day
		// The store with the session still growing, which is saved every 30 seconds.
		function liveState() {
			const cur = CLOCK.current(),
				st = store.state;
			if (!cur || !cur.seconds) return st;
			return { ...st, sessions: { ...st.sessions, [cur.sid]: { sid: cur.sid, day: cur.day, start: cur.start, end: cur.end, seconds: cur.seconds, parts: { ...cur.parts } } } };
		}
		// Today's minutes on the Time button.
		function paintToday() {
			const el = $("#modes .todaymin");
			if (!el) return;
			const s = dayTotals(liveState())[dayKey(new Date())] || 0;
			const t = !s ? "" : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m`;
			if (el.textContent !== t) el.textContent = t;
		}
		function renderTime() {
			const view = $("#timeView"),
				st = liveState(),
				today = dayKey(new Date());
			view.innerHTML = dashboardHtml(st, today, CLOCK.current());
			const pick = (d) => {
				view.querySelectorAll(".pcol").forEach((c) => c.classList.toggle("picked", c.dataset.day === d));
				view.querySelector(".pday-pick").textContent = dayPickText(st, d);
			};
			pick(today);
			view.querySelectorAll(".pcol").forEach((c) => {
				c.onmouseenter = c.onfocus = c.onclick = () => pick(c.dataset.day);
			});
			view.querySelector(".pplot").onmouseleave = () => pick(today);
			view.querySelector("#goalMin").onchange = (e) => {
				store.push({ t: "goal", list: withGoal(store.state.goal, today, +e.target.value) });
				renderTime();
			};
		}
		paintToday();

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
		R.__speak = { S, store, AUD, entry, clipFor, englishClip, stats, clock: CLOCK };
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
