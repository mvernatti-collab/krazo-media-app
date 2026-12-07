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


// ---------- 6. Primetime: big logos and scores, brand + clock in the middle ----------
function primetime() {
  n = 0;
  const X = 400, Y = 916, H0 = 120, TW = 360, CW = 400;
  const gloss = (x) => box(x, Y, TW, H0 / 2, "rgba(255,255,255,.16)", { fill2: "rgba(255,255,255,0)", ang: 180, name: "Shine" });
  const hbug = [
    box(X, Y, TW, H0, "@t1.color", { fill2: "rgba(0,0,0,.45)", ang: 180, name: "Team 1 panel", sh: 1 }), gloss(X),
    img(X + 12, Y + 10, 120, 100, "t1.logo", { show: "t1.logo" }), txt(X + 12, Y + 10, 120, 100, "{t1.short}", 40, { show: "!t1.logo", col: "#ffffff" }),
    txt(X + 132, Y + 4, 186, 92, "{t1.score}", 88, { al: "r", font: "Archivo Black", tsh: true }),
    txt(X + 200, Y + 90, 118, 26, "{t1.record}", 20, { al: "r", font: "$font2", fw: 700, col: "rgba(255,255,255,.85)" }),
    pips(X + TW - 22, Y + 12, 8, 96, "t1.timeouts", { dir: "v", gap: 5, on: "#ffffff", off: "rgba(255,255,255,.22)", rad: 1 }),
    box(X + TW, Y, CW, H0, "$dark", { name: "Centre panel", sh: 1 }),
    box(X + TW, Y, CW, 3, "rgba(255,255,255,.12)", { name: "Top line" }),
    img(X + TW + 60, Y + 10, CW - 120, 52, "", { src: "/pt/krazo.png", name: "Brand logo" }),
    txt(X + TW + 16, Y + 66, 120, 46, "{period}", 34, { font: "Roboto Condensed", fw: 700, up: false }),
    box(X + TW + 140, Y + 74, 3, 30, "rgba(255,255,255,.5)", { name: "Divider" }),
    txt(X + TW + 146, Y + 66, 160, 46, "{clock}", 36, { font: "Roboto Condensed", fw: 700 }),
    txt(X + TW + 146, Y + 66, 160, 46, "{status}", 32, { font: "Roboto Condensed", fw: 700, show: "final", bg: "$dark" }),
    txt(X + TW + 316, Y + 72, 64, 34, "{shot}", 26, { font: "Roboto Condensed", fw: 700, bg: "$lite", rad: 4, show: "shot" }),
    box(X + TW + CW, Y, TW, H0, "@t2.color", { fill2: "rgba(0,0,0,.45)", ang: 180, name: "Team 2 panel", sh: 1 }), gloss(X + TW + CW),
    pips(X + TW + CW + 14, Y + 12, 8, 96, "t2.timeouts", { dir: "v", gap: 5, on: "#ffffff", off: "rgba(255,255,255,.22)", rad: 1 }),
    txt(X + TW + CW + 42, Y + 4, 186, 92, "{t2.score}", 88, { al: "l", font: "Archivo Black", tsh: true }),
    txt(X + TW + CW + 42, Y + 90, 118, 26, "{t2.record}", 20, { al: "l", font: "$font2", fw: 700, col: "rgba(255,255,255,.85)" }),
    img(X + 2 * TW + CW - 132, Y + 10, 120, 100, "t2.logo", { show: "t2.logo" }), txt(X + 2 * TW + CW - 132, Y + 10, 120, 100, "{t2.short}", 40, { show: "!t2.logo", col: "#ffffff" }),
    txt(X + 140, Y - 30, 200, 28, "{t1.bonusTx}", 20, { al: "r", font: "$font2", fw: 800, col: "#f2b51c", tsh: true }),
    txt(X + TW + CW + 20, Y - 30, 200, 28, "{t2.bonusTx}", 20, { al: "l", font: "$font2", fw: 800, col: "#f2b51c", tsh: true }),
  ];
  const wbug = wrestleRows(560, 836, 800, { rowH: 74, grad: true });
  return pack("primetime", "Primetime", "Big logos and scores in team colours, brand logo with the quarter and clock in the middle.", { dark: "#0e0e12", mid: "#1a1a20", lite: "#2c2c34", font: "Archivo Black", font2: "Roboto Condensed" }, hbug, wbug, { anim: "up" }, ltBar(0), popTag(0), cardFrame(1));
}

// ---------- 7. Split Strip: dark name panels, white score boxes, header strip ----------
function strip() {
  n = 0;
  const X = 300, Y = 940, R = 76, T = 400; // T = one team's width
  const team = (s, x) => [
    box(x, Y, R, R, "@" + s + ".color", { name: "Logo box" }),
    img(x + 6, Y + 6, R - 12, R - 12, s + ".logo", { show: s + ".logo" }), txt(x, Y, R, R, "{" + s + ".short}", 26, { show: "!" + s + ".logo", col: "#ffffff" }),
    box(x + R, Y, T - R - 90, R, "$mid", { name: "Name panel" }),
    txt(x + R + 12, Y, T - R - 110, R - 18, "{" + s + ".name}", 40, { al: "l", font: "$font2", fw: 800 }),
    pips(x + R + 12, Y + R - 14, 96, 5, s + ".timeouts", { gap: 6, on: "#ffffff", off: "rgba(255,255,255,.18)" }),
    txt(x + R + 120, Y + R - 22, 130, 20, "{" + s + ".bonusTx}", 15, { al: "l", font: "$font2", fw: 800, col: "#f2b51c" }),
    box(x + T - 90, Y, 90, R, "#ffffff", { name: "Score box" }),
    txt(x + T - 90, Y, 90, R, "{" + s + ".score}", 54, { col: "#111114", font: "$font2", fw: 800 }),
    box(x + T - 140, Y + R, 140, 24, "$mid", { name: "Fouls tab" }),
    txt(x + T - 140, Y + R, 130, 24, "Fouls  {" + s + ".fouls}", 16, { al: "r", font: "$font2", fw: 800 }),
  ];
  const hbug = [].concat(
    [box(X, Y - 34, 2 * T, 34, "#e9ebee", { name: "Header strip", show: "title" }), txt(X, Y - 34, 2 * T, 34, "{title}", 22, { col: "#111114", font: "$font2", fw: 800, show: "title" })],
    team("t1", X), team("t2", X + T), [
      box(X + 2 * T, Y, 110, R, "$mid", { name: "Quarter box" }), txt(X + 2 * T, Y, 110, R, "{period}", 34, { font: "$font2", fw: 800, up: false }),
      box(X + 2 * T + 110, Y, 190, R, "$dark", { name: "Clock box" }), txt(X + 2 * T + 110, Y, 190, R, "{clock}", 48, { font: "$font2", fw: 800 }),
      txt(X + 2 * T + 110, Y, 190, R, "{status}", 40, { font: "$font2", fw: 800, show: "final", bg: "$dark" }),
      box(X + 2 * T + 300, Y, 80, R, "$acc", { name: "Shot clock box", show: "shot" }), txt(X + 2 * T + 300, Y, 80, R, "{shot}", 44, { font: "$font2", fw: 800, col: "#ffffff", show: "shot" }),
      box(X + 2 * T + 380, Y, 80, R, "#ffffff", { name: "Brand box" }), img(X + 2 * T + 388, Y + 8, 64, 60, "", { src: "/pt/ozark-o.png", name: "Brand logo" }),
    ]);
  const wbug = wrestleRows(300, 840, 1100, { rowH: 70 });
  return pack("strip", "Split Strip", "Dark name panels with white score boxes, a header strip for the game note, and the clock boxes on the end.", { dark: "#000000", mid: "#1c1c22", lite: "#3a3a42", font: "Barlow Condensed", font2: "Barlow Condensed" }, hbug, wbug, { anim: "up" }, ltBar(1), popTag(1), cardFrame(0));
}

// ---------- 8. Colour Bars: full team-colour name bars, one line ----------
function colorbars() {
  n = 0;
  const X = 160, Y = 950, R = 72, T = 500;
  const team = (s, x, arrow) => [
    box(x, Y, T - 80, R, "@" + s + ".color", { name: "Team bar" }),
    img(x + 10, Y + 8, 64, R - 16, s + ".logo", { show: s + ".logo" }),
    txt(x + 84, Y, T - 200, R - 12, "{" + s + ".name}", 46, { al: "l", font: "$font2", fw: 800, tsh: true }),
    pips(x + 86, Y + R - 12, 84, 5, s + ".timeouts", { gap: 6, on: "#ffffff", off: "rgba(255,255,255,.25)" }),
    txt(x + T - 130, Y, 46, R, "{" + s + "." + "possTx}", 28, { col: "#ffffff" }),
    txt(x + 190, Y + R - 22, 120, 20, "{" + s + ".bonusTx}", 15, { al: "l", font: "$font2", fw: 800, col: "#ffffff" }),
    box(x + T - 80, Y, 80, R, "#ffffff", { name: "Score box" }),
    txt(x + T - 80, Y, 80, R, "{" + s + ".score}", 50, { col: "#111114", font: "$font2", fw: 800 }),
  ];
  const hbug = [].concat([box(X, Y - 10, 2 * T + 400, 10, "#0b0b0d", { name: "Top edge" })], team("t1", X), team("t2", X + T), [
    box(X + 2 * T, Y, 120, R, "#3a3a40", { name: "Quarter box" }), txt(X + 2 * T, Y, 120, R, "{period}", 36, { font: "$font2", fw: 800 }),
    box(X + 2 * T + 120, Y, 180, R, "#0b0b0d", { name: "Clock box" }), txt(X + 2 * T + 120, Y, 180, R, "{clock}", 46, { font: "$font2", fw: 800, ls: 0.04 }),
    txt(X + 2 * T + 120, Y, 180, R, "{status}", 40, { font: "$font2", fw: 800, show: "final", bg: "#0b0b0d" }),
    box(X + 2 * T + 300, Y, 100, R, "$acc", { name: "Shot clock box", show: "shot" }), txt(X + 2 * T + 300, Y, 100, R, "{shot}", 46, { font: "$font2", fw: 800, col: "#ffffff", show: "shot" }),
  ]);
  const wbug = wrestleRows(160, 846, 1100, { rowH: 70, grad: true });
  return pack("colorbars", "Colour Bars", "Full team-colour name bars with white score boxes, quarter, clock and shot clock in one line.", { font: "Barlow Condensed", font2: "Barlow Condensed" }, hbug, wbug, { anim: "up" }, ltBar(1), popTag(1), cardFrame(1));
}

// ---------- 9. Header Bar: wide bar with a title strip across the top ----------
function headerbar() {
  n = 0;
  const X = 90, Y = 930, R = 62, T = 560;
  const team = (s, x) => [
    box(x, Y, T - 90, R, "@" + s + ".color", { name: "Team bar" }),
    img(x + 10, Y + 6, 70, R - 12, s + ".logo", { show: s + ".logo" }),
    txt(x + 90, Y, T - 220, R, "{" + s + ".name}", 40, { al: "l", font: "$font2", fw: 800 }),
    txt(x + T - 130, Y, 40, R, "{" + s + ".possTx}", 24, { col: "#ffffff" }),
    box(x + T - 90, Y, 90, R, "#ffffff", { name: "Score box" }),
    txt(x + T - 90, Y, 90, R, "{" + s + ".score}", 46, { col: "#111114", font: "$font2", fw: 800 }),
    box(x, Y + R, T, 26, "#0b0b0d", { name: "Under strip" }),
    pips(x + 92, Y + R + 10, 90, 5, s + ".timeouts", { gap: 6, on: "#ffffff", off: "rgba(255,255,255,.2)" }),
    txt(x + 200, Y + R, 150, 26, "{" + s + ".bonusTx}", 16, { al: "l", font: "$font2", fw: 800, col: "#f2b51c" }),
    txt(x + T - 170, Y + R, 160, 26, "Fouls {" + s + ".fouls}", 17, { al: "r", font: "$font2", fw: 800 }),
  ];
  const hbug = [].concat(
    [box(X, Y - 34, 2 * T + 410, 34, "#0b0b0d", { name: "Title strip" }),
     txt(X, Y - 34, 2 * T + 410, 34, "{title}", 22, { font: "$font2", fw: 800, show: "title" }),
     txt(X, Y - 34, 2 * T + 410, 34, "Ozark Tigers Basketball", 22, { font: "$font2", fw: 800, show: "!title" })],
    team("t1", X), team("t2", X + T), [
      box(X + 2 * T, Y, 110, R + 26, "#1c1c22", { name: "Quarter box" }), txt(X + 2 * T, Y, 110, R + 26, "{period}", 36, { font: "$font2", fw: 800 }),
      box(X + 2 * T + 110, Y, 200, R + 26, "#0b0b0d", { name: "Clock box" }), txt(X + 2 * T + 110, Y, 200, R + 26, "{clock}", 46, { font: "$font2", fw: 800 }),
      txt(X + 2 * T + 110, Y, 200, R + 26, "{status}", 40, { font: "$font2", fw: 800, show: "final", bg: "#0b0b0d" }),
      box(X + 2 * T + 310, Y, 100, R + 26, "$acc", { name: "Shot clock box", show: "shot" }), txt(X + 2 * T + 310, Y, 100, R + 26, "{shot}", 46, { font: "$font2", fw: 800, col: "#ffffff", show: "shot" }),
    ]);
  const wbug = wrestleRows(90, 846, 1100, { rowH: 70 });
  return pack("headerbar", "Header Bar", "Wide team-colour bar with a title strip on top and fouls and timeouts underneath.", { font: "Barlow Condensed", font2: "Barlow Condensed" }, hbug, wbug, { anim: "up" }, ltBar(1), popTag(1), cardFrame(1));
}


// ---------- 10–11. Mat Line: one-line wrestling bug (wrestler panels in team colour, band
// colour under each name, team score box, then period, clock, weight + match) ----------
function matLine(X, Y, dark) {
  const R = 76, PW = 430, TB = 84;
  const side = (w, t, x) => [
    box(x, Y, PW, R, "@" + t + ".color", { fill2: "rgba(0,0,0,.35)", ang: 180, name: "Wrestler panel" }),
    box(x, Y + R, PW, 7, "@" + w + ".color", { name: "Band colour" }),
    img(x + 8, Y + 8, 62, R - 16, t + ".logo", { show: t + ".logo" }), txt(x + 8, Y + 8, 62, R - 16, "{" + t + ".short}", 22, { show: "!" + t + ".logo", col: "#ffffff" }),
    txt(x + 80, Y, PW - 180, R, "{" + w + ".name}", 44, { al: "l", font: "$font2", fw: 800, up: false, tsh: true }),
    txt(x + PW - 150, Y + 4, 60, 20, "{" + w + ".topTx}", 15, { font: "$font2", fw: 800, col: "#f2b51c", show: w + ".top" }),
    txt(x + PW - 90, Y, 84, R, "{" + w + ".score}", 54, { font: "$font2", fw: 800 }),
    box(x + PW, Y, TB, R + 7, dark ? "$mid" : "#ffffff", { name: "Team score box" }),
    txt(x + PW, Y + 4, TB, 32, "{" + t + ".short}", 22, { col: dark ? "$sub" : "#111114", font: "$font2", fw: 800 }),
    txt(x + PW, Y + 34, TB, 44, "{" + t + ".score}", 36, { col: dark ? "$text" : "#111114", font: "$font2", fw: 800 }),
  ];
  const S = PW + TB, x3 = X + 2 * S;
  return [].concat(side("w1", "t1", X), side("w2", "t2", X + S), [
    box(x3, Y, 140, R + 7, dark ? "#2a2a31" : "#d9dbe0", { name: "Period box" }),
    txt(x3, Y, 140, R + 7, "{period}", 40, { col: dark ? "#ffffff" : "#111114", font: "$font2", fw: 800, up: false }),
    box(x3 + 140, Y, 190, R + 7, dark ? "$dark" : "#ffffff", { name: "Clock box" }),
    txt(x3 + 140, Y, 190, R + 7, "{clock}", 50, { col: dark ? "#ffffff" : "#111114", font: "$font2", fw: 800 }),
    box(x3 + 330, Y, 210, R + 7, dark ? "$mid" : "#f3f4f6", { name: "Weight box", bw: dark ? 0 : 0 }),
    txt(x3 + 330, Y + 6, 210, 38, "{wtNum} lbs", 32, { col: dark ? "#ffffff" : "#111114", font: "$font2", fw: 800, up: false }),
    txt(x3 + 330, Y + 42, 210, 34, "{match}", 24, { col: dark ? "$sub" : "#3a3a44", font: "$font2", fw: 700, up: false }),
    txt(x3 + 330, Y - 32, 210, 30, "{label}", 20, { font: "$font2", fw: 800, show: "label", bg: "$acc", col: "#ffffff" }),
  ]);
}
function matline() {
  n = 0;
  const wb = matLine(190, 966, false);
  const hb = colorbars().g.hbug.els; n = 500;
  return pack("matline", "Mat Line", "One-line wrestling scorebug: wrestler names in team colour with the band colour underneath, team scores, period, clock, weight and match number.", { font: "Barlow Condensed", font2: "Barlow Condensed" }, hb, wb, { anim: "up" }, ltBar(1), popTag(1), cardFrame(1));
}
function matlinedark() {
  n = 0;
  const wb = matLine(190, 966, true);
  const hb = strip().g.hbug.els; n = 500;
  return pack("matlinedark", "Mat Line Dark", "The one-line wrestling scorebug with dark boxes for the team scores, period, clock and weight.", { dark: "#000000", mid: "#1c1c22", lite: "#3a3a42", font: "Barlow Condensed", font2: "Barlow Condensed" }, hb, wb, { anim: "up" }, ltBar(1), popTag(1), cardFrame(0));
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

const MAKERS = { primetime: primetime, classic: classic, bar: bar, strip: strip, colorbars: colorbars, headerbar: headerbar, matline: matline, matlinedark: matlinedark, corner: corner, glass: glass, angle: angle };
export const PRESETS = Object.keys(MAKERS);
export function preset(key) { const m = MAKERS[key]; return m ? m() : null; }
export function allPresets() { return PRESETS.map(function (k) { return MAKERS[k](); }); }
