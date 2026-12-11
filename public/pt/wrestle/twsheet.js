// Trackwrestling "Dual Score Sheet" PDF → { us, them, team, bouts }.
// Each bout: two wrestler rows (ours first). Moves (Td3, E1, R2, N2-N4, SW, P1…) sit on the row of the
// wrestler they belong to, left to right in the order they happened; the result text sits on the
// winner's row; team points sit under the team columns. An * before the weight marks an exhibition. pages: [[{s,x,y,w}]] (pdf.js text runs).
const RES = { "fall": "FALL", "tf": "TF", "md": "MD", "dec": "DEC", "for.": "FOR", "for": "FOR", "inj.": "DEF", "inj": "DEF", "def.": "DEF", "dq": "DQ", "dq.": "DQ", "bye": "FOR" };
const MOVE = /^(Td3|Td2|T3|T2|E1|R2|R3|N2|N3|N4|N5|SW|S1|S2|P1|P2|Ca|C1|[+-]\d)$/i;
export function parseDualSheet(pages) {
  const items = pages.flatMap((p, pi) => p.map((i) => ({ ...i, y: i.y - pi * 2000 })));
  const title = (items.find((i) => /\svs\.?\s/i.test(i.s) && i.x < 60) || {}).s || "";
  const tm = title.match(/^(.+?)\s+vs\.?\s+(.+)$/i);
  const head = items.filter((i) => i.s === "Result" || /^[A-Z][A-Z .'-]+$/.test(i.s));
  // header row: "Weight Wrestlers Period 1 … Result OZARK JOPLIN" (tournament match sheets stop at Period 3)
  const resH = items.find((i) => i.s === "Result"), wrH = items.find((i) => i.s === "Wrestlers");
  const hdrY = resH ? resH.y : wrH ? wrH.y : null;
  const teamCols = resH ? items.filter((i) => Math.abs(i.y - hdrY) < 3 && i.x > resH.x + 20).sort((a, b) => a.x - b.x) : [];
  const colX = teamCols.map((i) => i.x); // [usX, themX] (team points are left-aligned under the team names)
  const resX = resH ? resH.x : 1e9;
  const p1x = (items.find((i) => /^Period 1$/.test(i.s)) || { x: 100 }).x;
  const p2x = (items.find((i) => /^Period 2$/.test(i.s)) || { x: 1e9 }).x, p3x = (items.find((i) => /^Period 3$/.test(i.s)) || { x: 1e9 }).x;
  const c1x = (items.find((i) => /^Choice 1$/.test(i.s)) || { x: p2x }).x;
  const perOf = (x) => (x >= p3x - 4 ? "3" : x >= p2x - 4 ? "2" : x >= c1x - 4 ? "2" : "1");
  const body = items.filter((i) => hdrY == null || i.y < hdrY - 4);
  // name rows: text at the Wrestlers column
  const nameX = (items.find((i) => i.s === "Wrestlers") || { x: 39 }).x;
  const names = body.filter((i) => Math.abs(i.x - nameX) < 6 && i.s && !/^Team Score/i.test(i.s));
  // bout starts: items at the weight column (weight, *, *120)
  const wX = (items.find((i) => i.s === "Weight") || { x: 12 }).x;
  const starts = body.filter((i) => Math.abs(i.x - wX) < 6 && /^\*?\s*\d{2,3}[A-Z]?$|^\*$/i.test(i.s)).sort((a, b) => b.y - a.y);
  const tsLine = body.find((i) => /^Team Score/i.test(i.s));
  const bouts = [];
  starts.forEach((st, k) => {
    const yTop = st.y + 3, yBot = k + 1 < starts.length ? starts[k + 1].y + 3 : (tsLine ? tsLine.y + 3 : -1e9);
    const inB = (i) => i.y <= yTop && i.y > yBot;
    let rows = names.filter(inB).sort((a, b) => b.y - a.y);
    // a name run can hold "Name Bye" / "Name For."
    const nm = rows.map((r) => ({ y: r.y, n: r.s.replace(/\s+(Bye|For\.?)$/i, "").trim(), tag: (r.s.match(/\s(Bye|For\.?)$/i) || [])[1] }));
    const B = items.filter(inB);
    const exh = /^\*/.test(st.s);
    const wt = st.s.replace(/[^\dA-Z]/gi, "").toUpperCase(); // "144A": JV brackets split one weight into pools
    const rowOf = (y) => { let b = 0, d = 1e9; nm.forEach((r, i) => { const dd = Math.abs(r.y - 2 - y); if (dd < d) { d = dd; b = i; } }); return b; };
    const moves = B.filter((i) => i.x >= p1x - 4 && i.x < resX - 4 && MOVE.test(i.s)).sort((a, b) => a.x - b.x || b.y - a.y);
    const res = B.find((i) => Math.abs(i.x - resX) < 8 && i.s);
    const tp = colX.map((cx) => { const v = B.filter((i) => Math.abs(i.x - cx) < 8 && /^\d+$/.test(i.s)); return v.length ? +v[0].s : 0; });
    // result text: "TF 18-0 2:33", "Fall 1:41", "Dec 10-3", "MD 15-4", "For.", "Bye", "Inj. 0:07"
    let rt = res ? res.s : (nm.find((r) => r.tag) || {}).tag || "";
    const m = rt.match(/^([A-Za-z.]+)\s*(\d+-\d+)?\s*(\d+:\d{2})?/);
    const type = m ? RES[m[1].toLowerCase()] || "" : "";
    let wi = res ? rowOf(res.y) : -1;
    // one wrestler only (bye/forfeit): side from team points, or the only name
    let sides;
    if (nm.length >= 2) sides = [0, 1];
    else sides = [tp[1] > tp[0] ? 1 : 0];
    if (nm.length === 1) wi = 0;
    const ev = moves.map((i) => {
      const r = rowOf(i.y), s = sides.length === 2 ? (r === 0 ? "h" : "a") : (sides[0] === 0 ? "h" : "a");
      const c = i.s.toUpperCase();
      const k = /^TD?/.test(c) ? "TD" : c === "E1" ? "E" : /^R/.test(c) ? "R" : /^N(\d)/.test(c) ? "NF" + Math.min(4, Math.max(2, +c[1])) : c === "SW" ? "STALL" : /^C/.test(c) ? "CAUT" : "ADJ";
      const p = perOf(i.x);
      return k === "ADJ" ? { k, s, n: /^-/.test(c) ? -(+c.replace(/\D/g, "") || 1) : +c.replace(/\D/g, "") || 1, p, src: c } : { k, s, p, src: c };
    });
    const hn = nm.length >= 2 ? nm[0].n : sides[0] === 0 ? (nm[0] || {}).n || "" : "";
    const an = nm.length >= 2 ? nm[1].n : sides[0] === 1 ? (nm[0] || {}).n || "" : "";
    let w = wi < 0 ? (tp[0] > tp[1] ? "h" : tp[1] > tp[0] ? "a" : "") : nm.length >= 2 ? (wi === 0 ? "h" : "a") : sides[0] === 0 ? "h" : "a";
    bouts.push({ wt, exh, hn, an, w, type, score: m && m[2] ? m[2] : "", time: m && m[3] ? m[3] : "", tp: { h: tp[0], a: tp[1] }, ev, raw: rt });
  });
  const ts = tsLine ? (tsLine.s.match(/(\d+)\s+(\d+)/) || []) : [];
  let tsv = ts.length ? [+ts[1], +ts[2]] : null;
  if (!tsv && tsLine) { const v = items.filter((i) => Math.abs(i.y - tsLine.y) < 3 && /^\d+$/.test(i.s)).sort((a, b) => a.x - b.x).map((i) => +i.s); if (v.length >= 2) tsv = v; }
  return { us: tm ? tm[1].trim() : (teamCols[0] || {}).s || "", them: tm ? tm[2].trim() : (teamCols[1] || {}).s || "", team: tsv ? { h: tsv[0], a: tsv[1] } : null, bouts };
}


// Trackwrestling "Event Matches" (a team's results at a tournament):
//   "106 lbs. Semifinals - Josh Laney (Ozark) over Lance LaPlant (Seckman) (Dec 6-1) Yes Yes"
//   "106 lbs. Champ. Round 1 - Josh Laney (Ozark) received a bye No Yes"
// → { team, event, matches: [{ wt, round, w1, t1, w2, t2, res, bye }] } (w1 is the winner)
export function parseEventMatches(pages) {
  const rows = (items) => { const R = []; for (const i of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) { const r = R.find((r) => Math.abs(r.y - i.y) <= 3); if (r) r.push(i); else { const n = [i]; n.y = i.y; R.push(n); } } for (const r of R) r.sort((a, b) => a.x - b.x); return R; };
  const lines = pages.flatMap((p) => rows(p).map((r) => r.map((i) => i.s).join(" ").replace(/[\u0000-\u001f\u007f-\u009f\ue000-\uf8ff]/g, " ").replace(/\s+/g, " ").trim()));
  const team = ((lines.find((l) => /^Team:/i.test(l)) || "").match(/^Team:\s*(.+)$/i) || [])[1] || "";
  const event = lines.find((l) => l && !/^(Team:|Weight\b|Click here|\d+\s*lbs\.)/i.test(l) && !/\bover\b|received a bye/.test(l) && l.length > 8) || "";
  const matches = [];
  for (const l of lines) {
    // "106 lbs. Semifinals - …" or, on JV/pool events, "144A Round 1 - …" and sometimes no round at all
    const m = l.match(/^(\d{2,3}[A-Z]?)\s*(?:lbs\.)?\s+(?:(.+?)\s+-\s+)?([^()]+?)\s+\(([^)]+)\)\s+(over|received a bye)\s*(.*)$/i);
    if (!m) continue;
    const [, wtRaw, round = "", w1, t1, kind, rest] = m, wt = wtRaw.toUpperCase();
    if (/bye/i.test(kind)) { matches.push({ wt, round, w1, t1, bye: true }); continue; }
    const o = rest.match(/^(.+?)\s+\(([^)]+)\)\s+\(([^)]+)\)/);
    if (!o) continue;
    matches.push({ wt, round, w1, t1, w2: o[1], t2: o[2], res: o[3] });
  }
  // A match between two of our own wrestlers is listed under both of them: keep it once.
  const seen = new Set(), out = [], low = (x) => String(x || "").toLowerCase();
  for (const x of matches) {
    const k = [x.wt, low(x.round), low(x.w1), low(x.w2), low(x.res), x.bye ? 1 : 0].join("|");
    if (!seen.has(k)) { seen.add(k); out.push(x); }
  }
  return { team, event, matches: out };
}
// "Dec 6-1" / "Fall 1:05" / "MD 21-9" / "TF 25-8 5:02" / "M. For." / "For." / "Inj. 2:10" / "DQ" / "SV-1 3-1" / "TB-1 2-1"
export function resultOf(t) {
  const s = String(t || "").trim(), sc = (s.replace(/\d+:\d{2}/g, "").replace(/\b(SV|TB|UTB)-\d\b/gi, "").match(/(\d+)\s*-\s*(\d+)/) || []).slice(1).join("-"), tm = (s.match(/(\d+:\d{2})/) || [])[1] || "";
  const type = /^fall/i.test(s) ? "FALL" : /^tf/i.test(s) ? "TF" : /^md/i.test(s) ? "MD" : /for\.?/i.test(s) ? "FOR" : /^(inj|def)/i.test(s) ? "DEF" : /^dq/i.test(s) ? "DQ" : /^(dec|sv|tb|ut)/i.test(s) ? "DEC" : "";
  return { type, score: type === "FALL" || type === "FOR" ? "" : sc, time: type === "FALL" || type === "TF" || type === "DEF" ? tm : "" };
}
// placement from a place match: "1st Place Match" → winner 1, loser 2
export function placeOf(round, won) { const m = String(round || "").match(/(\d+)(st|nd|rd|th)\s+place/i); return m ? +m[1] + (won ? 0 : 1) : 0; }
