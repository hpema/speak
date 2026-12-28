// Practice time: every bit of time the page is in use counts, kept on the site so the phone and
// the computer add up to one log.
//
// A second counts while the Speak page is on screen and in use: a walk running, a sound playing,
// the microphone open, or a touch, a key or a scroll in the last 90 seconds. Seconds less than five
// minutes apart make one session. A session is saved every 30 seconds while it grows, and when
// the page is hidden.
//
// The daily goal (an hour, to start with) and the bank: each day from the day the goal was set
// asks for the goal. Time over it goes into the bank, a short day takes from it once that day is
// over, and today's time over the goal is banked straight away.

import { newId } from "./store.js";

export const IDLE_MS = 90000;
export const GAP_MS = 5 * 60000;
const SAVE_MS = 30000;
export const GOALS = [15, 30, 45, 60, 90, 120];
export const PARTS = { phrases: "Phrases", say: "Test me", listen: "Listening", scenes: "Scenes", walk: "Walk" };

const pad = (n) => String(n).padStart(2, "0");
// The device's own day, so a day ends at your midnight, not the site's.
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k) => {
	const [y, m, d] = k.split("-").map(Number);
	return new Date(y, m - 1, d);
};
const addDays = (k, n) => {
	const d = fromKey(k);
	d.setDate(d.getDate() + n);
	return dayKey(d);
};
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
	MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayName = (k) => {
	const d = fromKey(k);
	return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
};
const clock = (iso) => {
	const d = new Date(iso);
	return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
// 45 s, 25 min, 1 h 05 min.
export function fmt(sec) {
	sec = Math.max(0, Math.round(sec));
	if (sec < 60) return `${sec} s`;
	const m = Math.floor(sec / 60);
	if (m < 60) return `${m} min`;
	return `${Math.floor(m / 60)} h ${pad(m % 60)} min`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// The clock. o: { store, inUse() -> bool, part() -> a PARTS key, onTick(today's seconds) }
export function makeClock(o) {
	let cur = null,
		lastTick = Date.now(),
		lastSave = 0;
	const save = () => {
		if (!cur || !cur.seconds) return;
		lastSave = Date.now();
		o.store.push({ t: "session", sid: cur.sid, day: cur.day, start: cur.start, end: cur.end, seconds: cur.seconds, parts: { ...cur.parts }, dev: navigator.userAgent.slice(0, 140) }, 3000);
	};
	const close = () => {
		save();
		cur = null;
	};
	const tick = () => {
		const now = Date.now(),
			dt = Math.min(5, Math.round((now - lastTick) / 1000)); // a frozen or sleeping page counts no more than 5 s
		lastTick = now;
		if (cur && now - cur.last > GAP_MS) close();
		if (!dt || !o.inUse()) return;
		const day = dayKey(new Date(now));
		if (cur && cur.day !== day) close(); // a new day starts a new session
		if (!cur) cur = { sid: newId(), day, start: new Date(now - dt * 1000).toISOString(), seconds: 0, parts: {}, last: now };
		const p = o.part();
		cur.seconds += dt;
		cur.parts[p] = (cur.parts[p] || 0) + dt;
		cur.last = now;
		cur.end = new Date(now).toISOString();
		if (now - lastSave >= SAVE_MS) save();
		if (o.onTick) o.onTick();
	};
	const timer = setInterval(tick, 1000);
	return {
		save,
		current: () => cur,
		stop() {
			clearInterval(timer);
			close();
		},
	};
}

// Seconds a day: the days the site sums up (older than its detailed list) and every session it lists.
export function dayTotals(state) {
	const tot = { ...(state.older || {}) };
	Object.values(state.sessions || {}).forEach((s) => (tot[s.day] = (tot[s.day] || 0) + (s.seconds || 0)));
	return tot;
}
// The goal in minutes on a day: the latest one set on or before it.
export function goalOn(goals, day) {
	let g = null;
	(goals || []).forEach((x) => {
		if (x.from <= day) g = x.min;
	});
	return g;
}
// The bank in seconds: finished days add what they had over the goal and take what they were short;
// today only adds, until it is over.
export function bank(goals, tot, today) {
	if (!goals || !goals.length) return 0;
	let b = 0;
	for (let d = goals[0].from; d < today; d = addDays(d, 1)) b += (tot[d] || 0) - goalOn(goals, d) * 60;
	const g = goalOn(goals, today);
	if (g != null) b += Math.max(0, (tot[today] || 0) - g * 60);
	return b;
}

// The dashboard. o: { state, today, esc } -> html; hooks are wired by the page.
export function dashboardHtml(state, today, cur) {
	const goals = state.goal || [],
		tot = dayTotals(state);
	const g = goalOn(goals, today) || 60;
	const t = tot[today] || 0;
	const b = bank(goals, tot, today);
	const days7 = [...Array(7)].map((_, i) => addDays(today, -i));
	const week = days7.reduce((s, d) => s + (tot[d] || 0), 0),
		weekDays = days7.filter((d) => tot[d] > 0).length;
	const sessions = Object.values(state.sessions || {}).sort((x, y) => (x.start < y.start ? 1 : -1));
	const all = Object.values(tot).reduce((s, x) => s + x, 0);
	const short = Math.max(0, g * 60 - t);
	const todayNote = !short ? `Goal reached${t > g * 60 ? `: ${fmt(t - g * 60)} into the bank` : ""}.` : b >= short ? `${fmt(short)} to go, or the bank covers it.` : `${fmt(short)} to go.`;
	const tiles = `<div class="ptiles">
      <div class="ptile"><div class="plab">Today</div><div class="pval">${fmt(t)}</div><div class="pbar"><i style="width:${Math.min(100, (t / (g * 60)) * 100).toFixed(1)}%"></i></div><div class="tip">of ${g} min. ${todayNote}</div></div>
      <div class="ptile"><div class="plab">${b < 0 ? "Owed" : "Bank"}</div><div class="pval">${fmt(Math.abs(b))}</div><div class="tip">${b < 0 ? "Short days not made up yet." : "Time over the goal, for the days you miss."}</div></div>
      <div class="ptile"><div class="plab">Last 7 days</div><div class="pval">${fmt(week)}</div><div class="tip">on ${weekDays} of 7 days; the goal asks ${fmt(g * 7 * 60)}.</div></div>
      <div class="ptile"><div class="plab">All together</div><div class="pval">${fmt(all)}</div><div class="tip">${sessions.length} ${sessions.length === 1 ? "session" : "sessions"} in the log below${goals.length ? `, counting from ${dayName(goals[0].from)}` : ""}.</div></div>
    </div>`;
	// The last 14 days, the goal as a dashed line.
	const days = [...Array(14)].map((_, i) => addDays(today, i - 13));
	const top = Math.max(g * 1.25, ...days.map((d) => (tot[d] || 0) / 60));
	const max = Math.ceil(top / 30) * 30; // minutes at the top of the chart
	const label = (d) => `${dayName(d)}: ${fmt(tot[d] || 0)}`;
	const cols = days
		.map((d) => {
			const m = (tot[d] || 0) / 60;
			const h = m ? Math.max(1.5, (m / max) * 100) : 0;
			return `<button class="pcol${d === today ? " today" : ""}" data-day="${d}" title="${esc(label(d))}" aria-label="${esc(label(d))}">${h ? `<i style="height:${h.toFixed(1)}%"></i>` : ""}</button>`;
		})
		.join("");
	const names = days.map((d) => `<span${d === today ? ' class="today"' : ""}>${DOW[fromKey(d).getDay()].slice(0, 2)}</span>`).join("");
	const chart = `<div class="pchart" role="group" aria-label="Minutes a day for the last 14 days, with the goal of ${g} minutes">
      <div class="paxis"><span style="bottom:100%">${max} min</span><span style="bottom:0">0</span></div>
      <div class="pplot"><div class="pgoal" style="bottom:${((g / max) * 100).toFixed(1)}%"><span>Goal ${g} min</span></div>${cols}</div>
      <div></div><div class="pdays">${names}</div>
    </div>
    <div class="tip pday-pick"></div>`;
	// The log: each day, then its sessions.
	const byDay = {};
	sessions.forEach((s) => (byDay[s.day] = byDay[s.day] || []).push(s));
	const olderDays = Object.keys(state.older || {}).sort().reverse();
	const log = Object.keys(byDay)
		.sort()
		.reverse()
		.map((d) => {
			const rows = byDay[d]
				.map((s) => {
					const parts = Object.entries(s.parts || {})
						.filter(([, v]) => v > 0)
						.sort((x, y) => y[1] - x[1])
						.map(([k, v]) => `${PARTS[k] || k} ${fmt(v)}`)
						.join(", ");
					const live = cur && cur.sid === s.sid;
					return `<tr><td>${clock(s.start)}-${clock(s.end || s.start)}${live ? ` <span class="tip">now</span>` : ""}</td><td class="num">${fmt(s.seconds)}</td><td class="tip">${esc(parts)}</td></tr>`;
				})
				.join("");
			const gd = goalOn(goals, d);
			return `<tbody><tr class="pdayrow"><th colspan="3">${dayName(d)}: ${fmt(tot[d] || 0)}${gd ? ` of ${gd} min` : ""}, ${byDay[d].length} ${byDay[d].length === 1 ? "session" : "sessions"}</th></tr>${rows}</tbody>`;
		})
		.join("");
	const older = olderDays.length
		? `<div class="tip" style="margin-top:8px">Earlier days, totals only: ${olderDays
				.slice(0, 30)
				.map((d) => `${dayName(d)} ${fmt(state.older[d])}`)
				.join(" · ")}</div>`
		: "";
	return `
    <h2>Practice time</h2>
    <div class="card">
      ${tiles}
      ${chart}
      <div class="tools" style="margin-top:14px">
        <label>Daily goal <select id="goalMin">${GOALS.map((m) => `<option value="${m}"${m === g ? " selected" : ""}>${m < 60 ? m + " min" : m / 60 + (m === 60 ? " hour" : " hours")}</option>`).join("")}</select></label>
      </div>
      <p class="tip" style="margin:10px 0 0">Every bit of time in Speak counts: a second counts while the page is on screen and a walk runs, a sound plays, the microphone is open, or you touched it in the last 90 seconds. Time on this screen does not count. Five minutes away ends a session.
        Each day from ${goals.length ? dayName(goals[0].from) : "today"} asks for the goal. Time over it goes into the bank; a short day takes from the bank once the day is over. A new goal counts from the day you set it.</p>
    </div>
    <h2>Sessions</h2>
    <div class="card">
      ${log ? `<table class="plog"><thead><tr><th>When</th><th class="num">Time</th><th>Where</th></tr></thead>${log}</table>` : `<div class="tip">No sessions yet. Practise anywhere in Speak and they appear here.</div>`}
      ${older}
    </div>`;
}
// The line under the chart: the day picked (today to start with).
export function dayPickText(state, day) {
	const tot = dayTotals(state),
		n = Object.values(state.sessions || {}).filter((s) => s.day === day).length,
		g = goalOn(state.goal || [], day);
	return `${dayName(day)}: ${fmt(tot[day] || 0)}${n ? ` in ${n} ${n === 1 ? "session" : "sessions"}` : ""}${g ? `, goal ${g} min` : ""}.`;
}
// A new goal from today on; the days before keep the goal they had.
export function withGoal(goals, today, min) {
	const kept = (goals || []).filter((x) => x.from < today);
	return [...kept, { from: today, min }].slice(-50);
}
