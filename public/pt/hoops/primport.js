// Import a finished game from Press Row's exports: the CSV ("# GAME SUMMARY", "# PLAYER STATS - …")
// or the text box score ("INDIVIDUAL STATISTICS -- …"). Both teams' player stats, quarter scores and
// the scoring order come in. Made baskets become plays (so play by play, runs and quarter scores
// work); everything else (misses, rebounds, assists…) is stored as a typed-in stat line (G.box).
import { DOCS, read, write, pack, unpack, uid, slug, loadProg, saveProg, newGame, usSide, other, blankLine, boxLine, sortRoster, derive } from "/pt/hoops/hoops.js";

const num = (v) => +String(v == null ? "" : v).trim() || 0;
const ma = (v) => { const m = String(v || "").match(/(\d+)\s*-\s*(\d+)/); return m ? [+m[1], +m[2]] : [0, 0]; };
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function isoDate(s) {
  let m = String(s || "").match(/(\d{4})(\d{2})(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = String(s || "").match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/); if (m && MONTHS[m[1].toLowerCase()]) return `${m[3]}-${String(MONTHS[m[1].toLowerCase()]).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return "";
}
const splitCsv = (l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out.map((c) => c.trim()); };

// → { date, teams: [away, home] each { name, score, q: [], players: [{ n, name, L }] }, plays: [{ q, team, name, pts }], notes }
export function parsePressRow(text, fileName = "") {
  const h = hudlKind(text); if (h) return parseHudl([{ name: fileName, text }]);
  text = String(text || "").replace(/\r/g, "");
  if (/^#\s*GAME SUMMARY/im.test(text) || /^#\s*PLAYER STATS/im.test(text)) return parseCsv(text, fileName);
  if (/INDIVIDUAL STATISTICS\s*--/i.test(text)) return parseTxt(text, fileName);
  throw new Error("This doesn't look like a Press Row box score (CSV or text).");
}
function parseCsv(text, fileName) {
  const sec = {}; let cur = "";
  for (const l of text.split("\n")) { const h = l.match(/^#\s*(.+)$/); if (h) { cur = h[1].trim().toUpperCase(); sec[cur] = []; } else if (cur && l.trim()) sec[cur].push(splitCsv(l)); }
  const rows = (k) => { const r = sec[k] || []; if (!r.length) return []; const H = r[0].map((c) => c.toLowerCase()); return r.slice(1).map((x) => Object.fromEntries(H.map((h, i) => [h, x[i]]))); };
  const gs = rows("GAME SUMMARY")[0] || {};
  const teams = [{ name: gs["away team"] || "", score: num(gs["away score"]) }, { name: gs["home team"] || "", score: num(gs["home score"]) }];
  for (const r of rows("QUARTER SCORES")) { const t = teams.find((x) => x.name === r.team) || teams[teams.findIndex((x) => !x.q)]; if (!t) continue; if (!t.name) t.name = r.team; t.q = Object.keys(r).filter((k) => /^(q\d|ot\d*)$/i.test(k)).map((k) => num(r[k])); if (!t.score) t.score = num(r.final); }
  for (const k of Object.keys(sec)) {
    const m = k.match(/^PLAYER STATS\s*-\s*(.+)$/); if (!m) continue;
    const t = teams.find((x) => x.name.toUpperCase() === m[1].trim()) || teams.find((x) => !x.players); if (!t) continue;
    t.players = rows(k).map((r) => {
      const p2 = num(r["2pt"]), a2 = num(r["2pt att"]), p3 = num(r["3pt"]), a3 = num(r["3pt att"]), tf = num(r["technical fouls"]);
      return { n: String(r.number || "").trim(), name: r.player || "", L: boxLine({ fgm: p2 + p3, fga: a2 + a3, tpm: p3, tpa: a3, ftm: num(r.ft), fta: num(r["ft att"]), reb: num(r.rebounds), as: num(r.assists), st: num(r.steals), bk: num(r.blocks), to: num(r.turnovers), pf: num(r.fouls) + tf, tf }) };
    });
  }
  const plays = rows("SCORING HISTORY").map((r) => { const ot = /ot/i.test(r.quarter), n = num(String(r.quarter).replace(/\D/g, "")); return { q: ot ? 4 + (n || 1) : n || 1, ot, team: r.team, name: r.player, pts: num(r.points) }; });
  return { date: isoDate(fileName), teams, plays, notes: "" };
}
function parseTxt(text, fileName) {
  const lines = text.split("\n");
  const head = lines.find((l) => /\d+\s*,\s*.+\d+\s*$/.test(l.trim())) || "";
  const hm = head.trim().match(/^(.+?)\s+(\d+)\s*,\s*(.+?)\s+(\d+)$/);
  const vs = (lines.find((l) => /\svs\.?\s/i.test(l)) || "").trim().split(/\s+vs\.?\s+/i);
  const nice = (u, i) => (vs[i] && vs[i].toUpperCase() === u.toUpperCase() ? vs[i] : u);
  const teams = hm ? [{ name: nice(hm[1], 0), score: +hm[2] }, { name: nice(hm[3], 1), score: +hm[4] }] : [{ name: vs[0] || "", score: 0 }, { name: vs[1] || "", score: 0 }];
  const date = isoDate(lines.find((l) => /--\s*FINAL/i.test(l)) || "") || isoDate(fileName);
  let mode = "", team = null, abbr = [], q = 1, ot = false;
  const plays = [];
  for (const l of lines) {
    const t = l.trim();
    if (/^SCORE BY QUARTERS/i.test(t)) { mode = "q"; continue; }
    const ind = t.match(/^INDIVIDUAL STATISTICS\s*--\s*(.+)$/i); if (ind) { mode = "p"; team = teams.find((x) => x.name.toUpperCase() === ind[1].trim().toUpperCase()) || teams.find((x) => !x.players); if (team) team.players = []; continue; }
    const sm = t.match(/^SCORING SUMMARY.*\(running score\s+(\w+)-(\w+)\)/i); if (sm) { mode = "s"; abbr = [sm[1], sm[2]]; continue; }
    if (/^(GAME FLOW|NOTES|TEAM TOTALS)/i.test(t)) { mode = /^NOTES/i.test(t) ? "n" : ""; continue; }
    if (mode === "q") { const m = t.match(/^(.+?)\s+((?:\d+\s+)+)(\d+)$/); if (m) { const tm = teams.find((x) => x.name.toUpperCase() === m[1].trim().toUpperCase()); if (tm) { tm.q = m[2].trim().split(/\s+/).map(Number); tm.score = tm.score || +m[3]; } } }
    if (mode === "p" && team) {
      const m = t.match(/^(\d{1,2})\s+(.+?)\*?\s+(\d+)\s+(\d+-\d+)\s+(\d+-\d+)\s+(\d+-\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/);
      if (m) { const [fgm, fga] = ma(m[4]), [tpm, tpa] = ma(m[5]), [ftm, fta] = ma(m[6]); team.players.push({ n: m[1], name: m[2].replace(/\*$/, "").trim(), L: boxLine({ fgm, fga, tpm, tpa, ftm, fta, reb: +m[7], as: +m[8], st: +m[9], to: +m[10], pf: +m[11] }) }); }
    }
    if (mode === "s") {
      const qh = t.match(/^(Q(\d)|OT(\d*))$/i); if (qh) { q = qh[2] ? +qh[2] : 4 + (+qh[3] || 1); ot = !qh[2]; continue; }
      const m = t.match(/^(\w+)\s+(.+?)\s+(3-pointer|2-pointer|free throw)\s+\d+-\d+$/i);
      if (m) plays.push({ q, ot, team: teams[abbr.indexOf(m[1]) === 0 ? 0 : 1].name, name: m[2].trim(), pts: /3-/.test(m[3]) ? 3 : /2-/.test(m[3]) ? 2 : 1 });
    }
    if (mode === "n" && t) mode = "n";
  }
  const notes = lines.slice(lines.findIndex((l) => /^NOTES/i.test(l.trim())) + 1).join(" ").trim();
  return { date, teams, plays, notes };
}

// Which team in the file is us: the one whose name has our school name in it.
export function ourIndex(R, P) {
  const nm = (P.team.name || "").toLowerCase(), ms = (P.team.mascot || "").toLowerCase();
  const hit = R.teams.map((t) => { const x = t.name.toLowerCase(); return (nm && x.includes(nm) ? 2 : 0) + (ms && x.includes(ms) ? 1 : 0); });
  return hit[0] === hit[1] ? -1 : hit[0] > hit[1] ? 0 : 1;
}
const normName = (s) => String(s || "").toLowerCase().replace(/[^a-z]/g, "");
const splitName = (s) => { const w = String(s || "").trim().split(/\s+/); return { f: w.shift() || "", l: w.join(" ") }; };
// Match file players to a roster (number first, then name). Unmatched ones are added.
function matchRoster(roster, players) {
  const ros = roster.map((x) => ({ ...x })), map = {}, added = [];
  for (const fp of players) {
    const full = normName(fp.name);
    // same number and name (or last name), then the same full name; a number alone isn't enough
    let pl = ros.find((x) => String(x.n) === String(fp.n) && (normName(x.f + x.l) === full || (normName(x.l) && full.endsWith(normName(x.l)))))
      || ros.find((x) => normName(x.f + x.l) === full)
      || (!full ? ros.find((x) => String(x.n) === String(fp.n)) : null); // Hudl's TXT export has numbers only
    if (!pl) { const nm = splitName(fp.name || "#" + fp.n); pl = { id: uid(6), n: fp.n, f: nm.f, l: nm.l, pos: "", yr: "", ht: "", bio: "" }; ros.push(pl); added.push(pl); }
    map[fp.name] = pl.id; map["#" + fp.n] = pl.id;
  }
  return { ros: sortRoster(ros), map, added };
}

// Build the preview: what will be saved where. Nothing is written until save(plan).
// pick: a schedule game id to fill in, "new" to add a new game, or empty to find it automatically.
export async function planImport(p, R, usIdx, pick = "") {
  const P = await loadProg(p);
  if (usIdx < 0) throw new Error("Pick which team is ours.");
  const them = R.teams[1 - usIdx], usHome = usIdx === 1;
  // find the schedule game: same date and an opponent whose name matches
  const oppHit = Object.entries(P.opps).find(([k, o]) => { const a = normName(o.name), b = normName(them.name); return a && b && (b.includes(a) || a.includes(b)); });
  const word = (s) => normName(String(s || "").split(/\s+/)[0]);
  let entry = pick === "new" ? null : pick ? P.schedule.find((x) => x.id === pick) || null
    : P.schedule.find((x) => x.date === R.date && oppHit && x.oppKey === oppHit[0])
      || P.schedule.find((x) => x.date === R.date && normName(them.name).includes(normName(x.opp)))
      // names written differently (e.g. "Harrison High School" vs "Harrison (AR)"): same date and first word
      || P.schedule.find((x) => x.date === R.date && word(x.opp) && word(x.opp) === word(them.name))
      // only one game that day: it's that one
      || (P.schedule.filter((x) => x.date === R.date).length === 1 ? P.schedule.find((x) => x.date === R.date) : null);
  const oppKey = entry && entry.oppKey ? entry.oppKey : oppHit ? oppHit[0] : slug(them.name);
  const opp = P.opps[oppKey] || { name: them.name, short: them.name.replace(/[^A-Za-z ]/g, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 4).toUpperCase() || "OPP", mascot: "", color: "#1F4FA0", logo: "", roster: [] };
  const usM = matchRoster(P.roster, R.teams[usIdx].players || []);
  const thM = matchRoster(opp.roster || [], them.players || []);
  const existing = entry ? unpack(await read(DOCS.game(entry.id)).catch(() => null)) : null;
  return { p, P, R, usIdx, usHome, entry, oppKey, opp, usM, thM, existing };
}
export async function saveImport(plan) {
  const { p, R, usIdx, usHome, usM, thM } = plan;
  const P = await loadProg(p); // fresh
  // roster + opponent
  for (const a of usM.added) if (!P.roster.some((x) => x.id === a.id)) P.roster.push(a);
  P.roster = sortRoster(P.roster);
  P.opps[plan.oppKey] = { ...plan.opp, ...(P.opps[plan.oppKey] || {}), roster: thM.ros };
  let entry = plan.entry && P.schedule.find((x) => x.id === plan.entry.id);
  if (!entry) { entry = { id: (p.startsWith("girls") ? "g" : "b") + (p.endsWith("-test") ? "x" : "") + (R.date || "").replace(/-/g, "").slice(2) + "-" + uid(4), date: R.date, time: "", opp: P.opps[plan.oppKey].name, oppKey: plan.oppKey, site: usHome ? "H" : "A", level: "Varsity", title: "", status: "sched" }; P.schedule.push(entry); }
  const G = newGame(P, entry), s = usSide(G), o = other(s);
  G.t[s].roster = usM.ros; G.t[o].roster = thM.ros;
  const side = (tIdx) => (tIdx === usIdx ? s : o), M = (tIdx) => (tIdx === usIdx ? usM.map : thM.map);
  // made baskets → plays, in order
  G.ev = [];
  for (const pl of R.plays) {
    const ti = R.teams.findIndex((t) => t.name === pl.team); if (ti < 0) continue;
    const pid = M(ti)[pl.name] || ""; G.ev.push({ id: uid(6), s: side(ti), p: pid, k: String(pl.pts), q: pl.q, t: Date.now() });
  }
  // the rest of each line goes in G.box (file line minus what the plays already count)
  const made = derive({ ...G, box: null, fin: null, fq: null });
  let ok = true; G.box = { h: {}, a: {} };
  for (const ti of [0, 1]) for (const fp of R.teams[ti].players || []) {
    const sd = side(ti), id = M(ti)["#" + fp.n] || M(ti)[fp.name], E = made.P[sd][id] || blankLine(), L = { ...fp.L };
    for (const k of Object.keys(L)) { L[k] -= E[k] || 0; if (L[k] < 0) ok = false; }
    G.box[sd][id] = L;
  }
  if (!ok) { // the scoring list and the box score disagree: keep the box score, drop the plays
    G.ev = []; G.box = { h: {}, a: {} };
    for (const ti of [0, 1]) for (const fp of R.teams[ti].players || []) G.box[side(ti)][M(ti)["#" + fp.n] || M(ti)[fp.name]] = { ...fp.L };
  }
  G.fin = { [side(usIdx)]: R.teams[usIdx].score, [side(1 - usIdx)]: R.teams[1 - usIdx].score };
  if (R.teams[0].q && R.teams[1].q) G.fq = { [side(0)]: R.teams[0].q, [side(1)]: R.teams[1].q };
  G.on = { h: [], a: [] }; G.q = Math.max(4, ...(R.teams[0].q ? [R.teams[0].q.length] : [4])); G.clock = { ms: 0, run: false, at: 0 };
  G.status = "final"; G.src = R.src || "pressrow"; G.imported = { at: Date.now(), plays: G.ev.length, notes: R.notes || "" }; G.v = Date.now();
  await write(DOCS.game(entry.id), pack(G));
  const us = G.fin[s], them = G.fin[o];
  Object.assign(entry, { status: "final", box: true, us, them, res: us > them ? "W" : us < them ? "L" : "T" });
  if (P.live === entry.id) P.live = "";
  await saveProg(P);
  return { entry, G, playsKept: ok };
}


// ---------------- Hudl Assist ----------------
// Three exports, any one of which is enough:
//  • the PDF "Box Score Report" (both teams, quarter scores, date, final): best
//  • the CSV "<us> @ <them> — All Athletes — Averages" (our players by name, one game)
//  • the TXT jersey stat file (our players by number only; names come from the roster)
// files: [{ name, text } | { name, pdf: pages-of-text-items }]
export function hudlKind(text) {
  const t = String(text || "");
  if (/All Athletes\s*[—-]/i.test(t.split("\n")[0] || "") || /^#,Athletes,GP/m.test(t)) return "csv";
  if (/^Jersey\|Points\|TwoPointsMade/m.test(t)) return "txt";
  return "";
}
const hl = (o) => boxLine({ fgm: o.fgm, fga: o.fga, tpm: o.tpm, tpa: o.tpa, ftm: o.ftm, fta: o.fta, or: o.or, dr: o.dr, reb: o.reb, as: o.as, st: o.st, bk: o.bk, to: o.to, pf: o.pf, min: o.min, pm: o.pm, defl: o.defl, chg: o.chg });
const pmNum = (v) => { const m = String(v || "").replace(/\s+/g, "").match(/^([+-]?)(\d+(?:\.\d+)?)/); return m ? (m[1] === "-" ? -1 : 1) * Math.round(+m[2]) : 0; };
const fr = (v) => { const m = String(v || "").match(/(\d+)\s*\/\s*(\d+)/); return m ? [+m[1], +m[2]] : [0, 0]; };
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

export function parseHudl(files) {
  const pdf = files.find((f) => f.pdf), csvF = files.find((f) => f.text && hudlKind(f.text) === "csv"), txtF = files.find((f) => f.text && hudlKind(f.text) === "txt");
  let R = null;
  if (pdf) R = hudlFromPdf(pdf.pdf);
  if (!R && csvF) R = hudlFromCsv(csvF.text, csvF.name);
  if (!R && txtF) R = hudlFromTxt(txtF.text, txtF.name);
  if (!R) throw new Error("This doesn't look like a Hudl box score (PDF report, CSV or TXT export).");
  // fill any gaps from the other files
  if (!R.date) { const d = files.map((f) => isoDate(f.name)).find(Boolean); if (d) R.date = d; }
  if (csvF && R.from !== "csv") { const C = hudlFromCsv(csvF.text, csvF.name); if (C && !(R.teams[R.us].players || []).length) R.teams[R.us].players = C.teams[C.us].players; }
  R.src = "hudl";
  return R;
}
// PDF: pages of { s, x, y, w } text items. Columns are matched by right edge, because Hudl draws
// zeros and other numbers as separate text runs.
export function hudlFromPdf(pages) {
  const rowsOf = (items) => { const R = []; for (const i of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) { const r = R.find((r) => Math.abs(r.y - i.y) <= 3); if (r) r.push(i); else { const n = [i]; n.y = i.y; R.push(n); } } for (const r of R) r.sort((a, b) => a.x - b.x); return R; };
  const text = pages.map((p) => rowsOf(p).map((r) => r.map((i) => i.s).join(" ")).join("\n")).join("\n");
  const t = text.match(/^(.+?)\s+(@|vs\.?)\s+(.+?)\s+-\s+([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2}),\s+(\d{4})\s+-\s+([WLT])\s+(\d+)\s*-\s*(\d+)/m);
  if (!t) return null;
  const q = [...text.matchAll(/^([A-Z][A-Z0-9]{1,5})\s+((?:\d+\s+){3,})(\d+)\s*$/gm)].map((m) => ({ abbr: m[1], q: m[2].trim().split(/\s+/).map(Number), final: +m[3] }));
  const teamsP = [];
  for (const p of pages) {
    let team = null, H = null;
    for (const r of rowsOf(p)) {
      const line = r.map((i) => i.s).join(" ");
      const tt = line.match(/^(.+?)['’]s Player Stats$/); if (tt) { team = { name: tt[1].trim(), players: [] }; teamsP.push(team); H = null; continue; }
      if (r[0] && r[0].s === "Name" && r.some((i) => i.s === "Pts")) { H = r.slice(1).map((i) => ({ k: i.s, re: i.x + i.w })); continue; }
      const pm = r[0] && r[0].s.match(/^#(\d+)\s+(.+)$/);
      if (team && H && pm) {
        const c = {};
        for (const i of r.slice(1)) { let best = null, d = 1e9; for (const h of H) { const dd = Math.abs(i.x + i.w - h.re); if (dd < d) { d = dd; best = h; } } if (best && d < 12) c[best.k] = ((c[best.k] ? c[best.k] + " " : "") + i.s).trim(); }
        const [fgm, fga] = fr(c.FG), [tpm, tpa] = fr(c["3FG"]), [ftm, fta] = fr(c.FT);
        const name = /^unknown athlete$/i.test(pm[2].trim()) ? "" : pm[2].trim();
        team.players.push({ n: pm[1], name: name || "#" + pm[1], L: hl({ fgm, fga, tpm, tpa, ftm, fta, or: num(c.OREB), dr: num(c.DREB), as: num(c.AST), st: num(c.STL), bk: num(c.BLK), to: num(c.TO), pf: num(c.FOUL), min: num(c.MINS), pm: pmNum(c["+/-"]), defl: num(c.DEFL), chg: num(c.CHG) }) });
      }
    }
  }
  const usScore = +t[8], themScore = +t[9], at = t[2] === "@";
  // our team block is the one with the score line's first abbreviation, or simply the first block
  const usT = teamsP[0] || { name: t[1].trim(), players: [] }, thT = teamsP[1] || { name: t[3].trim(), players: [] };
  const qUs = q.find((x) => x.abbr === t[1].trim()) || q[0], qTh = q.find((x) => x !== qUs) || q[1];
  const us = { name: usT.name, score: usScore, q: qUs ? qUs.q : undefined, players: usT.players };
  const them = { name: thT.name, score: themScore, q: qTh ? qTh.q : undefined, players: thT.players };
  const date = `${t[6]}-${String(MON[t[4].toLowerCase()] || 1).padStart(2, "0")}-${t[5].padStart(2, "0")}`;
  return { date, teams: at ? [us, them] : [them, us], us: at ? 0 : 1, plays: [], notes: "", from: "pdf" };
}
// CSV "OHS @ Harrison — All Athletes — Averages": one game's lines by name (GP 1)
export function hudlFromCsv(text, fileName = "") {
  const lines = String(text).replace(/\r/g, "").split("\n").filter((l) => l.trim());
  const title = lines[0] || "", tm = title.match(/^(.+?)\s+(@|vs\.?)\s+(.+?)\s+[—-]/);
  const hi = lines.findIndex((l) => /^#,Athletes,/i.test(l)); if (hi < 0) return null;
  const H = splitCsv(lines[hi]), col = (k) => H.indexOf(k);
  const players = [];
  for (const l of lines.slice(hi + 1)) {
    const c = splitCsv(l), g = (k) => c[col(k)];
    if (!/^\d+$/.test(c[0] || "")) continue;
    if (num(g("GP")) > 1) throw new Error("This Hudl CSV covers more than one game. Export it for a single game.");
    const p2 = num(g("2FGM")), a2 = num(g("2FGA")), p3 = num(g("3FGM")), a3 = num(g("3FGA"));
    players.push({ n: c[0], name: c[1], L: hl({ fgm: p2 + p3, fga: a2 + a3, tpm: p3, tpa: a3, ftm: num(g("FTM")), fta: num(g("FTA")), or: num(g("OREB")), dr: num(g("DREB")), as: num(g("AST")), st: num(g("STL")), bk: num(g("BLK")), to: num(g("TO")), pf: num(g("FOUL")), min: num(g("MINS")), pm: pmNum(g("+/-")), defl: num(g("DEFL")), chg: num(g("CHG")) }) });
  }
  const at = tm ? tm[2] === "@" : true, us = { name: tm ? tm[1].trim() : "Us", score: players.reduce((a, p) => a + p.L.pts, 0), players }, them = { name: tm ? tm[3].trim() : "Opponent", score: 0, players: [] };
  return { date: isoDate(fileName), teams: at ? [us, them] : [them, us], us: at ? 0 : 1, plays: [], notes: "", from: "csv", needThem: true };
}
// TXT: "Jersey|Points|TwoPointsMade|…", our players by jersey only. File name "<Us>-vs-<Them>.txt".
export function hudlFromTxt(text, fileName = "") {
  const lines = String(text).replace(/\r/g, "").split("\n").filter((l) => l.trim());
  const hi = lines.findIndex((l) => /^Jersey\|/i.test(l)); if (hi < 0) return null;
  const H = lines[hi].split("|"), players = [];
  for (const l of lines.slice(hi + 1)) {
    const c = l.split("|"), g = (k) => num(c[H.indexOf(k)]); if (!/^\d+$/.test(c[0] || "")) continue;
    const p2 = g("TwoPointsMade"), a2 = g("TwoPointAttempts"), p3 = g("ThreePointsMade"), a3 = g("ThreePointAttempts");
    players.push({ n: c[0], name: "", L: hl({ fgm: p2 + p3, fga: a2 + a3, tpm: p3, tpa: a3, ftm: g("FreeThrowsMade"), fta: g("FreeThrowAttempts"), or: g("OffensiveRebounds"), dr: g("DefensiveRebounds"), as: g("Assists"), st: g("Steals"), bk: g("BlockedShots"), to: g("Turnovers"), pf: g("PersonalFouls"), defl: g("Deflections"), chg: g("Charges") }) });
  }
  const base = String(fileName).replace(/\.[^.]+$/, ""), vm = base.match(/^(.+?)-(vs|at)-(.+)$/i);
  const spaced = (s) => s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").trim();
  const at = vm ? /at/i.test(vm[2]) : false;
  const us = { name: vm ? spaced(vm[1]) : "Us", score: players.reduce((a, p) => a + p.L.pts, 0), players }, them = { name: vm ? spaced(vm[3]) : "Opponent", score: 0, players: [] };
  return { date: isoDate(fileName), teams: at ? [us, them] : [them, us], us: at ? 0 : 1, plays: [], notes: "", from: "txt", needThem: true, byNumber: true };
}
