// Basketball access: the same director PIN as the rest of the Krazo broadcast tools,
// plus share codes per program and role. A coach link opens everything for that
// program (team manager, scorer, graphics, announcer); the other links open one page.
// Viewer pages (overlay, spectator, stats) stay open.
// Like wrestling, this keeps casual visitors out; the database rules are still open.
import { read, write } from "/pt/pt-sync.js";
import { loadAccess, isDirector, signIn, sha, newCode } from "/pt/wrestle/gate.js";
import { DOCS, PROGS } from "/pt/hoops/hoops.js";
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
  return out;
}
// Resolve when the page may be used. Returns { director, coach, roles }.
export async function gate(p, role, title) {
  const [A, codes] = await Promise.all([loadAccess(), loadCodes(p)]);
  if (!A || !A.pin) return { director: true, setup: true, roles: new Set(Object.keys(ROLES)) };
  const roles = heldRoles(p, codes);
  if (isDirector(A)) return { director: true, coach: true, roles: new Set(Object.keys(ROLES)) };
  if (roles.has("coach") || roles.has(role)) return { director: false, coach: roles.has("coach"), roles };
  await pinScreen(A, title || ROLES[role] || "Basketball", PROGS[p].label);
  return { director: true, coach: true, roles: new Set(Object.keys(ROLES)) };
}
function pinScreen(A, title, sub) {
  return new Promise((done) => {
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0c0c0f;color:#fff;display:flex;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,Helvetica,Arial,sans-serif";
    d.innerHTML = `<form style="width:100%;max-width:360px;text-align:center">
      <img src="/pt/krazo.png" alt="Krazo Media" style="height:46px;margin-bottom:18px">
      <div style="font:400 30px Anton,Impact,sans-serif;text-transform:uppercase">${title}</div>
      <div style="color:#9a9aa3;margin:6px 0 4px">${sub}</div>
      <div style="color:#9a9aa3;margin:4px 0 18px;font-size:15px">Open the link your director or coach sent you, or enter the director PIN.</div>
      <input type="password" inputmode="numeric" autocomplete="current-password" placeholder="Director PIN" style="width:100%;font-size:22px;padding:14px;border-radius:12px;border:1px solid #34343c;background:#17171c;color:#fff;text-align:center;letter-spacing:.3em">
      <button style="width:100%;margin-top:12px;font-size:18px;font-weight:700;padding:14px;border-radius:12px;border:0;background:#ED1C24;color:#fff">Sign in</button>
      <div class="m" style="color:#ff9a9a;margin-top:10px;min-height:20px"></div></form>`;
    document.body.appendChild(d);
    const f = d.querySelector("form"), i = d.querySelector("input");
    setTimeout(() => i.focus(), 50);
    f.onsubmit = async (e) => { e.preventDefault(); if (await signIn(A, i.value.trim())) { d.remove(); done(); } else { d.querySelector(".m").textContent = "That PIN didn't match."; i.select(); } };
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
    { id: "ann", title: "Announcer 1", who: "Condensed box score, season numbers, send graphics", url: B + "announcer.html?p=" + p + k("ann"), crew: true },
    { id: "ann2", title: "Announcer 2", who: "Same view, sends on its own channel", url: B + "announcer.html?p=" + p + "&a=2" + k("ann"), crew: true },
    { id: "ann3", title: "Announcer 3", who: "Same view, sends on its own channel", url: B + "announcer.html?p=" + p + "&a=3" + k("ann"), crew: true },
    { id: "ann4", title: "Announcer 4", who: "Same view, sends on its own channel", url: B + "announcer.html?p=" + p + "&a=4" + k("ann"), crew: true },
    { id: "fan", title: "Spectator", view: true, who: "Fans and parents · live score and box score", url: B + "live.html?p=" + p },
    { id: "ovl", title: "PT overlay", view: true, who: "Production Truck · HTML Embed, full screen", url: B + "overlay.html?p=" + p, noqr: true },
    { id: "stats", title: "Season stats", view: true, who: "Roster stats, game log, box scores, exports", url: B + "stats.html?p=" + p },
  ];
  return crewOnly ? L.filter((x) => x.crew) : L;
}
