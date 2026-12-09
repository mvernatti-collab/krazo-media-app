// Clean PNGs for social from a game: halftime, final, box score, top performers.
// Drawn on a canvas in the program's graphics package (or this game's look).
import { ink } from "/pt/ink.js";
import { derive, theme, logoOf, leaders, pct, playerName, blankLine, usSide, other, qLabel, FONT_CSS, loadProg, saveProg, esc } from "/pt/hoops/hoops.js";

// Wording on the PNGs. Each program can change it (✎ Wording next to the PNG buttons);
// it's saved in the program's brand as pngText. {team} is replaced with a team name.
export const WORDS = {
  final: ["Final", "Final title"],
  live: ["Score update", "Title when the game isn't over yet"],
  half: ["Halftime", "Halftime title"],
  box: ["Box score", "Box score title"],
  lead: ["Top performers", "Top performers title"],
  win: ["{team} win", "Winner banner when we win"],
  loss: ["{team} wins", "Winner banner when they win"],
  scorers: ["Leading scorers", "Leading scorers heading (wide size)"],
  leaders: ["{team} leaders", "Top performers heading"],
  footer: ["", "Footer text (blank = program handle)"],
};
export const words = (P) => { const o = {}; const c = (P && P.brand && P.brand.pngText) || {}; for (const k in WORDS) o[k] = typeof c[k] === "string" && (c[k].trim() || k === "footer") ? c[k] : WORDS[k][0]; return o; };
const fillTeam = (s, name) => String(s || "").replace(/\{team\}/g, name);

const SIZES = { post: [1080, 1350], wide: [1920, 1080], sq: [1080, 1080] };
function loadImg(src) { return new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
async function fonts(font) {
  if (!document.querySelector(`link[href="${FONT_CSS}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = FONT_CSS; document.head.appendChild(l); }
  try { await Promise.race([Promise.all([document.fonts.load(`80px "${font}"`), document.fonts.load(`80px "Anton"`)]), new Promise((r) => setTimeout(r, 2500))]); } catch {}
}
const dateTx = (G) => (G.date ? new Date(G.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");

// The game as it stood at halftime: only plays from Q1 and Q2, so the score, shooting,
// rebounds and leaders on the Halftime PNG are first-half numbers even after the game ends.
export function atHalf(G) {
  const H = JSON.parse(JSON.stringify(G));
  H.ev = (G.ev || []).filter((e) => (e.q || 1) <= 2);
  H.q = Math.min(G.q || 2, 2);
  if (H.status === "final") H.status = "half";
  delete H.fin; // a final score from the scoreboard isn't the halftime score
  if (G.slq && G.slq[2]) H.fin = { h: G.slq[2].h, a: G.slq[2].a }; // the board's score at the end of Q2, when we have it
  delete H.box; delete H.fq; // typed-in full-game stats can't be split by half
  return H;
}

export async function renderPng(kind, G, P, { size = "post", look = {} } = {}) {
  if (kind === "half") G = atHalf(G);
  const [W, H] = SIZES[size] || SIZES.post, wide = W > H;
  const t = theme(P.brand, look), F = `"${t.font}", Anton, Impact, sans-serif`;
  await fonts(t.font);
  const D = derive(G), us = usSide(G), them = other(us);
  const [lh, la, kz] = await Promise.all([loadImg(await logoOf(G.t.h)), loadImg(await logoOf(G.t.a)), loadImg("/pt/krazo.png")]);
  const LG = { h: lh, a: la };
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  const txt = (s, X, Y, sz, col = t.text, al = "left", maxW = 0, font = F) => {
    s = String(s ?? "").toUpperCase(); let z = sz; x.font = `${z}px ${font}`;
    if (maxW) while (z > 10 && x.measureText(s).width > maxW) { z -= 2; x.font = `${z}px ${font}`; }
    x.fillStyle = col; x.textAlign = al; x.textBaseline = "alphabetic"; x.fillText(s, X, Y); return z;
  };
  const rect = (X, Y, w, h, col) => { x.fillStyle = col; x.fillRect(X, Y, w, h); };
  const logo = (s, X, Y, sz) => {
    const im = LG[s];
    if (im) { const k = Math.min(sz / im.width, sz / im.height); const w = im.width * k, h = im.height * k; x.drawImage(im, X + (sz - w) / 2, Y + (sz - h) / 2, w, h); }
    else { rect(X, Y, sz, sz, G.t[s].color || "#444"); txt(G.t[s].short, X + sz / 2, Y + sz * 0.64, sz * 0.36, ink(G.t[s].color || "#444"), "center", sz * 0.9); }
  };
  // background + frame
  rect(0, 0, W, H, t.dark);
  rect(0, 0, W, 10, t.acc);
  const pad = wide ? 70 : 60;
  const Wd = words(P);
  const title = { half: Wd.half, final: G.status === "final" ? Wd.final : Wd.live, box: Wd.box, lead: Wd.lead }[kind] || "Score";
  // header
  const hh = wide ? 150 : 170;
  rect(0, 10, W, hh, t.acc);
  txt(title, pad, 10 + hh * 0.7, wide ? 96 : 104, "#fff", "left", W * 0.6);
  txt([G.level, dateTx(G)].filter(Boolean).join(" · "), W - pad, 10 + hh * 0.42, 30, "#fff", "right", W * 0.36);
  txt(`${G.t.h.short} vs ${G.t.a.short}`, W - pad, 10 + hh * 0.74, 30, "#fff", "right", W * 0.36);
  let y = 10 + hh;
  // footer
  const fh = 96;
  rect(0, H - fh, W, fh, t.mid);
  if (kz) { const k = 56 / kz.height; x.drawImage(kz, pad, H - fh + 20, kz.width * k, 56); }
  txt(Wd.footer.trim() || P.brand.handle || "Krazo Media", W - pad, H - fh / 2 + 12, 34, t.sub, "right", W * 0.6);
  const bodyH = H - fh - y;

  const scoreBlock = (Y, h) => {
    if (wide) {
      const half = W / 2, lz = h * 0.66;
      for (const [s, i] of [["h", 0], ["a", 1]]) {
        const x0 = i ? half + 40 : pad, dir = i ? -1 : 1;
        logo(s, i ? W - pad - lz : pad, Y + (h - lz) / 2, lz);
        txt(G.t[s].name, i ? W - pad - lz - 30 : pad + lz + 30, Y + h * 0.42, 48, t.text, i ? "right" : "left", half - lz - 240);
        txt(G.t[s].mascot || "", i ? W - pad - lz - 30 : pad + lz + 30, Y + h * 0.66, 28, t.sub, i ? "right" : "left", half - lz - 240);
        txt(D[s], i ? half + 70 : half - 70, Y + h * 0.74, h * 0.72, D[s] >= D[other(s)] ? t.text : t.sub, i ? "left" : "right");
      }
      txt("–", W / 2, Y + h * 0.62, 70, t.sub, "center");
    } else {
      const rh = h / 2, lz = rh * 0.7;
      for (const [s, i] of [["h", 0], ["a", 1]]) {
        const Y0 = Y + i * rh; rect(0, Y0, 18, rh - 6, G.t[s].color || "#444");
        logo(s, pad, Y0 + (rh - lz) / 2, lz);
        txt(G.t[s].name, pad + lz + 30, Y0 + rh * 0.5, 54, t.text, "left", W - pad * 2 - lz - 300);
        txt(G.t[s].mascot || "", pad + lz + 30, Y0 + rh * 0.76, 30, t.sub, "left", W - pad * 2 - lz - 300);
        txt(D[s], W - pad, Y0 + rh * 0.8, rh * 0.78, D[s] >= D[other(s)] ? t.text : t.sub, "right");
        if (i === 0) rect(pad, Y0 + rh - 3, W - pad * 2, 3, t.lite);
      }
    }
  };
  const statRows = (X, Y, w, rowH, rows) => {
    const A = D.T.h, B = D.T.a;
    const all = { fg: ["FG", `${A.fgm}-${A.fga}`, `${B.fgm}-${B.fga}`, A.fgm, B.fgm], fgp: ["FG %", pct(A.fgm, A.fga), pct(B.fgm, B.fga), A.fgm / (A.fga || 1), B.fgm / (B.fga || 1)], tp: ["3PT", `${A.tpm}-${A.tpa}`, `${B.tpm}-${B.tpa}`, A.tpm, B.tpm], ft: ["FT", `${A.ftm}-${A.fta}`, `${B.ftm}-${B.fta}`, A.ftm, B.ftm], reb: ["Rebounds", A.reb, B.reb, A.reb, B.reb], ast: ["Assists", A.as, B.as, A.as, B.as], to: ["Turnovers", A.to, B.to, -A.to, -B.to], stl: ["Steals", A.st, B.st, A.st, B.st] };
    rows.forEach((k, i) => {
      const [l, a, b, va, vb] = all[k], Yr = Y + i * rowH;
      rect(X, Yr + rowH - 3, w, 3, t.mid);
      txt(a, X + w * 0.12, Yr + rowH * 0.72, rowH * 0.6, va > vb ? t.acc : t.text, "center");
      txt(l, X + w / 2, Yr + rowH * 0.66, rowH * 0.38, t.sub, "center");
      txt(b, X + w * 0.88, Yr + rowH * 0.72, rowH * 0.6, vb > va ? t.acc : t.text, "center");
    });
  };
  const leadRows = (X, Y, w, rowH, list) => {
    list.forEach(({ s, pl, L }, i) => {
      const Yr = Y + i * rowH, nb = rowH * 0.8;
      rect(X, Yr + (rowH - nb) / 2, nb, nb, G.t[s].color || "#444");
      txt(pl.n, X + nb / 2, Yr + (rowH - nb) / 2 + nb * 0.72, nb * 0.6, ink(G.t[s].color || "#444"), "center");
      txt(playerName(pl), X + nb + 24, Yr + rowH * 0.48, rowH * 0.36, t.text, "left", w - nb - 200);
      txt(`${G.t[s].short} · ${L.reb} reb · ${L.as} ast · ${L.fgm}-${L.fga} fg${L.tpm ? " · " + L.tpm + " 3pt" : ""}`, X + nb + 24, Yr + rowH * 0.78, rowH * 0.22, t.sub, "left", w - nb - 200);
      txt(L.pts, X + w, Yr + rowH * 0.66, rowH * 0.5, t.text, "right"); txt("pts", X + w, Yr + rowH * 0.88, rowH * 0.16, t.sub, "right");
    });
  };
  const qLine = (X, Y, w, rowH) => {
    const n = Math.max(4, D.byQ.h.length, D.byQ.a.length), cw = Math.min(110, (w - 160) / (n + 1));
    const cols = Array.from({ length: n }, (_, i) => qLabel(i + 1)).concat("T");
    // A finished game shows every quarter, even if the scorer's quarter got set back afterwards.
    const lastQ = (G.ev || []).reduce((m, e) => Math.max(m, e.q || 1), 0);
    const shownQ = G.status === "final" ? n : Math.max(G.q || 1, lastQ);
    cols.forEach((q, i) => txt(q, X + 160 + cw * i + cw / 2, Y + rowH * 0.7, rowH * 0.4, t.sub, "center"));
    ["h", "a"].forEach((s, r) => {
      const Yr = Y + (r + 1) * rowH; rect(X, Yr, w, rowH - 4, t.mid);
      txt(G.t[s].short, X + 20, Yr + rowH * 0.68, rowH * 0.5, t.text, "left", 130);
      cols.forEach((q, i) => txt(i < n ? (i < shownQ ? D.byQ[s][i] || 0 : "–") : D[s], X + 160 + cw * i + cw / 2, Yr + rowH * 0.68, rowH * 0.5, i === n ? t.acc : t.text, "center"));
    });
  };

  if (kind === "half" || kind === "final") {
    const sh = wide ? 250 : size === "sq" ? 330 : 340;
    scoreBlock(y + 20, sh); y += sh + 40;
    if (kind === "final" && G.status === "final") {
      const w = D[us] > D[them] ? us : D[them] > D[us] ? them : "";
      if (w) { rect(pad, y - 20, W - pad * 2, 64, G.t[w].color || t.acc); txt(fillTeam(w === us ? Wd.win : Wd.loss, G.t[w].name), W / 2, y + 26, 40, ink(G.t[w].color || t.acc), "center", W - pad * 3); y += 64; }
    }
    const rest = H - fh - y - 20;
    const lst = [...leaders(G, D, "h", 1), ...leaders(G, D, "a", 1)].map((o, i) => ({ ...o, s: o.pl && (G.t.h.roster || []).includes(o.pl) ? "h" : "a" }));
    if (wide) {
      const cw = (W - pad * 3) / 2;
      statRows(pad, y, cw, Math.min(84, rest / 5), ["fgp", "tp", "ft", "reb", "to"]);
      txt(Wd.scorers, pad * 2 + cw, y + 40, 32, t.sub, "left");
      leadRows(pad * 2 + cw, y + 60, cw, Math.min(150, (rest - 60) / 2), lst);
    } else {
      const rows = size === "sq" ? ["fgp", "tp", "reb"] : ["fgp", "tp", "reb", "to"];
      const rowH = Math.min(58, (rest * 0.45) / rows.length);
      if (size !== "sq") { qLine(pad, y, W - pad * 2, 52); y += 52 * 3 + 16; }
      statRows(pad, y, W - pad * 2, rowH, rows); y += rowH * rows.length + 24;
      const lr = Math.min(130, (H - fh - y - 10) / 2);
      if (lr > 60) leadRows(pad, y, W - pad * 2, lr, lst);
    }
  } else if (kind === "box") {
    const s = us, ro = (G.t[s].roster || []).map((pl) => ({ pl, L: D.P[s][pl.id] || blankLine() })).filter(({ pl, L }) => Object.values(L).some((v) => v) || (G.on[s] || []).includes(pl.id)).sort((a, b) => b.L.pts - a.L.pts);
    txt(`${G.t.h.name} ${D.h} – ${D.a} ${G.t.a.name}`, pad, y + 70, 50, t.text, "left", W - pad * 2); y += 100;
    const cols = wide ? ["PTS", "FG", "3PT", "FT", "REB", "AST", "STL", "BLK", "TO", "PF"] : ["PTS", "FG", "3PT", "FT", "REB", "AST", "STL"];
    const val = (L, k) => ({ PTS: L.pts, FG: `${L.fgm}-${L.fga}`, "3PT": `${L.tpm}-${L.tpa}`, FT: `${L.ftm}-${L.fta}`, REB: L.reb, AST: L.as, STL: L.st, BLK: L.bk, TO: L.to, PF: L.pf }[k]);
    const nameW = wide ? 620 : 380, cw = (W - pad * 2 - nameW) / cols.length;
    const rowH = Math.min(wide ? 62 : 66, (H - fh - y - 30) / (ro.length + 2));
    rect(pad, y, W - pad * 2, rowH, t.mid);
    txt(G.t[s].name, pad + 16, y + rowH * 0.7, rowH * 0.45, t.sub, "left", nameW - 20);
    cols.forEach((k, i) => txt(k, pad + nameW + cw * i + cw / 2, y + rowH * 0.7, rowH * 0.4, t.sub, "center"));
    y += rowH;
    for (const { pl, L } of [...ro, { pl: null, L: D.T[s] }]) {
      if (!pl) rect(pad, y, W - pad * 2, rowH, t.lite); else rect(pad, y + rowH - 2, W - pad * 2, 2, t.mid);
      txt(pl ? `#${pl.n} ${playerName(pl)}` : "Totals", pad + 16, y + rowH * 0.7, rowH * 0.48, t.text, "left", nameW - 24);
      cols.forEach((k, i) => txt(val(L, k), pad + nameW + cw * i + cw / 2, y + rowH * 0.7, rowH * 0.48, k === "PTS" ? t.acc : t.text, "center", cw - 6));
      y += rowH;
    }
  } else if (kind === "lead") {
    scoreBlock(y + 20, wide ? 200 : 300); y += (wide ? 200 : 300) + 50;
    const top = leaders(G, D, us, 3).map((o) => ({ ...o, s: us }));
    txt(fillTeam(Wd.leaders, G.t[us].name), pad, y, 36, t.sub, "left"); y += 20;
    leadRows(pad, y, W - pad * 2, Math.min(wide ? 170 : 190, (H - fh - y - 20) / 3), top);
  }
  return c;
}
export async function exportPng(kind, G, P, opts = {}) {
  const c = await renderPng(kind, G, P, opts);
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  const name = `${G.date || "game"}-${G.t.h.short}-vs-${G.t.a.short}-${kind}-${opts.size || "post"}.png`.toLowerCase().replace(/[^a-z0-9.-]+/g, "-");
  const file = new File([blob], name, { type: "image/png" });
  // Phones and iPads: the share sheet saves to Photos or posts straight to an app.
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android|Macintosh/.test(navigator.userAgent) && "ontouchend" in document) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ✎ Wording: edit the text on the PNGs with a live preview. Saves to the program, so
// every game and every device gets the same wording. Returns the saved program, or null.
export function editWording(G, P, kind = "final") {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    d.style.cssText = "max-width:min(860px,96vw);width:100%;border:1px solid #2a2a31;border-radius:16px;background:#151518;color:#fff;padding:18px;font:15px/1.4 Inter,system-ui,sans-serif";
    const cur = words(P), draft = { ...cur };
    const inp = "width:100%;box-sizing:border-box;background:#0b0b0d;color:#fff;border:1px solid #2a2a31;border-radius:8px;padding:8px 10px;font:inherit";
    d.innerHTML = `<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><b style="font:400 26px Anton,Impact;text-transform:uppercase;flex:1">PNG wording</b>
        <button data-x style="background:none;border:1px solid #2a2a31;color:#fff;border-radius:8px;padding:7px 12px;cursor:pointer">Cancel</button>
        <button data-save style="background:#ed1c24;border:0;color:#fff;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer">Save</button></div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:16px">
        <div>${Object.entries(WORDS).map(([k, [def, label]]) => `<label style="display:block;margin-bottom:9px"><span style="font-size:12px;color:#9b9ba5">${esc(label)}${def ? ` · default “${esc(def)}”` : ""}</span><input data-w="${k}" value="${esc(draft[k])}" style="${inp}"></label>`).join("")}
          <p style="font-size:12px;color:#9b9ba5;margin:4px 0 0">{team} becomes the team name. Saved for the whole program.</p></div>
        <div><select data-k style="${inp};margin-bottom:8px">${[["final", "Final"], ["half", "Halftime"], ["box", "Box score"], ["lead", "Top performers"]].map(([k, l]) => `<option value="${k}" ${k === kind ? "selected" : ""}>Preview: ${l}</option>`).join("")}</select>
          <div data-pv style="background:#000;border-radius:10px;overflow:hidden;min-height:200px"></div></div></div>`;
    document.body.appendChild(d); d.showModal();
    let tmr = 0, k = kind;
    const preview = async () => {
      try { const c = await renderPng(k, G, { ...P, brand: { ...P.brand, pngText: draft } }, { size: "post" }); c.style.cssText = "width:100%;height:auto;display:block"; const pv = d.querySelector("[data-pv]"); pv.innerHTML = ""; pv.appendChild(c); } catch {}
    };
    const done = (v) => { d.close(); d.remove(); resolve(v); };
    d.addEventListener("input", (e) => { const w = e.target.dataset.w; if (w) { draft[w] = e.target.value; clearTimeout(tmr); tmr = setTimeout(preview, 250); } });
    d.querySelector("[data-k]").onchange = (e) => { k = e.target.value; preview(); };
    d.querySelector("[data-x]").onclick = () => done(null);
    d.addEventListener("cancel", (e) => { e.preventDefault(); done(null); });
    d.querySelector("[data-save]").onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = "Saving…";
      try { const fresh = await loadProg(P.prog); fresh.brand = { ...fresh.brand, pngText: { ...draft } }; done(await saveProg(fresh)); }
      catch (err) { alert("Couldn't save: " + err.message); e.target.disabled = false; e.target.textContent = "Save"; }
    };
    preview();
  });
}
