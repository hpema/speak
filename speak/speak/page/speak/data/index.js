// The phrase bank: lessons (ids and a neutral English meaning), one file per language, and the scenes.
// Ids never change: speaker checks, progress and recorded audio are keyed on them.
// tools/make-audio.mjs reads these same files to make the recorded voices.
import LESSONS from "./lessons.js";
import ar from "./ar.js";
import hi from "./hi.js";
import gu from "./gu.js";
import fr from "./fr.js";
import es from "./es.js";
import SCENES from "./scenes.js";

export const LANGS = [ar, hi, gu, fr, es];
export { LESSONS, SCENES };
