// The page's own styles, put in a <style> inside the island's shadow root.
// Every rule starts with .sp, so it outranks the frappe-ui reset that desk adopts
// into the same root (a plain `button` there would otherwise win a tie), and
// nothing here reaches another page's island.
export default String.raw`
.sp {
  --bg: #f6f4ef; --card: #ffffff; --ink: #1d1d1b; --muted: #6b6a66;
  --line: #e2dfd7; --accent: #0f6e63; --accent-soft: #e3f1ee;
  --good: #1f7a3a; --mid: #a86a00; --bad: #b3261e; --hl: #ffe27a;
  height: 100%; overflow-y: auto; overscroll-behavior: contain;
  font: 15px/1.5 "Segoe UI", "Nirmala UI", system-ui, sans-serif; background: var(--bg); color: var(--ink);
}
.sp * { box-sizing: border-box; }
.sp [hidden] { display: none !important; }
.sp p { margin: 1em 0; }
.sp b { font-weight: 600; }
.sp header { padding: 12px 24px 10px; border-bottom: 1px solid var(--line); background: var(--card); position: sticky; top: 0; z-index: 2; }
.sp .toprow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; margin-bottom: 8px; }
.sp h1 { margin: 0; font-size: 20px; font-weight: 600; }
.sp .modes { display: flex; gap: 2px; background: var(--bg); border: 1px solid var(--line); border-radius: 999px; padding: 3px; }
.sp .modes button { border: 0; background: transparent; border-radius: 999px; padding: 4px 14px; white-space: nowrap; }
.sp .modes button.active { background: var(--accent); color: #fff; }
.sp:not(.mode-phrases) .only-phrases { display: none !important; }
.sp .controls { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; }
.sp .controls + .controls { margin-top: 6px; }
.sp .controls label { display: flex; gap: 6px; align-items: center; color: var(--muted); }
.sp .also { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; color: var(--muted); }
.sp .also label { gap: 4px; color: var(--ink); cursor: pointer; }
.sp select, .sp input[type="checkbox"], .sp input[type="range"], .sp input.vnote { all: revert; font: inherit; color: inherit; }
.sp select { max-width: 100%; padding: 2px 4px; border: 1px solid #c9c5bb; border-radius: 6px; background: #fff; }
.sp input[type="checkbox"] { margin: 0; width: 16px; height: 16px; accent-color: var(--accent); }
.sp input[type="range"] { accent-color: var(--accent); }
.sp #voice { max-width: 330px; }
.sp .status { margin-top: 8px; font-size: 13px; color: var(--muted); }
.sp .status b.ok { color: var(--good); } .sp .status b.no { color: var(--bad); }
.sp .sync { font-size: 12px; color: var(--muted); }
.sp #optsBtn { display: none; }
.sp .sync.bad { color: var(--bad); }
.sp main { max-width: 980px; margin: 0 auto; padding: 16px 24px 60px; }
.sp h2 { font-size: 15px; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin: 28px 0 10px; }
.sp p.intro { color: var(--muted); font-size: 14px; margin: -4px 0 10px; }
.sp .card { background: var(--card); border: 1px solid var(--line); border-left: 4px solid var(--line); border-radius: 10px; padding: 14px 16px; margin-bottom: 10px; }
.sp .card.v-ok { border-left-color: var(--good); }
.sp .card.v-fix { border-left-color: var(--mid); }
.sp .card.missing { background: #faf9f5; }
.sp .row { display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: start; }
.sp .tgt { font: 28px/1.5 "Segoe UI", "Nirmala UI", "Noto Naskh Arabic", Tahoma, sans-serif; }
.sp .tgt[dir="rtl"] { text-align: right; }
.sp .trl { font-size: 17px; font-weight: 600; color: var(--accent); }
.sp .en { color: var(--ink); }
.sp .tip { font-size: 13px; color: var(--muted); margin-top: 2px; }
.sp .w { cursor: pointer; border-radius: 5px; padding: 0 3px; transition: background .08s; }
.sp .w:hover { background: var(--accent-soft); }
.sp .w.on { background: var(--hl); }
.sp .wbw { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.sp .chip { font-size: 13px; border: 1px solid var(--line); background: #fbfaf7; padding: 1px 8px; }
.sp .chip b { color: var(--accent); font-weight: 600; }
.sp .btns { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; max-width: 340px; }
.sp .btns.left { justify-content: flex-start; max-width: none; }
.sp button { font: inherit; border: 1px solid var(--line); background: #fff; border-radius: 7px; padding: 6px 11px; cursor: pointer; color: var(--ink); }
.sp button:hover { border-color: var(--accent); }
.sp button.primary { background: var(--accent); color: #fff; border-color: var(--accent); }
.sp button.rec { background: var(--bad); color: #fff; border-color: var(--bad); }
.sp button:disabled { opacity: .45; cursor: default; }
.sp .others { margin-top: 10px; display: grid; gap: 4px; }
.sp .other { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; padding: 4px 8px; border-radius: 8px; background: #fbfaf7; border: 1px solid var(--line); }
.sp .other.none { color: var(--muted); }
.sp .badge { font-size: 12px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; min-width: 72px; }
.sp .other button.hear { padding: 0 8px; font-size: 12px; line-height: 20px; align-self: center; }
.sp .otxt { font: 19px/1.4 "Segoe UI", "Nirmala UI", "Noto Naskh Arabic", Tahoma, sans-serif; }
.sp .otr { color: var(--accent); font-weight: 600; }
.sp .oen { color: var(--muted); font-size: 13px; }
.sp .vet { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--line); font-size: 13px; }
.sp .vet button { padding: 3px 9px; font-size: 13px; }
.sp .vet button.sel-ok { background: var(--good); border-color: var(--good); color: #fff; }
.sp .vet button.sel-fix { background: var(--mid); border-color: var(--mid); color: #fff; }
.sp .vet input.vnote { flex: 1; min-width: 220px; padding: 3px 8px; border: 1px solid var(--line); border-radius: 6px; background: #fff; }
.sp .vstat { color: var(--muted); min-width: 90px; }
.sp .vby { color: var(--muted); font-size: 12px; }
.sp .result { margin-top: 10px; padding: 10px 12px; border-radius: 8px; background: var(--accent-soft); display: none; }
.sp .result.show { display: block; }
.sp .ptiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.sp .ptile { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; min-width: 0; }
.sp .plab { font-size: 13px; color: var(--muted); }
.sp .pval { font-size: 24px; font-weight: 600; margin: 2px 0 6px; font-variant-numeric: tabular-nums; }
.sp .pbar { height: 6px; background: var(--line); border-radius: 3px; overflow: hidden; margin-bottom: 6px; }
.sp .pbar i { display: block; height: 100%; background: #009a7e; border-radius: 3px; }
.sp .pchart { display: grid; grid-template-columns: 52px 1fr; column-gap: 8px; margin-top: 22px; }
.sp .paxis { position: relative; height: 160px; font-size: 12px; color: var(--muted); }
.sp .paxis span { position: absolute; right: 0; transform: translateY(50%); white-space: nowrap; }
.sp .pplot { position: relative; height: 160px; display: grid; grid-template-columns: repeat(14, 1fr); gap: 2px; align-items: end; border-bottom: 1px solid var(--line); }
.sp .pcol { height: 100%; display: flex; align-items: flex-end; justify-content: center; padding: 0; border: 0; border-radius: 4px 4px 0 0; background: transparent; cursor: pointer; min-width: 0; }
.sp .pcol.picked { background: rgba(15, 110, 99, .07); }
.sp .pcol i { display: block; width: 100%; max-width: 24px; background: #009a7e; border-radius: 4px 4px 0 0; }
.sp .pgoal { position: absolute; left: 0; right: 0; border-top: 1.5px dashed var(--muted); pointer-events: none; z-index: 1; }
.sp .pgoal span { position: absolute; right: 0; bottom: 3px; font-size: 12px; color: var(--muted); background: var(--card); padding: 0 4px; }
.sp .pdays { display: grid; grid-template-columns: repeat(14, 1fr); gap: 2px; font-size: 11px; color: var(--muted); text-align: center; margin-top: 4px; }
.sp .pdays .today { color: var(--ink); font-weight: 600; }
.sp .pday-pick { margin-top: 8px; min-height: 1.4em; }
.sp .plog { width: 100%; border-collapse: collapse; }
.sp .plog th, .sp .plog td { padding: 5px 8px 5px 0; text-align: left; vertical-align: top; }
.sp .plog .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.sp .plog .pdayrow th { padding-top: 14px; border-bottom: 1px solid var(--line); font-weight: 600; }
.sp .modes [data-mode="time"] { display: inline-flex; align-items: center; gap: 4px; } .sp .modes .todaymin { font-size: 11px; opacity: .8; }
@media (max-width: 640px) { .sp .ptiles { grid-template-columns: 1fr 1fr; gap: 8px; } .sp .pval { font-size: 20px; } .sp .pchart { grid-template-columns: 44px 1fr; } }
.sp .hardline { margin-top: 8px; font-size: 13px; color: var(--mid); }
.sp .walkhard { margin: 0 0 14px; }
.sp .walkhard .btns { margin-bottom: 6px; }
.sp .hardlist { margin: 6px 0 8px; }
.sp .hardlist summary { cursor: pointer; color: var(--muted); font-size: 14px; }
.sp .hardrow { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 12px; padding: 6px 0; border-bottom: 1px solid var(--line); }
.sp .hardrow .tip { grid-column: 1 / -1; }
.sp .heard { font: 20px/1.4 "Segoe UI", "Nirmala UI", Tahoma, sans-serif; }
.sp .heard[dir="rtl"], .sp .alts[dir="rtl"] { text-align: right; }
.sp .alts { font-size: 13px; color: var(--muted); }
.sp .verdict { font-weight: 600; }
.sp .verdict.good { color: var(--good); } .sp .verdict.mid { color: var(--mid); } .sp .verdict.bad { color: var(--bad); }
.sp .note { background: #fff8e6; border: 1px solid #f0dca8; border-radius: 10px; padding: 12px 16px; font-size: 14px; }
.sp details.key { margin-top: 10px; background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 10px 16px; }
.sp details.key summary { cursor: pointer; font-weight: 600; display: list-item; }
.sp details.key table td:first-child { font-weight: 600; color: var(--accent); white-space: nowrap; }
.sp table { width: 100%; border-collapse: collapse; font-size: 13px; background: #fff; }
.sp th, .sp td { border-bottom: 1px solid var(--line); padding: 6px 8px; text-align: left; vertical-align: top; }
.sp th { font-weight: 600; }
.sp td.arc { font-size: 15px; }
.sp .tools { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; }
.sp .counts b { font-weight: 600; }
.sp .lessons { display: flex; flex-wrap: wrap; gap: 5px; overflow-x: auto; padding: 8px 0 2px; margin-top: 8px; border-top: 1px solid var(--line); scrollbar-width: thin; }
.sp .lessons button { white-space: nowrap; padding: 3px 10px; font-size: 13px; border-radius: 999px; flex: none; }
.sp .lessons button.active { background: var(--accent); color: #fff; border-color: var(--accent); }
.sp .lessons .cnt, .sp .lessons .due { display: inline-block; min-width: 20px; margin-left: 5px; padding: 0 6px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-size: 11px; font-weight: 600; line-height: 17px; text-align: center; }
.sp .lessons .due { background: #fbe9c6; color: var(--mid); }
.sp .lessons .due:empty { display: none; }
.sp .lessons button.active .cnt { background: rgba(255, 255, 255, .25); color: #fff; }
.sp section.group { scroll-margin-top: calc(var(--head-h, 200px) + 8px); }
.sp .bigline { font-size: 22px; font-weight: 600; }
.sp .prompt { font-size: 26px; font-weight: 600; margin: 6px 0 12px; }
.sp .prompt small { display: block; font-size: 13px; font-weight: 400; color: var(--muted); }
.sp .roundhead { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; color: var(--muted); font-size: 13px; margin-bottom: 4px; }
.sp .roundhead .grow { flex: 1; }
.sp .revealbox { margin-top: 12px; padding-top: 10px; border-top: 1px dashed var(--line); }
.sp .verdicts { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 12px; }
.sp .verdicts .q { color: var(--muted); }
.sp .verdicts button.suggest { box-shadow: 0 0 0 2px var(--accent); }
.sp .verdicts button small { color: var(--muted); font-size: 11px; margin-left: 4px; }
.sp kbd { font: 11px/1 Consolas, monospace; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 1px 4px; margin-left: 6px; color: var(--muted); background: #fff; }
.sp .lessontab td:nth-child(n+3), .sp .lessontab th:nth-child(n+3) { text-align: right; }
.sp .lessontab .done { color: var(--good); font-weight: 600; }
.sp .vg { color: var(--good); font-weight: 600; } .sp .vc { color: var(--mid); font-weight: 600; } .sp .vm { color: var(--bad); font-weight: 600; }
.sp .bubble { border: 1px solid var(--line); border-radius: 12px; padding: 10px 14px; margin: 10px 0; max-width: 88%; background: #fff; }
.sp .bubble.them { background: #fbfaf7; }
.sp .bubble.you { margin-left: auto; border-color: var(--accent); }
.sp .bubble .who { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); margin-right: 8px; }
.sp .bubble .tgt { font-size: 24px; }
.sp .loading { padding: 40px 24px; color: var(--muted); }
.sp #micBtn { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; }
.sp #micBtn .dot { width: 8px; height: 8px; border-radius: 50%; background: #c9c5bb; }
.sp #micBtn[data-perm="granted"] .dot { background: var(--good); }
.sp #micBtn[data-perm="forgot"] .dot { background: #e0a030; }
.sp #micBtn[data-perm="denied"] .dot { background: var(--bad); }
.sp:not(.phone-mic) .one-listener { display: none; }
.sp .meter { height: 10px; border-radius: 999px; background: #eceae3; overflow: hidden; }
.sp .meter i { display: block; width: 0; height: 100%; border-radius: 999px; background: #b9b5aa; }
.sp .meter i.hot { background: var(--good); }
.sp .meter.big { height: 16px; margin: 10px 0 8px; }
.sp .stages { display: flex; flex-wrap: wrap; gap: 6px; }
.sp .stages span { font-size: 12px; padding: 1px 9px; border: 1px solid var(--line); border-radius: 999px; color: var(--muted); background: #fff; }
.sp .stages span.on { background: var(--good); border-color: var(--good); color: #fff; }
.sp #micLive { position: sticky; bottom: 0; z-index: 3; display: grid; gap: 6px; padding: 10px 24px 12px; background: var(--card); border-top: 2px solid var(--bad); }
.sp #micLive .livetext { font-weight: 600; }
.sp dialog.micbox { width: min(560px, calc(100vw - 24px)); max-width: none; max-height: calc(100dvh - 24px); overflow-y: auto; margin: auto; padding: 16px 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); color: var(--ink); }
.sp dialog.micbox::backdrop { background: rgba(0, 0, 0, .45); }
.sp .michead { display: flex; justify-content: space-between; align-items: center; font-size: 17px; }
.sp .michead button { font-size: 14px; }
.sp .micstep { padding: 12px 0; border-top: 1px solid var(--line); margin-top: 12px; }
.sp .micstep h3 { margin: 0 0 4px; font-size: 14px; font-weight: 600; }
.sp .micstep .btns { margin-top: 8px; }
.sp .micstep .stages { margin: 10px 0 6px; }
.sp .micbox ol { margin: 4px 0; padding-left: 20px; list-style: decimal; }
.sp .micbox details { margin-top: 6px; } .sp .micbox summary { cursor: pointer; display: list-item; font-size: 13px; color: var(--accent); }
.sp #micVerdict { padding: 10px 12px; margin-bottom: 12px; border-radius: 8px; background: var(--accent-soft); }
.sp .walkopts { display: flex; flex-wrap: wrap; gap: 10px 24px; align-items: flex-start; margin: 4px 0 12px; }
.sp .walkstyle { display: grid; grid-template-columns: auto 1fr; gap: 0 6px; max-width: 360px; cursor: pointer; }
.sp .walkstyle .tip { grid-column: 2; }
.sp .walkopts input[type="radio"] { all: revert; accent-color: var(--accent); margin: 3px 0 0; }
.sp .lessonpicks { display: flex; flex-wrap: wrap; gap: 6px 16px; }
.sp .lessonpick { display: flex; gap: 6px; align-items: center; cursor: pointer; }
.sp button.big { font-size: 18px; padding: 10px 28px; }
.sp .walk .walkstage { font-size: 22px; font-weight: 600; margin: 8px 0; min-height: 1.5em; }
.sp .walk .walkstages { margin-bottom: 10px; }
.sp .walk .walkphrase { min-height: 90px; }
.sp .walk .walkheard { min-height: 3.2em; margin-top: 8px; }
.sp .walkbtns { display: grid; grid-template-columns: 1fr 1fr 1fr 1.4fr 1fr; gap: 8px; margin-top: 14px; }
.sp .walkgo { flex-wrap: wrap; }
.sp .walkgo .tip { flex-basis: 100%; margin-top: 4px; }
.sp .walkbtns button { padding: 14px 4px; font-size: 16px; min-width: 0; white-space: nowrap; }
.sp .walktally { font-size: 15px; font-weight: 600; }
.sp .sndgrid { display: flex; flex-wrap: wrap; gap: 3px 2px; margin: 8px 0 4px; font: 16px/1.3 "Segoe UI", Tahoma, sans-serif; }
.sp .sndcol, .sp .sndlab { display: inline-flex; flex-direction: column; gap: 2px; }
.sp .sndlab { color: var(--muted); font-size: 12px; justify-content: space-around; margin-right: 4px; }
.sp .snd { min-width: 1.3em; text-align: center; padding: 1px 3px; border-radius: 4px; background: var(--accent-soft); }
.sp .snd.off { background: #fde8e6; color: var(--bad); }
.sp .snd.key { font-weight: 700; }
.sp .sndtip { color: var(--ink); margin-top: 4px; }
@media (max-width: 640px) {
  .sp .walkbtns { gap: 5px; } .sp .walkbtns button { padding: 12px 2px; font-size: 15px; }
  .sp #micLive { padding: 10px 12px 12px; }
  .sp header { padding: 8px 12px 6px; } .sp main { padding: 12px 12px 60px; }
  .sp .toprow { gap: 6px 8px; margin-bottom: 0; }
  .sp .modes { max-width: 100%; overflow-x: auto; scrollbar-width: none; }
  .sp .modes { gap: 0; } .sp .modes button { padding: 4px 5px; white-space: nowrap; flex-shrink: 0; } .sp .modes .tw, .sp .modes .todaymin { display: none; }
  .sp #optsBtn { display: inline-block; padding: 4px 10px; border-radius: 999px; }
  .sp:not(.opts-open) #opts { display: none; }
  .sp #opts { margin-top: 8px; }
  .sp .sync:not(.bad) { display: none; }
  .sp .row { grid-template-columns: 1fr; } .sp .btns { justify-content: flex-start; max-width: none; }
  .sp .lessons { flex-wrap: nowrap; }
  .sp .bubble { max-width: 100%; }
  .sp kbd { display: none; }
}
/* the print window: same rules, without the page around it */
.sp.print { height: auto; overflow: visible; background: #fff; }
.sp.print .btns, .sp.print .vet, .sp.print .result, .sp.print .others, .sp.print p.intro.also-intro, .sp.print .card.missing { display: none !important; }
.sp.print .card { break-inside: avoid; }
.sp.print td.ar { font-size: 20px; direction: rtl; text-align: right; }
.sp.print .scene-table { font-size: 14px; }
`;
