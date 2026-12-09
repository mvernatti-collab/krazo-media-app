// Public schedule for krazomedia.com, built from the school's own schedules:
//   1. ozarkmotigers.org (the athletics site's iCal feed, every sport and level)
//   2. MSHSAA (the school's schedule pages; fills in levels or times the athletics site lacks)
// High school levels only (Varsity, JV, Sophomore, 9th/Freshman). Games on the same night for
// the same team (say 9th, JV and Varsity basketball) become one "night" that lists the levels and
// the first game time.
//
//   GET /api/schedule            -> { updated, sources, nights: [...] }
//   GET /api/schedule?days=90    -> look further ahead (default 60, max 200)

const ICS = "https://mmboltapi.azurewebsites.net/api/v2/events/calendar/2551302/0/calendar.ics";
const MSHSAA = (alg) => `https://www.mshsaa.org/MySchool/Schedule.aspx?s=154&alg=${alg}`;
const TZ = "America/Chicago";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

// MSHSAA activity ids for Ozark (s=154), with the months each season runs.
const MS_SPORTS = [
  { alg: 19, sport: "Football", gender: "Boys", months: [8, 9, 10, 11] },
  { alg: 57, sport: "Volleyball", gender: "Girls", months: [8, 9, 10, 11] },
  { alg: 33, sport: "Soccer", gender: "Boys", months: [8, 9, 10, 11] },
  { alg: 38, sport: "Softball", gender: "Girls", months: [8, 9, 10] },
  { alg: 49, sport: "Tennis", gender: "Girls", months: [8, 9, 10] },
  { alg: 24, sport: "Golf", gender: "Girls", months: [8, 9, 10] },
  { alg: 11, sport: "Cross Country", gender: "Boys", months: [8, 9, 10, 11] },
  { alg: 12, sport: "Cross Country", gender: "Girls", months: [8, 9, 10, 11] },
  { alg: 5, sport: "Basketball", gender: "Boys", months: [11, 12, 1, 2, 3] },
  { alg: 6, sport: "Basketball", gender: "Girls", months: [11, 12, 1, 2, 3] },
  { alg: 64, sport: "Wrestling", gender: "Boys", months: [11, 12, 1, 2] },
  { alg: 79, sport: "Wrestling", gender: "Girls", months: [11, 12, 1, 2] },
  { alg: 44, sport: "Swim and Dive", gender: "Boys", months: [8, 9, 10, 11] },
  { alg: 45, sport: "Swim and Dive", gender: "Girls", months: [11, 12, 1, 2] },
  { alg: 3, sport: "Baseball", gender: "Boys", months: [3, 4, 5] },
  { alg: 34, sport: "Soccer", gender: "Girls", months: [3, 4, 5] },
  { alg: 48, sport: "Tennis", gender: "Boys", months: [3, 4, 5] },
  { alg: 23, sport: "Golf", gender: "Boys", months: [3, 4, 5] },
  { alg: 52, sport: "Track and Field", gender: "Boys", months: [3, 4, 5] },
  { alg: 53, sport: "Track and Field", gender: "Girls", months: [3, 4, 5] },
];
const MS_LEVEL = { 1: "Varsity", 2: "JV", 3: "Sophomore", 4: "9th" };
const LEVEL_ORDER = ["9th", "Sophomore", "JV", "C Team", "Varsity"];

async function get(url, ms = 8000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,text/calendar,*/*" }, signal: ac.signal });
    if (!r.ok) throw new Error(url + " " + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

// Local (Central) date and minutes after midnight for a UTC instant.
const PARTS = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function local(d) {
  const p = Object.fromEntries(PARTS.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
const todayLocal = () => local(new Date()).date;
const fmtMin = (m) => (m == null ? "" : `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`);
const normLevel = (l) => {
  const x = String(l || "").trim().toLowerCase();
  if (/^var/.test(x) || x === "v") return "Varsity";
  if (/^(jv|junior varsity)/.test(x)) return "JV";
  if (/^(9th|fresh|fr)/.test(x)) return "9th";
  if (/^soph/.test(x)) return "Sophomore";
  if (/^c team/.test(x)) return "C Team";
  return ""; // 7th/8th grade and anything else: not on the public schedule
};
const normSport = (s) => String(s || "").replace(/\s+/g, " ").trim().replace(/^Swim(ming)? (and|&) Div(e|ing)$/i, "Swim and Dive");
const cleanOpp = (o) => String(o || "").replace(/\s*\(\d+-\d+(-\d+)?\)\s*/g, " ").replace(/\s+/g, " ").trim();

// ---- source 1: athletics site iCal ----
function parseIcs(text) {
  const out = [];
  const body = text.replace(/\r/g, "").replace(/\n[ \t]/g, ""); // unfold
  for (const block of body.split("BEGIN:VEVENT").slice(1)) {
    const f = {};
    for (const line of block.split("\n")) { const m = line.match(/^([A-Z-]+)(?:;[^:]*)?:(.*)$/); if (m && !(m[1] in f)) f[m[1]] = m[2].replace(/\\([,;\\])/g, "$1").replace(/\\n/gi, " "); }
    const sum = f.SUMMARY || "", st = f.DTSTART || "";
    const m = sum.match(/^(Boys|Girls|Coed)\s+(Varsity|JV|Junior Varsity|9th Grade|Freshman|Sophomore|C Team|\d+th Grade(?:\s*-\s*B Team)?)\s+(.+?)\s+(vs\.?|at)\s+(.+)$/i);
    if (!m) continue;
    const level = normLevel(m[2]); if (!level) continue;
    let date = "", min = null;
    const z = st.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?/);
    if (!z) continue;
    if (!z[4]) date = `${z[1]}-${z[2]}-${z[3]}`;
    else if (z[7]) { const L = local(new Date(Date.UTC(+z[1], +z[2] - 1, +z[3], +z[4], +z[5]))); date = L.date; min = L.min; }
    else { date = `${z[1]}-${z[2]}-${z[3]}`; min = +z[4] * 60 + +z[5]; }
    if (min === 0) min = null; // midnight = time not set (TBA)
    const loc = (f.LOCATION || "").trim();
    out.push({ date, min, gender: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), sport: normSport(m[3]), level, home: /^vs/i.test(m[4]) || /^ozark( high| hs)?\b/i.test(loc), opp: cleanOpp(m[5]), where: loc, src: "ozarkmotigers.org" });
  }
  return out;
}

// ---- source 2: MSHSAA schedule pages (server-rendered rows) ----
const strip = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
function parseMshsaa(html, sp) {
  const out = [], now = new Date(), start = now.getMonth() + 1 >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const re = /<tr id="[^"]*_trItem" data-level="(\d)" class="([^"]*)">([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = re.exec(html))) {
    const level = MS_LEVEL[m[1]]; if (!level) continue;
    const cls = m[2], row = m[3];
    const d = (row.match(/class="gamedate[^"]*">([\s\S]*?)<\/td>/) || [])[1];
    const o = (row.match(/_tdOpponent"[^>]*>([\s\S]*?)<\/td>/) || [])[1];
    const t = (row.match(/_tdScoreTime"[^>]*>([\s\S]*?)<\/td>/) || [])[1];
    const md = strip(d).match(/^(\d{1,2})\/(\d{1,2})/); if (!md) continue;
    const mo = +md[1], yr = mo >= 7 ? start : start + 1;
    const tm = strip(t).match(/^(\d{1,2}):(\d{2})\s*([ap])m/i);
    const min = tm ? ((+tm[1] % 12) + (tm[3].toLowerCase() === "p" ? 12 : 0)) * 60 + +tm[2] : null;
    let opp = strip(o).replace(/^(at|vs\.?)\s+/i, "");
    out.push({ date: `${yr}-${String(mo).padStart(2, "0")}-${String(+md[2]).padStart(2, "0")}`, min, gender: sp.gender, sport: sp.sport, level, home: /\bhome\b/.test(cls), opp: cleanOpp(opp), where: "", src: "MSHSAA" });
  }
  return out;
}

// ---- merge into nights ----
function build(games, from, to) {
  const seen = new Map();
  for (const g of games) {
    if (g.date < from || g.date > to) continue;
    const k = [g.date, g.gender, g.sport, g.level].join("|");
    const had = seen.get(k);
    if (!had) seen.set(k, g);
    else if (had.min == null && g.min != null) had.min = g.min; // MSHSAA fills a missing time
  }
  const nights = new Map();
  for (const g of seen.values()) {
    const k = [g.date, g.gender, g.sport].join("|");
    if (!nights.has(k)) nights.set(k, { date: g.date, gender: g.gender, sport: g.sport, games: [] });
    nights.get(k).games.push({ level: g.level, min: g.min, time: fmtMin(g.min) || "TBA", home: g.home, opp: g.opp, where: g.where, src: g.src });
  }
  return [...nights.values()].map((n) => {
    n.games.sort((a, b) => (a.min ?? 9999) - (b.min ?? 9999) || LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level));
    const top = n.games.find((g) => g.level === "Varsity") || n.games[n.games.length - 1];
    const timed = n.games.filter((g) => g.min != null);
    return {
      date: n.date, gender: n.gender, sport: n.sport, title: `${n.gender === "Coed" ? "" : n.gender + " "}${n.sport}`,
      levels: [...new Set(n.games.map((g) => g.level))].sort((a, b) => LEVEL_ORDER.indexOf(a) - LEVEL_ORDER.indexOf(b)),
      first: timed.length ? timed[0].time : "TBA", firstMin: timed.length ? timed[0].min : null,
      home: top.home, opp: top.opp, where: top.where || (top.home ? "Ozark" : ""), games: n.games,
    };
  }).sort((a, b) => a.date.localeCompare(b.date) || (a.firstMin ?? 9999) - (b.firstMin ?? 9999));
}

export default async function handler(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
  const days = Math.min(200, Math.max(1, +q.days || 60));
  const from = todayLocal(), toD = new Date(Date.now() + days * 864e5), to = local(toD).date;
  const months = new Set(); for (let t = Date.now(); t <= toD.getTime() + 864e5; t += 864e5 * 10) months.add(new Date(t).getMonth() + 1);
  const sources = {};
  const jobs = [get(ICS).then((t) => { const g = parseIcs(t); sources["ozarkmotigers.org"] = g.length; return g; }).catch((e) => { sources["ozarkmotigers.org"] = "error: " + e.message; return []; })];
  for (const sp of MS_SPORTS.filter((s) => s.months.some((m) => months.has(m))))
    jobs.push(get(MSHSAA(sp.alg)).then((h) => { const g = parseMshsaa(h, sp); sources["MSHSAA " + sp.gender + " " + sp.sport] = g.length; return g; }).catch((e) => { sources["MSHSAA " + sp.gender + " " + sp.sport] = "error: " + e.message; return []; }));
  const all = (await Promise.all(jobs)).flat();
  const nights = build(all, from, to);
  res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=86400");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.status(200).json({ updated: new Date().toISOString(), from, to, sources, nights });
}

export { parseIcs, parseMshsaa, build }; // for local testing
