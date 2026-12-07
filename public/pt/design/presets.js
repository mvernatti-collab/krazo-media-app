// Ready-made designs to start from. Students duplicate one and change it in the editor.
// Original layouts in common broadcast styles (full-width bar, corner stack, glass pill,
// angled panels), built from the same elements the editor uses.
// No ?. or ?? (the overlay can load this).

let n = 0;
const id = () => "p" + (++n);
const box = (x, y, w, h, fill, o) => Object.assign({ id: id(), t: "box", name: "Box", x: x, y: y, w: w, h: h, fill: fill }, o || {});
const txt = (x, y, w, h, tx, fs, o) => Object.assign({ id: id(), t: "text", name: tx.replace(/[{}]/g, "") || "Text", x: x, y: y, w: w, h: h, tx: tx, fs: fs, col: "$text", al: "c" }, o || {});
const img = (x, y, w, h, bind, o) => Object.assign({ id: id(), t: "img", name: bind ? bind + "" : "Picture", x: x, y: y, w: w, h: h, bind: bind || "", src: "", fitm: "contain" }, o || {});
const pips = (x, y, w, h, bind, o) => Object.assign({ id: id(), t: "pips", name: bind, x: x, y: y, w: w, h: h, bind: bind, max: 5, on: "$acc", off: "$lite", gap: 6 }, o || {});
const slot = (x, y, w, h) => ({ id: id(), t: "slot", name: "Card stats area", x: x, y: y, w: w, h: h });

// Logo where there is one, the short name in team colour where there isn't.
const teamChip = (x, y, w, h, s, o) => [
  box(x, y, w, h, "@" + s + ".color", Object.assign({ name: "Team " + s.slice(1) + " color" }, o || {})),
  img(x + 6, y + 6, w - 12, h - 12, s + ".logo", { show: s + ".logo" }),
  txt(x, y, w, h, "{" + s + ".short}", Math.round(h * 0.38), { show: "!" + s + ".logo", col: "#ffffff" }),
];

// ---------- 1. Krazo Classic: the compact box the overlay has always used ----------
function classic() {
  n = 0;
  const X = 480, Y = 924;
  const team = (s, x) => [].concat(teamChip(x, Y, 80, 80, s), [
    box(x + 80, Y, 150, 80, "$mid", { name: "Name panel" }),
    txt(x + 80, Y, 150, 80, "{" + s + ".short}", 44),
    box(x + 230, Y, 112, 80, "$dark", { name: "Score panel" }),
    txt(x + 230, Y, 112, 80, "{" + s + ".score}", 58),
  ]);
  const hbug = [].concat(team("t1", X), team("t2", X + 342), [
    box(X + 684, Y, 92, 80, "$acc", { name: "Quarter panel" }), txt(X + 684, Y, 92, 80, "{period}", 36, { col: "#ffffff" }),
    box(X + 776, Y, 184, 80, "$mid", { name: "Clock panel" }), txt(X + 776, Y, 184, 80, "{clock}", 52),
    txt(X + 776, Y, 184, 80, "{status}", 40, { show: "final" }),
    box(X, Y + 80, 960, 32, "$dark", { name: "Strip" }),
    txt(X + 14, Y + 80, 110, 32, "Fouls {t1.fouls}", 20, { al: "l", col: "$sub", font: "$font2", fw: 700 }), pips(X + 130, Y + 92, 120, 9, "t1.timeouts"),
    txt(X + 356, Y + 80, 110, 32, "Fouls {t2.fouls}", 20, { al: "l", col: "$sub", font: "$font2", fw: 700 }), pips(X + 472, Y + 92, 120, 9, "t2.timeouts"),
    txt(X + 260, Y + 80, 80, 32, "{t1.bonusTx}", 18, { col: "$acc", font: "$font2", fw: 800 }), txt(X + 602, Y + 80, 80, 32, "{t2.bonusTx}", 18, { col: "$acc", font: "$font2", fw: 800 }),
  ]);
  const wbug = wrestleRows(560, 836, 800, { rowH: 72, rad: 0 });
  return pack("classic", "Krazo Classic", "Black panels, red accent: the original Krazo scorebug.", {}, hbug, wbug, { anim: "up" }, ltBar(0), popTag(0), cardFrame(0));
}

// ---------- 2. Broadcast Bar: full-width bar with team-colour panels ----------
function bar() {
  n = 0;
  const X = 300, Y = 912, Wd = 1320, Hh = 120;
  const side = (s, left) => {
    const x = left ? X : X + Wd - 340;
    return [
      box(x, Y, 340, Hh, "@" + s + ".color", { fill2: "$dark", ang: left ? 90 : 270, name: "Team " + s.slice(1) + " panel" }),
      box(x, Y, 340, 30, "rgba(0,0,0,.55)", { name: "Label strip" }),
      txt(x + (left ? 16 : 0), Y, 324, 30, "{" + s + ".name}", 24, { al: left ? "l" : "r", font: "$font2", fw: 800, ls: 0.06, pad: left ? 0 : 16 }),
      img(left ? x + 12 : x + 340 - 88, Y + 36, 76, 76, s + ".logo", { show: s + ".logo" }),
      txt(left ? x + 96 : x + 16, Y + 36, 228, 76, "{" + s + ".short}", 50, { al: left ? "l" : "r", font: "$font2", fw: 800 }),
      txt(left ? x + 196 : x + 16, Y + 84, 128, 28, "Fouls {" + s + ".fouls}", 20, { al: left ? "r" : "l", font: "$font2", fw: 700, col: "$sub" }),
    ];
  };
  const hbug = [].concat(
    [box(X, Y, Wd, Hh, "$dark", { name: "Bar", sh: 2, rad: 6 })],
    side("t1", true), side("t2", false), [
      txt(X + 350, Y, 180, 100, "{t1.score}", 96), pips(X + 370, Y + 104, 140, 8, "t1.timeouts", { off: "rgba(255,255,255,.18)", on: "#ffffff" }),
      txt(X + Wd - 530, Y, 180, 100, "{t2.score}", 96), pips(X + Wd - 510, Y + 104, 140, 8, "t2.timeouts", { off: "rgba(255,255,255,.18)", on: "#ffffff" }),
      box(X + 545, Y + 12, 230, 56, "#ffffff", { rad: 28, name: "Clock pill" }),
      txt(X + 560, Y + 12, 70, 56, "{period}", 30, { col: "#111114", font: "$font2", fw: 800 }),
      txt(X + 625, Y + 12, 140, 56, "{clock}", 44, { col: "#111114", font: "$font2", fw: 800 }),
      txt(X + 560, Y + 12, 200, 56, "{status}", 36, { col: "#111114", font: "$font2", fw: 800, show: "final", bg: "#ffffff" }),
      txt(X + 560, Y + 74, 200, 40, "{shot}", 28, { col: "#f2b51c", font: "$font2", fw: 800, show: "shot" }),
      txt(X + 350, Y + 84, 40, 30, "{t1.possTx}", 22, { col: "$acc" }), txt(X + Wd - 390, Y + 84, 40, 30, "{t2.possTx}", 22, { col: "$acc" }),
      txt(X + 530, Y + 84, 260, 30, "{t1.bonusTx}", 18, { col: "#f2b51c", font: "$font2", fw: 800, al: "l" }), txt(X + 530, Y + 84, 260, 30, "{t2.bonusTx}", 18, { col: "#f2b51c", font: "$font2", fw: 800, al: "r" }),
    ]);
  const wbug = wrestleRows(300, 840, 1320, { rowH: 76, rad: 6, grad: true });
  return pack("bar", "Broadcast Bar", "Full-width bottom bar with team-colour panels and a white clock pill.", { font2: "Barlow Condensed" }, hbug, wbug, { anim: "up" }, ltBar(1), popTag(1), cardFrame(1));
}

// ---------- 3. Corner Stack: stacked rows in the top-left corner ----------
function corner() {
  n = 0;
  const X = 60, Y = 48, Wd = 470, R = 62;
  const row = (s, y) => [
    box(X, y, Wd, R, "$dark", { name: "Row" }),
    box(X, y, 10, R, "@" + s + ".color", { name: "Team colour edge" }),
    img(X + 18, y + 7, 48, 48, s + ".logo", { show: s + ".logo" }),
    txt(X + 74, y, 260, R, "{" + s + ".name}", 34, { al: "l", font: "$font2", fw: 800 }),
    txt(X + 320, y, 46, R, "{" + s + ".possTx}", 22, { col: "$acc" }),
    box(X + Wd - 96, y, 96, R, "$mid", { name: "Score box" }),
    txt(X + Wd - 96, y, 96, R, "{" + s + ".score}", 44),
  ];
  const hbug = [].concat(row("t1", Y), row("t2", Y + R + 2), [
    box(X, Y + 2 * R + 4, Wd, 44, "$acc", { name: "Clock row" }),
    txt(X + 14, Y + 2 * R + 4, 90, 44, "{period}", 28, { col: "#ffffff", al: "l", font: "$font2", fw: 800 }),
    txt(X + 140, Y + 2 * R + 4, 160, 44, "{clock}", 34, { col: "#ffffff", font: "$font2", fw: 800 }),
    txt(X + 140, Y + 2 * R + 4, 160, 44, "{status}", 30, { col: "#ffffff", font: "$font2", fw: 800, show: "final", bg: "$acc" }),
    txt(X + 320, Y + 2 * R + 4, 136, 44, "{shot}", 28, { col: "#ffffff", al: "r", font: "$font2", fw: 800, show: "shot" }),
    pips(X + 74, Y + R - 8, 90, 5, "t1.timeouts", { gap: 4 }), pips(X + 74, Y + 2 * R - 6, 90, 5, "t2.timeouts", { gap: 4 }),
    txt(X + 170, Y + R - 16, 120, 16, "{t1.bonusTx}", 13, { col: "#f2b51c", al: "l", font: "$font2", fw: 800 }), txt(X + 170, Y + 2 * R - 14, 120, 16, "{t2.bonusTx}", 13, { col: "#f2b51c", al: "l", font: "$font2", fw: 800 }),
  ]);
  const wbug = wrestleRows(60, 48, 560, { rowH: 66, rad: 0, top: true });
  return pack("corner", "Corner Stack", "Two stacked team rows and a clock bar in the top-left corner.", { font2: "Barlow Condensed" }, hbug, wbug, { anim: "left" }, ltBar(2), popTag(2), cardFrame(2));
}

// ---------- 4. Glass Pill: rounded see-through pill across the top ----------
function glass() {
  n = 0;
  const X = 610, Y = 40, Wd = 700, Hh = 84;
  const hbug = [
    box(X, Y, Wd, Hh, "rgba(12,12,18,.72)", { rad: 42, bw: 2, bc: "rgba(255,255,255,.18)", sh: 1, name: "Pill" }),
    box(X + 10, Y + 10, 64, 64, "@t1.color", { rad: 32, name: "Team 1 dot" }), img(X + 16, Y + 16, 52, 52, "t1.logo", { show: "t1.logo" }), txt(X + 10, Y + 10, 64, 64, "{t1.short}", 22, { show: "!t1.logo", col: "#ffffff" }),
    txt(X + 82, Y, 120, Hh, "{t1.short}", 38, { al: "l" }), txt(X + 190, Y, 90, Hh, "{t1.score}", 54),
    box(X + 290, Y + 14, 120, 56, "$acc", { rad: 28, name: "Clock pill" }),
    txt(X + 290, Y + 14, 120, 28, "{period}", 20, { col: "#ffffff", font: "$font2", fw: 800 }), txt(X + 290, Y + 36, 120, 34, "{clock}", 30, { col: "#ffffff", font: "$font2", fw: 800 }),
    txt(X + 290, Y + 14, 120, 56, "{status}", 26, { col: "#ffffff", font: "$font2", fw: 800, show: "final", bg: "$acc", rad: 28 }),
    txt(X + 420, Y, 90, Hh, "{t2.score}", 54), txt(X + 498, Y, 120, Hh, "{t2.short}", 38, { al: "r" }),
    box(X + Wd - 74, Y + 10, 64, 64, "@t2.color", { rad: 32, name: "Team 2 dot" }), img(X + Wd - 68, Y + 16, 52, 52, "t2.logo", { show: "t2.logo" }), txt(X + Wd - 74, Y + 10, 64, 64, "{t2.short}", 22, { show: "!t2.logo", col: "#ffffff" }),
    pips(X + 120, Y + Hh + 8, 110, 7, "t1.timeouts", { shape: "bar", rad: 4, off: "rgba(255,255,255,.2)" }), pips(X + Wd - 230, Y + Hh + 8, 110, 7, "t2.timeouts", { shape: "bar", rad: 4, off: "rgba(255,255,255,.2)" }),
    txt(X + 300, Y + Hh + 2, 100, 22, "{shot}", 20, { col: "#f2b51c", font: "$font2", fw: 800, show: "shot" }),
  ];
  const wbug = wrestleRows(560, 40, 800, { rowH: 64, rad: 32, top: true, glass: true });
  return pack("glass", "Glass Pill", "A rounded see-through pill across the top, clock in the middle.", { dark: "#101018", mid: "#1b1b26", font: "Oswald", font2: "Montserrat" }, hbug, wbug, { anim: "down" }, ltBar(3), popTag(3), cardFrame(3));
}

// ---------- 5. Angle Split: slanted panels bottom left ----------
function angle() {
  n = 0;
  const X = 70, Y = 930, sk = 14;
  const team = (s, x) => [
    box(x, Y, 300, 92, "$dark", { skew: sk, name: "Team panel" }),
    box(x - 4, Y, 16, 92, "@" + s + ".color", { skew: sk, name: "Team colour slash" }),
    img(x + 22, Y + 12, 68, 68, s + ".logo", { show: s + ".logo" }),
    txt(x + 98, Y, 120, 92, "{" + s + ".short}", 44, { al: "l", it: true }),
    txt(x + 210, Y, 90, 92, "{" + s + ".score}", 62, { it: true }),
  ];
  const hbug = [].concat(team("t1", X), team("t2", X + 312), [
    box(X + 628, Y, 230, 92, "$acc", { skew: sk, name: "Clock panel" }),
    txt(X + 638, Y, 70, 92, "{period}", 32, { col: "#ffffff", it: true }), txt(X + 700, Y, 150, 92, "{clock}", 50, { col: "#ffffff", it: true }),
    txt(X + 638, Y, 210, 92, "{status}", 40, { col: "#ffffff", show: "final", bg: "$acc", it: true }),
    pips(X + 110, Y + 76, 90, 6, "t1.timeouts", { gap: 4 }), pips(X + 422, Y + 76, 90, 6, "t2.timeouts", { gap: 4 }),
    txt(X + 870, Y + 30, 100, 40, "{shot}", 34, { col: "#f2b51c", show: "shot", it: true }),
  ]);
  const wbug = wrestleRows(70, 846, 860, { rowH: 70, skew: sk });
  return pack("angle", "Angle Split", "Slanted team panels and an accent clock panel, bottom left.", { font: "Anton", font2: "Saira Condensed" }, hbug, wbug, { anim: "left" }, ltBar(4), popTag(4), cardFrame(4));
}

// ---------- shared pieces ----------
// Wrestling: weight / period / clock header, two wrestler rows, dual score footer.
function wrestleRows(X, Y, Wd, o) {
  const R = o.rowH, rad = o.rad || 0, sk = o.skew || 0, hdr = 46;
  const top = o.top;
  const yH = Y, y1 = Y + hdr, y2 = y1 + R + 2, yF = y2 + R;
  const bg = o.glass ? "rgba(12,12,18,.78)" : "$dark";
  const row = (w, t, y) => [
    box(X, y, Wd, R, bg, { skew: sk, name: "Wrestler row" }),
    box(X, y, 14, R, "@" + w + ".color", { skew: sk, name: "Band colour" }),
    box(X + 14, y, 90, R, "@" + t + ".color", { skew: sk, name: "Team colour" }),
    img(X + 22, y + 6, 74, R - 12, t + ".logo", { show: t + ".logo" }), txt(X + 14, y, 90, R, "{" + t + ".short}", Math.round(R * 0.4), { show: "!" + t + ".logo", col: "#ffffff" }),
    txt(X + 120, y, Wd - 300, R, "{" + w + ".name}", Math.round(R * 0.55), { al: "l" }),
    txt(X + Wd - 190, y, 80, R, "{" + w + ".topTx}", 22, { col: "$acc", font: "$font2", fw: 800, show: w + ".top" }),
    box(X + Wd - 110, y, 110, R, o.grad ? "@" + w + ".color" : "$mid", { skew: sk, name: "Points box" }),
    txt(X + Wd - 110, y, 110, R, "{" + w + ".score}", Math.round(R * 0.75)),
  ];
  return [
    box(X, yH, Wd, hdr, "$acc", { rad: top ? 0 : 0, skew: sk, name: "Header" }),
    txt(X + 16, yH, 300, hdr, "{weight}", 30, { al: "l", col: "#ffffff", font: "$font2", fw: 800 }),
    txt(X + Wd - 330, yH, 100, hdr, "{period}", 28, { col: "#ffffff", font: "$font2", fw: 800 }),
    txt(X + Wd - 220, yH, 200, hdr, "{clock}", 38, { col: "#ffffff", al: "r", font: "$font2", fw: 800 }),
  ].concat(row("w1", "t1", y1), row("w2", "t2", y2), [
    box(X, yF, Wd, 34, "$mid", { skew: sk, name: "Dual score strip", rad: rad && o.glass ? 0 : 0 }),
    txt(X + 16, yF, Wd - 32, 34, "Dual  {t1.short} {t1.score}  ·  {t2.short} {t2.score}", 22, { al: "l", col: "$sub", font: "$font2", fw: 800, ls: 0.06 }),
  ]);
}
// Lower third in five looks.
function ltBar(k) {
  const X = [360, 300, 60, 460, 70][k], Y = [800, 790, 860, 840, 800][k], Wd = [1200, 1320, 1000, 1000, 1100][k];
  const sk = k === 4 ? 14 : 0, rad = k === 3 ? 20 : 0, glass = k === 3;
  return { anim: k === 2 ? "left" : k === 3 ? "fade" : "up", els: [
    box(X, Y, Wd, 150, glass ? "rgba(12,12,18,.78)" : "$dark", { skew: sk, rad: rad, sh: 1, name: "Lower third" }),
    box(X, Y, 130, 150, "$acc", { skew: sk, rad: rad, name: "Number panel", show: "lt.num" }),
    txt(X, Y, 130, 150, "#{lt.num}", 64, { col: "#ffffff", show: "lt.num" }),
    img(X + 15, Y + 15, 100, 120, "lt.logo", { show: "!lt.num" }),
    txt(X + 150, Y + 14, Wd - 520, 34, "{lt.tag}", 26, { al: "l", col: "$acc", font: "$font2", fw: 800, ls: 0.08, show: "lt.tag" }),
    txt(X + 150, Y + 42, Wd - 520, 64, "{lt.title}", 58, { al: "l" }),
    txt(X + 150, Y + 104, Wd - 520, 34, "{lt.sub}", 28, { al: "l", col: "$sub", font: "$font2", fw: 700 }),
    box(X + Wd - 360, Y, 360, 150, "$mid", { skew: sk, rad: rad, name: "Stats panel", show: "lt.s1" }),
    txt(X + Wd - 360, Y + 20, 120, 80, "{lt.s1}", 62, { show: "lt.s1" }), txt(X + Wd - 360, Y + 96, 120, 34, "{lt.s1k}", 22, { col: "$sub", font: "$font2", fw: 800, show: "lt.s1" }),
    txt(X + Wd - 240, Y + 20, 120, 80, "{lt.s2}", 62, { show: "lt.s1" }), txt(X + Wd - 240, Y + 96, 120, 34, "{lt.s2k}", 22, { col: "$sub", font: "$font2", fw: 800, show: "lt.s1" }),
    txt(X + Wd - 120, Y + 20, 120, 80, "{lt.s3}", 62, { show: "lt.s1" }), txt(X + Wd - 120, Y + 96, 120, 34, "{lt.s3k}", 22, { col: "$sub", font: "$font2", fw: 800, show: "lt.s1" }),
  ] };
}
// Small pop-up (scoring plays, timeouts, fouls).
function popTag(k) {
  const X = [480, 300, 60, 660, 70][k], Y = [868, 856, 250, 140, 874][k], Wd = [960, 1320, 470, 600, 860][k];
  const sk = k === 4 ? 14 : 0, rad = k === 3 ? 26 : 0;
  return { anim: k === 2 ? "left" : k === 3 ? "down" : "up", els: [
    box(X, Y, Wd, 52, "$dark", { skew: sk, rad: rad, name: "Pop-up" }),
    box(X, Y, 12, 52, "@pop.color", { skew: sk, name: "Team colour" }),
    txt(X + 24, Y, Wd - 200, 52, "{pop.text}", 30, { al: "l", font: "$font2", fw: 800 }),
    box(X + Wd - 170, Y, 170, 52, "$acc", { skew: sk, rad: rad, name: "Value box", show: "pop.value" }),
    txt(X + Wd - 170, Y, 170, 52, "{pop.value}", 30, { col: "#ffffff", font: "$font2", fw: 800, show: "pop.value" }),
  ] };
}
// Full-screen card frame: the stats go in the slot.
function cardFrame(k) {
  const els = [];
  if (k === 0) els.push(box(250, 100, 1420, 880, "$dark", { sh: 2, name: "Card" }), slot(260, 110, 1400, 860));
  if (k === 1) els.push(box(0, 0, 1920, 1080, "rgba(0,0,0,.55)", { name: "Dim" }), box(200, 70, 1520, 920, "$dark", { rad: 8, sh: 2, name: "Card" }), box(200, 70, 1520, 10, "$acc", { name: "Top edge" }), slot(260, 110, 1400, 860));
  if (k === 2) els.push(box(0, 0, 640, 1080, "$acc", { name: "Side panel" }), img(140, 380, 360, 320, "t1.logo"), txt(60, 760, 520, 80, "{t1.name}", 64, { col: "#ffffff" }), box(640, 0, 1280, 1080, "$dark", { name: "Card" }), slot(700, 110, 1160, 712));
  if (k === 3) els.push(box(180, 60, 1560, 960, "rgba(12,12,18,.82)", { rad: 36, bw: 2, bc: "rgba(255,255,255,.16)", sh: 2, name: "Card" }), slot(260, 110, 1400, 860));
  if (k === 4) els.push(box(120, 80, 1680, 920, "$dark", { skew: 6, sh: 2, name: "Card" }), box(120, 80, 40, 920, "$acc", { skew: 6, name: "Accent slash" }), slot(260, 110, 1400, 860));
  return { anim: k === 2 ? "right" : k === 3 ? "fade" : "up", els: els };
}
function pack(key, name, about, palO, hbug, wbug, bugO, lt, pop, card) {
  return {
    id: "preset:" + key, name: name, about: about, preset: true, v: 1,
    pal: Object.assign({ dark: "#0d0d10", mid: "#17171c", lite: "#24242b", text: "#ffffff", sub: "#b9b9c2", acc: "#ED1C24", font: "Anton", font2: "Barlow Condensed" }, palO),
    g: { hbug: Object.assign({ els: hbug }, bugO), wbug: Object.assign({ els: wbug }, bugO), lt: lt, pop: pop, card: card },
  };
}

const MAKERS = { classic: classic, bar: bar, corner: corner, glass: glass, angle: angle };
export const PRESETS = Object.keys(MAKERS);
export function preset(key) { const m = MAKERS[key]; return m ? m() : null; }
export function allPresets() { return PRESETS.map(function (k) { return MAKERS[k](); }); }
