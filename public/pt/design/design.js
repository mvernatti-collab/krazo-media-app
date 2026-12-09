import { ink } from "/pt/ink.js";
// Krazo graphics designs: the shared format and the renderer.
//
// A design is a whole graphics package: a palette + fonts, and a set of graphics
// (basketball scorebug, wrestling scorebug, lower third, pop-up, full-screen card frame).
// Each graphic is a list of elements placed on the 1920x1080 stage:
//   box   rectangle: fill (or 2-colour gradient), corner radius, border, skew, shadow
//   text  text with {placeholders} filled from live data, auto-shrinks to fit its box
//   img   uploaded picture, or a bound logo ({t1.logo})
//   pips  a row of dots/bars for a count (timeouts, fouls)
//   slot  (card only) where the full-screen card's stats go
// Colours can be "#hex", "$acc" (palette) or "@t1.color" (from the game).
// Elements can be shown only when a value is set: show "t1.bonus" or "!final".
//
// Loaded by Production Truck's overlay too: no ?. or ?? in this file.
import { read, write, listen } from "/pt/pt-sync.js";

export const W = 1920, H = 1080;
export const DOC_INDEX = "design-index";
export const docOf = (id) => "design-" + id;
export const pack = (s) => ({ json: JSON.stringify(s), v: s.v || Date.now(), sent: Date.now() });
export const unpack = (d) => { if (!d || !d.json) return null; try { return JSON.parse(d.json); } catch (e) { return null; } };
export const uid = (n) => { const a = "abcdefghjkmnpqrstuvwxyz23456789"; let s = ""; const r = crypto.getRandomValues(new Uint8Array(n || 8)); for (let i = 0; i < r.length; i++) s += a[r[i] % 31]; return s; };

export const FONTS = ["Anton", "Oswald", "Bebas Neue", "Teko", "Barlow Condensed", "Big Shoulders Display", "Saira Condensed", "Roboto Condensed", "Archivo Black", "Montserrat", "Inter"];
export const FONT_CSS = "https://fonts.googleapis.com/css2?family=Anton&family=Oswald:wght@400;500;700&family=Bebas+Neue&family=Teko:wght@400;500;700&family=Barlow+Condensed:wght@500;700;800&family=Big+Shoulders+Display:wght@700;900&family=Saira+Condensed:wght@500;700;800&family=Roboto+Condensed:wght@400;700&family=Archivo+Black&family=Montserrat:wght@500;700;800&family=Inter:wght@500;700;800&display=swap";
export function loadFonts() {
  if (document.getElementById("dsg-fonts")) return;
  const l = document.createElement("link"); l.id = "dsg-fonts"; l.rel = "stylesheet"; l.href = FONT_CSS; document.head.appendChild(l);
}

// Which graphics a design has, what they're for, and what data each one can show.
export const GRAPHICS = [
  { id: "hbug", label: "Basketball scorebug", sport: "hoops" },
  { id: "wbug", label: "Wrestling scorebug", sport: "wrestle" },
  { id: "lt", label: "Lower third", sport: "" },
  { id: "pop", label: "Pop-up", sport: "" },
  { id: "card", label: "Full-screen card", sport: "" },
];
const TEAM = (n) => [[`t${n}.name`, `Team ${n} name`], [`t${n}.short`, `Team ${n} short`], [`t${n}.mascot`, `Team ${n} mascot`], [`t${n}.score`, `Team ${n} score`], [`t${n}.record`, `Team ${n} record`]];
export const FIELDS = {
  hbug: [].concat(TEAM(1), TEAM(2), [["t1.fouls", "Team 1 fouls"], ["t2.fouls", "Team 2 fouls"], ["t1.timeouts", "Team 1 timeouts left"], ["t2.timeouts", "Team 2 timeouts left"], ["t1.bonusTx", "Team 1 BONUS"], ["t2.bonusTx", "Team 2 BONUS"], ["t1.possTx", "Team 1 possession arrow"], ["t2.possTx", "Team 2 possession arrow"], ["period", "Quarter"], ["clock", "Clock"], ["shot", "Shot clock"], ["status", "FINAL"], ["title", "Game title"], ["level", "Level (Varsity, JV)"]]),
  wbug: [].concat(TEAM(1), TEAM(2), [["w1.name", "Wrestler 1"], ["w2.name", "Wrestler 2"], ["w1.score", "Wrestler 1 points"], ["w2.score", "Wrestler 2 points"], ["w1.topTx", "Wrestler 1 TOP"], ["w2.topTx", "Wrestler 2 TOP"], ["weight", "Weight (126 LBS)"], ["wtNum", "Weight number"], ["match", "Match 4 of 14"], ["period", "Period"], ["clock", "Clock"], ["label", "Mat label"]]),
  lt: [["lt.tag", "Tag line"], ["lt.title", "Title"], ["lt.sub", "Second line"], ["lt.num", "Jersey number"], ["lt.s1", "Stat 1"], ["lt.s1k", "Stat 1 label"], ["lt.s2", "Stat 2"], ["lt.s2k", "Stat 2 label"], ["lt.s3", "Stat 3"], ["lt.s3k", "Stat 3 label"]],
  pop: [["pop.text", "Pop-up text"], ["pop.value", "Pop-up value"]],
  card: [["card.title", "Card title"], ["card.sub", "Card subtitle"], ["t1.name", "Team 1 name"], ["t2.name", "Team 2 name"], ["t1.score", "Team 1 score"], ["t2.score", "Team 2 score"], ["handle", "Broadcast credit"]],
};
export const COLOR_FIELDS = { hbug: [["t1.color", "Team 1 color"], ["t2.color", "Team 2 color"]], wbug: [["t1.color", "Team 1 color"], ["t2.color", "Team 2 color"], ["w1.color", "Wrestler 1 band"], ["w2.color", "Wrestler 2 band"]], lt: [["lt.color", "Team color"]], pop: [["pop.color", "Team color"]], card: [["t1.color", "Team 1 color"], ["t2.color", "Team 2 color"]] };
export const IMG_FIELDS = { hbug: [["t1.logo", "Team 1 logo"], ["t2.logo", "Team 2 logo"]], wbug: [["t1.logo", "Team 1 logo"], ["t2.logo", "Team 2 logo"]], lt: [["lt.logo", "Team logo"]], pop: [], card: [["t1.logo", "Team 1 logo"], ["t2.logo", "Team 2 logo"]] };
export const COUNT_FIELDS = { hbug: [["t1.timeouts", "Team 1 timeouts left"], ["t2.timeouts", "Team 2 timeouts left"], ["t1.fouls", "Team 1 fouls"], ["t2.fouls", "Team 2 fouls"]], wbug: [], lt: [], pop: [], card: [] };
export const SHOW_FIELDS = { hbug: [["t1.bonus", "Team 1 in the bonus"], ["t2.bonus", "Team 2 in the bonus"], ["t1.poss", "Team 1 has the arrow"], ["t2.poss", "Team 2 has the arrow"], ["shot", "Shot clock on"], ["final", "Game is final"], ["!final", "Game not final"], ["t1.logo", "Team 1 has a logo"], ["t2.logo", "Team 2 has a logo"], ["!t1.logo", "Team 1 has no logo"], ["!t2.logo", "Team 2 has no logo"]], wbug: [["w1.top", "Wrestler 1 on top"], ["w2.top", "Wrestler 2 on top"], ["label", "Mat label set"], ["t1.logo", "Team 1 has a logo"], ["t2.logo", "Team 2 has a logo"], ["!t1.logo", "Team 1 has no logo"], ["!t2.logo", "Team 2 has no logo"]], lt: [["lt.num", "Has a jersey number"], ["!lt.num", "No jersey number"], ["lt.tag", "Has a tag line"], ["lt.s1", "Has stats"], ["lt.logo", "Has a logo"], ["lt.color", "Is a team graphic"]], pop: [["pop.value", "Has a value"]], card: [] };

export function sample(gid) {
  const t = { t1: { name: "Ozark", short: "OZK", mascot: "Tigers", score: 42, record: "5-1", color: "#ED1C24", logo: "/pt/wrestle/img/ozark-paw.png", fouls: 4, timeouts: 3, bonus: false, bonusTx: "", poss: true, possTx: "◀" },
    t2: { name: "Capital City", short: "CAP", mascot: "Cavaliers", score: 38, record: "3-2", color: "#1F4FA0", logo: "", fouls: 6, timeouts: 2, bonus: true, bonusTx: "BONUS", poss: false, possTx: "" } };
  const base = Object.assign({}, t, { period: "Q3", clock: "5:42", shot: "19", status: "", final: false, title: "", level: "Varsity", handle: "A Krazo Media broadcast" });
  if (gid === "wbug") return Object.assign({}, base, { t1: Object.assign({}, t.t1, { score: 21 }), t2: Object.assign({}, t.t2, { score: 15 }), w1: { name: "Carter York", score: 5, color: "#E0262B", top: true, topTx: "TOP" }, w2: { name: "Sam Ellis", score: 2, color: "#1E9E4A", top: false, topTx: "" }, weight: "126 LBS", wtNum: "126", match: "Match 4 of 14", period: "P2", clock: "1:18", label: "" });
  if (gid === "lt") return Object.assign({}, base, { lt: { tag: "Career high", title: "#23 Jordan Ellis", sub: "Ozark · Senior · Guard", num: "23", color: "#ED1C24", logo: "/pt/wrestle/img/ozark-paw.png", s1: 18, s1k: "PTS", s2: 6, s2k: "REB", s3: 4, s3k: "AST" } });
  if (gid === "pop") return Object.assign({}, base, { pop: { text: "#23 Ellis · 3 points", value: "18 PTS", color: "#ED1C24" } });
  if (gid === "card") return Object.assign({}, base, { card: { title: "Team stats", sub: "Q3 · 5:42" } });
  return base;
}

// ---- reading values ----
export function get(data, key) {
  if (!key) return "";
  const parts = String(key).split(".");
  let v = data;
  for (let i = 0; i < parts.length; i++) { if (v === null || v === undefined) return ""; v = v[parts[i]]; }
  return v === null || v === undefined ? "" : v;
}
const truthy = (v) => !(v === "" || v === false || v === 0 || v === "0" || v === null || v === undefined);
export function shown(el, data) {
  if (el.hide) return false;
  if (!el.show) return true;
  const neg = el.show.charAt(0) === "!", v = get(data, neg ? el.show.slice(1) : el.show);
  return neg ? !truthy(v) : truthy(v);
}
export function fill(tpl, data) { return String(tpl === null || tpl === undefined ? "" : tpl).replace(/\{([a-zA-Z0-9_.]+)\}/g, function (m, k) { return get(data, k); }); }
export function color(c, pal, data) {
  if (!c) return "transparent";
  if (c.charAt(0) === "$") return (pal && pal[c.slice(1)]) || "#000";
  if (c.charAt(0) === "@") { const v = get(data, c.slice(1)); return v || "#444"; }
  return c;
}
export const PAL0 = { dark: "#0d0d10", mid: "#17171c", lite: "#24242b", text: "#ffffff", sub: "#b9b9c2", acc: "#ED1C24", font: "Anton", font2: "Barlow Condensed" };
export const pal = (d) => Object.assign({}, PAL0, (d && d.pal) || {});
const fontOf = (f, P) => (!f || f === "$font" ? P.font : f === "$font2" ? P.font2 : f);

// The rectangle that holds every element of a graphic (for slide-ins and thumbnails).
export function bbox(g) {
  const els = (g && g.els) || [];
  if (!els.length) return { x: 0, y: 0, w: 10, h: 10 };
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  els.forEach(function (e) { if (e.hide) return; x0 = Math.min(x0, e.x); y0 = Math.min(y0, e.y); x1 = Math.max(x1, e.x + e.w); y1 = Math.max(y1, e.y + e.h); });
  if (x0 > x1) return { x: 0, y: 0, w: 10, h: 10 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// Uploaded pictures are stored as their own docs ("doc:<key>"), shared with the basketball pages.
const imgCache = {};
export function imgRef(ref) {
  if (!ref) return Promise.resolve("");
  if (ref.indexOf("doc:") !== 0) return Promise.resolve(ref);
  const k = ref.slice(4).split("?")[0];
  if (!imgCache[k]) imgCache[k] = read("hoops-img-" + k).then(function (d) { return (d && d.img) || ""; }).catch(function () { delete imgCache[k]; return ""; });
  return imgCache[k];
}
export async function saveImg(dataUrl) { const k = "dsg" + uid(8); await write("hoops-img-" + k, { img: dataUrl, v: Date.now() }); imgCache[k] = Promise.resolve(dataUrl); return "doc:" + k; }

// ---- rendering ----
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
const back = (x) => { x = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
export const ANIMS = [["up", "Slide up"], ["down", "Slide down"], ["left", "Slide in from left"], ["right", "Slide in from right"], ["wipe", "Wipe"], ["fade", "Fade"], ["pop", "Pop"]];

function boxCss(e, P, data) {
  const s = [], f1 = color(e.fill, P, data);
  if (e.fill2) s.push(`background:linear-gradient(${e.ang === undefined ? 90 : e.ang}deg,${f1},${color(e.fill2, P, data)})`); else s.push("background:" + f1);
  if (e.rad) s.push("border-radius:" + e.rad + "px");
  if (e.bw) s.push(`border:${e.bw}px solid ${color(e.bc || "$acc", P, data)}`);
  if (e.sh) s.push("box-shadow:" + (e.sh === 2 ? "0 18px 40px rgba(0,0,0,.55)" : "0 6px 16px rgba(0,0,0,.45)"));
  return s.join(";") + ";";
}
function baseCss(e) {
  const t = [];
  if (e.skew) t.push(`skewX(${-e.skew}deg)`);
  if (e.rot) t.push(`rotate(${e.rot}deg)`);
  return `position:absolute;left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px;box-sizing:border-box;opacity:${e.op === undefined ? 1 : e.op};${t.length ? "transform:" + t.join(" ") + ";" : ""}`;
}
function textCss(e, P, data) {
  const al = e.al === "l" ? "flex-start" : e.al === "r" ? "flex-end" : "center";
  return `display:flex;align-items:center;justify-content:${al};text-align:${e.al === "l" ? "left" : e.al === "r" ? "right" : "center"};white-space:nowrap;overflow:hidden;` +
    `font-family:'${fontOf(e.font, P)}',Anton,Impact,sans-serif;font-size:${e.fs || 40}px;font-weight:${e.fw || 400};color:${!e.col && e.bg && e.bg.charAt(0) === "@" ? ink(color(e.bg, P, data)) : color(e.col || "$text", P, data)};` +
    `letter-spacing:${e.ls || 0}em;text-transform:${e.up === false ? "none" : "uppercase"};font-style:${e.it ? "italic" : "normal"};line-height:1;padding:0 ${e.pad === undefined ? 0 : e.pad}px;` +
    (e.bg ? "background:" + color(e.bg, P, data) + ";" : "") + (e.rad ? "border-radius:" + e.rad + "px;" : "") + (e.tsh ? "text-shadow:0 3px 10px rgba(0,0,0,.6);" : "");
}

// Builds one graphic into `host` (an absolutely positioned 1920x1080 parent).
// Returns { update(data), vis(v), slot, root, destroy() }.
export function mount(host, g, design, opts) {
  opts = opts || {};
  const P = pal(design), bb = bbox(g);
  const clip = document.createElement("div");
  clip.className = "dsg-clip";
  clip.style.cssText = `position:absolute;left:${bb.x}px;top:${bb.y}px;width:${bb.w}px;height:${bb.h}px;overflow:${opts.noClip ? "visible" : "hidden"};pointer-events:none`;
  const inner = document.createElement("div");
  inner.style.cssText = `position:absolute;left:${-bb.x}px;top:${-bb.y}px;width:${W}px;height:${H}px;will-change:transform`;
  clip.appendChild(inner); host.appendChild(clip);
  const nodes = [];
  let slot = null;
  ((g && g.els) || []).forEach(function (e) {
    const n = document.createElement(e.t === "img" ? "div" : "div");
    n.dataset.id = e.id;
    if (e.t === "slot") { n.style.cssText = baseCss(e); slot = n; nodes.push({ e: e, n: n, k: "" }); inner.appendChild(n); return; }
    if (e.t === "img") { const im = document.createElement("img"); im.alt = ""; im.style.cssText = `width:100%;height:100%;object-fit:${e.fitm || "contain"};display:block`; n.appendChild(im); }
    inner.appendChild(n); nodes.push({ e: e, n: n, k: "" });
  });
  function update(data) {
    data = data || {};
    for (let i = 0; i < nodes.length; i++) {
      const x = nodes[i], e = x.e, n = x.n, on = shown(e, data);
      if (e.t === "slot") { n.style.display = on ? "block" : "none"; continue; }
      let css = baseCss(e), content = "";
      if (e.t === "box") css += boxCss(e, P, data);
      else if (e.t === "text") { css += textCss(e, P, data); content = fill(e.tx, data); }
      else if (e.t === "img") { css += boxCss(Object.assign({}, e, { fill: e.fill || "" }), P, data); content = String(e.bind ? get(data, e.bind) : e.src || ""); }
      else if (e.t === "pips") { const cnt = Math.max(0, Math.min(e.max || 5, +get(data, e.bind) || 0)); content = cnt + "|" + (e.max || 5); }
      if (!on) css += "display:none;";
      const key = css + "§" + content;
      if (key === x.k) continue;
      const contentChanged = x.k.split("§")[1] !== content || !x.k;
      x.k = key; n.style.cssText = css;
      if (!on) continue;
      if (e.t === "text" && contentChanged) { n.textContent = content; fitText(n, e); }
      else if (e.t === "text") fitText(n, e);
      else if (e.t === "img" && contentChanged) { const im = n.firstChild; if (!content) im.style.display = "none"; else imgRef(content).then(function (s) { if (s && x.k.split("§")[1] === content) { im.setAttribute("src", s); im.style.display = "block"; } }); }
      else if (e.t === "pips") {
        const parts = content.split("|"), cnt = +parts[0], max = +parts[1], gap = e.gap === undefined ? 6 : e.gap;
        const v = e.dir === "v";
        let h = ""; for (let j = 0; j < max; j++) h += `<i style="flex:1;${v ? "width:100%;margin-top" : "height:100%;margin-left"}:${j ? gap : 0}px;border-radius:${e.shape === "dot" ? "50%" : (e.rad || 2) + "px"};background:${j < cnt ? color(e.on || "$acc", P, data) : color(e.off || "$lite", P, data)};${e.shape === "dot" ? "aspect-ratio:1;flex:none;height:100%;" : ""}"></i>`;
        n.style.display = "flex"; n.style.alignItems = "center"; n.style.flexDirection = v ? "column" : "row"; n.innerHTML = h;
      }
    }
  }
  function fitText(n, e) {
    if (e.fit === false) return;
    n.style.fontSize = (e.fs || 40) + "px";
    let fs = e.fs || 40, guard = 0;
    while (n.scrollWidth > n.clientWidth + 1 && fs > 8 && guard++ < 40) { fs = Math.floor(fs * 0.92); n.style.fontSize = fs + "px"; }
  }
  // v: 0 hidden … 1 fully in. Each graphic slides, wipes, fades or pops by its own setting.
  function vis(v) {
    const a = g.anim || "up", k = ease(v);
    clip.style.visibility = v > 0 ? "visible" : "hidden";
    let tr = "", op = 1, cp = "";
    if (a === "up") tr = `translateY(${(1 - k) * (bb.h + 20)}px)`;
    else if (a === "down") tr = `translateY(${-(1 - k) * (bb.h + 20)}px)`;
    else if (a === "left") tr = `translateX(${-(1 - k) * (bb.w + 20)}px)`;
    else if (a === "right") tr = `translateX(${(1 - k) * (bb.w + 20)}px)`;
    else if (a === "fade") op = k;
    else if (a === "wipe") cp = `inset(0 ${(1 - k) * 100}% 0 0)`;
    else if (a === "pop") { tr = `scale(${v >= 1 ? 1 : Math.max(0.01, back(v))})`; op = clamp(v * 3); }
    inner.style.transform = tr; inner.style.opacity = op; inner.style.clipPath = cp; inner.style.webkitClipPath = cp;
    if (a === "pop") { inner.style.transformOrigin = `${bb.x + bb.w / 2}px ${bb.y + bb.h / 2}px`; clip.style.overflow = "visible"; }
  }
  return { update: update, vis: vis, slot: slot, root: clip, bbox: bb, destroy: function () { clip.remove(); } };
}

// A still picture of one graphic with made-up data (library cards, the graphics page picker).
export function thumb(box, design, gid, bg) {
  loadFonts();
  const g = design && design.g && design.g[gid];
  box.innerHTML = "";
  box.style.position = "relative"; box.style.overflow = "hidden";
  const stage = document.createElement("div");
  stage.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;${bg ? "background:" + bg : ""}`;
  box.appendChild(stage);
  const fit = function () { const k = box.clientWidth / W; stage.style.transform = `scale(${k})`; };
  fit();
  if (!g) return;
  const m = mount(stage, g, design, { noClip: true });
  m.update(sample(gid)); m.vis(1);
  if (m.slot) m.slot.innerHTML = `<div style="width:100%;height:100%;background:repeating-linear-gradient(45deg,#ffffff10 0 18px,#ffffff06 18px 36px);border:3px dashed #ffffff40;display:flex;align-items:center;justify-content:center;color:#ffffff90;font:700 54px 'Barlow Condensed',sans-serif;text-transform:uppercase">Card stats go here</div>`;
  return { fit: fit };
}

// ---- storage ----
export async function loadIndex() { return (unpack(await read(DOC_INDEX).catch(function () { return null; })) || { list: [] }).list || []; }
export async function saveIndex(list) { await write(DOC_INDEX, pack({ v: Date.now(), list: list })); }
export async function loadDesign(id) {
  if (!id) return null;
  if (id.indexOf("preset:") === 0) { const P = await import("/pt/design/presets.js"); return P.preset(id.slice(7)); }
  return unpack(await read(docOf(id)).catch(function () { return null; }));
}
export function watchDesign(id, cb) {
  if (!id) { cb(null); return Promise.resolve(function () {}); }
  if (id.indexOf("preset:") === 0) { loadDesign(id).then(cb); return Promise.resolve(function () {}); }
  return listen(docOf(id), function (d) { cb(unpack(d)); }, function () {}, 4000);
}
export async function saveDesign(d) {
  d.v = Date.now();
  await write(docOf(d.id), pack(d));
  const list = await loadIndex(), row = { id: d.id, name: d.name, by: d.by || "", locked: !!d.locked, v: d.v, from: d.from || "" };
  const i = list.findIndex(function (x) { return x.id === d.id; });
  if (i >= 0) list[i] = row; else list.unshift(row);
  await saveIndex(list);
  return d;
}
export async function deleteDesign(id) {
  const list = (await loadIndex()).filter(function (x) { return x.id !== id; });
  await saveIndex(list);
  await write(docOf(id), { json: "", v: Date.now(), gone: true });
}
