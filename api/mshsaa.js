// MSHSAA lookups for the scoring suite and the crew Schedule.
//
//   GET /api/mshsaa?alg=5             Ozark's varsity schedule for an activity
//                                     (5 = boys basketball, 6 = girls basketball)
//   GET /api/mshsaa?alg=64&all=1      every level (Varsity, JV, …), each game with its level
//   GET /api/mshsaa?alg=5&school=399  one opponent: name and logo (as a data URL)

const OZARK = 154;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const ALGS = new Set([5, 6, 64, 79, 57, 19, 33, 34, 3, 38]);

async function get(url, binary = false) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch(url, { headers: { "user-agent": UA }, signal: ac.signal });
    if (!r.ok) throw new Error(url + " " + r.status);
    return binary ? { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get("content-type") || "image/jpeg" } : await r.text();
  } finally { clearTimeout(t); }
}
const strip = (h) => String(h || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const seasonStart = () => { const d = new Date(); return d.getMonth() + 1 >= 7 ? d.getFullYear() : d.getFullYear() - 1; };

function parseSchedule(html) {
  const out = [], start = seasonStart();
  const re = /<tr id="[^"]*_trItem" data-level="1" class="([^"]*)">([\s\S]*?)<\/tr>/g;
  let m;
  while ((m = re.exec(html))) {
    const cls = m[1], row = m[2];
    const d = strip((row.match(/class="gamedate[^"]*">([\s\S]*?)<\/td>/) || [])[1]).match(/^(\d{1,2})\/(\d{1,2})/);
    if (!d) continue;
    const oCell = (row.match(/_tdOpponent"[^>]*>([\s\S]*?)<\/td>/) || [])[1] || "";
    const a = oCell.match(/Schedule\.aspx\?s=(\d+)[^"]*"[^>]*>\s*([^<]+?)\s*</);
    const opp = a ? strip(a[2]) : strip(oCell).replace(/^(at|vs\.?)\s+/i, "").replace(/\s*\(\d+-\d+\)\s*$/, "");
    const t = strip((row.match(/_tdScoreTime"[^>]*>([\s\S]*?)<\/td>/) || [])[1]);
    const tm = t.match(/^(\d{1,2}):(\d{2})\s*([ap])m/i);
    const mo = +d[1], yr = mo >= 7 ? start : start + 1;
    out.push({
      date: `${yr}-${String(mo).padStart(2, "0")}-${String(+d[2]).padStart(2, "0")}`,
      time: tm ? `${String((+tm[1] % 12) + (tm[3].toLowerCase() === "p" ? 12 : 0)).padStart(2, "0")}:${tm[2]}` : "",
      site: /\bhome\b/.test(cls) ? "H" : "A", tournament: /tournament/i.test(cls),
      opp, school: a ? +a[1] : null, played: /\d+\s*-\s*\d+/.test(t),
    });
  }
  return out;
}
const YR = { 9: "Fr", 10: "So", 11: "Jr", 12: "Sr" };
function parseRoster(html) {
  const tb = (html.match(/id="ctl00_contentMain_dgFullRoster"[\s\S]*?<\/table>/) || [""])[0];
  const out = [];
  for (const r of tb.matchAll(/<tr class="fs_tablecolumn[^"]*">\s*<td>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g)) {
    const name = strip(r[1]), g = strip(r[2]), [l, f] = name.split(/\s*,\s*/);
    if (!l) continue;
    out.push({ f: f || "", l, yr: YR[g] || g });
  }
  return out;
}
const schoolName = (html) => strip((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1]).replace(/^MSHSAA\s+/, "").replace(/\s+(Boys|Girls)?\s*Basketball.*$/i, "").replace(/\s+(Roster|Schedule).*$/i, "").replace(/\s+High School$/i, "").trim();

// The schedule comes from ozarkmotigers.org's calendar feed, which the server can always reach.
// MSHSAA blocks requests from Vercel's servers, so it's only tried for opponent school ids
// (needed for logos) and quietly skipped when it doesn't answer.
import { parseIcs } from "./schedule.js";
const ICS = "https://mmboltapi.azurewebsites.net/api/v2/events/calendar/2551302/0/calendar.ics";
const ALG_TEAM = { 5: ["Boys", "Basketball"], 6: ["Girls", "Basketball"], 64: ["Boys", "Wrestling"], 79: ["Girls", "Wrestling"], 57: ["Girls", "Volleyball"], 19: ["Boys", "Football"] };
const TOURNEY = /tournament|classic|invitational|invite|jamboree|showcase|hoopfest|festival|shootout|blue & gold|pink (&|and) white|scramble|stampede/i;
async function fromAthleticsSite(alg, allLevels = false) {
  const [gender, sport] = ALG_TEAM[alg] || [];
  if (!gender) return [];
  const all = parseIcs(await get(ICS));
  const EVENT = /\s+(court ?warming|senior night|homecoming|parents'? night|pink out|white out|black out|teacher appreciation night|military night|youth night|alumni night)\s*$/i;
  return all.filter((g) => g.gender === gender && g.sport === sport && (allLevels || g.level === "Varsity")).sort((a, b) => a.date.localeCompare(b.date) || (a.min || 0) - (b.min || 0)).map((g) => {
    const ev = g.opp.match(EVENT), opp = ev ? g.opp.slice(0, ev.index).trim() : g.opp;
    return ({ title: ev ? ev[1].replace(/\b\w/g, (c) => c.toUpperCase()) : "",
    date: g.date, time: g.min == null ? "" : `${String(Math.floor(g.min / 60)).padStart(2, "0")}:${String(g.min % 60).padStart(2, "0")}`,
    site: g.home ? "H" : "A", tournament: TOURNEY.test(opp) || /\b(tourney|duals|championships?|district|sectional)\b/i.test(opp), opp, school: null, played: false, where: g.where, level: g.level,
  }); });
}
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z]/g, "");

export default async function handler(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
  const alg = +q.alg, school = q.school ? +q.school : null;
  if (!ALGS.has(alg) || (school !== null && !(school > 0))) return res.status(400).json({ error: "bad request" });
  try {
    if (school === null) {
      const [site, ms] = await Promise.all([
        fromAthleticsSite(alg, q.all === "1").catch(() => null),
        get(`https://www.mshsaa.org/MySchool/Schedule.aspx?s=${OZARK}&alg=${alg}`).then(parseSchedule).catch(() => null),
      ]);
      if (!site && !ms) throw new Error("neither ozarkmotigers.org nor MSHSAA answered");
      let games = site && site.length ? site : ms || [];
      if (site && site.length && ms) {
        // Borrow MSHSAA school ids (for logos) by date + name.
        for (const g of games) { const m = ms.find((x) => x.date === g.date && x.school && (norm(g.opp).includes(norm(x.opp)) || norm(x.opp).includes(norm(g.opp)))); if (m) { g.school = m.school; g.opp = m.opp; g.tournament = false; } }
      }
      res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=86400");
      return res.status(200).json({ alg, source: site && site.length ? "ozarkmotigers.org" : "MSHSAA", logos: !!ms, games });
    }
    const html = await get(`https://www.mshsaa.org/MySchool/Rosters.aspx?s=${school}&alg=${alg}`);
    const lp = (html.match(/(?:https:\/\/www\.mshsaa\.org\/)?Resources\/UploadedFiles\/Logos\/[^"' )]+/i) || [])[0];
    let logo = "";
    if (lp) {
      const url = lp.startsWith("http") ? lp : "https://www.mshsaa.org/" + lp.replace(/^\//, "");
      // Try the full-size upload first, then the 100x100 copy MSHSAA shows.
      for (const u of [url.replace(/-\d+x\d+(\.\w+)$/, "$1"), url]) {
        try { const im = await get(u, true); if (im.buf.length > 300 && /^image\//.test(im.type)) { logo = `data:${im.type};base64,${im.buf.toString("base64")}`; break; } } catch {}
      }
    }
    res.setHeader("Cache-Control", "public, s-maxage=21600, stale-while-revalidate=86400");
    return res.status(200).json({ school, name: schoolName(html), logo });
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
}

export { parseSchedule, parseRoster, schoolName };
