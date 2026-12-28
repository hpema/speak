// Recognises one short recording for the Speak page with Azure speech to text, so a try does not
// depend on the browser's recogniser, which drops one-word answers as noise. The site runs this
// once per try: speak.recognition.recognise_wav passes the key and region from Speak Settings in
// SPEAK_AZURE_KEY and SPEAK_AZURE_REGION, and the recording, a 16 kHz mono WAV, on stdin.
//
// Prints one JSON line: {"status", "alts": [{"text", "lexical", "conf"}], "ms"}, or {"error"}.
// status is Azure's: RecognizedSpeech, NoMatch (speech, but no words it could make out) or Canceled.
//
// Options:
//   --lang ar-AE         the accent to listen for
//   --hint <text>        a phrase to expect, which Azure is then readier to hear (repeatable)
//
// The key never appears in this script's output: anything printed is masked first.

import sdk from "microsoft-cognitiveservices-speech-sdk";

const t0 = Date.now();
const argv = process.argv.slice(2);
const LANG = argv[argv.indexOf("--lang") + 1] || "ar-AE";
const HINTS = argv.flatMap((a, i) => (a === "--hint" && argv[i + 1] ? [argv[i + 1]] : []));
const KEY = process.env.SPEAK_AZURE_KEY || "";
const REGION = process.env.SPEAK_AZURE_REGION || "";
const clean = (s) => (KEY ? String(s).split(KEY).join("***") : String(s));
const out = (o) => {
	process.stdout.write(clean(JSON.stringify(o)) + "\n");
	process.exit(0);
};

async function readStdin() {
	const chunks = [];
	for await (const c of process.stdin) chunks.push(c);
	return Buffer.concat(chunks);
}

try {
	if (!KEY || !REGION) out({ error: "No Azure key or region given." });
	const wav = await readStdin();
	if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF") out({ error: "The recording is not a WAV file." });
	const cfg = sdk.SpeechConfig.fromSubscription(KEY, REGION);
	cfg.speechRecognitionLanguage = LANG;
	cfg.outputFormat = sdk.OutputFormat.Detailed;
	cfg.setProfanity(sdk.ProfanityOption.Raw);
	const rec = new sdk.SpeechRecognizer(cfg, sdk.AudioConfig.fromWavFileInput(wav));
	if (HINTS.length) {
		const pl = sdk.PhraseListGrammar.fromRecognizer(rec);
		HINTS.forEach((h) => pl.addPhrase(h));
	}
	const ready = Date.now();
	const give_up = setTimeout(() => out({ error: "Azure did not answer within 15 seconds." }), 15000);
	rec.recognizeOnceAsync(
		(r) => {
			clearTimeout(give_up);
			const ms = { start: ready - t0, azure: Date.now() - ready };
			const status = sdk.ResultReason[r.reason] || String(r.reason);
			if (r.reason === sdk.ResultReason.Canceled) {
				const d = sdk.CancellationDetails.fromResult(r);
				rec.close();
				return out({ status, error: `${sdk.CancellationErrorCode[d.ErrorCode] || d.ErrorCode}: ${d.errorDetails || "no details"}`, ms });
			}
			let alts = [];
			try {
				const j = JSON.parse(r.json || "{}");
				alts = (j.NBest || []).map((a) => ({ text: a.Display || a.Lexical || "", lexical: a.Lexical || "", conf: a.Confidence }));
			} catch (e) {
				/* no detail: the plain text below */
			}
			if (!alts.length && r.text) alts = [{ text: r.text, lexical: "", conf: null }];
			rec.close();
			out({ status, alts, ms });
		},
		(err) => {
			clearTimeout(give_up);
			out({ error: String(err) });
		}
	);
} catch (e) {
	out({ error: e && e.message ? e.message : String(e) });
}
