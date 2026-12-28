// Basketball access: the same director PIN as the rest of the Krazo broadcast tools,
// plus share codes per program and role. A coach link opens everything for that
// program (team manager, scorer, graphics, announcer); the other links open one page.
// Viewer pages (overlay, spectator, stats) stay open.
// Like wrestling, this keeps casual visitors out; the database rules are still open.
import { read, write } from "/pt/pt-sync.js";
import { loadAccess, isDirector, signIn, sha, newCode } from "/pt/wrestle/gate.js";
import { DOCS, PROGS, baseProg } from "/pt/hoops/hoops.js";
export { loadAccess, isDirector, signIn, sha, newCode };

export const ROLES = { coach: "Coach", score: "Scorer", gfx: "Graphics director", ann: "Announcer" };
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

export async function loadCodes(p) {
  const d = await read(DOCS.access(p)).catch(() => null);
  return d && d.c_coach ? { coach: d.c_coach, score: d.c_score, gfx: d.c_gfx, ann: d.c_ann } : null;
}
export async function newCodes(p) {
  const c = { coach: newCode(), score: newCode(), gfx: newCode(), ann: newCode() };
  await write(DOCS.access(p), { c_coach: c.coach, c_score: c.score, c_gfx: c.gfx, c_ann: c.ann, v: Date.now() });
  return c;
}
// Which roles this device holds for a program (from a ?k= link now or earlier).
export function heldRoles(p, codes) {
  const k = new URLSearchParams(location.search).get("k");
  const out = new Set();
  for (const r of Object.keys(ROLES)) {
    const c = codes && codes[r]; if (!c) continue;
    if (k === c) ls.set(`krazo-hp-${p}-${r}`, c);
    if (ls.get(`krazo-hp-${p}-${r}`) === c) out.add(r);
  }
  // Coaches signed in on the crew site (krazomedia.com/crew) get the team page (roster, schedule,
  // imports) plus the scorer and clock (score key, set by crew/sso.js), not graphics or announcer.
  if (codes && codes.coach && ls.get(`krazo-hp-${p}-team`) === codes.coach) out.add("team");
  return out;
}
// ---- People: their own name + PIN, with only the pages you give them ----
// hoops-people (pack): { list: [{ id, name, pin: sha(PIN), access: { boys: [roles], girls: [roles] } }] }
// "coach" covers every page for that program. A signed-in person is remembered on the device.
const PKEY = "krazo-hp-person";
let peopleCache = null;
export async function loadPeople(force = false) {
  if (peopleCache && !force) return peopleCache;
  const d = await read(DOCS.people).catch(() => null);
  let x = null; try { x = d && d.json ? JSON.parse(d.json) : null; } catch {}
  peopleCache = (x && x.list) || [];
  return peopleCache;
}
export async function savePeople(list) { peopleCache = list; await write(DOCS.people, { json: JSON.stringify({ list, v: Date.now() }), v: Date.now(), sent: Date.now() }); }
export async function currentPerson() {
  let me = null; try { me = JSON.parse(ls.get(PKEY) || "null"); } catch {}
  if (!me) return null;
  const list = await loadPeople();
  return list.find((x) => x.id === me.id && x.pin === me.pin) || null;
}
export function signOutPerson() { try { localStorage.removeItem(PKEY); } catch {} }
// Director PIN or a person's PIN. Returns "director", the person, or null.
export async function signInAny(A, pin) {
  if (A && (await signIn(A, pin))) return "director";
  const h = await sha(pin), list = await loadPeople(true), me = list.find((x) => x.pin === h);
  if (me) { ls.set(PKEY, JSON.stringify({ id: me.id, pin: me.pin })); return me; }
  return null;
}
const ALL = () => new Set(Object.keys(ROLES));
// Everything this device can open for a program, without asking for a PIN.
export async function access(p) {
  p = baseProg(p);
  const [A, codes, me] = await Promise.all([loadAccess(), loadCodes(p), currentPerson()]);
  if (!A || !A.pin) return { director: true, setup: true, roles: ALL() };
  if (isDirector(A)) return { director: true, roles: ALL() };
  const roles = heldRoles(p, codes);
  if (me) for (const r of (me.access && me.access[p]) || []) roles.add(r);
  if (roles.has("coach")) return { director: false, person: me, coach: true, roles: ALL() };
  return { director: false, person: me, roles };
}
export const can = (acc, role) => acc.director || acc.roles.has("coach") || acc.roles.has(role) || (role === "coach" && acc.roles.has("team"));
// Resolve when the page may be used. Returns { director, coach, roles }.
export async function gate(p, role, title) {
  let acc = await access(p);
  if (acc.setup || can(acc, role)) return { ...acc, coach: acc.director || acc.roles.has("coach") || (role === "coach" && acc.roles.has("team")) };
  const A = await loadAccess();
  for (;;) {
    const who = await pinScreen(A, title || ROLES[role] || "Basketball", PROGS[p].label);
    acc = await access(p);
    if (can(acc, role)) return { ...acc, coach: acc.director || acc.roles.has("coach") };
    toast2(`${who && who.name ? who.name + ", y" : "Y"}ou don't have the ${(ROLES[role] || role).toLowerCase()} page for ${PROGS[p].label.toLowerCase()}. Ask your director.`);
  }
}
function toast2(t) { const e = document.createElement("div"); e.style.cssText = "position:fixed;left:50%;top:20px;transform:translateX(-50%);background:#fff;color:#000;padding:10px 16px;border-radius:999px;font:700 14px -apple-system,Arial;z-index:100000;max-width:90vw;text-align:center"; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 4500); }
function pinScreen(A, title, sub) {
  return new Promise((done) => {
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0c0c0f;color:#fff;display:flex;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,Helvetica,Arial,sans-serif";
    d.innerHTML = `<form style="width:100%;max-width:360px;text-align:center">
      <img src="/pt/krazo.png" alt="Krazo Media" style="height:46px;margin-bottom:18px">
      <div style="font:400 30px Anton,Impact,sans-serif;text-transform:uppercase">${title}</div>
      <div style="color:#9a9aa3;margin:6px 0 4px">${sub}</div>
      <div style="color:#9a9aa3;margin:4px 0 18px;font-size:15px">Enter your PIN, or open the link your director or coach sent you.</div>
      <input type="password" inputmode="numeric" autocomplete="current-password" placeholder="Your PIN" style="width:100%;font-size:22px;padding:14px;border-radius:12px;border:1px solid #34343c;background:#17171c;color:#fff;text-align:center;letter-spacing:.3em">
      <button style="width:100%;margin-top:12px;font-size:18px;font-weight:700;padding:14px;border-radius:12px;border:0;background:#ED1C24;color:#fff">Sign in</button>
      <div class="m" style="color:#ff9a9a;margin-top:10px;min-height:20px"></div>
      <a href="/pt/hoops/public.html" style="color:#9a9aa3;font-size:14px">Just watching? Live scores →</a></form>`;
    document.body.appendChild(d);
    const f = d.querySelector("form"), i = d.querySelector("input");
    setTimeout(() => i.focus(), 50);
    f.onsubmit = async (e) => { e.preventDefault(); const who = await signInAny(A, i.value.trim()); if (who) { d.remove(); done(who); } else { d.querySelector(".m").textContent = "That PIN didn't match."; i.select(); } };
  });
}

// Every link for one program. Pages follow the program's live game, so these stay the same all season.
export function hoopsLinks(p, codes = {}, { crewOnly = false } = {}) {
  const B = location.origin + "/pt/hoops/", k = (r) => (codes[r] ? "&k=" + codes[r] : "");
  const L = [
    { id: "coach", title: "Coach", who: "Roster, schedule, stats, brand and every game page for " + PROGS[p].label.toLowerCase(), url: B + "index.html?p=" + p + k("coach"), crew: true },
    { id: "score", title: "Scorer", who: "iPad at the table · score and stats for the live game", url: B + "score.html?p=" + p + k("score"), crew: true },
    { id: "gfx", title: "Graphics director", who: "Phone, iPad or laptop · what's on the stream", url: B + "graphics.html?p=" + p + k("gfx"), crew: true },
    { id: "remote", title: "Graphics · phone", who: "Condensed graphics remote: cards, player cards, auto graphics", url: B + "remote.html?p=" + p + k("gfx"), crew: true },
    { id: "clock", title: "Clock · phone", who: "A second person runs the game clock", url: B + "clock.html?p=" + p + k("score"), crew: true },
    { id: "ann", title: "Announcer", who: "Phone: player stat lines + graphics · iPad/laptop: also season notes. Any number of announcers can use it", url: B + "announcer.html?p=" + p + k("ann"), crew: true },
    { id: "fan", title: "Fan view", view: true, who: "Fans and parents · the live game's score, box score and play by play", url: B + "live.html?p=" + p },
    { id: "ovl", title: "PT overlay", view: true, who: "Production Truck · HTML Embed, full screen", url: B + "overlay.html?p=" + p, noqr: true },
    { id: "stats", title: "Season stats", view: true, who: "Roster stats, game log, box scores, exports", url: B + "stats.html?p=" + p },
  ];
  return crewOnly ? L.filter((x) => x.crew) : L;
}
