// Everything about the microphone that is not a lesson: which device this is, whether the
// browser may use the mic, how loud the sound is, and the Microphone check box.
//
// A phone gives the microphone to one listener at a time. If the page records you while the
// browser's recogniser runs, whichever started first gets the sound and the other gets
// silence or an error. So on a phone the two never run together (ONE_LISTENER); a computer
// does both at once.

const ua = navigator.userAgent;
const uad = navigator.userAgentData;
export const OS =
	/Android/i.test(ua) || (uad && uad.platform === "Android")
		? "android"
		: /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
			? "ios"
			: "desktop";
export const ONE_LISTENER = OS !== "desktop";
const IN_APP = /; wv\)/.test(ua); // a page opened inside another app, not in the browser itself

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---------- permission ----------
// "granted", "prompt" (the browser will ask), "denied", or "unknown" where the browser does not say.
export async function micPermission(onChange) {
	try {
		const st = await navigator.permissions.query({ name: "microphone" });
		if (onChange) st.onchange = () => onChange(st.state);
		return st.state;
	} catch (e) {
		return "unknown";
	}
}

// Only the browser can store the permission; a page cannot. This is how to make it stick.
export function keepPermissionHtml() {
	if (IN_APP) return `This page is open inside another app. Open it in Chrome itself: other apps ask every time, and most have no speech recognition.`;
	if (OS === "android")
		return `<b>To stop it asking each time:</b><ol>
      <li>In Chrome, tap the icon at the left of the address, then <b>Permissions</b>, and switch <b>Microphone</b> on. If Chrome asks in a box, pick <b>Allow while visiting the site</b>, not <b>Allow this time</b>.</li>
      <li>In the phone's Settings: <b>Apps, Chrome, Permissions, Microphone</b>, pick <b>Allow only while using the app</b>, not <b>Ask every time</b>.</li>
    </ol>`;
	if (OS === "ios")
		return `<b>To stop it asking each time:</b><ol>
      <li>In Safari, tap the page button in the address bar, then <b>Website Settings</b> (it may be under the three dots), and set <b>Microphone</b> to <b>Allow</b>.</li>
      <li>Say it also needs <b>Siri</b> or <b>Dictation</b> switched on in the iPhone's Settings.</li>
    </ol>`;
	return `<b>To stop it asking each time:</b> click the icon at the left of the address and set <b>Microphone</b> to <b>Allow</b>, not only for this visit.`;
}

// What a getUserMedia error means, in words.
export function micErrorText(name, message) {
	if (/system/i.test(message || ""))
		return OS === "desktop"
			? "The computer itself is blocking the microphone for this browser. In Windows: Settings, Privacy and security, Microphone, and allow desktop apps."
			: "The phone itself is blocking the microphone for this browser. Allow it in the phone's Settings, under this browser's app permissions.";
	if (name === "NotAllowedError" || name === "SecurityError") return "The browser is not allowed to use the microphone on this site.";
	if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found. Plug one in, or check the headset is connected.";
	if (name === "NotReadableError" || name === "AbortError") return "The microphone is there but would not open. Another app may be using it (a call, a recorder), or it has a hardware fault.";
	if (name === "NoMediaDevices") return "This browser gives pages no access to the microphone. Open the page with https, in Chrome or Safari.";
	return "The microphone would not open.";
}

export async function openMic() {
	if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
		const e = new Error("no mediaDevices");
		e.name = "NoMediaDevices";
		throw e;
	}
	return navigator.mediaDevices.getUserMedia({ audio: true });
}

// ---------- level ----------
// Loudness of an open microphone, in dB below full scale: speech is about -40 to -10,
// a quiet room about -70 to -50, and a muted microphone sends exactly nothing.
export const SOUND_DB = -45;
export const SILENT_DB = -80;
export function meterOf(stream, onLevel) {
	const AC = window.AudioContext || window.webkitAudioContext;
	const m = { peak: -120, stop() {} };
	if (!AC) return m;
	let ctx, raf = 0;
	try {
		ctx = new AC();
		if (ctx.state === "suspended") ctx.resume().catch(() => {});
		const an = ctx.createAnalyser();
		an.fftSize = 1024;
		ctx.createMediaStreamSource(stream).connect(an);
		const buf = new Float32Array(an.fftSize);
		const tick = () => {
			an.getFloatTimeDomainData(buf);
			let sum = 0;
			for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
			const db = sum ? Math.max(-120, 10 * Math.log10(sum / buf.length)) : -120;
			if (db > m.peak) m.peak = db;
			if (onLevel) onLevel(db, m.peak);
			raf = requestAnimationFrame(tick);
		};
		tick();
	} catch (e) {
		/* the bar stays still; recording is unaffected */
	}
	m.stop = () => {
		cancelAnimationFrame(raf);
		if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
	};
	return m;
}
// -70 dB is an empty bar, -10 dB a full one.
export const levelWidth = (db) => Math.max(0, Math.min(100, ((db + 70) / 60) * 100)).toFixed(0) + "%";

// ---------- recogniser ----------
// One run of the browser's speech recogniser, with the mic to itself or not as the caller chose.
// onStage gets "open", "sound" and "words" as they happen, so the page can show how far it came.
// Resolves { alts, error, stages }.
// control, if given, gets abort() to cut the run short.
export function recognise(lang, { onInterim, onStage, max = 10000, control } = {}) {
	const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
	return new Promise((resolve) => {
		const rec = new SR();
		if (control)
			control.abort = () => {
				err = err || "aborted";
				try {
					rec.abort();
				} catch (e) {}
				rec.onend();
			};
		rec.lang = lang;
		rec.interimResults = true;
		rec.maxAlternatives = 5;
		rec.continuous = false;
		let finalAlts = null,
			interim = "",
			err = null,
			ended = false;
		const stages = { open: false, sound: false, words: false };
		const reach = (s) => {
			if (stages[s]) return;
			stages[s] = true;
			if (onStage) onStage(s);
		};
		const guard = setTimeout(() => {
			try {
				rec.stop();
			} catch (e) {}
		}, max);
		// A recogniser that never answers, not even with onend, must not leave the page waiting.
		const lost = setTimeout(() => {
			err = err || "no-answer";
			try {
				rec.abort();
			} catch (e) {}
			rec.onend();
		}, max + 5000);
		rec.onaudiostart = () => reach("open");
		rec.onsoundstart = rec.onspeechstart = () => {
			reach("open");
			reach("sound");
		};
		rec.onresult = (e) => {
			const r = e.results[e.results.length - 1];
			const alts = Array.from(r)
				.map((a) => ({ text: a.transcript, conf: a.confidence }))
				.filter((a) => a.text && a.text.trim());
			if (!alts.length) return; // Android sends empty results between real ones
			reach("open");
			reach("sound");
			reach("words");
			if (r.isFinal) finalAlts = alts;
			else {
				interim = alts[0].text;
				if (onInterim) onInterim(interim);
			}
		};
		rec.onerror = (e) => {
			err = e.error;
		};
		rec.onend = () => {
			if (ended) return;
			ended = true;
			clearTimeout(guard);
			clearTimeout(lost);
			if (finalAlts || interim) return resolve({ alts: finalAlts || [{ text: interim, conf: 0 }], error: null, stages });
			resolve({ alts: null, error: err && err !== "no-speech" ? err : "nothing", stages });
		};
		try {
			rec.start();
		} catch (e) {
			err = e.message;
			rec.onend();
		}
	});
}

// ---------- a try for the site's recogniser ----------
// The page records the try itself and the site has Azure hear it (speak.api.recognise). It
// listens until you have spoken and then been quiet for a second, so a one-word answer is kept
// whole: the browser's recogniser drops those as noise. The first quarter second sets how loud
// the room is, and speech has to stand out from it.
// A phone takes a moment to give a page its microphone (with Bluetooth earbuds, a second or more
// while they switch to call sound), and sound played in that moment is lost. So it waits for real
// sound from the mic, then calls onLive(ctx), which plays the beep through the recording's own
// audio, and listens from the end of it. Nothing before the beep is kept.
// Resolves { wav (base64), blob, seconds, speech, peak, stages, liveMs }, or { error } if no sound came.
// control, if given, gets abort(); ctx is an AudioContext to use (else one of its own).
export function recordTurn(stream, { onStage, onLevel, onLive, max = 7000, wait = 5000, control, ctx } = {}) {
	return new Promise((resolve) => {
		const AC = window.AudioContext || window.webkitAudioContext;
		const own = !ctx;
		const stages = { open: false, sound: false, words: false };
		if (!AC) return resolve({ error: "no-audio", stages });
		ctx = ctx || new AC();
		if (ctx.state === "suspended") ctx.resume().catch(() => {});
		const rate = ctx.sampleRate;
		const src = ctx.createMediaStreamSource(stream);
		const proc = ctx.createScriptProcessor(2048, 1, 1);
		const mute = ctx.createGain(); // the processor runs only when it reaches the speakers: silently
		mute.gain.value = 0;
		const bufs = [];
		let armed = !onLive,
			arming = false,
			liveMs = null,
			total = 0,
			floor = 0,
			loud = 0,
			quiet = 0,
			start = -1,
			peak = -120,
			done = false;
		const finish = (how) => {
			if (done) return;
			done = true;
			clearTimeout(guard);
			clearTimeout(liveGuard);
			proc.onaudioprocess = null;
			try {
				src.disconnect();
				proc.disconnect();
				mute.disconnect();
			} catch (e) {}
			if (own) ctx.close().catch(() => {});
			if (control) control.abort = null;
			if (how === "aborted") return resolve({ aborted: true, stages });
			if (!total) return resolve({ error: "no-audio", stages, peak });
			// Speech, or at least sound, goes to the site; a try with nothing in it does not.
			const speech = start >= 0 || peak > SOUND_DB;
			const from = Math.max(0, (start >= 0 ? start : 0) - Math.round(rate * 0.4));
			const bytes = wav16k(bufs, total, rate, from);
			resolve({ wav: base64(bytes), blob: new Blob([bytes], { type: "audio/wav" }), seconds: (bytes.length - 44) / 32000, speech, heardStart: start >= 0, peak, stages, liveMs });
		};
		const t0 = performance.now();
		// The beep, once sound is really coming in (or after 1.5 s, whatever comes). Then it listens.
		const arm = () => {
			if (arming || done) return;
			arming = true;
			liveMs = Math.round(performance.now() - t0);
			if (onStage) onStage("live");
			Promise.resolve()
				.then(() => onLive(ctx))
				.catch(() => {})
				.then(() => {
					if (done) return;
					armed = true;
					clearTimeout(guard);
					guard = setTimeout(() => finish(total ? "max" : "none"), max + 2000);
				});
		};
		// A phone that never runs the processor must not leave the page waiting.
		let guard = setTimeout(() => finish(total ? "max" : "none"), max + 4000);
		const liveGuard = onLive ? setTimeout(arm, 1500) : 0;
		proc.onaudioprocess = (e) => {
			if (done) return;
			const x = e.inputBuffer.getChannelData(0);
			if (!armed) {
				// Exact silence is a mic not yet connected; any real mic has some hiss.
				let pk = 0;
				for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i]));
				if (pk > 3e-5) {
					clearTimeout(liveGuard);
					arm();
				}
				return;
			}
			bufs.push(new Float32Array(x));
			total += x.length;
			let sum = 0;
			for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
			const db = sum ? Math.max(-120, 10 * Math.log10(sum / x.length)) : -120;
			if (db > peak) peak = db;
			if (onLevel) onLevel(db, peak);
			if (!stages.open) {
				stages.open = true;
				if (onStage) onStage("open");
			}
			const ms = (total / rate) * 1000;
			if (ms <= 250) {
				floor = ms <= (x.length / rate) * 1000 ? db : Math.min(floor, db); // the quietest moment
				return;
			}
			const gate = Math.min(-25, Math.max(SOUND_DB, floor + 12));
			if (db > gate) {
				loud += x.length;
				quiet = 0;
			} else {
				quiet += x.length;
				if (start < 0) loud = 0;
			}
			if (start < 0 && loud / rate >= 0.08) {
				start = total - loud;
				stages.sound = true;
				if (onStage) onStage("sound");
			}
			if (start >= 0 && quiet / rate >= 1.0) return finish("quiet");
			if (start < 0 && ms >= wait) return finish("wait");
			if (ms >= max) return finish("max");
		};
		src.connect(proc);
		proc.connect(mute);
		mute.connect(ctx.destination);
		if (control) control.abort = () => finish("aborted");
	});
}
// The recording from sample `from`, as 16 kHz 16-bit mono WAV bytes. A quiet try is brought up
// to a usable level (at most eight times louder).
function wav16k(bufs, total, rate, from) {
	const all = new Float32Array(total);
	let o = 0;
	for (const b of bufs) {
		all.set(b, o);
		o += b.length;
	}
	let pk = 0;
	for (let i = from; i < total; i++) pk = Math.max(pk, Math.abs(all[i]));
	const gain = pk > 0 && pk < 0.5 ? Math.min(8, 0.5 / pk) : 1;
	const ratio = rate / 16000,
		n = Math.max(0, Math.floor((total - from) / ratio));
	const bytes = new Uint8Array(44 + n * 2),
		dv = new DataView(bytes.buffer);
	const text = (at, s) => [...s].forEach((c, i) => dv.setUint8(at + i, c.charCodeAt(0)));
	text(0, "RIFF");
	dv.setUint32(4, 36 + n * 2, true);
	text(8, "WAVE");
	text(12, "fmt ");
	dv.setUint32(16, 16, true);
	dv.setUint16(20, 1, true); // PCM
	dv.setUint16(22, 1, true); // mono
	dv.setUint32(24, 16000, true);
	dv.setUint32(28, 32000, true);
	dv.setUint16(32, 2, true);
	dv.setUint16(34, 16, true);
	text(36, "data");
	dv.setUint32(40, n * 2, true);
	for (let i = 0; i < n; i++) {
		// Each output sample is the average of the input samples it covers: enough of a filter for speech.
		const a = from + Math.floor(i * ratio),
			b = Math.max(a + 1, from + Math.floor((i + 1) * ratio));
		let s = 0;
		for (let j = a; j < b && j < total; j++) s += all[j];
		const v = Math.max(-1, Math.min(1, (s / (b - a)) * gain));
		dv.setInt16(44 + i * 2, Math.round(v * 32767), true);
	}
	return bytes;
}
function base64(bytes) {
	let s = "";
	for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
	return btoa(s);
}

export function recogniserErrorText(code) {
	if (code === "not-allowed" || code === "service-not-allowed")
		return OS === "ios"
			? "The browser refused the recogniser. Allow the microphone for this site, and check that Siri or Dictation is switched on in Settings."
			: "The browser refused the recogniser. Allow the microphone for this site (the icon in the address bar), then try again.";
	if (code === "audio-capture") return "The browser could not use the microphone. Check that one is connected and that no other app (a call, a recorder) is using it, then try again.";
	if (code === "network") return "The recogniser could not reach its online service. Check the internet connection, then try again.";
	if (code === "language-not-supported") return "This browser does not support that accent. Pick another one, or try Chrome.";
	if (code === "no-answer") return "The recogniser started but never answered. Close other tabs that use the microphone, then try again.";
	if (code === "no-audio") return "The microphone sent the page no sound at all. Check the Mic, or switch Recogniser to This browser's.";
	if (code === "site") return "The site's recogniser could not hear this try. Try again; if it keeps failing, switch Recogniser to This browser's.";
	return "Try again, or try Chrome.";
}

// ---------- the Microphone check box ----------
// Three separate checks, so a failure points at one thing: the permission, the microphone
// itself, or the browser's recogniser. Only the results are saved, never the sound.
//   o.lang()     the recogniser accent, such as ar-AE
//   o.example()  { text, tr, dir } to say in the recogniser test
//   o.before()   called before a test: stop speech, let go of the mic
//   o.report(r)  save the result on the site
//   o.copy(text, el) copy to the clipboard
export function makeMicCheck(root, o) {
	const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
	const box = document.createElement("dialog");
	box.className = "micbox";
	box.setAttribute("aria-labelledby", "micTitle");
	box.innerHTML = `
    <div class="michead"><b id="micTitle">Microphone check</b><button data-m="close">Close</button></div>
    <div class="micstep"><h3>1. Permission</h3><div id="micPerm"></div><details id="micKeep"><summary>It asks me every time</summary><div class="tip">${keepPermissionHtml()}</div></details></div>
    <div class="micstep"><h3>2. Microphone</h3>
      <div class="tip">Press the button and talk. The bar should move with your voice.</div>
      <div class="btns left"><button class="primary" data-m="mic">Test the microphone</button><button data-m="play" disabled>Play it back</button></div>
      <div class="meter big"><i></i></div>
      <div id="micOut"></div>
    </div>
    <div class="micstep"><h3>3. Recogniser</h3>
      <div class="tip" id="micSay"></div>
      <div class="btns left"><button class="primary" data-m="rec">Test the recogniser</button></div>
      <div class="stages" hidden><span data-s="open">Mic open</span><span data-s="sound">Hears sound</span><span data-s="words">Hears words</span></div>
      <div id="recOut"></div>
    </div>
    <div id="micVerdict" hidden></div>
    <div class="tools"><button data-m="copy">Copy for Claude</button><span class="tip" id="micMsg">Results are saved on the site. The sound is not.</span></div>`;
	root.appendChild(box);
	const q = (s) => box.querySelector(s);

	const SEEN = "speak.mic.v1"; // when this browser last let us use the mic
	let perm = "unknown",
		forgot = false,
		mic = null, // { ok, text, ... } from step 2
		rec = null, // from step 3
		clipUrl = "",
		player = null,
		stopMicTest = null,
		testing = false;

	const seen = () => {
		try {
			return localStorage.getItem(SEEN) || "";
		} catch (e) {
			return "";
		}
	};
	function markAllowed() {
		try {
			localStorage.setItem(SEEN, new Date().toISOString());
		} catch (e) {}
	}
	async function readPermission() {
		const was = seen();
		perm = await micPermission((s) => {
			perm = s;
			paintPerm();
		});
		forgot = perm === "prompt" && !!was;
		if (perm === "granted") markAllowed();
		paintPerm();
		return perm;
	}
	function paintPerm() {
		if (perm === "granted") forgot = false;
		const el = q("#micPerm");
		el.innerHTML =
			perm === "granted"
				? `<span class="verdict good">Allowed.</span>`
				: perm === "denied"
					? `<span class="verdict bad">Blocked for this site.</span> <span class="tip">The browser will not ask again until you allow it:</span>`
					: perm === "prompt"
						? `<span class="verdict mid">${forgot ? "The browser forgot it." : "Not given yet."}</span> <span class="tip">${
								forgot ? "You allowed it before, for that visit only, so the browser will ask again." : "The browser asks the first time you use the microphone."
							}</span>`
						: `<span class="tip">This browser does not say whether the microphone is allowed. Run the test below.</span>`;
		if (perm === "denied" || forgot) q("#micKeep").open = true;
		if (o.onPermission) o.onPermission(perm, forgot);
	}

	const lit = (s) => q(`.stages [data-s="${s}"]`).classList.add("on");

	async function testMic(btn) {
		if (stopMicTest) return stopMicTest();
		if (testing) return;
		testing = true;
		o.before();
		const bar = q(".meter.big i"),
			out = q("#micOut");
		q('[data-m="rec"]').disabled = true;
		q('[data-m="play"]').disabled = true;
		out.innerHTML = `<div class="tip">Opening the microphone...</div>`;
		let stream = null,
			meter = null,
			recorder = null,
			secs = 0;
		const chunks = [];
		const r = (mic = { ok: false, error: "", message: "", peak: null, label: "", muted: false, inputs: null });
		try {
			stream = await openMic();
			markAllowed();
			const track = stream.getAudioTracks()[0];
			r.label = (track && track.label) || "";
			btn.textContent = "Stop";
			btn.classList.add("rec");
			if (window.MediaRecorder) {
				recorder = new MediaRecorder(stream);
				recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
				recorder.start();
			}
			meter = meterOf(stream, (db, peak) => {
				bar.style.width = levelWidth(db);
				bar.classList.toggle("hot", db > SOUND_DB);
				const msg = peak > SOUND_DB ? "Sound is coming through." : "Listening. Say something...";
				if (out.dataset.msg !== msg) {
					out.dataset.msg = msg;
					out.innerHTML = `<div class="tip">${msg}</div>`;
				}
			});
			const t0 = Date.now();
			await new Promise((res) => {
				const t = setTimeout(res, 10000);
				stopMicTest = () => {
					clearTimeout(t);
					res();
				};
			});
			secs = Math.round((Date.now() - t0) / 100) / 10;
			r.muted = !!(track && track.muted);
			r.peak = Math.round(meter.peak);
			r.ok = r.peak > SOUND_DB;
		} catch (e) {
			r.error = e.name;
			r.message = e.message || "";
		}
		stopMicTest = null;
		if (meter) meter.stop();
		if (recorder && recorder.state !== "inactive") {
			await new Promise((res) => {
				recorder.onstop = res;
				recorder.stop();
			});
			if (clipUrl) URL.revokeObjectURL(clipUrl);
			clipUrl = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
			q('[data-m="play"]').disabled = false;
		}
		if (stream) stream.getTracks().forEach((t) => t.stop());
		try {
			r.inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput").length;
		} catch (e) {}
		bar.style.width = "0";
		delete out.dataset.msg;
		const from = r.label ? `<div class="tip">Microphone: ${esc(r.label)}</div>` : "";
		if (r.error) r.text = micErrorText(r.error, r.message);
		else if (r.muted || r.peak <= SILENT_DB)
			r.text = "The microphone opened but sent pure silence. It is muted (a key or switch on the headset or laptop, or the privacy switch in the settings), or another app holds it.";
		else if (!r.ok) r.text = "Only very faint sound came through. If you spoke, the wrong microphone may be in use, it may be covered, or its volume is too low.";
		else r.text = "The microphone works. Play it back to hear how you sound.";
		out.innerHTML = `<div class="verdict ${r.ok ? "good" : "bad"}">${esc(r.text)}</div>${r.error ? `<div class="tip">${esc(r.error)}${r.message ? ": " + esc(r.message) : ""}</div>` : ""}${from}`;
		btn.textContent = "Test the microphone";
		btn.classList.remove("rec");
		q('[data-m="rec"]').disabled = !SR;
		testing = false;
		await readPermission();
		finish("microphone", { secs });
	}

	async function testRec(btn) {
		if (testing || !SR) return;
		testing = true;
		o.before();
		q('[data-m="mic"]').disabled = true;
		btn.disabled = true;
		btn.textContent = "Listening...";
		btn.classList.add("rec");
		const out = q("#recOut"),
			dir = o.example().dir;
		q(".stages").hidden = false;
		box.querySelectorAll(".stages span").forEach((s) => s.classList.remove("on"));
		out.innerHTML = `<div class="tip">Speak now.</div>`;
		await sleep(250); // let the phone free the mic after the test above
		const r = await recognise(o.lang(), {
			onStage: lit,
			onInterim: (t) => (out.innerHTML = `<div class="heard" dir="${dir}">${esc(t)}</div>`),
		});
		rec = { ok: !!r.alts, error: r.error || "", heard: r.alts ? r.alts[0].text : "", stages: r.stages, lang: o.lang() };
		if (rec.ok) markAllowed();
		rec.text = rec.ok
			? "The recogniser works. It heard:"
			: rec.error === "nothing"
				? rec.stages.sound
					? "It heard sound, but could not make out words."
					: "It ran, but no sound reached it."
				: `Recogniser error: ${rec.error}.`;
		out.innerHTML =
			`<div class="verdict ${rec.ok ? "good" : "bad"}">${esc(rec.text)}</div>` +
			(rec.ok ? `<div class="heard" dir="${dir}">${esc(rec.heard)}</div>` : rec.error !== "nothing" ? `<div class="tip">${recogniserErrorText(rec.error)}</div>` : "");
		btn.textContent = "Test the recogniser";
		btn.classList.remove("rec");
		btn.disabled = false;
		q('[data-m="mic"]').disabled = false;
		testing = false;
		await readPermission();
		finish("recogniser", {});
	}

	// What the checks say together: the microphone, the recogniser, or the permission.
	function verdict() {
		if (mic && !mic.ok) return ["bad", "The problem is the microphone or its permission, not the recogniser.", mic.text];
		if (rec && rec.ok && mic) return ["good", "Everything works.", ""];
		if (rec && rec.ok) return ["good", "The microphone and the recogniser both work.", ""];
		if (mic && mic.ok && rec)
			return ["bad", "Your microphone works. The problem is the browser's recogniser.", rec.error === "nothing" ? "Try again closer to the phone, then try another accent under Recogniser accent." : recogniserErrorText(rec.error)];
		if (mic && mic.ok) return ["mid", "The microphone works. Now test the recogniser.", ""];
		if (rec) return ["mid", "The recogniser failed. Test the microphone to see which of the two it is.", ""];
		return null;
	}
	function finish(step, extra) {
		const v = verdict();
		const el = q("#micVerdict");
		el.hidden = !v;
		if (v) el.innerHTML = `<div class="verdict ${v[0]}">${esc(v[1])}</div>${v[2] ? `<div class="tip">${esc(v[2])}</div>` : ""}`;
		const r = step === "microphone" ? mic : rec;
		o.report({
			source: step,
			permission: perm,
			ok: r.ok,
			problem: r.ok ? "" : r.error || (step === "microphone" ? (r.peak <= SILENT_DB ? "silent" : "faint") : "nothing"),
			mic: step === "microphone" ? r.label : "",
			peak: step === "microphone" ? r.peak : null,
			heard: step === "recogniser" ? r.heard : "",
			details: { os: OS, inApp: IN_APP, forgot, ...r, ...extra },
		});
	}
	function text() {
		const v = verdict();
		return [
			`Microphone check, ${new Date().toLocaleString()}`,
			`Browser: ${ua}`,
			`Permission: ${perm}${forgot ? " (allowed before, forgotten)" : ""}`,
			`Microphone: ${mic ? `${mic.ok ? "works" : "fails"}, peak ${mic.peak == null ? "-" : mic.peak + " dB"}, ${mic.label || "no name"}${mic.error ? `, ${mic.error} ${mic.message}` : ""}` : "not tested"}`,
			`Recogniser: ${!SR ? "none in this browser" : rec ? `${rec.lang}, ${rec.ok ? "heard " + rec.heard : rec.error}, reached: ${Object.keys(rec.stages).filter((s) => rec.stages[s]).join(", ") || "nothing"}` : "not tested"}`,
			`Verdict: ${v ? v[1] : "-"}`,
		].join("\n");
	}
	function stopAll() {
		if (stopMicTest) stopMicTest();
		if (player) player.pause();
	}
	function close() {
		stopAll();
		if (box.open) box.close();
	}

	box.onclick = (e) => {
		if (e.target === box) return close(); // a tap beside the box
		const b = e.target.closest("button[data-m]");
		if (!b) return;
		const m = b.dataset.m;
		if (m === "close") close();
		if (m === "mic") testMic(b);
		if (m === "rec") testRec(b);
		if (m === "copy") o.copy(text(), q("#micMsg"));
		if (m === "play" && clipUrl) {
			if (player) player.pause();
			player = new Audio(clipUrl);
			player.play().catch(() => {});
		}
	};
	box.addEventListener("close", stopAll);

	return {
		box,
		isOpen: () => box.open,
		readPermission,
		markAllowed,
		open() {
			const ex = o.example();
			q("#micSay").innerHTML = SR
				? `Press the button and say <b dir="auto">${esc(ex.text)}</b>${ex.tr ? ` (${esc(ex.tr)})` : ""}.`
				: "This browser has no speech recogniser. Use Chrome, or Safari on an iPhone.";
			q('[data-m="rec"]').disabled = !SR;
			if (!box.open) box.showModal();
			box.scrollTop = 0;
			readPermission();
		},
		close,
	};
}
