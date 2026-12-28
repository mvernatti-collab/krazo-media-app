// Krazo Hoops: shared data model for the basketball pages.
//
// Firestore docs (collection pt), each written as pack() = {json, v, sent}:
//   hoops-prog-<boys|girls>  program: team brand, roster, schedule, opponent library, live game id
//   hoops-game-<id>          one game: teams + rosters, event list, quarter, clock, on-court, source
//   hoops-gfx-<id>           graphics director state for that game (what's on screen, auto rules, layout)
//   hoops-ann-<id>           announcer "send to screen" commands for that game
//   hoops-ads                sponsor / ad list (shared by both programs)
//   hoops-img-<key>          one uploaded logo or ad image (data URL) per doc
//   hoops-access-<prog>      crew share codes per program (flat)
// Box scores are never stored: they're rebuilt from the event list, so deleting
// any event fixes every total after it.
import { read, write, listen } from "/pt/pt-sync.js";
export { read, write, listen };

export const pack = (s) => ({ json: JSON.stringify(s), v: s.v || Date.now(), sent: Date.now() });
export const unpack = (d) => { if (!d || !d.json) return null; try { return JSON.parse(d.json); } catch { return null; } };

// The two test areas are their own programs (own roster, schedule, games, graphics), so
// nothing done there touches a real game or the real season stats. They use the real
// program's logins and crew links.
export const PROGS = {
  boys: { label: "Boys basketball", short: "Boys", mascot: "Tigers" },
  girls: { label: "Girls basketball", short: "Girls", mascot: "Lady Tigers" },
  "boys-test": { label: "Boys basketball · Test area", short: "Boys test", mascot: "Tigers", test: true, base: "boys" },
  "girls-test": { label: "Girls basketball · Test area", short: "Girls test", mascot: "Lady Tigers", test: true, base: "girls" },
};
export const REAL_PROGS = Object.keys(PROGS).filter((k) => !PROGS[k].test);
export const TEST_PROGS = Object.keys(PROGS).filter((k) => PROGS[k].test);
export const baseProg = (p) => (PROGS[p] && PROGS[p].base) || p;
export const isTestProg = (p) => !!(PROGS[p] && PROGS[p].test);
export const testOf = (p) => baseProg(p) + "-test";
export const progOk = (p) => (PROGS[p] ? p : "boys");
export const DOCS = {
  prog: (p) => "hoops-prog-" + p, game: (id) => "hoops-game-" + id, gfx: (id) => "hoops-gfx-" + id,
  ann: (id, slot = 1) => "hoops-ann-" + id + (slot > 1 ? "-" + slot : ""), clock: (id) => "hoops-clock-" + id, people: "hoops-people", img: (k) => "hoops-img-" + k, access: (p) => "hoops-access-" + p, ads: "hoops-ads",
};
export const other = (s) => (s === "h" ? "a" : "h");
export const uid = (n = 8) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => "abcdefghjkmnpqrstuvwxyz23456789"[x % 31]).join("");
// No ?? or ?. anywhere the overlay loads: Production Truck's older WebKit rejects the whole file.
export const nz = (a, b) => (a === null || a === undefined ? b : a);
export const esc = (s) => String(nz(s, "")).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "team";

// ---- Graphics packages ----
// A package is a starting look; every value can be changed per program (brand) and per game.
export const PACKAGES = {
  tiger: { label: "Tiger (black + red)", dark: "#0d0d10", mid: "#17171c", lite: "#24242b", text: "#ffffff", sub: "#b9b9c2", acc: "#ED1C24", font: "Anton" },
  clean: { label: "Clean (white panels)", dark: "#ffffff", mid: "#f1f1f4", lite: "#e2e2e8", text: "#111114", sub: "#55555f", acc: "#ED1C24", font: "Oswald" },
  bold: { label: "Bold (team color panels)", dark: "#7a0c10", mid: "#9b1116", lite: "#ED1C24", text: "#ffffff", sub: "#ffd4d6", acc: "#111111", font: "Anton" },
  night: { label: "Night (navy + gold)", dark: "#0b1530", mid: "#13214a", lite: "#1d2f63", text: "#ffffff", sub: "#a9b6d8", acc: "#f2b51c", font: "Bebas Neue" },
};
export const FONTS = ["Anton", "Oswald", "Bebas Neue", "Teko"];
export const FONT_CSS = "https://fonts.googleapis.com/css2?family=Anton&family=Oswald:wght@500;700&family=Bebas+Neue&family=Teko:wght@500;700&display=swap";
// The look for a game: package, then the program's brand edits, then this game's edits.
export function theme(brand = {}, over = {}) {
  const pk = PACKAGES[over.pkg || brand.pkg] || PACKAGES.tiger;
  const t = { ...pk };
  for (const src of [brand, over]) for (const k of ["dark", "mid", "lite", "text", "sub", "acc", "font"]) if (src && src[k]) t[k] = src[k];
  return t;
}

// ---- Program ----
export function defaultProg(p) {
  return {
    v: 0, prog: p, season: seasonLabel(),
    team: { name: "Ozark", short: "OZK", mascot: PROGS[p].mascot, color: "#ED1C24", color2: "#0d0d10", logo: "" },
    brand: { pkg: "tiger", acc: "", font: "", handle: "@ozarkmotigers" },
    roster: [], schedule: [], opps: {}, live: "",
  };
}
export function seasonLabel(d = new Date()) { const y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}`; }
export async function loadProg(p) { const x = unpack(await read(DOCS.prog(p)).catch(() => null)); return fillProg(x, p); }
export function fillProg(x, p) { const d = defaultProg(p); if (!x) return d; return { ...d, ...x, team: { ...d.team, ...(x.team || {}) }, brand: { ...d.brand, ...(x.brand || {}) }, roster: x.roster || [], schedule: x.schedule || [], opps: x.opps || {} }; }
export async function saveProg(P) { P.v = Date.now(); await write(DOCS.prog(P.prog), pack(P)); return P; }
export const playerName = (pl) => (pl ? [pl.f, pl.l].filter(Boolean).join(" ") || "#" + pl.n : "");
export const shortName = (pl) => (pl ? pl.l || pl.f || "#" + pl.n : "");
// "23 Jake Miller G Sr 6-2" lines or CSV rows → players. Accepts commas or tabs.
// "AVA FOWLKES" → "Ava Fowlkes" (only when the whole name is in capitals)
export const nameCase = (s) => (/[a-z]/.test(s) || !/[A-Z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s\-'’.])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/(['’])([A-Z])(?=[a-z]?\b)/g, (m, a, b) => a + b.toLowerCase()));
// One line can hold more than one player when a roster is laid out in columns:
// "#00 AVA FOWLKES #15 KHENEDI PURLEY" or "2 Cailyn Fuller 20 Jenny Sullivan".
export function splitRosterLine(line) {
  if (line.includes(",") || line.includes("\t")) return [line];
  let parts = line.split(/\s+(?=#\s?\d{1,2}\b)/);
  if (/^#?\d{1,2}\s/.test(line)) parts = parts.flatMap((p) => p.split(/(?<=[A-Za-z'’.])\s+(?=\d{1,2}\s+[A-Za-z][A-Za-z'’.-]+\s+[A-Za-z])/));
  return parts.map((p) => p.trim()).filter(Boolean);
}
const YRS = { fr: "Fr", fresh: "Fr", freshman: "Fr", so: "So", soph: "So", sophomore: "So", jr: "Jr", junior: "Jr", sr: "Sr", senior: "Sr", "9th": "Fr", "10th": "So", "11th": "Jr", "12th": "Sr" };
const RYR = /^(fr|fresh|freshman|so|soph|sophomore|jr|junior|sr|senior|9th|10th|11th|12th)\.?$/i;
const RPOS = /^((g|f|c|w|pg|sg|sf|pf|guard|forward|center|post|wing|point|combo)([\/-](g|f|c|w|pg|sg|sf|pf|guard|forward|center|post|wing))?)$/i;
const RHT = /^\d(['’′`-]\d{1,2}["”″]?|['’′`])$/;
const POSA = { guard: "G", forward: "F", center: "C", post: "P", wing: "W", point: "PG", combo: "G" };
const posAbbr = (t) => t.split(/[\/-]/).map((x) => POSA[x.toLowerCase()] || x.toUpperCase()).join("/");
export function parseRoster(text) {
  const out = [];
  for (const raw of String(text || "").split(/\r?\n/).flatMap(splitRosterLine)) {
    const line = raw.trim(); if (!line || /^(#|no|num|number)\b.*name/i.test(line)) continue;
    let parts = line.includes(",") || line.includes("\t") ? line.split(/[,\t]/).map((x) => x.trim()) : null;
    let n = "", f = "", l = "", pos = "", yr = "", ht = "";
    if (parts && parts.length >= 3) { [n, f, l, pos = "", yr = "", ht = ""] = parts; }
    else {
      const m = line.match(/^#\s?(\d{1,2})\s*[-.)]?\s+(.+)$/) || line.match(/^(\d{1,2})\s*[-.)]?\s+(.+)$/); if (!m) continue; n = m[1];
      // "5 ' 9" / "5’9”" / "5-9" → one height word before splitting
      const words = m[2].replace(/(\d)\s*['’′`]\s*(\d{1,2})\s*["”″]?/g, "$1'$2").split(/\s+/);
      // class, position and height can come after the name in any order
      const tail = []; while (words.length > 2 && (RYR.test(words[words.length - 1]) || RPOS.test(words[words.length - 1]) || RHT.test(words[words.length - 1]))) tail.unshift(words.pop());
      f = words.shift() || ""; l = words.join(" ");
      for (const t of tail) { if (RYR.test(t)) yr = YRS[t.toLowerCase().replace(/\.$/, "")] || t; else if (RHT.test(t)) ht = t.replace(/['’′`]/, "-").replace(/["”″]/g, ""); else pos = posAbbr(t); }
    }
    n = String(n).replace(/^#/, "").trim(); if (!/^\d{1,2}$/.test(n) && n !== "00") continue;
    f = nameCase(f.trim()); l = nameCase(l.trim());
    out.push({ id: uid(6), n, f, l, pos, yr, ht, bio: "" });
  }
  return out;
}
export const sortRoster = (r) => [...r].sort((a, b) => (+a.n - +b.n) || String(a.n).length - String(b.n).length);

// ---- Game ----
export const QLEN = 8 * 60000, OTLEN = 4 * 60000;
export function newGame(P, entry) {
  const opp = (entry.oppKey && P.opps[entry.oppKey]) || { name: entry.opp || "Opponent", short: (entry.opp || "OPP").slice(0, 4).toUpperCase(), color: "#1F4FA0", logo: "", roster: [] };
  const us = { name: P.team.name, short: P.team.short, color: P.team.color, logo: P.team.logo, mascot: P.team.mascot, roster: sortRoster(P.roster).map((x) => ({ ...x })) };
  const them = { name: opp.name, short: opp.short, color: opp.color, logo: opp.logo || "", mascot: opp.mascot || "", roster: sortRoster(opp.roster || []).map((x) => ({ ...x })), key: entry.oppKey || "" };
  const usSide = entry.site === "A" ? "a" : "h";
  return {
    v: Date.now(), id: entry.id, prog: P.prog, date: entry.date || "", time: entry.time || "", level: entry.level || "Varsity", site: entry.site || "H",
    us: usSide, t: usSide === "h" ? { h: us, a: them } : { h: them, a: us },
    ev: [], q: 1, qlen: QLEN, otlen: OTLEN, clock: { ms: QLEN, run: false, at: 0 }, arrow: "", on: { h: [], a: [] },
    status: "pre", src: "ipad", sl: "", tol: 5, title: entry.title || "",
  };
}
export const teamSide = (G, s) => G.t[s];
// A game keeps its own copy of both teams (so old games don't change when a roster does).
// When a team is fixed on the Team page, push the fix into that team's games that aren't over
// yet, plus anything played today: name, short name, color, logo, mascot, and the roster
// (players are matched by id; new players are added; nobody with stats is ever removed).
export function applyTeam(t, src) {
  if (!t || !src) return t;
  for (const k of ["name", "short", "color", "logo", "mascot"]) if (src[k] !== undefined) t[k] = src[k];
  const ro = t.roster || (t.roster = []), used = new Set();
  const nm = (x) => ((x.f || "") + " " + (x.l || "")).trim().toLowerCase();
  const list = src.roster || [];
  // match by id, then by name (number fixed), then by number (name fixed)
  const pick = (x) => ro.find((y) => !used.has(y) && y.id === x.id) || (nm(x) && ro.find((y) => !used.has(y) && nm(y) === nm(x))) || (x.n !== "" && x.n != null && ro.find((y) => !used.has(y) && String(y.n) === String(x.n) && !list.some((z) => z !== x && z.id === y.id)));
  for (const x of list) { const y = pick(x); if (y) { used.add(y); const id = y.id; Object.assign(y, x, { id }); } else ro.push({ ...x }); }
  t.roster = sortRoster(ro);
  return t;
}
export async function pushTeamToGames(P, which) {
  const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const src = which.opp ? P.opps[which.opp] : { ...P.team, roster: P.roster };
  if (!src) return 0;
  const list = (P.schedule || []).filter((g) => (which.opp ? g.oppKey === which.opp : true) && (g.status !== "final" || g.date === today));
  let n = 0;
  for (const e of list) {
    const G = unpack(await read(DOCS.game(e.id)).catch(() => null)); if (!G || !G.t) continue;
    const us = G.us || "h", side = which.opp ? (us === "h" ? "a" : "h") : us;
    applyTeam(G.t[side], src); G.v = Date.now();
    await write(DOCS.game(e.id), pack(G)); n++;
  }
  return n;
}
export const usSide = (G) => G.us || "h";
// The clock also lives in its own small doc (hoops-clock-<id>: ms, run, at, q, cv, sent) so a
// start/stop goes out in one tiny write, and a clock operator's phone can run it.
export const clockDoc = (G) => ({ ms: Math.round(G.clock.ms), run: !!G.clock.run, at: G.clock.at || 0, q: G.q, cv: G.cv || Date.now(), sent: Date.now(),
  sms: G.shot ? Math.round(G.shot.ms) : 0, srun: !!(G.shot && G.shot.run), sat: (G.shot && G.shot.at) || 0 });

// ---- Shot clock (optional, per game) ----
// G.sc = { on, full: 35000, short: 20000, auto } · G.shot = { ms, run, at }. It runs and stops with the
// game clock. With auto on: a make, a missed shot, a rebound, a steal or a turnover resets it to full;
// a foul raises it to the short reset if it's below that.
export const SC_DEFAULT = { on: false, full: 35000, short: 20000, auto: true };
export const scOf = (G) => ({ ...SC_DEFAULT, ...(G.sc || {}) });
// Keep the shot clock running exactly when the game clock runs (and it has time left).
export function syncShot(G, now = Date.now()) {
  if (!scOf(G).on) return;
  if (!G.shot) G.shot = { ms: scOf(G).full, run: false, at: 0 };
  const left = clockLeft(G.shot, now), want = !!(G.clock && G.clock.run) && left > 0;
  if (want && !G.shot.run) G.shot = { ms: left, run: true, at: now };
  else if (!want && G.shot.run) G.shot = { ms: left, run: false, at: 0 };
}
export function resetShot(G, which = "full", now = Date.now()) {
  const sc = scOf(G); if (!sc.on) return;
  const ms = which === "short" ? Math.max(sc.short, G.shot ? clockLeft(G.shot, now) : 0) : which === "shortExact" ? sc.short : sc.full;
  const run = !!(G.clock && G.clock.run);
  G.shot = { ms, run, at: run ? now : 0 };
}
export const fmtShot = (ms) => (ms <= 0 ? "0" : ms < 5000 ? (Math.floor(ms / 100) / 10).toFixed(1) : String(Math.ceil(ms / 1000)));
export const qLabel = (q) => (q <= 4 ? "Q" + q : q === 5 ? "OT" : "OT" + (q - 4));
export const qLong = (q) => (q <= 4 ? ["1st", "2nd", "3rd", "4th"][q - 1] + " quarter" : q === 5 ? "Overtime" : (q - 4) + "OT");
export const periodLen = (G, q) => (q <= 4 ? G.qlen || QLEN : G.otlen || OTLEN);
export function clockLeft(c, now = Date.now()) { if (!c) return 0; return c.run ? Math.max(0, c.ms - Math.max(0, now - c.at)) : Math.max(0, c.ms); }
// Plays imported without a clock (Press Row text/CSV) show no time.
export const evTime = (e) => (e.c == null ? "" : fmtClock(e.c));
export function fmtClock(ms) {
  if (ms < 60000) { const t = Math.floor(ms / 100) / 10; return t.toFixed(1); }
  const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
export const findPlayer = (G, s, pid) => (G.t[s].roster || []).find((x) => x.id === pid) || null;

// Event kinds. Each event: {i, k, s, p, q, c, at} (p = player id or "" for team).
export const EVK = {
  "2": { l: "2PT made", pts: 2, short: "2PT" }, "3": { l: "3PT made", pts: 3, short: "3PT" }, "1": { l: "Free throw made", pts: 1, short: "FT" },
  "2x": { l: "2PT missed", short: "2PT miss" }, "3x": { l: "3PT missed", short: "3PT miss" }, "1x": { l: "Free throw missed", short: "FT miss" },
  or: { l: "Off. rebound", short: "OREB" }, dr: { l: "Def. rebound", short: "DREB" }, as: { l: "Assist", short: "AST" }, st: { l: "Steal", short: "STL" },
  bk: { l: "Block", short: "BLK" }, to: { l: "Turnover", short: "TO" }, pf: { l: "Foul", short: "FOUL" }, tf: { l: "Technical", short: "TECH" },
  tm: { l: "Timeout", short: "TIMEOUT" }, adj: { l: "Score adjust", short: "ADJ" },
};
// A typed-in stat line, cleaned up: points from the makes (unless only points were known),
// rebounds from offense + defense (a lone total counts as defensive).
export function boxLine(x) {
  const L = blankLine(); for (const k of Object.keys(L)) L[k] = k === "pm" ? Math.round(+x[k] || 0) : Math.max(0, Math.round(+x[k] || 0));
  if (!L.or && !L.dr && L.reb) L.dr = L.reb; L.reb = L.or + L.dr;
  L.fga = Math.max(L.fga, L.fgm); L.tpa = Math.max(L.tpa, L.tpm); L.fta = Math.max(L.fta, L.ftm); L.fgm = Math.max(L.fgm, L.tpm); L.fga = Math.max(L.fga, L.tpa);
  const made = 2 * (L.fgm - L.tpm) + 3 * L.tpm + L.ftm; if (made || L.fgm || L.ftm) L.pts = made;
  return L;
}
// Paste from a spreadsheet, MaxPreps/Press Row export or our own CSV: a header row, then one
// player per row. Matches players by number, then by name. Returns { lines: {id: line}, miss: [rows] }.
const BOX_ALIAS = {
  n: ["#", "no", "num", "number", "jersey"], name: ["player", "name", "athlete", "players"],
  fg: ["fg", "fgm-a", "fgm-fga"], tp: ["3pt", "3p", "3fg", "3pm-a", "3pm-3pa", "3fgm-a"], ft: ["ft", "ftm-a", "ftm-fta"],
  fgm: ["fgm", "fgs"], fga: ["fga"], tpm: ["3pm", "3fgm", "3ptm", "tpm", "3s"], tpa: ["3pa", "3fga", "3pta", "tpa"], ftm: ["ftm"], fta: ["fta"],
  or: ["oreb", "or", "off", "offreb", "orb"], dr: ["dreb", "dr", "def", "defreb", "drb"], reb: ["reb", "tot", "treb", "rebounds", "trb"],
  as: ["ast", "a", "assists"], st: ["stl", "s", "steals"], bk: ["blk", "b", "blocks"], to: ["to", "tov", "turnovers"], pf: ["pf", "fouls", "f"], pts: ["pts", "points", "tp"],
};
export function parseBoxPaste(text, roster) {
  const rows = String(text || "").split(/\r?\n/).filter((l) => l.trim()).map((l) => (l.includes("\t") ? l.split("\t") : l.split(/\s*,\s*/)).map((c) => c.trim().replace(/^"|"$/g, "")));
  const hi = rows.findIndex((r) => r.some((c) => /^(pts|points|fgm|reb|ast)$/i.test(c)));
  if (hi < 0) return { lines: {}, miss: [], err: "Couldn't find a header row (it needs columns like #, Player, PTS, REB)." };
  const col = {}; rows[hi].forEach((c, i) => { const k = c.toLowerCase().replace(/\s+/g, ""); for (const [f, al] of Object.entries(BOX_ALIAS)) if (col[f] == null && al.includes(k)) col[f] = i; });
  const lines = {}, miss = [];
  const ma = (v) => { const m = String(v || "").match(/(\d+)\s*[-/]\s*(\d+)/); return m ? [+m[1], +m[2]] : null; };
  for (const r of rows.slice(hi + 1)) {
    const nm = col.name != null ? r[col.name] || "" : "", num = col.n != null ? String(r[col.n] || "").replace(/^#/, "") : (nm.match(/^#?(\d{1,2})\b/) || [])[1] || "";
    if (r.some((c) => /^(team|totals?|team totals)$/i.test(c))) continue;
    const clean = nm.replace(/^#?\d{1,2}\s+/, "").toLowerCase();
    let pl = num && roster.find((x) => String(x.n) === String(num));
    if (!pl && clean) pl = roster.find((x) => clean.includes(String(x.l || "").toLowerCase()) && String(x.l || "").length > 1 && clean.includes(String(x.f || "").toLowerCase().slice(0, 3)))
      || roster.find((x) => String(x.l || "").length > 2 && clean.includes(String(x.l).toLowerCase()));
    if (!pl) { if (num || clean) miss.push((num ? "#" + num + " " : "") + nm); continue; }
    const x = {};
    for (const f of ["fgm", "fga", "tpm", "tpa", "ftm", "fta", "or", "dr", "reb", "as", "st", "bk", "to", "pf", "pts"]) if (col[f] != null) x[f] = +r[col[f]] || 0;
    for (const [f, m, a] of [["fg", "fgm", "fga"], ["tp", "tpm", "tpa"], ["ft", "ftm", "fta"]]) if (col[f] != null) { const v = ma(r[col[f]]); if (v) { x[m] = v[0]; x[a] = v[1]; } }
    lines[pl.id] = boxLine(x);
    if (!x.fgm && !x.ftm && x.pts) lines[pl.id].pts = x.pts;
  }
  return { lines, miss };
}
export const lineEmpty = (L) => !Object.values(L).some((v) => v);
// min, pm (+/-), defl (deflections) and chg (charges taken) come from Hudl imports; live scoring leaves them 0.
export const blankLine = () => ({ pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, or: 0, dr: 0, reb: 0, as: 0, st: 0, bk: 0, to: 0, pf: 0, tf: 0, min: 0, pm: 0, defl: 0, chg: 0 });
function addTo(L, e) {
  switch (e.k) {
    case "2": L.fgm++; L.fga++; L.pts += 2; break; case "3": L.fgm++; L.fga++; L.tpm++; L.tpa++; L.pts += 3; break;
    case "1": L.ftm++; L.fta++; L.pts += 1; break; case "2x": L.fga++; break; case "3x": L.fga++; L.tpa++; break; case "1x": L.fta++; break;
    case "or": L.or++; L.reb++; break; case "dr": L.dr++; L.reb++; break; case "as": L.as++; break; case "st": L.st++; break;
    case "bk": L.bk++; break; case "to": L.to++; break; case "pf": L.pf++; break; case "tf": L.tf++; L.pf++; break;
  }
}
// Rebuild everything from the event list.
export function derive(G) {
  const sc = { h: 0, a: 0 }, byQ = { h: [], a: [] }, fouls = { h: {}, a: {} }, tos = { h: 0, a: 0 };
  const P = { h: {}, a: {} }, T = { h: blankLine(), a: blankLine() };
  for (const s of ["h", "a"]) for (const pl of G.t[s].roster || []) P[s][pl.id] = blankLine();
  let run = { s: "", n: 0, o: 0 }, best = { h: 0, a: 0 }, lead = { h: 0, a: 0 }, changes = 0, ties = 0, prevLeader = "";
  const list = [];
  for (const e of G.ev || []) {
    const q = e.q || 1, qi = q - 1, k = EVK[e.k] || {};
    let pts = 0;
    if (e.k === "adj") { pts = e.n || 0; sc[e.s] = Math.max(0, sc[e.s] + pts); }
    else if (k.pts) pts = k.pts;
    if (e.k !== "adj" && pts) sc[e.s] += pts;
    if (pts) {
      byQ[e.s][qi] = (byQ[e.s][qi] || 0) + pts;
      if (pts > 0) { if (run.s === e.s) run.n += pts; else run = { s: e.s, n: pts, o: 0 }; }
      lead.h = Math.max(lead.h, sc.h - sc.a); lead.a = Math.max(lead.a, sc.a - sc.h);
      const ld = sc.h > sc.a ? "h" : sc.a > sc.h ? "a" : "";
      if (ld && prevLeader && ld !== prevLeader) changes++;
      if (!ld && pts > 0) ties++;
      if (ld) prevLeader = ld;
    }
    if (e.k === "tm") tos[e.s]++;
    if ((e.k === "pf" || e.k === "tf") && e.p) { const b = Math.min(q, 4); fouls[e.s][b] = (fouls[e.s][b] || 0) + 1; }
    if (e.k !== "tm" && e.k !== "adj") { addTo(T[e.s], e); if (e.p && P[e.s][e.p]) addTo(P[e.s][e.p], e); else if (e.p) { P[e.s][e.p] = blankLine(); addTo(P[e.s][e.p], e); } }
    list.push({ ...e, pts, h: sc.h, a: sc.a, run: { ...run } });
  }
  // Stats typed in for a game that wasn't scored live: G.box[side][playerId] = stat line,
  // G.fin = final score, G.fq = quarter scores (optional). They add on top of any plays.
  if (G.box) for (const s of ["h", "a"]) for (const id of Object.keys(G.box[s] || {})) {
    const b = G.box[s][id], L = P[s][id] || (P[s][id] = blankLine());
    for (const k of Object.keys(L)) { const v = +b[k] || 0; L[k] += v; T[s][k] += v; if (k === "pts" && !G.fin) sc[s] += v; }
  }
  if (G.fin) for (const s of ["h", "a"]) sc[s] = +G.fin[s] || 0;
  if (G.fq) for (const s of ["h", "a"]) if (G.fq[s] && G.fq[s].some((v) => v !== "" && v != null)) byQ[s] = G.fq[s].map((v) => +v || 0);
  for (const s of ["h", "a"]) best[s] = 0;
  // biggest run each side
  let cur = { s: "", n: 0 };
  for (const e of list) if (e.pts > 0) { if (cur.s === e.s) cur.n += e.pts; else cur = { s: e.s, n: e.pts }; best[cur.s] = Math.max(best[cur.s], cur.n); }
  return { h: sc.h, a: sc.a, byQ, fouls, tos, P, T, list, run, bestRun: best, lead, changes, ties };
}
export const teamFouls = (D, s, q) => D.fouls[s][Math.min(q, 4)] || 0;
export const inBonus = (D, s, q) => teamFouls(D, other(s), q) >= 5; // s shoots bonus free throws
export const pct = (m, a) => (a ? Math.round((m / a) * 100) + "%" : "—");
export const lineStr = (L) => `${L.pts} PTS${L.reb ? " · " + L.reb + " REB" : ""}${L.as ? " · " + L.as + " AST" : ""}${L.st ? " · " + L.st + " STL" : ""}${L.bk ? " · " + L.bk + " BLK" : ""}`;
export function leaders(G, D, s, n = 3, key = "pts") {
  return (G.t[s].roster || []).map((pl) => ({ pl, L: D.P[s][pl.id] || blankLine() })).filter((x) => x.L[key] > 0).sort((a, b) => b.L[key] - a.L[key] || b.L.reb - a.L.reb).slice(0, n);
}
export function evText(G, e) {
  const k = EVK[e.k] || { l: e.k }, pl = e.p ? findPlayer(G, e.s, e.p) : null;
  const who = pl ? `#${pl.n} ${shortName(pl)}` : G.t[e.s].short;
  if (e.k === "adj") return `${G.t[e.s].short} score adjust ${e.n > 0 ? "+" : ""}${e.n}`;
  if (e.k === "tm") return `Timeout ${G.t[e.s].short}`;
  return `${who} · ${k.l}`;
}

// ---- Score source: ScoreLink+ (through the relay) or the iPad ----
// The relay writes pt/scorelink-live-<code> = {json, topic, sent, v}. Field names
// depend on the ScoreLink+ sport template, so this looks for the usual names and
// reports what it couldn't find. Once a real sample arrives the regexes get pinned down.
export const STALE_MS = 10000;
function flat(o, pre = "", out = {}) {
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) flat(v, pre ? pre + "." + k : k, out);
  else out[pre] = o;
  return out;
}
const num = (v) => { const n = parseInt(String(nz(v, "")).replace(/[^\d-]/g, ""), 10); return Number.isFinite(n) ? n : null; };
function clockMs(v) {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2}):(\d{2})(?:\.(\d))?$/); if (m) return (+m[1] * 60 + +m[2]) * 1000 + (m[3] ? +m[3] * 100 : 0);
  m = s.match(/^(\d{1,2})\.(\d)$/); if (m) return +m[1] * 1000 + +m[2] * 100;
  m = s.match(/^\d+$/); if (m) { const n = +s; return n > 2000 ? n : n * 1000; }
  return null;
}
// The relay code a game listens to: what was typed (any case), or the program's own name
// (boys / girls / boys-test …) so the relay and the scorer pair with no typing at all.
export const slCode = (G, p) => String((G && G.sl) || p || G.prog || "").trim().toLowerCase();
export function parseScoreLink(doc) {
  if (!doc) return null;
  let raw = doc.json; try { raw = JSON.parse(doc.json); } catch {}
  const f = flat(typeof raw === "object" ? raw : { value: raw });
  const keys = Object.keys(f), low = {};
  for (const k of keys) low[k.toLowerCase()] = k;
  // ScoreLink+ (Daktronics-style) names first, exactly; then looser guesses for other templates
  const exact = (...names) => { for (const n of names) { const k = low[n.toLowerCase()]; if (k !== undefined && String(nz(f[k], "")).trim() !== "") return f[k]; } return undefined; };
  const pick = (re, not) => { const k = keys.find((x) => re.test(x) && !(not && not.test(x)) && String(nz(f[x], "")).trim() !== ""); return k === undefined ? undefined : f[k]; };
  const val = (names, re, not) => { const v = exact(...names); return v !== undefined ? v : re ? pick(re, not) : undefined; };
  const DIG = /hundreds|tens|ones|tenths|minutes|seconds?$/i;
  const tl = (n) => (n === null ? null : n);
  const out = {
    h: num(val(["HomeScore"], /home.*(score|points|pts)$|^hs$|hscore/i, /foul|time|shot|player|hundreds|tens|ones/i)),
    a: num(val(["GuestScore", "VisitorScore", "AwayScore"], /(guest|visit|away).*(score|points|pts)$|^gs$|vscore|gscore/i, /foul|time|shot|player|hundreds|tens|ones/i)),
    clock: clockMs(val(["Clock", "FullClock", "GameClock", "MainClock"], /(game)?clock$|time.?(left|rem)|^time$/i, /shot|out|tol|timeout|status|mode|play/i)),
    q: num(val(["Period", "Quarter"], /period$|quarter$|qtr$|^per$/i, /ordinal/i)),
    fh: num(val(["HomeFouls"], /home.*fouls?$/i, DIG)), fa: num(val(["GuestFouls"], /(guest|visit|away).*fouls?$/i, DIG)),
    th: tl(num(val(["HomeTimeouts", "HomeTimeoutsLeft"], /home.*(tol|timeouts?)$/i, /full|partial/i))), ta: tl(num(val(["GuestTimeouts", "GuestTimeoutsLeft"], /(guest|visit|away).*(tol|timeouts?)$/i, /full|partial/i))),
    shot: clockMs(val(["ShotClock"], /^shot.?clock$/i)),
    run: (() => { const v = val(["ClockStatus", "ClockRunning"], /clock.?(state|status|running)$/i); return v === undefined ? null : /^(1|true|run|running|on|start|started|go)/i.test(String(v).trim()); })(),
    poss: (() => { const hp = exact("HomePossession"), gp = exact("GuestPossession"), on = (v) => /^(1|true|on|yes|<|>|\*)/i.test(String(nz(v, "")).trim()); return on(hp) ? "h" : on(gp) ? "a" : null; })(),
    bh: (() => { const v = exact("HomeDoubleBonus"), b = exact("HomeBonus"); return /^(1|true|on|yes)/i.test(String(nz(v, ""))) ? 2 : /^(1|true|on|yes)/i.test(String(nz(b, ""))) ? 1 : null; })(),
    ba: (() => { const v = exact("GuestDoubleBonus"), b = exact("GuestBonus"); return /^(1|true|on|yes)/i.test(String(nz(v, ""))) ? 2 : /^(1|true|on|yes)/i.test(String(nz(b, ""))) ? 1 : null; })(),
    names: { h: String(nz(exact("HomeTeamName"), "")), a: String(nz(exact("GuestTeamName"), "")) },
    sent: +doc.sent || 0, keys, raw: f,
  };
  out.ok = out.h !== null || out.a !== null || out.clock !== null;
  return out;
}
// Which scoreboard pieces a game takes from ScoreLink+ (like Production Truck's checkboxes).
// Anything unchecked comes from the iPad. The stats you tap are always kept either way.
export const SL_FIELDS = [["clock", "Game clock"], ["score", "Score"], ["period", "Period"], ["fouls", "Team fouls"], ["tol", "Timeouts left"], ["shot", "Shot clock"]];
export const slUse = (G) => ({ clock: true, score: true, period: true, fouls: true, tol: true, shot: true, ...((G && G.slUse) || {}) });
// What to show: the scoreboard when it's the chosen source and fresh, otherwise the iPad.
export function view(G, D, SL, now = Date.now(), skew = 0) {
  const sc = scOf(G);
  const ipad = { src: "ipad", sc: sc.on, shot: sc.on && G.shot ? clockLeft(G.shot, now - skew) : null, h: D.h, a: D.a, q: G.q, ms: clockLeft(G.clock, now - skew), run: !!(G.clock && G.clock.run), fh: teamFouls(D, "h", G.q), fa: teamFouls(D, "a", G.q), th: (G.tol || 5) - D.tos.h, ta: (G.tol || 5) - D.tos.a };
  if (G.src !== "scorelink" || !SL || !SL.ok) return ipad;
  // Signal lost: keep the board's last numbers (with its clock stopped) for up to 2 minutes, so a
  // hiccup doesn't flip the score to the iPad's stats; after that the iPad takes over.
  const quiet = SL.rx ? Date.now() - SL.rx : now - skew - SL.sent;
  if (quiet > STALE_MS * 12) return { ...ipad, stale: true };
  if (quiet > STALE_MS) SL = { ...SL, run: false, rx: 0, lost: Math.round(quiet / 1000) };
  const U = slUse(G), b = (on, v, d) => (on && v !== null && v !== undefined ? v : d);
  // the board's last value is already a moment old: while it runs, count it down from when it
  // arrived plus the transit time (at most 3 s, so a stalled feed freezes instead of drifting)
  const age = SL.rx ? Math.min(3000, Math.max(0, Date.now() - SL.rx) + (SL.lag || 0)) : 0;
  if (SL.run && SL.clock !== null) SL = { ...SL, clock: Math.max(0, SL.clock - age), shot: SL.shot !== null ? Math.max(0, SL.shot - age) : null };
  const shotOn = U.shot && SL.shot !== null;
  return { src: "board", lost: SL.lost || 0, use: U, sc: sc.on || shotOn, shot: shotOn ? SL.shot : ipad.shot, h: b(U.score, SL.h, ipad.h), a: b(U.score, SL.a, ipad.a), q: b(U.period, SL.q || null, ipad.q),
    ms: b(U.clock, SL.clock, ipad.ms), run: U.clock ? nz(SL.run, SL.clock !== null ? false : ipad.run) : ipad.run, fh: b(U.fouls, SL.fh, ipad.fh), fa: b(U.fouls, SL.fa, ipad.fa), th: b(U.tol, SL.th, ipad.th), ta: b(U.tol, SL.ta, ipad.ta) };
}

// Clock-skew correction between devices (same approach as wrestling).
export function makeSkew() {
  let best = null, at = 0;
  return { see(sent) { if (!sent) return; const off = Date.now() - sent, t = Date.now(); if (Math.abs(off) > 120000) return; if (best === null || off < best || t - at > 60000) { best = off; at = t; } }, off() { return best === null ? 0 : best; } };
}

// ---- Images (logos, ads) ----
const imgCache = {};
export async function imgSrc(ref) {
  if (!ref) return "";
  if (!ref.startsWith("doc:")) return ref;
  const k = ref.slice(4).split("?")[0];
  // A failed or empty read isn't remembered, so the next call tries again.
  if (!(k in imgCache)) imgCache[k] = read(DOCS.img(k)).then((d) => { const v = (d && d.img) || ""; if (!v) delete imgCache[k]; return v; }).catch(() => { delete imgCache[k]; return ""; });
  return imgCache[k];
}
export const OZARK_LOGO = "/pt/wrestle/img/ozark-paw.png";
export const logoOf = (team) => imgSrc((team && team.logo) || (team && /^ozark$/i.test(team.name || "") ? OZARK_LOGO : ""));
// Crew profiles (one list for every program and sport): { list: [{ id, name, role, year, note, photo }] }.
// role = their usual job (Play-by-play, Camera…); photo = an image ref for imgSrc.
export const CREW_DOC = "krazo-crew";
export async function loadCrewProfiles() { const x = unpack(await read(CREW_DOC).catch(() => null)); return (x && Array.isArray(x.list) ? x.list : []); }
export async function saveCrewProfiles(list) { await write(CREW_DOC, pack({ list, v: Date.now() })); return list; }
export async function saveImage(dataUrl, key = uid(8)) { await write(DOCS.img(key), { img: dataUrl, v: Date.now() }); imgCache[key] = Promise.resolve(dataUrl); return "doc:" + key + "?" + Date.now(); }
export function shrinkImage(file, max = 300) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/png")); };
    img.onerror = rej; img.src = url;
  });
}

// ---- Graphics state ----
export const AUTO = {
  three: { l: "Made 3-pointer", d: "THREE! stinger with the shooter" },
  score: { l: "Scorer tag", d: "Small tag over the scorebug after every basket" },
  mile: { l: "Point milestones", d: "Player reaches 10, 20, 30 points" },
  run: { l: "Scoring runs", d: "A team scores 8 or more in a row" },
  foul: { l: "Foul trouble", d: "A player picks up a 4th or 5th foul" },
  tm: { l: "Timeouts", d: "Timeout tag with timeouts left" },
};
export const CARDS = { open: "Matchup", stats: "Team stats", lead: "Leaders", half: "Halftime", fin: "Score / final", boxh: "Box score (home)", boxa: "Box score (away)", ad: "Sponsor ad", crew: "Crew credits" };
export function blankGfx() {
  return {
    v: 0, hold: 10, show: { bug: true, spon: false, lt: false, card: "", size: "compact" }, lt: { title: "", sub: "" }, ad: "",
    auto: { three: "auto", score: "auto", mile: "auto", run: "auto", foul: "ask", tm: "auto" }, pause: false, ann: true,
    layout: {}, look: {}, fire: { n: 0 }, crew: [],
  };
}
// Scorebug placement: built-in default, then the program's saved default (brand.layout,
// set on the Scorebug look page), then anything the graphics director changed for this game.
export const LAYOUT0 = { pos: "bc", scale: 1, x: 0, y: 0 };
export function layoutOf(P, GF) {
  const b = (P && P.brand && P.brand.layout) || {}, g = (GF && GF.layout) || {};
  return Object.assign({}, LAYOUT0, b, g);
}
export function flipOf(P, GF) {
  if (GF && (GF.flip === true || GF.flip === false)) return GF.flip;
  return !!(P && P.brand && P.brand.flip);
}
// Auto timer: how long cards, player cards and lower thirds stay up (seconds, 0 = until cleared).
export const HOLDS = [[6, "6s"], [10, "10s"], [15, "15s"], [20, "20s"], [30, "30s"], [0, "Stay up"]];
export const holdMs = (g) => (g && g.hold != null ? +g.hold : 10) * 1000;
export function cardOn(g, now = Date.now()) {
  const s = g.show; if (!s.card) return "";
  const h = holdMs(g); return !h || !s.cardAt || now - s.cardAt < h ? s.card : "";
}
export function ltHeld(g, now = Date.now()) { const s = g.show, h = holdMs(g); return !!s.lt && (!h || !s.ltAt || now - s.ltAt < h); }
export function secsLeft(g, at, now = Date.now()) { const h = holdMs(g); return !h || !at ? 0 : Math.max(0, Math.ceil((h - (now - at)) / 1000)); }
// Tap a card: on (restarts the timer) or off if it's up right now.
const MINE = { card: 0, lt: 0 };
export function toggleCard(g, k) { const up = cardOn(g) === k; g.show.card = up ? "" : k; g.show.cardAt = Date.now(); MINE.card = g.show.cardAt; }
export function holdLt(g) { g.show.lt = true; g.show.ltAt = Date.now(); MINE.lt = g.show.ltAt; }
// Control pages take a timed-out card / lower third off in the shared doc, so every overlay
// (even one that hasn't reloaded) clears it. The device that put it up clears it right on
// time; any other open control page waits 5 more seconds in case its clock is off.
export function expireGfx(g, now = Date.now()) {
  const h = holdMs(g), s = g.show; if (!h) return false; let ch = false;
  const late = (at, mine) => at && now - at > h + (at === mine ? 300 : 5000);
  if (s.card && late(s.cardAt, MINE.card)) { s.card = ""; ch = true; }
  if (s.lt && late(s.ltAt, MINE.lt)) { s.lt = false; ch = true; }
  return ch;
}
export function fillGfx(g) { const b = blankGfx(); if (!g) return b; return { ...b, ...g, show: { ...b.show, ...(g.show || {}) }, lt: { ...b.lt, ...(g.lt || {}) }, auto: { ...b.auto, ...(g.auto || {}) }, layout: { ...b.layout, ...(g.layout || {}) }, look: g.look || {}, fire: g.fire || { n: 0 }, crew: Array.isArray(g.crew) ? g.crew : [], spot: Array.isArray(g.spot) ? g.spot : [] }; }

// Auto-graphic triggers for one new event (given the derived state after it).
export function triggers(G, D, e, prevList) {
  const out = [];
  const pl = e.p ? findPlayer(G, e.s, e.p) : null, L = pl ? D.P[e.s][e.p] : null;
  const k = EVK[e.k] || {};
  if (k.pts && e.k !== "adj") {
    if (e.k === "3") out.push({ kind: "three", s: e.s, p: e.p });
    out.push({ kind: "score", s: e.s, p: e.p, ek: e.k });
    if (L) for (const m of [10, 20, 30, 40]) if (L.pts >= m && L.pts - k.pts < m) out.push({ kind: "mile", s: e.s, p: e.p, n: m });
    const last = D.list[D.list.length - 1];
    if (last && last.run.s === e.s && [8, 12, 16, 20].some((t) => last.run.n >= t && last.run.n - k.pts < t)) out.push({ kind: "run", s: e.s, n: last.run.n });
  }
  if ((e.k === "pf" || e.k === "tf") && L && (L.pf === 4 || L.pf === 5)) out.push({ kind: "foul", s: e.s, p: e.p, n: L.pf });
  if (e.k === "tm") out.push({ kind: "tm", s: e.s, left: (G.tol || 5) - D.tos[e.s] });
  return out;
}

// ---- Season stats from finished games ----
export async function loadGames(P, { all = false } = {}) {
  const ids = P.schedule.filter((x) => all || x.status === "final" || x.status === "live").map((x) => x.id);
  const games = await Promise.all(ids.map((id) => read(DOCS.game(id)).then(unpack).catch(() => null)));
  return games.filter(Boolean);
}
export function seasonStats(P, games) {
  const map = new Map(); // player id → totals
  for (const pl of P.roster) map.set(pl.id, { pl, gp: 0, ...blankLine(), log: [] });
  let W = 0, L = 0, pf = 0, pa = 0; const team = blankLine(), opp = blankLine();
  const done = games.filter((g) => g.status === "final");
  for (const G of done) {
    const D = derive(G), s = usSide(G), o = other(s);
    if (D[s] > D[o]) W++; else if (D[s] < D[o]) L++;
    pf += D[s]; pa += D[o];
    for (const k of Object.keys(team)) { team[k] += D.T[s][k]; opp[k] += D.T[o][k]; }
    for (const gp of G.t[s].roster || []) {
      const Lg = D.P[s][gp.id]; if (!Lg) continue;
      const played = Object.values(Lg).some((v) => v > 0) || (G.on && (G.on[s] || []).includes(gp.id));
      if (!map.has(gp.id)) map.set(gp.id, { pl: gp, gp: 0, ...blankLine(), log: [] });
      const x = map.get(gp.id); if (!played) continue;
      x.gp++; for (const k of Object.keys(Lg)) x[k] += Lg[k];
      x.log.push({ id: G.id, date: G.date, opp: G.t[o].name, res: (D[s] > D[o] ? "W " : D[s] < D[o] ? "L " : "T ") + D[s] + "-" + D[o], L: Lg });
    }
  }
  return { players: [...map.values()], W, L, gp: done.length, pf, pa, team, opp };
}
export const per = (x, k) => (x.gp ? (x[k] / x.gp).toFixed(1) : "0.0");

// ---- CSV ----
export function csv(rows) { return rows.map((r) => r.map((v) => { const s = String(nz(v, "")); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\n"); }
export function download(name, text, type = "text/csv") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
export const BOX_HEAD = ["#", "Player", "PTS", "FGM", "FGA", "FG%", "3PM", "3PA", "3P%", "FTM", "FTA", "FT%", "OREB", "DREB", "REB", "AST", "STL", "BLK", "TO", "PF"];
export const boxRow = (pl, L) => [pl ? pl.n : "", pl ? playerName(pl) : "Team", L.pts, L.fgm, L.fga, pct(L.fgm, L.fga), L.tpm, L.tpa, pct(L.tpm, L.tpa), L.ftm, L.fta, pct(L.ftm, L.fta), L.or, L.dr, L.reb, L.as, L.st, L.bk, L.to, L.pf];
export function gameCsv(G) {
  const D = derive(G), rows = [[`${G.t.h.name} ${D.h} - ${D.a} ${G.t.a.name}`, G.date || ""], []];
  for (const s of ["h", "a"]) {
    rows.push([G.t[s].name]); rows.push(BOX_HEAD);
    for (const pl of G.t[s].roster || []) { const L = D.P[s][pl.id]; if (L && Object.values(L).some((v) => v)) rows.push(boxRow(pl, L)); }
    rows.push(boxRow(null, D.T[s]).map((v, i) => (i === 1 ? "Totals" : v))); rows.push([]);
  }
  rows.push(["Play by play"]); rows.push(["Qtr", "Clock", "Event", G.t.h.short, G.t.a.short]);
  for (const e of D.list) rows.push([qLabel(e.q), evTime(e), evText(G, e), e.h, e.a]);
  return csv(rows);
}
