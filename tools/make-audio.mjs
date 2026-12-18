// Makes the recorded phrase audio for the Speak page from Microsoft's Azure neural voices.
// Each phrase becomes one MP3 under <out>/<voice>/<id>.mp3, and <out>/manifest.json lists them
// with the time of each word, so the page can light each word and play a single one.
//
// The site runs this: Speak Settings > Make the audio starts speak.audio.run_generator, which passes
// the key and region from Speak Settings in SPEAK_AZURE_KEY and SPEAK_AZURE_REGION and the site's
// public files folder as --out. By hand, from the bench:
//
//   bench --site speak.pema.co.za execute speak.audio.run_generator --kwargs "{'only': 'ar', 'ids': 'g1,g4'}"
//
// Options:
//   --out <dir>          where the clips and manifest.json go (required)
//   --only ar,hi         these languages only (ar, hi, gu, fr, es)
//   --ids g1,g4          these phrase ids only
//   --redo               make the clips again even if they look current
//   --dry                count clips and characters, call nothing
//   --voices             list the voices Azure has for these languages
//   --pace 3.1           seconds between requests (the free tier allows about 20 a minute)
//   --debug              print Azure's word timings for each clip
//
// The key never appears in this script's output: anything printed is masked first.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import sdk from "microsoft-cognitiveservices-speech-sdk";

const APP = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DATA = path.join(APP, "speak", "speak", "page", "speak", "data");

// Which voices to make, per language. The first is the default in the page.
// Arabic gets two, so a scene's other person can speak in the other voice.
const PLAN = {
	ar: ["ar-AE-HamdanNeural", "ar-AE-FatimaNeural"],
	hi: ["hi-IN-SwaraNeural"],
	gu: ["gu-IN-NiranjanNeural"],
	fr: ["fr-FR-DeniseNeural"],
	es: ["es-ES-AlvaroNeural"],
};

// ---------- arguments ----------
const argv = process.argv.slice(2);
const flag = (name) => argv.includes("--" + name);
const opt = (name) => {
	const i = argv.indexOf("--" + name);
	return i >= 0 ? argv[i + 1] : undefined;
};
const ONLY = opt("only") ? opt("only").split(",") : null;
const IDS = opt("ids") ? new Set(opt("ids").split(",")) : null;
const PACE = Number(opt("pace") || 3.1) * 1000;
const OUT = opt("out");
const MANIFEST = OUT ? path.join(OUT, "manifest.json") : null;

const KEY = process.env.SPEAK_AZURE_KEY || "";
const REGION = process.env.SPEAK_AZURE_REGION || "";
const clean = (s) => (KEY ? String(s).split(KEY).join("***") : String(s));
const say = (...a) => console.log(...a.map(clean));

async function listVoices() {
	if (!KEY || !REGION) throw new Error("No Azure key or region given (SPEAK_AZURE_KEY, SPEAK_AZURE_REGION).");
	const r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/voices/list`, {
		headers: { "Ocp-Apim-Subscription-Key": KEY },
		signal: AbortSignal.timeout(20000),
	});
	if (r.status === 401 || r.status === 403)
		throw new Error(`Azure refused the key for region "${REGION}" (HTTP ${r.status}).`);
	if (!r.ok) throw new Error(`Azure answered HTTP ${r.status} for region "${REGION}".`);
	return r.json();
}

// ---------- the phrases, from the same files the page imports ----------
async function loadData() {
	const load = async (f) => (await import(pathToFileURL(path.join(DATA, f + ".js")).href)).default;
	const LESSONS = await load("lessons");
	const LANGS = [];
	for (const c of ["ar", "hi", "gu", "fr", "es"]) LANGS.push(await load(c));
	const SCENES = await load("scenes");
	const EN = {};
	LESSONS.forEach((g) => g.items.forEach(([id, en]) => (EN[id] = en)));
	const words = (w) => w.split(";").map((s) => (s.split("|")[0] || "").trim());
	const out = {}; // code -> [{ id, words, text, en }]
	for (const L of LANGS) {
		const list = (out[L.code] = []);
		for (const [id, r] of Object.entries(L.phrases)) {
			const ws = words(r[0]);
			list.push({ id, words: ws, text: ws.join(" "), en: r[1] || EN[id] || "" });
		}
	}
	for (const s of SCENES) {
		s.steps.forEach((st, i) => {
			const ref = st.you || st.them;
			if (!ref.includes("|") || !out[s.code]) return;
			const ws = words(ref);
			out[s.code].push({ id: `scene-${s.id}-${i}`, words: ws, text: ws.join(" "), en: st.en || "" });
		});
	}
	return { langs: LANGS, phrases: out };
}

// What the voice is given: the words, with a question mark when the meaning is a question,
// so it uses question intonation. The page compares clips on the plain words only.
function spoken(code, p) {
	const q = /\?/.test(p.en) && !/[?؟]\s*$/.test(p.text);
	return p.text + (q ? (code === "ar" ? "؟" : "?") : "");
}
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---------- manifest ----------
function readManifest() {
	try {
		const m = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
		return { made: m.made || "", voices: m.voices || [], clips: m.clips || {} };
	} catch (e) {
		return { made: "", voices: [], clips: {} };
	}
}
function writeManifest(m) {
	m.made = new Date().toISOString();
	fs.mkdirSync(OUT, { recursive: true });
	const tmp = MANIFEST + ".tmp";
	// One clip per line keeps the file readable and its diffs small.
	const vids = Object.keys(m.clips);
	const body = [
		"{",
		`"made": ${JSON.stringify(m.made)},`,
		`"voices": [\n${m.voices.map((v) => "  " + JSON.stringify(v)).join(",\n")}\n],`,
		`"clips": {`,
		vids
			.map((vid) => {
				const ids = Object.keys(m.clips[vid]);
				return `${JSON.stringify(vid)}: {\n${ids.map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(m.clips[vid][id])}`).join(",\n")}\n}`;
			})
			.join(",\n"),
		"}",
		"}",
	].join("\n");
	fs.writeFileSync(tmp, body + "\n", "utf8");
	fs.renameSync(tmp, MANIFEST);
}

// ---------- synthesis ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let synth = null,
	collect = null;
function synthesizer() {
	if (synth) return synth;
	const cfg = sdk.SpeechConfig.fromSubscription(KEY, REGION);
	cfg.speechSynthesisOutputFormat = sdk.SpeechSynthesisOutputFormat.Audio24Khz48KBitRateMonoMp3;
	synth = new sdk.SpeechSynthesizer(cfg, null);
	synth.wordBoundary = (s, e) => {
		if (collect) collect.push({ off: e.audioOffset, dur: e.duration, text: e.text, at: e.textOffset, type: e.boundaryType });
	};
	return synth;
}
function closeSynth() {
	if (synth) {
		try {
			synth.close();
		} catch (e) {
			/* already closed */
		}
		synth = null;
	}
}
function speakOnce(ssml) {
	return new Promise((resolve, reject) => {
		collect = [];
		synthesizer().speakSsmlAsync(
			ssml,
			(r) => {
				const marks = collect;
				collect = null;
				if (r.reason === sdk.ResultReason.SynthesizingAudioCompleted)
					resolve({ audio: Buffer.from(r.audioData), dur: r.audioDuration, marks });
				else {
					const d = sdk.CancellationDetails.fromResult(r);
					reject(new Error(`${sdk.CancellationErrorCode[d.ErrorCode] || d.ErrorCode}: ${d.errorDetails || r.errorDetails || "no details"}`));
				}
			},
			(err) => {
				collect = null;
				reject(new Error(String(err)));
			}
		);
	});
}

// Turn Azure's word boundaries into [start, end] seconds for each of our words.
function wordTimes(p, prefixLen, marks, total) {
	const starts = [];
	let pos = 0;
	p.words.forEach((w) => {
		starts.push(pos);
		pos += w.length + 1;
	});
	const sec = (ticks) => Math.round(ticks / 1e4) / 1e3;
	const spans = p.words.map(() => null);
	const words = marks.filter((m) => !m.type || m.type === "WordBoundary");
	for (const m of words) {
		const rel = m.at >= prefixLen ? m.at - prefixLen : m.at;
		if (rel < 0 || rel > pos) continue;
		let i = 0;
		while (i + 1 < starts.length && starts[i + 1] <= rel) i++;
		const a = sec(m.off),
			b = sec(m.off + m.dur);
		spans[i] = spans[i] ? [Math.min(spans[i][0], a), Math.max(spans[i][1], b)] : [a, b];
	}
	const end = sec(total);
	// A word with no boundary of its own runs from the end of the one before to the start of the next.
	for (let i = 0; i < spans.length; i++) {
		if (spans[i]) continue;
		const prev = i && spans[i - 1] ? spans[i - 1][1] : 0;
		let next = end;
		for (let j = i + 1; j < spans.length; j++)
			if (spans[j]) {
				next = spans[j][0];
				break;
			}
		spans[i] = [prev, next];
	}
	return { w: spans, found: words.length };
}

async function make() {
	if (!OUT) throw new Error("--out is required.");
	const { langs, phrases } = await loadData();
	const codes = langs.map((L) => L.code).filter((c) => PLAN[c] && (!ONLY || ONLY.includes(c)));
	const m = readManifest();

	// The work list: the first voice of each language first, Arabic first.
	const order = [];
	for (let k = 0; k < 2; k++) for (const c of codes) if (PLAN[c][k]) order.push([c, PLAN[c][k]]);
	const jobs = [];
	let chars = 0,
		total = 0;
	for (const [code, vid] of order) {
		const have = m.clips[vid] || {};
		for (const p of phrases[code]) {
			if (IDS && !IDS.has(p.id)) continue;
			total++;
			const current = have[p.id] && have[p.id].t === p.text && fs.existsSync(path.join(OUT, vid, p.id + ".mp3"));
			if (current && !flag("redo")) continue;
			jobs.push({ code, vid, p });
			chars += spoken(code, p).length;
		}
	}
	say(`PLAN ${jobs.length} ${total} ${chars}`);
	say(`${total} clips in all, ${jobs.length} to make (${chars} characters; the free tier allows 500,000 a month), about ${Math.ceil((jobs.length * PACE) / 60000)} minutes.`);
	if (flag("dry") || !jobs.length) return;

	const all = await listVoices();
	const byName = Object.fromEntries(all.map((v) => [v.ShortName, v]));
	const planned = Object.values(PLAN).flat();
	const pick = {};
	for (const [, vid] of order) {
		if (byName[vid]) {
			pick[vid] = byName[vid];
			continue;
		}
		const loc = vid.split("-").slice(0, 2).join("-");
		const alt = all.find((v) => v.Locale === loc && !planned.includes(v.ShortName));
		say(`Voice ${vid} is not offered in ${REGION}${alt ? `; using ${alt.ShortName} instead` : "; skipping it"}.`);
		if (alt) pick[vid] = alt;
	}
	const L = Object.fromEntries(langs.map((x) => [x.code, x]));
	const voiceInfo = (v) => {
		const code = v.Locale.split("-")[0];
		const place = (L[code] && (L[code].locales.find((x) => x[0] === v.Locale) || [])[1]) || v.LocaleName;
		const name = v.LocalName && /^[\x20-\x7e]+$/.test(v.LocalName) ? v.LocalName : v.DisplayName;
		return { id: v.ShortName, code, locale: v.Locale, name, gender: v.Gender, place };
	};
	const known = Object.fromEntries(m.voices.map((v) => [v.id, v]));
	for (const [, vid] of order) if (pick[vid]) known[pick[vid].ShortName] = voiceInfo(pick[vid]);
	const sortVoices = () => {
		m.voices = Object.values(known)
			.filter((v) => m.clips[v.id] && Object.keys(m.clips[v.id]).length)
			.sort((a, b) => (planned.indexOf(a.id) + 1 || 99) - (planned.indexOf(b.id) + 1 || 99));
	};

	const started = Date.now();
	let done = 0,
		failed = 0,
		lastStart = 0,
		lastWrite = Date.now();
	for (const job of jobs) {
		const v = pick[job.vid];
		if (!v) {
			failed++;
			continue;
		}
		const vid = v.ShortName;
		const head = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${v.Locale}"><voice name="${vid}">`;
		const text = spoken(job.code, job.p);
		const ssml = head + xml(text) + "</voice></speak>";
		const prefixLen = xml(text).length === text.length ? head.length : 0;
		let tries = 0,
			ok = false;
		while (!ok && tries < 6) {
			tries++;
			const wait = lastStart + PACE - Date.now();
			if (wait > 0) await sleep(wait);
			lastStart = Date.now();
			try {
				const r = await speakOnce(ssml);
				fs.mkdirSync(path.join(OUT, vid), { recursive: true });
				fs.writeFileSync(path.join(OUT, vid, job.p.id + ".mp3"), r.audio);
				const t = wordTimes(job.p, prefixLen, r.marks, r.dur);
				const h = crypto.createHash("sha1").update(r.audio).digest("hex").slice(0, 10);
				(m.clips[vid] = m.clips[vid] || {})[job.p.id] = { t: job.p.text, d: Math.round(r.dur / 1e4) / 1e3, w: t.w, h };
				done++;
				ok = true;
				say(`CLIP ${done + failed}/${jobs.length} ${vid} ${job.p.id} ${(r.dur / 1e7).toFixed(1)}s ${t.found}/${job.p.words.length} word marks`);
				if (flag("debug"))
					say(`  prefix ${prefixLen}, marks ${JSON.stringify(r.marks.map((x) => [x.type, x.text, x.at, +(x.off / 1e7).toFixed(2), +(x.dur / 1e7).toFixed(2)]))}\n  words ${JSON.stringify(t.w)}`);
			} catch (e) {
				const msg = clean(e.message);
				if (/401|403|Authentication|Forbidden/i.test(msg)) {
					say("Azure refused the key: " + msg);
					closeSynth();
					sortVoices();
					writeManifest(m);
					process.exit(1);
				}
				const busy = /429|Too ?many|throttl|quota/i.test(msg);
				say(`RETRY ${vid} ${job.p.id}: ${msg}${tries < 6 ? `; trying again in ${busy ? 30 : 5}s` : "; giving up on this one"}`);
				closeSynth();
				if (tries < 6) await sleep(busy ? 30000 : 5000);
				else failed++;
			}
		}
		if (Date.now() - lastWrite > 15000) {
			sortVoices();
			writeManifest(m);
			lastWrite = Date.now();
		}
	}
	closeSynth();
	sortVoices();
	writeManifest(m);
	say(`DONE ${done} ${failed} ${((Date.now() - started) / 60000).toFixed(1)}`);
}

async function voices() {
	const all = await listVoices();
	for (const code of Object.keys(PLAN)) {
		say(`\n${code}:`);
		all.filter((v) => v.Locale.startsWith(code + "-")).forEach((v) =>
			say(`  ${PLAN[code].includes(v.ShortName) ? "*" : " "} ${v.ShortName.padEnd(28)} ${v.Gender.padEnd(7)} ${v.LocaleName}`)
		);
	}
}

(flag("voices") ? voices : make)().catch((e) => {
	say("ERROR " + (e && e.message ? e.message : e));
	closeSynth();
	process.exit(1);
});
