// Fictional basketball data for trying everything out. Every test item is marked
// test:true so "Remove test data" takes out exactly what it put in.
import { PROGS, REAL_PROGS, TEST_PROGS, baseProg, DOCS, read, write, pack, unpack, uid, loadProg, saveProg, newGame, QLEN } from "/pt/hoops/hoops.js";

const FIRST = { boys: ["Jake", "Cole", "Mason", "Tyler", "Eli", "Brody", "Carter", "Owen", "Lucas", "Gavin", "Reid", "Jalen"], girls: ["Avery", "Kenzie", "Brooke", "Addison", "Jordyn", "Paige", "Lainey", "Kate", "Harper", "Reese", "Sydney", "Emma"] };
const LAST = ["Miller", "Davis", "Hughes", "Carter", "Brooks", "Turner", "Bennett", "Foster", "Graham", "Hayes", "Morgan", "Parker", "Reed", "Sutton", "Wells", "Young"];
const OPPS = [
  { key: "brightwater", name: "Brightwater", short: "BRW", mascot: "Bears", color: "#1F4FA0" },
  { key: "kestrel-valley", name: "Kestrel Valley", short: "KV", mascot: "Hawks", color: "#0E7C3A" },
  { key: "ironwood-prairie", name: "Ironwood Prairie", short: "IWP", mascot: "Rams", color: "#6B21A8" },
  { key: "stonebrook", name: "Stonebrook", short: "STB", mascot: "Knights", color: "#B45309" },
];
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];
function roster(prog, n, test = true, offset = 0) {
  const nums = ["1", "2", "3", "4", "5", "10", "11", "12", "13", "14", "15", "20", "21", "22", "23", "24", "25", "30", "32", "33", "34", "35", "42", "44"];
  const pos = ["G", "G", "G/F", "F", "F", "C"], yrs = ["Fr", "So", "Jr", "Sr"];
  const used = new Set(); const out = [];
  for (let i = 0; i < n; i++) {
    let num; do num = pick(nums); while (used.has(num)); used.add(num);
    out.push({ id: "t" + uid(6), n: num, f: FIRST[prog][(i + offset) % 12], l: LAST[(i * 3 + offset) % 16], pos: pick(pos), yr: pick(yrs), ht: `${5 + (prog === "boys" ? 1 : 0)}-${Math.floor(rnd() * 11)}`, bio: i < 3 ? pick(["All-conference last season", "Leading scorer last year", "Team captain", "Transfer, first season here"]) : "", test });
  }
  return out;
}
// Play a believable game into G's event list.
function simulate(G, strength = 0.5) {
  const on = { h: (G.t.h.roster || []).slice(0, 5).map((x) => x.id), a: (G.t.a.roster || []).slice(0, 5).map((x) => x.id) };
  const bench = { h: (G.t.h.roster || []).slice(5).map((x) => x.id), a: (G.t.a.roster || []).slice(5).map((x) => x.id) };
  const ev = []; let fouls = { h: 0, a: 0 };
  const add = (k, s, p, q, c) => ev.push({ i: uid(5), k, s, p: p || "", q, c: Math.max(0, Math.round(c)), at: 0 });
  const shooter = (s) => { const pool = on[s].length ? on[s] : [""]; return rnd() < 0.55 ? pool[Math.floor(rnd() * Math.min(3, pool.length))] : pick(pool); };
  for (let q = 1; q <= 4; q++) {
    let c = QLEN; fouls = { h: 0, a: 0 }; let s = rnd() < 0.5 ? "h" : "a";
    if (q === 3) for (const t of ["h", "a"]) if (bench[t].length) { const x = on[t].pop(); on[t].unshift(bench[t].shift()); bench[t].push(x); }
    while (c > 6000) {
      c -= 10000 + rnd() * 12000; if (c < 0) break;
      const o = s === "h" ? "a" : "h", edge = (s === G.us ? strength : 1 - strength) * 0.12, pl = shooter(s);
      const r = rnd();
      if (r < 0.14) { const st = rnd() < 0.5; if (st) add("st", o, pick(on[o]), q, c); add("to", s, pl, q, c); }
      else if (r < 0.28) { add("pf", o, pick(on[o]), q, c); fouls[o]++; const n = rnd() < 0.2 ? 3 : 2; if (n === 3 || fouls[o] >= 5 || rnd() < 0.6) for (let i = 0; i < (n === 3 ? 3 : 2); i++) add(rnd() < 0.66 + edge ? "1" : "1x", s, pl, q, c); else { add("2x", s, pl, q, c); add("dr", o, pick(on[o]), q, c - 1500); } }
      else {
        const three = rnd() < 0.33, made = rnd() < (three ? 0.34 : 0.5) + edge;
        add((three ? "3" : "2") + (made ? "" : "x"), s, pl, q, c);
        if (made) { if (rnd() < 0.55) { const m = on[s].filter((x) => x !== pl); if (m.length) add("as", s, pick(m), q, c); } }
        else { if (!three && rnd() < 0.08) add("bk", o, pick(on[o]), q, c); if (rnd() < 0.28) { add("or", s, pick(on[s]), q, c - 1200); continue; } add("dr", o, pick(on[o]), q, c - 1200); }
      }
      if (rnd() < 0.05) add("tm", s, "", q, c);
      s = o;
    }
  }
  G.ev = ev; G.on = on; G.q = 4; G.clock = { ms: 0, run: false, at: 0 };
}

// Copy the real program's team, brand, roster and opponents into its test area
// (schedule and games stay out, so the test area starts clean).
export async function copyFromReal(tp) {
  const R = await loadProg(baseProg(tp)), T = await loadProg(tp);
  T.team = { ...R.team }; T.brand = { ...R.brand }; T.season = R.season;
  T.roster = R.roster.filter((x) => !x.test).map((x) => ({ ...x }));
  for (const [k, o] of Object.entries(R.opps)) if (!o.test) T.opps[k] = { ...o, roster: (o.roster || []).map((x) => ({ ...x })) };
  await saveProg(T); return T;
}
export async function resetTestArea(tp) {
  const T = await loadProg(tp); T.schedule = []; T.live = ""; T.roster = []; T.opps = {}; await saveProg(T); return copyFromReal(tp);
}
export async function loadTestData({ live = false } = {}) {
  let games = 0;
  for (const p of TEST_PROGS) {
    const b = baseProg(p);
    seed = b === "boys" ? 11 : 23;
    let P = await loadProg(p);
    if (!P.roster.length) P = await copyFromReal(p);
    // Use the real roster when there is one, so names aren't doubled; test players only fill an empty roster.
    if (!P.roster.some((x) => !x.test) && !P.roster.some((x) => x.test)) P.roster = P.roster.concat(roster(b, 12));
    for (const [i, o] of OPPS.entries()) if (!P.opps[o.key]) P.opps[o.key] = { ...o, logo: "", roster: roster(b, 10, true, i + 4), test: true };
    const has = new Set(P.schedule.filter((x) => x.test).map((x) => x.oppKey));
    const plan = [["brightwater", "2026-11-24", "H", 0.6], ["kestrel-valley", "2026-11-28", "A", 0.45], ["ironwood-prairie", "2026-12-02", "H", 0.55], ["stonebrook", "2026-12-12", "H", 0.5]];
    for (const [k, date, site, str] of plan) {
      if (has.has(k)) continue;
      const entry = { id: "t" + b[0] + "x" + date.replace(/-/g, "").slice(2) + "-" + uid(3), date, time: b === "girls" ? "18:00" : "19:30", opp: P.opps[k].name, oppKey: k, site, level: "Varsity", status: "sched", test: true };
      P.schedule.push(entry);
      if (k === "stonebrook") continue; // upcoming
      const G = newGame(P, entry); simulate(G, str); G.status = "final"; G.v = Date.now();
      const D = (await import("/pt/hoops/hoops.js")).derive(G), s = G.us, o = s === "h" ? "a" : "h";
      Object.assign(entry, { status: "final", us: D[s], them: D[o], res: D[s] > D[o] ? "W" : D[s] < D[o] ? "L" : "T" });
      await write(DOCS.game(entry.id), pack(G)); games++;
    }
    if (live) {
      const entry = P.schedule.find((x) => x.test && x.oppKey === "stonebrook");
      const G = newGame(P, entry); simulate(G, 0.55);
      // cut it off mid third quarter, clock stopped
      G.ev = G.ev.filter((e) => e.q < 3 || (e.q === 3 && e.c > 300000)); G.q = 3; G.clock = { ms: 300000, run: false, at: 0 }; G.status = "live"; G.v = Date.now();
      await write(DOCS.game(entry.id), pack(G)); entry.status = "ready"; P.live = entry.id;
    }
    await saveProg(P);
  }
  return `Loaded the test areas: your rosters, 4 test opponents and ${games} finished test games` + (live ? ". A live test game (vs Stonebrook, 3rd quarter) is up in both test areas." : ".");
}
// Takes the old test items (marked test:true) out of the real programs.
export async function removeTestData() {
  let n = 0;
  for (const p of REAL_PROGS) {
    const P = await loadProg(p);
    const testIds = new Set(P.schedule.filter((x) => x.test).map((x) => x.id));
    n += testIds.size;
    P.roster = P.roster.filter((x) => !x.test);
    for (const [k, o] of Object.entries(P.opps)) if (o.test) delete P.opps[k];
    P.schedule = P.schedule.filter((x) => !x.test);
    if (testIds.has(P.live)) P.live = "";
    await saveProg(P);
  }
  return `Removed ${n} test games, the test players and test opponents.`;
}
