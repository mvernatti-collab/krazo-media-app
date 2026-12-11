// Shared helpers for the basketball app pages (not the overlay).
import { listen, DOCS, unpack, fillProg, progOk, fillGfx, makeSkew, parseScoreLink, slCode, PROGS, isTestProg, baseProg } from "/pt/hoops/hoops.js";

export const $ = (id) => document.getElementById(id);
export const QS = new URLSearchParams(location.search);
export const urlProg = () => progOk(QS.get("p"));
// Test area pages wear a yellow strip so nobody mistakes them for the real thing.
if (isTestProg(QS.get("p")) && !/overlay\.html$/.test(location.pathname)) {
  const put = () => {
    if (document.getElementById("testStrip")) return;
    const d = document.createElement("div"); d.id = "testStrip";
    d.style.cssText = "position:sticky;top:0;z-index:8000;background:#f2c200;color:#111;font:800 13px -apple-system,Helvetica,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;text-align:center;padding:5px 8px";
    const real = location.pathname + "?" + new URLSearchParams([...QS].map(([k, v]) => [k, k === "p" ? baseProg(v) : v]));
    d.innerHTML = `🧪 Test area · nothing here touches real games or stats · <a href="${real}" style="color:#111">go to the real ${PROGS[baseProg(QS.get("p"))].short.toLowerCase()} page</a>`;
    document.body.prepend(d);
  };
  if (document.body) put(); else document.addEventListener("DOMContentLoaded", put);
}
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
  const gsk = makeSkew();
  const sk0 = { off: () => 0, evOff: () => gsk.off(), see() {} };
  let slStop = null;
  const stopAll = () => { stops.forEach((s) => s.then((f) => f && f())); stops = []; if (slStop) slStop.then((f) => f && f()); slStop = null; };
  // Clock times are written in the sender's clock. Every game handed to a page has its
  // clock moved into this device's time, so pages read it with no correction (skew.off() = 0).
  // skew.evOff() is the scorer's offset, for judging how old a play is.
  const csk = makeSkew(); let CK = null, lastG = null;
  const local = (G) => {
    if (!G) return G;
    const g = { ...G };
    if (g.clock) g.clock = { ...g.clock, at: g.clock.run ? g.clock.at + gsk.off() : g.clock.at };
    if (g.shot) g.shot = { ...g.shot, at: g.shot.run ? g.shot.at + gsk.off() : g.shot.at };
    if (CK && (CK.cv || 0) > (g.cv || 0)) {
      g.clock = { ms: CK.ms, run: !!CK.run, at: CK.run ? CK.at + csk.off() : 0 }; g.q = CK.q || g.q; g.cv = CK.cv;
      if (CK.sms !== undefined) g.shot = { ms: CK.sms, run: !!CK.srun, at: CK.srun ? CK.sat + csk.off() : 0 };
    }
    return g;
  };
  // Board data: when it arrived here, roughly how long it took (lowest transit seen in the last
  // minute counts as "fast", anything above that is delay), and whether the clock is running
  // when the template doesn't say (it is if it went down since the last update).
  let slPrev = null, slBase = null, slBaseAt = 0;
  const slStamp = (r) => {
    if (!r) return r;
    const now = Date.now(); r.rx = now;
    if (r.sent) { const d = now - r.sent; if (slBase === null || d < slBase || now - slBaseAt > 60000) { slBase = d; slBaseAt = now; } r.lag = Math.min(1500, d - slBase) + 150; } else r.lag = 250;
    if (r.run === null && r.clock !== null && slPrev && slPrev.clock !== null && slPrev.q === r.q) r.run = r.clock < slPrev.clock ? true : r.clock > slPrev.clock ? false : now - slPrev.rx > 1500 ? false : slPrev.run;
    if (r.clock === 0) r.run = false; // nothing left to run
    slPrev = r; return r;
  };
  const watch = (id) => {
    stopAll(); gid = id; on.gameId && on.gameId(id); CK = null; lastG = null;
    if (!id) { on.game && on.game(null); return; }
    let lastV = 0, slNow = "";
    stops.push(listen(DOCS.clock(id), (d) => { if (id !== gid || !d) return; csk.see(d.sent); if (CK && d.cv <= CK.cv) return; CK = d; if (lastG && on.game) on.game(local(lastG), sk0); }, () => {}, opts.poll || 1000, { backup: opts.backup }));
    stops.push(listen(DOCS.game(id), (d) => {
      if (id !== gid) return; if (d) gsk.see(d.sent);
      const G = unpack(d); if (G && G.v && G.v < lastV) return; if (G) lastV = G.v;
      lastG = G;
      on.game && on.game(local(G), sk0);
      const want = G && G.src === "scorelink" ? slCode(G, p) : "";
      // rx = when this device got it, so a relay laptop with a wrong clock can't look "quiet"
      if (want !== slNow && on.sl) { slNow = want; if (slStop) slStop.then((f) => f && f()); slStop = want ? listen("scorelink-live-" + want, (x) => on.sl(slStamp(parseScoreLink(x))), () => {}, 500, { backup: opts.backup }) : null; if (!want) on.sl(null); }
    }, (st) => on.link && on.link(st), opts.poll || 1000, { backup: opts.backup }));
    if (on.gfx) { let gv = 0; stops.push(listen(DOCS.gfx(id), (d) => { const g = unpack(d); if (g && g.v && g.v < gv) return; if (g) gv = g.v; on.gfx(fillGfx(g)); }, () => {}, opts.poll || 1000, { backup: opts.backup })); }
    // announcers 1-4 each send from their own doc so two phones never overwrite each other
    if (on.ann) for (const slot of [1, 2, 3, 4]) stops.push(listen(DOCS.ann(id, slot), (d) => on.ann(unpack(d), slot), () => {}, slot === 1 ? opts.poll || 1000 : (opts.poll || 1000) + 500, { backup: opts.backup }));
  };
  listen(DOCS.prog(p), (d) => {
    const P = fillProg(unpack(d), p); on.prog && on.prog(P);
    const want = fixed || P.live || "";
    if (want !== gid) watch(want);
  }, () => {}, opts.progPoll || 4000, { backup: opts.backup });
  return { skew: sk0, current: () => gid };
}

export const HEAD = (title, p, extra = "", page = "") => `<header class="top"><a href="/pt/hoops/index.html?p=${p}"><img src="/pt/krazo.png" alt="Krazo Media"></a><div class="H tt">${title}</div><div class="sp"></div>${extra}<button class="ghost sm" data-theme-toggle title="Light or dark screen">◐</button><button class="sm" data-nav="${page}" title="Go to another page">☰ Pages</button></header>`;

// A stable id for this device (scorer presence, announcer channels).
export function deviceId() { try { let d = localStorage.getItem("krazo-hoops-dev"); if (!d) { d = "d" + Math.random().toString(36).slice(2, 10); localStorage.setItem("krazo-hoops-dev", d); } return d; } catch { return "d-anon"; } }
export async function deviceName() {
  try { const { currentPerson, loadAccess, isDirector } = await import("/pt/hoops/access.js"); const me = await currentPerson(); if (me) return me.name; const A = await loadAccess(); const n = localStorage.getItem("krazo-hoops-devname"); if (n) return n; if (isDirector(A)) return "Director"; } catch {}
  return localStorage.getItem("krazo-hoops-devname") || "";
}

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

// ---- One menu on every page: where to go, here or in a new window ----
// Shows only the pages this device can open (director, person or crew link).
export const PAGES = [
  { id: "home", t: "Basketball home", d: "Programs, live games, crew links", url: (p) => `/pt/hoops/index.html?p=${p}`, size: [1100, 900] },
  { id: "score", t: "Scorer", d: "iPad scoring", need: "score", url: (p) => `/pt/hoops/score.html?p=${p}`, size: [1180, 820] },
  { id: "clock", t: "Clock", d: "Phone clock operator", need: "score", url: (p) => `/pt/hoops/clock.html?p=${p}`, size: [420, 860] },
  { id: "gfx", t: "Graphics", d: "Full graphics desk", need: "gfx", url: (p) => `/pt/hoops/graphics.html?p=${p}`, size: [1300, 900] },
  { id: "remote", t: "Phone graphics", d: "Condensed graphics remote", need: "gfx", url: (p) => `/pt/hoops/remote.html?p=${p}`, size: [420, 900] },
  { id: "ann", t: "Announcer", d: "Player stat lines, graphics, season notes", need: "ann", url: (p) => `/pt/hoops/announcer.html?p=${p}`, size: [520, 900] },
  { id: "look", t: "Scorebug look", d: "Set the scorebug colors, font, spot and size before game day", need: "gfx", url: (p) => `/pt/hoops/look.html?p=${p}`, size: [1300, 900] },
  { id: "team", t: "Team manager", d: "Roster, schedule, opponents, brand, sponsors", need: "coach", url: (p) => `/pt/hoops/team.html?p=${p}`, size: [1200, 900] },
  { id: "live", t: "Fan view", d: "One game: live score, box score, play by play", url: (p) => `/pt/hoops/live.html?p=${p}`, size: [430, 900] },
  { id: "stats", t: "Season stats", d: "Players, games, exports", url: (p) => `/pt/hoops/stats.html?p=${p}`, size: [1200, 900] },
  { id: "public", t: "Public scores page", d: "Front door for fans: every live and past game", url: () => `/pt/hoops/public.html`, size: [500, 900] },
  { id: "overlay", t: "PT overlay link", d: "Copy for Production Truck", need: "gfx", url: (p) => `/pt/hoops/overlay.html?p=${p}`, copy: true },
  { id: "hub", t: "Broadcast Hub", d: "Wrestling, Press Row, tools", need: "director", url: () => `/pt/hub.html`, size: [1200, 900] },
  { id: "wstats", t: "Wrestling stats", d: "Wrestling records and dual sheet imports", url: () => `/pt/wrestle/stats.html`, size: [1300, 900] },
];
export function openWindow(url, id, size = [1100, 900]) {
  const w = window.open(url, "krazo-" + id, `popup=yes,width=${size[0]},height=${size[1]}`);
  if (!w) location.href = url; else try { w.focus(); } catch {}
}
const NAV_CSS = `.knav{position:fixed;inset:0;z-index:9000;background:#0008;display:flex;justify-content:flex-end}
.knav .pn{width:min(380px,92vw);height:100%;overflow-y:auto;background:var(--card);border-left:1px solid var(--line);padding:max(12px,env(safe-area-inset-top)) 12px 20px;color:var(--fg);font-family:-apple-system,Helvetica,Arial,sans-serif}
.knav .hd{display:flex;align-items:center;gap:8px;margin-bottom:10px}.knav .hd b{flex:1;font:400 24px Anton,Impact;text-transform:uppercase}
.knav .sg{display:flex;border:1px solid var(--btnline);border-radius:10px;overflow:hidden;margin-bottom:10px}.knav .sg button{flex:1;border:0;border-radius:0;background:transparent;padding:10px;font-weight:700}.knav .sg button.on{background:var(--fg);color:var(--bg)}
.knav .it{display:flex;align-items:center;gap:6px;padding:8px 0;border-top:1px solid var(--line)}
.knav .it a{flex:1;color:var(--fg);text-decoration:none;min-width:0}.knav .it a b{display:block;font-size:15px}.knav .it a span{font-size:12px;color:var(--mute)}
.knav .it.cur a b{color:var(--red)}
.knav .it button{padding:8px 11px;font-size:14px}
.knav .ft{margin-top:14px;font-size:13px;color:var(--mute);display:flex;gap:8px;align-items:center;flex-wrap:wrap}`;
export async function openNav(cur = "") {
  if (!document.getElementById("knavCss")) document.head.insertAdjacentHTML("beforeend", `<style id="knavCss">${NAV_CSS}</style>`);
  const { access, currentPerson, signOutPerson } = await import("/pt/hoops/access.js");
  const { signOut } = await import("/pt/wrestle/gate.js");
  const { PROGS } = await import("/pt/hoops/hoops.js");
  let p = QS.get("p") && PROGS[QS.get("p")] ? QS.get("p") : "boys";
  const box = document.createElement("div"); box.className = "knav"; document.body.appendChild(box);
  const close = () => box.remove();
  box.onclick = (e) => { if (e.target === box) close(); };
  const draw = async () => {
    const acc = await access(p), me = await currentPerson();
    const ok = (pg) => !pg.need || (pg.need === "director" ? acc.director : acc.director || acc.roles.has("coach") || acc.roles.has(pg.need));
    const items = PAGES.filter(ok);
    box.innerHTML = `<div class="pn"><div class="hd"><b>Go to</b><button class="ghost sm" data-x>✕</button></div>
      <div class="sg">${Object.entries(PROGS).map(([k, v]) => `<button data-p="${k}" class="${k === p ? "on" : ""}">${v.short}</button>`).join("")}</div>
      ${items.map((pg) => `<div class="it ${pg.id === cur ? "cur" : ""}"><a href="${pg.url(p)}" ${pg.copy ? `data-copy="${location.origin + pg.url(p)}"` : ""}><b>${pg.t}</b><span>${pg.d}</span></a>
        ${pg.copy ? `<button class="sm" data-copy="${location.origin + pg.url(p)}">Copy</button>` : pg.slots ? [1, 2, 3, 4].map((a) => `<button class="sm ghost" data-win="${pg.id}" data-a="${a}" title="Announcer ${a} in a new window">↗${a}</button>`).join("") : `<button class="sm ghost" data-win="${pg.id}" title="Open in a new window">↗</button>`}</div>`).join("")}
      <div class="ft">${acc.director ? "Signed in as director" : me ? "Signed in as " + me.name : acc.roles.size ? "Crew link" : "Viewing"}
        ${acc.director || me ? `<button class="sm ghost" data-out>Sign out</button>` : `<a href="/pt/hoops/index.html" style="color:var(--fg)">Sign in</a>`}
        <button class="sm ghost" data-theme-toggle>◐ Light / dark</button></div></div>`;
  };
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("button,a"); if (!b) return;
    if (b.dataset.x !== undefined) return close();
    if (b.dataset.p) { p = b.dataset.p; return draw(); }
    if (b.dataset.copy) { e.preventDefault(); try { await navigator.clipboard.writeText(b.dataset.copy); toast("Copied"); } catch { prompt("Copy this link:", b.dataset.copy); } return; }
    if (b.dataset.win) { e.preventDefault(); const pg = PAGES.find((x) => x.id === b.dataset.win); openWindow(pg.url(p, +b.dataset.a || 1), pg.id + (b.dataset.a || "") + p, pg.size); return close(); }
    if (b.dataset.out !== undefined) { signOutPerson(); signOut(); location.href = "/pt/hoops/index.html"; }
  });
  draw();
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-nav]"); if (b) { e.preventDefault(); openNav(b.dataset.nav || ""); } });
