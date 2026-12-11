// Public home page (krazomedia.com). No sign-in: reads the broadcast schedule
// (livestream events from the crew Schedule), the public settings, and live
// basketball games from the scoring suite.
import { initializeApp } from "firebase/app";
import { getFirestore, collection, doc, onSnapshot, getDoc } from "firebase/firestore";
import { firebaseConfig } from "../firebaseConfig";
import { streamDate, sportName, isBroadcast } from "../crew/dates";

const db = getFirestore(initializeApp(firebaseConfig));
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "").trim()) ? String(u).trim() : "");
const S = { scSport: (() => { try { return localStorage.getItem("krazo-sc-sport") || "All"; } catch { return "All"; } })(), streams: null, pub: {}, filter: "All", show: "all", nights: null, hoops: {}, H: null };

// ---------- helpers ----------
const dayStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const fmtDay = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
const title = (s) => (s.sportKey === "Special Event" ? s.title : sportName(s.sportKey)) || s.title || "";
const vsLine = (s) => String(s.opponent || "").trim();
// Per-game link, else the main link from Admin, else our own Watch page (Hudl TV player).
const watchOf = (s) => safeUrl(s && s.watchUrl) || safeUrl(S.pub.watchUrl) || "/watch";
const ext = (u) => (/^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : "");
function ytId(u) {
  const m = String(u || "").match(/(?:youtu\.be\/|v=|\/live\/|\/shorts\/|\/embed\/)([\w-]{11})/);
  return m ? m[1] : "";
}
// Streams other people run (a tournament's YouTube, NFHS, a host school's Hudl), saved per game in
// Admin → Public site → Game stream links. Keyed by "YYYY-MM-DD|Boys Basketball".
const nightKey = (n) => n.date + "|" + n.title;
const evStream = (n) => { const x = n && (S.pub.eventStreams || {})[nightKey(n)]; return x && (safeUrl(x.url) || safeUrl(x.embed)) ? x : null; };
const evWatch = (x) => safeUrl(x.url) || safeUrl(x.embed);
const evEmbed = (x) => { const id = ytId(x.embed || x.url); return id ? `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1` : safeUrl(x.embed); };
const evWhere = (x) => x.label || (ytId(x.url || x.embed) ? "YouTube" : /hudl/i.test(x.url || x.embed) ? "Hudl" : /nfhs/i.test(x.url || x.embed) ? "NFHS Network" : "");
function todaysEventStream(now = new Date()) {
  const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return (S.nights || []).filter((n) => n.date === ymd && evStream(n)).sort((a, b) => (a.firstMin ?? 9999) - (b.firstMin ?? 9999))[0] || null;
}
function upcoming() {
  const now = new Date(), from = dayStart(now);
  return (S.streams || [])
    .filter((s) => isBroadcast(s) && s.status !== "complete")
    .map((s) => ({ s, d: streamDate(s, now) }))
    .filter((x) => x.d && x.d >= from)
    .sort((a, b) => a.d - b.d);
}

// ---------- add to calendar ----------
function ics(s, d) {
  const p = (n) => String(n).padStart(2, "0");
  const ymd = (x) => `${x.getFullYear()}${p(x.getMonth() + 1)}${p(x.getDate())}`;
  const hms = (x) => `T${p(x.getHours())}${p(x.getMinutes())}00`;
  const end = new Date(d.getTime() + 2 * 3600e3);
  const when = d.timed ? `DTSTART:${ymd(d)}${hms(d)}\r\nDTEND:${ymd(end)}${hms(end)}` : `DTSTART;VALUE=DATE:${ymd(d)}`;
  const txt = (t) => String(t).replace(/[\\,;]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const url = watchOf(s) || location.origin;
  if (s.plain) return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Krazo Media//Ozark Tigers//EN", "BEGIN:VEVENT", `UID:${s.id}@krazomedia.com`, `DTSTAMP:${ymd(new Date())}T000000Z`, when, `SUMMARY:${txt(`Ozark ${title(s)} ${vsLine(s)}`)}`, s.site === "Home" ? "LOCATION:Ozark High School" : "", "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Krazo Media//Ozark Tigers//EN", "BEGIN:VEVENT",
    `UID:${s.id}@krazomedia.com`, `DTSTAMP:${ymd(new Date())}T000000Z`, when,
    `SUMMARY:${txt(`${title(s)} ${vsLine(s)}${s.plain ? "" : " (Krazo Media live)"}`)}`,
    s.site === "Home" ? "LOCATION:Ozark High School" : "", `URL:${url}`, `DESCRIPTION:${txt("Watch live: " + url)}`,
    "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
}
function addToCal(id) {
  let x = upcoming().find((u) => u.s.id === id);
  if (!x) { const r = rows().find((r) => r.n && "n:" + r.n.date + ":" + r.n.title === id); if (!r) return;
    x = { s: { id: id.replace(/[^\w]+/g, "-"), sportKey: r.title, title: r.title, opponent: `${r.n.home ? "vs" : "at"} ${r.n.opp}${r.n.levels.length > 1 ? " (" + r.n.levels.join(", ") + ")" : ""}`, site: r.n.home ? "Home" : "Away" }, d: r.d, plain: true }; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics(x.s, x.d)], { type: "text/calendar" }));
  a.download = `ozark-${String(x.s.sportKey || "game").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${String(x.s.id).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-cal]"); if (b) { e.preventDefault(); addToCal(b.dataset.cal); }
  const sh = e.target.closest("[data-show]"); if (sh) { S.show = sh.dataset.show; S.filter = "All"; paintSchedule(); }
  const c = e.target.closest("[data-f]"); if (c) { S.filter = c.dataset.f; paintSchedule(); }
});

// YouTube links can play right on the page; anything else (Hudl, etc.) opens in a new tab.
function embedOf(u) {
  const id = ytId(u);
  return id ? `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1` : "";
}
function setPlayer(src) {
  const el = $("player");
  if (!src) { if (!el.hidden) { el.hidden = true; el.innerHTML = ""; } return; }
  if (el.dataset.src === src && !el.hidden) return; // don't restart the video every second
  el.dataset.src = src; el.hidden = false;
  el.innerHTML = `<iframe src="${esc(src)}" title="Live stream" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
}
const noLink = `<span class="btn" style="opacity:.6;cursor:default">Stream link posted at game time</span>`;

// ---------- hero ----------
let countTo = null;
function liveHoops() {
  const H = S.H; if (!H) return null;
  for (const [p, x] of Object.entries(S.hoops)) {
    const G = x && x.G; if (!G) continue;
    if (G.status === "final") continue;
    return { p, G, D: H.derive(G), label: H.PROGS[p].label };
  }
  return null;
}
function paintHero() {
  const box = $("watch"), now = new Date();
  const L = liveHoops(), H = S.H;
  const live = (S.streams || []).find((s) => s.status === "live" && isBroadcast(s));
  const next = upcoming()[0];
  let kick = "", head = "", sub = "", btns = [], board = "", target = null, isLive = false, play = "";
  heroKey = "";

  if (L) {
    isLive = L.G.status !== "pre";
    const match = (S.streams || []).find((s) => /basketball/i.test(s.sportKey || "") && (s.sportKey || "").toLowerCase().includes(L.p) && sameDay(streamDate(s, now) || new Date(0), now));
    kick = isLive ? "Live now" : "Starting soon";
    head = `${L.label}`;
    sub = `${L.G.level || "Varsity"} · ${esc(L.G.t.a.name)} at ${esc(L.G.t.h.name)}`;
    const row = (k) => `<div class="tm"><span class="ph" style="background:${esc(L.G.t[k].color || "#333")}">${esc(L.G.t[k].short || "")}</span><span class="n">${esc(L.G.t[k].name)}</span><span class="s">${L.D[k]}</span></div>`;
    board = row("h") + row("a") + `<div class="st">${L.G.status === "pre" ? "Starting soon" : H.qLabel(L.G.q) + " · " + H.fmtClock(H.clockLeft(L.G.clock))}</div>`;
    if (match) heroKey = "s:" + match.id;
    const evN = !match && (S.nights || []).find((n) => evStream(n) && n.sport === "Basketball" && n.gender.toLowerCase() === L.p.replace(/x$/, "") && sameDay(new Date(n.date + "T12:00"), now));
    const ev = evN && evStream(evN);
    if (evN) heroKey = "n:" + nightKey(evN);
    const w = ev ? evWatch(ev) : watchOf(match);
    btns.push(w ? `<a class="btn red" href="${esc(w)}"${ext(w)}>▶ Watch live${ev && evWhere(ev) ? " on " + esc(evWhere(ev)) : ""}</a>` : noLink);
    play = ev ? evEmbed(ev) : embedOf(w);
    btns.push(`<a class="btn" href="/pt/hoops/live.html?p=${L.p}&g=${encodeURIComponent(L.G.id)}">Box score + play by play</a>`);
  } else if (live) {
    isLive = true; kick = "Live now"; head = title(live); sub = esc(vsLine(live)); heroKey = "s:" + live.id;
    const w = watchOf(live);
    btns.push(w ? `<a class="btn red" href="${esc(w)}"${ext(w)}>▶ Watch live</a>` : noLink);
    play = embedOf(w);
  } else if (evTodayFirst(next, now)) {
    const n = todaysEventStream(now), x = evStream(n), w = evWatch(x);
    heroKey = "n:" + nightKey(n);
    const started = n.firstMin == null || now.getHours() * 60 + now.getMinutes() >= n.firstMin - 15;
    isLive = started; kick = started ? "Live now" : "Today";
    head = n.title; sub = `${esc(n.home ? "vs " : "at ")}${esc(n.opp)}${n.first && n.first !== "TBA" ? " · " + esc(n.first) : ""}${evWhere(x) ? " · on " + esc(evWhere(x)) : ""}`;
    if (!started && n.firstMin != null) { const t = new Date(now); t.setHours(Math.floor(n.firstMin / 60), n.firstMin % 60, 0, 0); target = t; }
    btns.push(`<a class="btn red" href="${esc(w)}"${ext(w)}>▶ Watch${evWhere(x) ? " on " + esc(evWhere(x)) : ""}</a>`);
    play = evEmbed(x);
  } else if (next) {
    const today = sameDay(next.d, now);
    heroKey = "s:" + next.s.id;
    kick = today ? "Tonight" : "Next broadcast";
    head = title(next.s); sub = `${esc(vsLine(next.s))} · ${today ? "Today" : fmtDay(next.d)}${next.s.time && next.s.time !== "TBA" ? " · " + esc(next.s.time) : ""}`;
    if (next.d.timed && next.d > now) target = next.d;
    const w = watchOf(next.s);
    btns.push(w ? `<a class="btn red" href="${esc(w)}"${ext(w)}>▶ Watch ${today ? "live" : "here"}</a>` : noLink);
    btns.push(`<button class="btn" data-cal="${esc(next.s.id)}">+ Add to calendar</button>`);
  } else if (S.streams) {
    kick = "Off air"; head = "No broadcasts scheduled"; sub = "Check back soon, or catch a replay below.";
    btns.push(`<a class="btn" href="#replays">Watch replays</a>`);
  } else return;

  box.classList.toggle("live", isLive);
  $("heroKick").textContent = kick;
  $("heroTitle").textContent = head;
  $("heroSub").innerHTML = sub;
  $("heroBoard").hidden = !board; $("heroBoard").innerHTML = board;
  const html = btns.join("");
  if ($("heroBtns").innerHTML !== html) $("heroBtns").innerHTML = html;
  setPlayer(play);
  countTo = target; paintMore(now); paintCount();
}

// Everything else on today's slate (our broadcasts + games with a stream link), each with its own countdown.
let heroKey = "";
function paintMore(now) {
  const items = [];
  for (const u of upcoming()) {
    if (!sameDay(u.d, now) || "s:" + u.s.id === heroKey) continue;
    const w = watchOf(u.s), live = u.s.status === "live";
    items.push({ at: u.d.timed ? u.d : null, live, kick: live ? "Live now" : u.d.timed ? fmtTime(u.d) : (u.s.time || "Today"), t: title(u.s), o: vsLine(u.s) + " · Live on Krazo",
      btn: w ? `<a class="btn red" href="${esc(w)}"${ext(w)}>▶ Watch</a>` : "", cal: u.s.id });
  }
  for (const n of S.nights || []) {
    const x = evStream(n); if (!x || "n:" + nightKey(n) === heroKey) continue;
    const d = new Date(n.date + "T12:00"); if (!sameDay(d, now)) continue;
    if (n.firstMin != null) d.setHours(Math.floor(n.firstMin / 60), n.firstMin % 60, 0, 0);
    // skip if one of our broadcasts already covers this game
    if (upcoming().some((u) => nightFor(u.s, u.d) === n)) continue;
    const w = evWatch(x);
    items.push({ at: n.firstMin != null ? d : null, live: false, kick: n.first || "Today", t: n.title, o: `${n.home ? "vs" : "at"} ${n.opp}${evWhere(x) ? " · on " + evWhere(x) : ""}`, btn: `<a class="btn red" href="${esc(w)}"${ext(w)}>▶ Watch</a>`, cal: "" });
  }
  items.sort((a, b) => (a.at ? a.at.getTime() : 9e15) - (b.at ? b.at.getTime() : 9e15));
  const el = $("heroMore");
  const html = items.length ? `<div class="k" style="grid-column:1/-1;color:var(--mute)">Also today</div>` + items.map((i) => `<div class="mi"><span class="k">${esc(i.kick)}</span><span class="t">${esc(i.t)}</span><span class="o">${esc(i.o)}</span>${i.at && !i.live ? `<span class="c" data-at="${i.at.getTime()}"></span>` : ""}<span class="b">${i.btn}${i.cal ? `<button class="btn" data-cal="${esc(i.cal)}">+ Calendar</button>` : ""}</span></div>`).join("") : "";
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
  el.hidden = !items.length;
}
const fmtTime = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
// A game with a stream link today goes in the hero unless one of our own broadcasts comes first today.
function evTodayFirst(next, now) {
  const n = todaysEventStream(now); if (!n) return false;
  if (!next || !sameDay(next.d, now)) return true;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // about 2½ hours after tip, hand the hero back to our own broadcast later today
  if (n.firstMin != null && nowMin > n.firstMin + 150) return false;
  return n.firstMin != null && next.d.timed && n.firstMin <= next.d.getHours() * 60 + next.d.getMinutes();
}
function paintCount() {
  for (const c of document.querySelectorAll("#heroMore [data-at]")) {
    const ms = +c.dataset.at - Date.now();
    if (ms <= 0) { c.textContent = "Starting now"; continue; }
    const h = Math.floor(ms / 36e5), m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
    c.textContent = `Starts in ${h ? h + "h " : ""}${String(m).padStart(h ? 2 : 1, "0")}m ${String(s).padStart(2, "0")}s`;
  }
  const el = $("count");
  if (!countTo) { el.hidden = true; return; }
  let ms = countTo - Date.now();
  if (ms <= 0) { countTo = null; el.hidden = true; paintHero(); return; }
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
  const cell = (v, l) => `<div><b>${String(v).padStart(2, "0")}</b><i>${l}</i></div>`;
  el.hidden = false;
  el.innerHTML = (d ? cell(d, d === 1 ? "day" : "days") : "") + cell(h, "hrs") + cell(m, "min") + cell(s, "sec");
}
setInterval(() => { paintCount(); if (liveHoops()) paintHero(); }, 1000);

// ---------- schedule ----------
// The full high school schedule comes from /api/schedule (ozarkmotigers.org + MSHSAA), one row
// per team per night with every level and the first game time. Broadcasts from the crew
// Schedule are matched onto those rows; broadcasts that don't match a game get their own row.
const words = (t) => String(t || "").toLowerCase();
function nightFor(s, d) {
  if (!S.nights) return null;
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const t = words(title(s) + " " + (s.sportKey || ""));
  return S.nights.find((n) => n.date === ymd && t.includes(words(n.sport).split(" ")[0]) && (n.gender === "Coed" || !/\b(boys|girls)\b/.test(t) || t.includes(words(n.gender)))) || null;
}
const nightDate = (n) => { const [y, m, d] = n.date.split("-").map(Number); const x = new Date(y, m - 1, d, n.firstMin != null ? Math.floor(n.firstMin / 60) : 12, n.firstMin != null ? n.firstMin % 60 : 0); x.timed = n.firstMin != null; return x; };
function rows() {
  const now = new Date(), from = dayStart(now), out = [], used = new Set();
  const bc = upcoming();
  for (const n of S.nights || []) {
    const d = nightDate(n); if (d < from) continue;
    const b = bc.find((x) => !used.has(x.s.id) && nightFor(x.s, x.d) === n);
    if (b) used.add(b.s.id);
    out.push({ n, s: b ? b.s : null, d, title: n.title });
  }
  for (const x of bc) if (!used.has(x.s.id)) out.push({ n: null, s: x.s, d: x.d, title: title(x.s) });
  return out.sort((a, b) => a.d - b.d);
}
const LV = { "9th": "9th", Sophomore: "Soph", JV: "JV", "C Team": "C", Varsity: "Varsity" };
function paintSchedule() {
  if (!S.streams || S.nights === null) return;
  const now = new Date();
  const all = rows().filter((r) => S.show === "all" || (S.show === "krazo" ? !!r.s : r.n ? r.n.home : r.s && r.s.site !== "Away"));
  const sports = [...new Set(all.map((r) => r.title))].sort();
  if (S.filter !== "All" && !sports.includes(S.filter)) S.filter = "All";
  const SHOW = [["all", "All games"], ["home", "Home"], ["krazo", "On Krazo"]];
  $("chips").innerHTML = `<div class="seg">${SHOW.map(([k, l]) => `<button data-show="${k}" class="${S.show === k ? "on" : ""}">${l}</button>`).join("")}</div>` +
    (sports.length > 1 ? ["All", ...sports].map((k) => `<button data-f="${esc(k)}" class="${k === S.filter ? "on" : ""}">${esc(k === "All" ? "All sports" : k)}</button>`).join("") : "");
  const list = all.filter((r) => S.filter === "All" || r.title === S.filter).slice(0, 40);
  $("sched").innerHTML = list.map(({ n, s, d, title: tt }) => {
    const today = sameDay(d, now), ev = !s && evStream(n), w = s ? watchOf(s) : ev ? evWatch(ev) : "";
    const home = n ? n.home : !s || s.site !== "Away";
    const opp = n ? `${home ? "vs" : "at"} ${n.opp}` : vsLine(s);
    const lv = n && n.levels.length ? n.levels.map((l) => LV[l] || l).join(" · ") : "";
    const when = n ? (n.levels.length > 1 ? `First game ${n.first}` : n.first) : s.time || "TBA";
    const id = s ? s.id : "n:" + n.date + ":" + n.title;
    return `<div class="ev${s ? " bc" : ""}">
      <div class="d"><i>${d.toLocaleDateString("en-US", { weekday: "short" })}</i><b>${d.getDate()}</b><s>${d.toLocaleDateString("en-US", { month: "short" })}</s></div>
      <div class="o"><b>${esc(tt)}</b><span>${esc(opp)}</span><span class="when">${lv ? `<em>${esc(lv)}</em> · ` : ""}${esc(when)}</span><span class="tags">${today ? '<span class="tag today">Today</span>' : ""}<span class="tag">${home ? "Home" : "Away"}</span>${s ? '<span class="tag krazo">Live on Krazo</span>' : ev ? `<span class="tag krazo">Streamed${evWhere(ev) ? " on " + esc(evWhere(ev)) : ""}</span>` : ""}</span></div>
      <div class="a">${(today || ev) && w ? `<a class="red" href="${esc(w)}"${ext(w)}>Watch</a>` : ""}<button data-cal="${esc(id)}" title="Add to calendar">+ Calendar</button></div>
    </div>`;
  }).join("") || `<div class="empty" style="border:0">${S.show === "krazo" ? "No upcoming broadcasts on the schedule yet." : "Nothing on the schedule for these choices."}</div>`;
}

// ---------- instagram (Behold JSON feed set in Admin → Public site) ----------
let igFor = null;
function loadInsta() {
  // The Feedframer key sometimes lands in the Instagram *follow link* box; accept it there too.
  const soc = String((S.pub.socials || {}).instagram || "").trim();
  const feed = String(S.pub.instagramFeed || "").trim() || (/^[A-Fa-f0-9]{32,128}$/.test(soc) ? soc : "");
  if (!feed || feed === igFor) return; igFor = feed;
  fetch("/api/instagram?feed=" + encodeURIComponent(feed)).then((r) => (r.ok ? r.json() : null)).then((j) => {
    const posts = (j && j.posts) || []; if (!posts.length) return;
    if (j.username) $("instaAll").textContent = "@" + j.username + " →";
    const when = (t) => { const d = new Date(t); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
    const cap = (c) => String(c || "").split(/\n/).map((l) => l.trim()).filter((l) => l && !/^#/.test(l)).join(" · ");
    $("igGrid").innerHTML = posts.slice(0, 12).map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener">
      <div class="im" style="background-image:url(&quot;${esc(p.img)}&quot;)">${p.type === "VIDEO" ? "<i>▶ Reel</i>" : p.type === "CAROUSEL_ALBUM" ? "<i>❐</i>" : ""}</div>
      <div class="tx"><p>${esc(cap(p.caption))}</p><span>${esc(when(p.at))}</span></div></a>`).join("");
    $("insta").hidden = false;
    igArrows();
  }).catch(() => {});
}

function igArrows() {
  const g = $("igGrid");
  $("igPrev").disabled = g.scrollLeft < 4;
  $("igNext").disabled = g.scrollLeft + g.clientWidth >= g.scrollWidth - 4;
}
$("igGrid").addEventListener("scroll", igArrows, { passive: true });
addEventListener("resize", igArrows);
for (const [id, dir] of [["igPrev", -1], ["igNext", 1]])
  $(id).addEventListener("click", () => { const g = $("igGrid"); g.scrollBy({ left: dir * g.clientWidth * 0.9 }); });

// ---------- photos (SmugMug, via /api/photos) ----------
function paintPhotos(j) {
  const gals = (j && j.galleries) || [], ph = (j && j.photos) || [];
  if (!gals.length && !ph.length) return;
  $("photos").hidden = false;
  if (j.all) $("allPhotos").href = j.all;
  const when = (d) => { const [y, m, dd] = String(d).split("-").map(Number); return y ? new Date(y, m - 1, dd).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""; };
  $("photoStrip").innerHTML = ph.slice(0, 16).map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener" title="${esc([p.title, p.by && "Photo: " + p.by].filter(Boolean).join(" · "))}"><img src="${esc(p.thumb)}" alt="${esc(p.title || "Ozark Tigers photo")}" loading="lazy"></a>`).join("");
  $("galList").innerHTML = gals.slice(0, 6).map((g) => `<a class="gal" href="${esc(g.url)}" target="_blank" rel="noopener">
    <div class="im" style="background-image:url('${esc(g.thumb)}')"></div>
    <div class="tx"><i>${esc(when(g.date))}</i><b>${esc(g.title)}</b><span>${g.by ? "Photos: " + esc(g.by) : "Krazo Media"}</span></div></a>`).join("");
}
fetch("/api/photos").then((r) => (r.ok ? r.json() : null)).then(paintPhotos).catch(() => {});

// ---------- replays ----------
// Past games that had a stream link (Admin → Public site → Game stream links) are replays too.
function streamReplays(now) {
  const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return Object.entries(S.pub.eventStreams || {}).filter(([k, x]) => k.split("|")[0] < ymd && evWatch(x)).map(([k, x]) => {
    const [date, ...t] = k.split("|"), id = ytId(x.url || x.embed);
    return { url: id ? `https://www.youtube.com/watch?v=${id}` : evWatch(x), id, t: t.join("|"), o: x.opp ? `${x.home ? "vs" : "at"} ${x.opp}` : "", via: evWhere(x), d: new Date(date + "T12:00") };
  });
}
function paintReplays() {
  if (!S.streams) return;
  const now = new Date();
  const ours = S.streams.filter((s) => safeUrl(s.replayUrl)).map((s) => {
    const id = ytId(s.replayUrl);
    return { url: safeUrl(s.replayUrl), id, t: title(s), o: vsLine(s), via: "", d: streamDate(s, now) || new Date(0) };
  });
  const list = [...ours, ...streamReplays(now)].sort((a, b) => b.d - a.d).slice(0, 8);
  const all = safeUrl(S.pub.replaysUrl);
  $("allReplays").hidden = !all; if (all) { $("allReplays").href = all; $("allReplays").target = "_blank"; }
  $("replayList").innerHTML = list.map(({ url, id, t, o, via, d }) => {
    return `<a class="rp" href="${esc(url)}" target="_blank" rel="noopener"><div class="th">${id ? `<img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">` : ""}<span class="pl"></span></div>
      <div class="tx"><b>${esc(t)}</b><span>${esc([o, d.getTime() ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "", via].filter(Boolean).join(" · "))}</span></div></a>`;
  }).join("") || `<div class="empty">Replays show up here after each broadcast.${all ? ` <a href="${esc(all)}" target="_blank" rel="noopener">See past games →</a>` : ""}</div>`;
}

// ---------- scores ----------
// Wrestling results (duals and tournaments) from the saved-duals list. Read once per visit.
async function loadWrestling() {
  try {
    const un = (snap) => { const d = snap.exists() ? snap.data() : null; try { return d && d.json ? JSON.parse(d.json) : null; } catch { return null; } };
    const idx = un(await getDoc(doc(db, "pt", "wrestle-duals")));
    const all = ((idx && idx.list) || []).filter((d) => d && d.id && d.final && !d.test && !String(d.id).startsWith("test-")).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    // Scores: varsity only (JV doesn't keep team scores). Achievements: recent tournaments, varsity and JV.
    // JV tournaments still show (for their placers); JV duals don't
    const list = all.filter((d) => d.level !== "JV" || d.kind === "tourney").slice(0, 8);
    const since = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
    const tours = all.filter((d) => d.kind === "tourney" && (d.date || "") >= since).slice(0, 8);
    // older tournament entries don't carry W-L / placers in the list: read those few
    await Promise.all([...new Set([...list, ...tours])].filter((d) => d.kind === "tourney" && (d.w == null || !d.places)).map(async (d) => {
      const r = un(await getDoc(doc(db, "pt", "wrestle-dual-" + d.id)));
      if (!r) return;
      d.w = r.bouts.filter((b) => b.w === "h" && !b.own).length; d.l = r.bouts.filter((b) => b.w === "a" && !b.own).length; d.champs = r.bouts.filter((b) => b.place === 1).length;
      const m = new Map(), add = (n, wt, place) => { if (!place || !n) return; const x = m.get(n); if (!x || place < x.place) m.set(n, { n, wt, place }); };
      for (const b of r.bouts) { add(b.hn, b.wt, b.place); add(b.an, b.wt, b.aplace); }
      d.places = [...m.values()];
    }));
    S.wr = list; S.wrTours = tours;
  } catch { S.wr = []; }
  paintScores();
}
function wrestlingCards() {
  return (S.wr || []).map((d) => {
    const day = d.date ? new Date(d.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
    const label = `${d.division === "girls" ? "Girls" : "Boys"} Wrestling · ${d.level === "JV" ? "JV" : "Varsity"} · ${day}`;
    if (d.kind === "tourney") return { sport: "Wrestling", date: d.date || "", html: `<a class="sc" href="/pt/wrestle/stats.html"><div class="lv"><span>${esc(label)}</span><span class="w">🏆</span></div>
      <div class="ln"><span>${esc(d.away || "Tournament")}</span><b></b></div><div class="ln"><span>Ozark${d.champs ? ` · ${d.champs} champion${d.champs > 1 ? "s" : ""}` : ""}</span><b>${d.w ?? ""}-${d.l ?? ""}</b></div>${placersHtml(d.places)}</a>` };
    const usH = !/ozark/i.test(d.away || "") || /ozark/i.test(d.home || ""), us = usH ? d.hs : d.as, them = usH ? d.as : d.hs, opp = usH ? d.away : d.home;
    const res = us > them ? "W" : us < them ? "L" : "T";
    return { sport: "Wrestling", date: d.date || "", html: `<a class="sc" href="/pt/wrestle/stats.html"><div class="lv"><span>${esc(label)}</span><span class="${res === "W" ? "w" : "l"}">${res}</span></div>
      <div class="ln"><span>Ozark</span><b>${esc(us)}</b></div><div class="ln"><span>${esc(opp)}</span><b>${esc(them)}</b></div></a>` };
  });
}
async function paintScores() {
  const H = S.H;
  const cards = [];
  const L = H ? liveHoops() : null;
  if (L) cards.push(`<a class="sc" href="/pt/hoops/live.html?p=${L.p}&g=${encodeURIComponent(L.G.id)}"><div class="lv"><span>${esc(L.label)} · ${esc(L.G.level || "Varsity")}</span><span class="on">${L.G.status === "pre" ? "Soon" : "Live"}</span></div>
    <div class="ln"><span>${esc(L.G.t.h.name)}</span><b>${L.D.h}</b></div><div class="ln"><span>${esc(L.G.t.a.name)}</span><b>${L.D.a}</b></div></a>`);
  const fin = [];
  if (H) for (const [p, x] of Object.entries(S.hoops)) {
    const P = x && x.P; if (!P) continue;
    for (const g of P.schedule || []) if (g.status === "final" && !g.test) fin.push({ p, g, label: H.PROGS[p].label });
  }
  // basketball and wrestling finals together, newest first
  const all = fin.map(({ p, g, label }) => {
    const d = g.date ? new Date(g.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
    return { sport: "Basketball", date: (g.date || "") + (g.time || ""), html: `<a class="sc" href="/pt/hoops/live.html?p=${p}&g=${encodeURIComponent(g.id)}"><div class="lv"><span>${esc(label)} · ${esc(g.level || "Varsity")} · ${esc(d)}</span><span class="${g.res === "W" ? "w" : "l"}">${esc(g.res || "Final")}</span></div>
      <div class="ln"><span>Ozark</span><b>${esc(g.us)}</b></div><div class="ln"><span>${esc(g.opp)}</span><b>${esc(g.them)}</b></div></a>` };
  }).concat(wrestlingCards()).sort((a, b) => b.date.localeCompare(a.date));
  // sport tabs (boys and girls together): All plus every sport that has scores
  const sports = [...new Set((L ? ["Basketball"] : []).concat(all.map((c) => c.sport)))].sort();
  if (S.scSport !== "All" && !sports.includes(S.scSport)) S.scSport = "All";
  $("scTabs").innerHTML = sports.length > 1 ? ["All", ...sports].map((x) => `<button data-sc="${esc(x)}" class="${x === S.scSport ? "on" : ""}">${esc(x)}</button>`).join("") : "";
  if (S.scSport !== "All" && S.scSport !== "Basketball" && L) cards.length = 0; // the live card is basketball
  for (const c of all.filter((c) => S.scSport === "All" || c.sport === S.scSport).slice(0, L && cards.length ? 7 : 8)) cards.push(c.html);
  paintAch();
  $("scoreList").innerHTML = cards.join("") || `<div class="empty">Scores show up here once games start.</div>`;
}

// placers on a tournament score card: "🥇 1st Degase 157" … (+N more)
function placersHtml(places) {
  const pl = (places || []).slice().sort((a, b) => a.place - b.place || (parseInt(a.wt) || 0) - (parseInt(b.wt) || 0));
  if (!pl.length) return "";
  const last = (n) => String(n).trim().split(/\s+/).slice(-1)[0];
  return `<div class="pl">${pl.slice(0, 6).map((p) => `<span>${medal(String(p.place))} ${ord(p.place)} ${esc(last(p.n))}${p.wt ? ` <em>${esc(p.wt)}</em>` : ""}</span>`).join("")}${pl.length > 6 ? `<span class="more">+${pl.length - 6} more</span>` : ""}</div>`;
}

// ---------- achievements: wrestling placements + anything added in Admin → Public site ----------
const ord = (n) => n + (["th", "st", "nd", "rd"][n % 100 >= 11 && n % 100 <= 13 ? 0 : n % 10 <= 3 ? n % 10 : 0]);
const medal = (r) => { const n = parseInt(r, 10); return n === 1 || /champion/i.test(r) ? "🥇" : n === 2 ? "🥈" : n === 3 ? "🥉" : "🏅"; };
function paintAch() {
  const since = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  const groups = [];
  for (const d of S.wrTours || []) {
    const pl = (d.places || []).slice().sort((a, b) => a.place - b.place || (+a.wt || 0) - (+b.wt || 0));
    if (pl.length) groups.push({ date: d.date, sport: `${d.division === "girls" ? "Girls" : "Boys"} Wrestling${d.level === "JV" ? " · JV" : ""}`, event: d.away || "Tournament", items: pl.map((p) => ({ r: ord(p.place), who: p.n, sub: p.wt ? p.wt + " lbs" : "" })) });
  }
  const man = (Array.isArray(S.pub.achievements) ? S.pub.achievements : []).filter((x) => x && x.who && (x.date || "") >= since);
  for (const x of man) {
    const key = x.date + "|" + x.event + "|" + x.sport;
    let g = groups.find((g) => g.key === key);
    if (!g) groups.push((g = { key, date: x.date, sport: x.sport + (x.level === "JV" ? " · JV" : ""), event: x.event, items: [] }));
    g.items.push({ r: x.result || "", who: x.who, sub: x.note || "" });
  }
  groups.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  $("ach").hidden = !groups.length;
  $("achList").innerHTML = groups.slice(0, 8).map((g) => `<div class="ag"><div class="ah"><span>${esc(g.sport)} · ${esc(new Date(g.date + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }))}</span><b>${esc(g.event)}</b></div>
    ${g.items.slice(0, 12).map((i) => `<div class="ai"><i>${medal(i.r)}</i><b>${esc(i.r)}</b><span>${esc(i.who)}${i.sub ? ` <em>${esc(i.sub)}</em>` : ""}</span></div>`).join("")}${g.items.length > 12 ? `<div class="ai more">+${g.items.length - 12} more</div>` : ""}</div>`).join("");
}

document.addEventListener("click", (e) => { const b = e.target.closest("[data-sc]"); if (!b) return; S.scSport = b.dataset.sc; try { localStorage.setItem("krazo-sc-sport", S.scSport); } catch {} paintScores(); });

// ---------- follow ----------
const SOC = [["instagram", "Instagram"], ["x", "X"], ["facebook", "Facebook"], ["tiktok", "TikTok"], ["youtube", "YouTube"]];
const SOC_DEFAULT = { instagram: "https://www.instagram.com/ozarkmotigers/" };
function paintFollow() {
  const so = { ...SOC_DEFAULT, ...Object.fromEntries(Object.entries(S.pub.socials || {}).filter(([, v]) => String(v || "").trim())) };
  const links = SOC.filter(([k]) => safeUrl(so[k])).map(([k, l]) => `<a class="btn" href="${esc(safeUrl(so[k]))}" target="_blank" rel="noopener">${l}</a>`);
  $("follow").hidden = !links.length; $("soc").innerHTML = links.join("");
  const ann = String(S.pub.announcement || "").trim();
  $("banner").hidden = !ann; $("banner").textContent = ann;
}

function paintAll() { paintHero(); paintSchedule(); paintReplays(); paintFollow(); loadInsta(); }

// Already signed in on this device? Point the header at the crew area instead.
try {
  const me = JSON.parse(localStorage.getItem("krazo-crew") || "null");
  if (me) document.querySelectorAll('a[href="/crew"]').forEach((a) => { a.textContent = a.classList.contains("signin") ? "Crew area →" : "Back to the crew area →"; });
} catch {}

// ---------- data ----------
fetch("/api/schedule?days=75").then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((j) => { S.nights = j.nights || []; paintAll(); })
  .catch(() => { S.nights = []; S.show = "krazo"; paintSchedule(); });
// ?demo shows sample games, for checking the layout without live data.
if (new URLSearchParams(location.search).has("demo")) {
  const t = new Date(), m = (d) => new Date(t.getFullYear(), t.getMonth(), t.getDate() + d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  S.streams = [
    { id: "d1", sportKey: "Basketball (Boys)", opponent: "vs Capital City", site: "Home", date: m(0), time: "7:30 PM", status: new URLSearchParams(location.search).get("demo") === "live" ? "live" : "upcoming", watchUrl: "https://www.youtube.com/watch?v=aqz-KE-bpKQ" },
    { id: "d2", sportKey: "Wrestling", opponent: "vs Nixa (Senior Night)", site: "Home", date: m(2), time: "6:00 PM", status: "upcoming" },
    { id: "d3", sportKey: "Basketball (Girls)", opponent: "vs Republic", site: "Home", date: m(4), time: "6:00 PM", status: "upcoming" },
    { id: "d4", sportKey: "Basketball (Boys)", opponent: "vs Kickapoo", site: "Home", date: m(-3), time: "7:00 PM", status: "complete", replayUrl: "https://www.youtube.com/watch?v=aqz-KE-bpKQ" },
    { id: "d5", sportKey: "Basketball (Girls)", opponent: "vs Greenwood", site: "Home", date: m(-6), time: "6:00 PM", status: "complete", replayUrl: "https://www.youtube.com/watch?v=aqz-KE-bpKQ" },
  ];
  S.pub = { watchUrl: "https://example.com/watch", replaysUrl: "https://youtube.com", announcement: "", instagramFeed: "demoFeed1234", eventStreams: { [new Date().toLocaleDateString("en-CA") + "|Girls Basketball"]: { url: "", embed: "https://www.youtube.com/embed/qgvSfyg-FBU", label: "" }, ["2026-12-01|Boys Basketball"]: { url: "https://www.youtube.com/live/qgvSfyg-FBU", embed: "", label: "YouTube", opp: "Harrison", home: false } }, socials: { instagram: "https://instagram.com", x: "https://x.com" } };
  S.pub.achievements = [{ id: "a1", date: new Date().toISOString().slice(0, 10), sport: "Cross Country", level: "Varsity", who: "Ava Smith", event: "COC Championships", result: "1st", note: "18:42" }];
  S.wrTours = [{ id: "w2", date: new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10), division: "boys", level: "V", kind: "tourney", away: "Ted Hickey Boys Invite", places: [{ n: "Parker Hansen", wt: "113", place: 1 }, { n: "Isaiah Collins", wt: "285", place: 1 }, { n: "Josh Laney", wt: "106", place: 2 }, { n: "Colton Wilson", wt: "157", place: 3 }, { n: "Taiga Kwon", wt: "120", place: 4 }] }];
  S.wr = [{ id: "w1", date: "2026-12-10", division: "boys", level: "V", home: "Ozark", away: "Joplin", hs: 69, as: 12, final: true }, { id: "w2", date: "2026-12-06", division: "boys", level: "V", kind: "tourney", home: "Ozark", away: "Ted Hickey Boys Invite", w: 36, l: 21, champs: 2, final: true, places: [{ n: "Parker Hansen", wt: "113", place: 1 }, { n: "Isaiah Collins", wt: "285", place: 1 }, { n: "Josh Laney", wt: "106", place: 2 }, { n: "Colton Wilson", wt: "157", place: 3 }, { n: "Taiga Kwon", wt: "120", place: 4 }] }];
  setTimeout(() => { paintAll(); paintScores(); }, 0);
} else {
  loadWrestling();
onSnapshot(collection(db, "streams"), (snap) => { S.streams = snap.docs.map((d) => ({ id: d.id, ...d.data() })); paintAll(); },
  () => { S.streams = []; paintAll(); });
onSnapshot(doc(db, "settings", "app"), (d) => { S.pub = (d.exists() && d.data().public) || {}; paintAll(); }, () => {});
}

(async () => {
  try {
    const url = "/pt/hoops/hoops.js";
    const H = await import(/* @vite-ignore */ url);
    S.H = H;
    for (const p of H.REAL_PROGS) {
      S.hoops[p] = { P: null, G: null };
      let gid = "", stop = null;
      H.listen(H.DOCS.prog(p), async (d) => {
        const P = H.fillProg(H.unpack(d), p);
        S.hoops[p].P = P; paintScores();
        if (P.live !== gid) {
          gid = P.live; if (stop) (await stop)(); stop = null; S.hoops[p].G = null; paintHero(); paintScores();
          if (gid) stop = H.listen(H.DOCS.game(gid), (gd) => {
            const G = H.unpack(gd);
            // a game that ended hours ago is not "live"
            S.hoops[p].G = G && G.status !== "final" && Date.now() - (G.v || 0) < 12 * 3600e3 ? G : null;
            paintHero(); paintScores();
          }, () => {}, 4000);
        }
      }, () => {}, 8000);
    }
  } catch (e) {
    $("scoreList").innerHTML = `<div class="empty">Live scores are at <a href="/live">krazomedia.com/live</a>.</div>`;
  }
})();
