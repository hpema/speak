# The sounds model

Chrome's recogniser and Azure guess the words you said, and they forgive an accent: a plain h for ح
still comes back as the right word. The sounds model writes down the sounds instead, and the site
compares them with the phrase's two native recordings (Hamdan and Fatima). That is the
"Sounds, on the site" recogniser in Speak. It is for Arabic only.

- **Model:** [MostafaMaroof/wav2vec2-arabic-phoneme-asr](https://huggingface.co/MostafaMaroof/wav2vec2-arabic-phoneme-asr), Apache 2.0. It is wav2vec2 XLSR-53, trained on Arabic speech to write phonemes in the Halabi set.
- **Score:** the share of the native's sounds you matched (`speak/sounds.py`).
- **Key sounds:** a key Arabic sound said differently from the native holds the score at 75%: ح ع خ غ ق, and the heavy ط ص ض ظ. The page names the sound and says how to make it.
- **Where it runs:** next to the site, in its own Python. It listens on 127.0.0.1 only and reads recordings only under the bench's `sites` folder.
- **Size and speed:**
  - 8-bit weights.
  - About 0.8 GB of memory once loaded, with a spike of about 2.5 GB while loading.
  - About 0.5 s a try on 2 CPU threads.
  - Disk: about 1.5 GB for its Python and 1.3 GB for the model.

## Set up and run

```bash
bash apps/speak/tools/sounds/setup.sh            # once: Python and model in ~/speak-sounds
bash apps/speak/tools/sounds/run.sh start        # after each restart of the machine
bash apps/speak/tools/sounds/run.sh status
bash apps/speak/tools/sounds/run.sh stop
```

A site looks for the model at `http://127.0.0.1:8771`. Set `speak_sounds_url` in its
`site_config.json` to change that. Boot tells the page whether it answers, and the page offers
"Sounds, on the site" only then.

On a production server, run it under supervisor so it comes back after a restart. The command is
the one in `run.sh start`, without `setsid nohup`.

## Tested on 26 Dec 2026

The test was six phrases in six versions each:
- the two native recordings
- a Kuwaiti Azure voice the scorer had not heard
- Hamdan with one sound swapped or dropped
- English voices reading the transliteration

| Version | Score | Key sound |
| --- | --- | --- |
| Unseen native | 88 to 100% | right every time |
| Wrong or English | 25 to 75% | caught every time, for example "ح was h" or "ع missing" |

These are synthetic voices; real speakers vary more.

| Other models tried | Result |
| --- | --- |
| ZIPA (small and large) | never wrote ح or ع |
| wav2vec2 XLSR-53 espeak | heard them only now and then |
