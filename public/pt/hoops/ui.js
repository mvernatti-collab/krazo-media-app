// Shared helpers for the basketball app pages (not the overlay).
import { listen, DOCS, unpack, fillProg, progOk, fillGfx, makeSkew, parseScoreLink } from "/pt/hoops/hoops.js";

export const $ = (id) => document.getElementById(id);
export const QS = new URLSearchParams(location.search);
export const urlProg = () => progOk(QS.get("p"));
export function toast(t, ms = 1800) {
  let e = $("toast"); if (!e) { e = document.createElement("div"); e.id = "toast"; e.className = "toast"; document.body.appendChild(e); }
  e.textContent = t; e.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => (e.style.display = "none"), ms);
}
export const busy = (b, on) => { if (!b) return; b.disabled = on; b.style.opacity = on ? ".5" : "1"; };

// Follow a program and its live game (or a fixed ?g= game).
// on.prog(P), on.game(G, D?) , on.gfx(g), on.ann(a), on.sl(SL), on.gameId(id)
export function follow(p, on = {}, opts = {}) {
  const fixed = QS.get("g") || "";
  let gid = null, stops = [];
  const skew = makeSkew();
  let slStop = null;
  const stopAll = () => { stops.forEach((s) => s.then((f) => f && f())); stops = []; if (slStop) slStop.then((f) => f && f()); slStop = null; };
  const watch = (id, slCode) => {
    stopAll(); gid = id; on.gameId && on.gameId(id);
    if (!id) { on.game && on.game(null); return; }
    let lastV = 0, slNow = "";
    stops.push(listen(DOCS.game(id), (d) => {
      if (id !== gid) return; if (d) skew.see(d.sent);
      const G = unpack(d); if (G && G.v && G.v < lastV) return; if (G) lastV = G.v;
      on.game && on.game(G, skew);
      const want = G && G.src === "scorelink" && G.sl ? G.sl : "";
      if (want !== slNow && on.sl) { slNow = want; if (slStop) slStop.then((f) => f && f()); slStop = want ? listen("scorelink-live-" + want, (x) => on.sl(parseScoreLink(x)), () => {}, 1000, { backup: opts.backup }) : null; if (!want) on.sl(null); }
    }, (st) => on.link && on.link(st), opts.poll || 1000, { backup: opts.backup }));
    if (on.gfx) { let gv = 0; stops.push(listen(DOCS.gfx(id), (d) => { const g = unpack(d); if (g && g.v && g.v < gv) return; if (g) gv = g.v; on.gfx(fillGfx(g)); }, () => {}, opts.poll || 1000, { backup: opts.backup })); }
    if (on.ann) stops.push(listen(DOCS.ann(id), (d) => on.ann(unpack(d)), () => {}, opts.poll || 1000, { backup: opts.backup }));
  };
  listen(DOCS.prog(p), (d) => {
    const P = fillProg(unpack(d), p); on.prog && on.prog(P);
    const want = fixed || P.live || "";
    if (want !== gid) watch(want);
  }, () => {}, opts.progPoll || 4000, { backup: opts.backup });
  return { skew, current: () => gid };
}

export const HEAD = (title, p, extra = "") => `<header class="top"><a href="/pt/hoops/index.html?p=${p}"><img src="/pt/krazo.png" alt="Krazo Media"></a><div class="H tt">${title}</div><div class="sp"></div>${extra}<button class="ghost sm" data-theme-toggle title="Light or dark screen">◐</button></header>`;

// ---- light / dark (saved per device; "auto" follows the device setting) ----
export function themeMode() { try { return localStorage.getItem("krazo-hoops-theme") || "dark"; } catch { return "dark"; } }
export function applyTheme() {
  const m = themeMode(), light = m === "light" || (m === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
  document.documentElement.classList.toggle("light", light);
  const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = light ? "#f4f4f6" : "#0c0c0f";
}
export function setTheme(m) { try { localStorage.setItem("krazo-hoops-theme", m); } catch {} applyTheme(); toast(m === "light" ? "Light screen" : m === "auto" ? "Matching this device" : "Dark screen", 1200); }
applyTheme();
try { matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyTheme); } catch {}
document.addEventListener("click", (e) => { if (e.target.closest("[data-theme-toggle]")) setTheme(document.documentElement.classList.contains("light") ? "dark" : "light"); });
