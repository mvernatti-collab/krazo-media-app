// Scan a roster from photos or a PDF: take a picture of the roster sheet (or pick
// a screenshot / PDF), the AI reads it, and you check the players before they're added.
// If the AI isn't available, it reads the text on this device instead (less accurate).
import { esc, uid, parseRoster } from "/pt/hoops/hoops.js";

const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs";
const PDFJS_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs";
const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
const SHEETJS = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
const MAX = 1800;

function toJpeg(src, w, h) {
  const k = Math.min(1, MAX / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}
function imageFile(file) {
  return new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { ok(toJpeg(i, i.naturalWidth, i.naturalHeight)); URL.revokeObjectURL(u); }; i.onerror = () => no(new Error("Couldn't open " + file.name)); i.src = u; });
}
async function pdfFile(file, maxPages = 4) {
  const lib = await import(PDFJS); lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const out = [];
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    const pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(3, MAX / Math.max(v0.width, v0.height)) });
    const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: x, viewport: vp }).promise;
    out.push(c.toDataURL("image/jpeg", 0.82));
  }
  return out;
}
// A PDF made in Canva, Word, etc. has real text: read it by position (rows by height on the
// page, left to right) instead of scanning a picture of it.
async function pdfRosterText(file) {
  const lib = await import(PDFJS); lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise, lines = [];
  for (let i = 1; i <= Math.min(doc.numPages, 4); i++) {
    const tc = await (await doc.getPage(i)).getTextContent(), rows = [];
    for (const it of tc.items) {
      const s = (it.str || "").trim(); if (!s) continue;
      const y = it.transform[5], x = it.transform[4], h = Math.abs(it.transform[3]) || 10;
      let r = rows.find((r) => Math.abs(r.y - y) < Math.max(3, h * 0.45)); if (!r) rows.push((r = { y, it: [] }));
      r.it.push({ x, s });
    }
    rows.sort((a, b) => b.y - a.y).forEach((r) => lines.push(r.it.sort((a, b) => a.x - b.x).map((t) => t.s).join(" ")));
  }
  return lines.join("\n");
}
async function toImages(files) {
  const out = [];
  for (const f of files) { if (/pdf/i.test(f.type) || /\.pdf$/i.test(f.name)) out.push(...(await pdfFile(f))); else out.push(await imageFile(f)); }
  return out.slice(0, 6);
}
// ---- spreadsheets (.xlsx, .xls, .csv): read the cells directly, no scanning needed ----
const isSheet = (f) => /\.(xlsx|xlsm|xls|csv|ods)$/i.test(f.name) || /spreadsheet|excel|csv/i.test(f.type);
const GRADE = { "9": "Fr", "10": "So", "11": "Jr", "12": "Sr", fr: "Fr", so: "So", jr: "Jr", sr: "Sr", freshman: "Fr", sophomore: "So", junior: "Jr", senior: "Sr" };
const cell = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
function grade(v) { const k = cell(v).toLowerCase().replace(/(st|nd|rd|th|\.)$/, ""); return GRADE[k] || cell(v); }
function height(v) { const t = cell(v); const m = t.match(/^(\d)\s*['’ -]\s*(\d{1,2})/); return m ? m[1] + "-" + m[2] : t; }
function splitName(t) { t = cell(t); if (t.includes(",")) { const [l, f] = t.split(",").map(cell); return [f, l]; } const w = t.split(" "); return [w.shift() || "", w.join(" ")]; }
// One sheet can hold several tables (a header row, players, a blank or coach line, another header…).
function playersFromRows(rows) {
  const out = []; let H = null;
  for (const r of rows) {
    const c = r.map(cell), low = c.map((x) => x.toLowerCase());
    const ni = low.findIndex((x) => /^(number|no\.?|#|num|jersey)$/.test(x)), mi = low.findIndex((x) => /name/.test(x));
    if (mi >= 0 && (ni >= 0 || low.some((x) => /^(year|yr|grade|class|height|ht|pos|position)$/.test(x)))) {
      const at = (re) => low.findIndex((x) => re.test(x));
      const fi = at(/^first/), li = at(/^last/);
      H = { n: ni, name: mi, f: fi, l: li, yr: at(/^(year|yr|grade|class)$/), ht: at(/^(height|ht)$/), pos: at(/^(pos|position)$/) };
      // "Name" over two columns (first | last) when the next header cell is blank
      if (H.f < 0 && H.l < 0 && !c[mi + 1]) { H.f = mi; H.l = mi + 1; }
      continue;
    }
    if (!H) continue;
    const num = H.n >= 0 ? c[H.n].replace(/^#\s*/, "") : "";
    if (/coach|manager|trainer|statistician/i.test(c.join(" "))) continue;
    let f = "", l = "";
    if (H.f >= 0 && H.l >= 0) { f = c[H.f]; l = c[H.l]; } else { [f, l] = splitName(c[H.name]); }
    if (!f && !l) continue;
    if (num && !/^\d{1,2}$/.test(num) && num !== "00") continue;
    out.push({ n: num, f, l, pos: H.pos >= 0 ? c[H.pos].toUpperCase() : "", yr: H.yr >= 0 ? grade(c[H.yr]) : "", ht: H.ht >= 0 ? height(c[H.ht]) : "" });
  }
  return out;
}
async function readSheets(file) {
  await loadScript(SHEETJS, "XLSX");
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: "array" });
  return wb.SheetNames.map((name) => ({ name, players: playersFromRows(window.XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false, defval: "" })) })).filter((x) => x.players.length);
}

async function readWithAi(images, sport) {
  const r = await fetch("/api/roster-scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ images, sport }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || "HTTP " + r.status);
  return j;
}
function loadScript(src, glob = "Tesseract") { return new Promise((ok, no) => { if (window[glob]) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("Couldn't load the text reader")); document.head.appendChild(s); }); }
async function readOnDevice(images, step) {
  await loadScript(TESSERACT);
  let text = "";
  for (let i = 0; i < images.length; i++) { step(`Reading page ${i + 1} of ${images.length} on this device…`); const r = await window.Tesseract.recognize(images[i], "eng"); text += "\n" + r.data.text; }
  // roster sheets often put the number after the name or use "#23"; normalise the common shapes
  const lines = text.split(/\n/).map((l) => l.replace(/[|_]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean)
    .map((l) => { const m = l.match(/^(.+?)\s+#?(\d{1,2})$/); return m && !/^[#\d]/.test(l) ? `${m[2]} ${m[1]}` : l; });
  return { team: "", mascot: "", players: parseRoster(lines.join("\n")), model: "device" };
}

const CSS = `.scn{max-width:min(860px,96vw)!important}
.scn .pick{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}
.scn .pick label{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:22px 10px;border:1px dashed #44444c;border-radius:14px;cursor:pointer;text-align:center;font-weight:700}
.scn .pick label span{font-weight:500;font-size:12px;color:#9a9aa3}
.scn .pick label b{font-size:30px}
.scn table input{width:100%;padding:6px 8px;font-size:14px}
.scn table td{padding:3px}
.scn .num{width:56px}.scn .sm{width:64px}
.scn .thumbs{display:flex;gap:6px;overflow-x:auto;margin:8px 0}
.scn .thumbs img{height:90px;border-radius:6px;border:1px solid #2b2b32}
.scn .spin{display:inline-block;width:16px;height:16px;border:3px solid #444;border-top-color:#ED1C24;border-radius:50%;animation:scn 0.8s linear infinite;vertical-align:-3px;margin-right:8px}
@keyframes scn{to{transform:rotate(360deg)}}`;

// openScan({ title, sport, allowReplace, onDone(players, { replace, team, mascot }) })
export function openScan(opts = {}) {
  if (!document.getElementById("scnCss")) document.head.insertAdjacentHTML("beforeend", `<style id="scnCss">${CSS}</style>`);
  const d = document.createElement("dialog"); d.className = "scn"; document.body.appendChild(d);
  const close = () => { d.close(); d.remove(); };
  let rows = [], info = {};
  const pick = (msg = "") => {
    d.innerHTML = `<div class="row"><div class="H" style="font-size:26px;flex:1">${esc(opts.title || "Scan a roster")}</div><button class="ghost" data-x>Close</button></div>
      <p class="sub">Take a picture of the roster sheet or program, or pick a screenshot or PDF. You'll check every player before anything is saved.</p>
      <div class="pick"><label><b>📷</b>Take a photo<span>Hold it flat, fill the frame</span><input type="file" accept="image/*" capture="environment" hidden data-f></label>
        <label><b>📄</b>Photo, screenshot or PDF<span>Up to 4 PDF pages or 6 photos</span><input type="file" accept="image/*,application/pdf" multiple hidden data-f></label>
        <label style="grid-column:1/-1;padding:14px 10px"><b>📊</b>Spreadsheet (Excel or CSV)<span>Best: read exactly, no scanning. Each tab can be its own team (Varsity, JV…)</span><input type="file" accept=".xlsx,.xls,.xlsm,.csv,.ods,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" hidden data-f></label></div>
      <div class="err">${esc(msg)}</div>`;
    d.querySelector("[data-x]").onclick = close;
    d.querySelectorAll("[data-f]").forEach((i) => (i.onchange = () => i.files.length && run([...i.files])));
  };
  const step = (t, thumbs = []) => { d.innerHTML = `<div class="H" style="font-size:26px">${esc(opts.title || "Scan a roster")}</div><div class="thumbs">${thumbs.map((s) => `<img src="${s}" alt="">`).join("")}</div><p><span class="spin"></span>${esc(t)}</p>`; };
  async function run(files) {
    const sh = files.find(isSheet);
    if (sh) {
      let tabs;
      try { step("Reading the spreadsheet…"); tabs = await readSheets(sh); } catch (e) { return pick("Couldn't read that spreadsheet: " + e.message); }
      if (!tabs.length) return pick("No players found in that spreadsheet. It needs a header row with Number and Name.");
      const use = (t) => { info = { team: "", mascot: "" }; rows = t.players.map((p) => ({ id: uid(6), ...p, bio: "", on: true })); review(tabs.length > 1 ? `From the "${t.name}" tab.` : "", []); };
      if (tabs.length === 1) return use(tabs[0]);
      d.innerHTML = `<div class="row"><div class="H" style="font-size:26px;flex:1">Which tab?</div><button class="ghost" data-x>Cancel</button></div>
        <p class="sub">${esc(sh.name)} has more than one roster. Pick the one for this team.</p>
        <div class="pick">${tabs.map((t, i) => `<label data-tab="${i}"><b>📋</b>${esc(t.name.trim())}<span>${t.players.length} players · ${esc(t.players.slice(0, 3).map((p) => p.f + " " + p.l).join(", "))}…</span></label>`).join("")}</div>`;
      d.querySelector("[data-x]").onclick = close;
      d.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => use(tabs[+b.dataset.tab])));
      return;
    }
    let images;
    try { step("Getting the pages ready…"); images = await toImages(files); } catch (e) { return pick(e.message); }
    if (!images.length) return pick("No pages found.");
    let res, note = "";
    // PDFs with real text: use it directly when it holds a roster
    const pdf = files.length === 1 && (/pdf/i.test(files[0].type) || /\.pdf$/i.test(files[0].name)) ? files[0] : null;
    if (pdf) { try { const pl = parseRoster(await pdfRosterText(pdf)); if (pl.length >= 3) res = { team: "", mascot: "", players: pl, model: "pdf-text" }; } catch {} }
    if (!res) try { step("Reading the roster…", images); res = await readWithAi(images, opts.sport || "basketball"); }
    catch (e) {
      try { res = await readOnDevice(images, (t) => step(t, images)); note = "The AI reader isn't available (" + e.message + "), so this was read on this device. It's less accurate. Check every line, or use the spreadsheet if you have one."; }
      catch (e2) { return pick("Couldn't read it: " + e.message); }
    }
    info = { team: res.team || "", mascot: res.mascot || "" };
    rows = (res.players || []).map((p) => ({ id: uid(6), n: p.n || "", f: p.f || "", l: p.l || "", pos: p.pos || "", yr: p.yr || "", ht: p.ht || "", bio: "", on: true }));
    review(note, images);
  }
  function review(note, images) {
    const nums = rows.map((r) => r.n).filter(Boolean), dup = new Set(nums.filter((n, i) => nums.indexOf(n) !== i));
    d.innerHTML = `<div class="row"><div class="H" style="font-size:26px;flex:1">Check the roster</div><button class="ghost" data-x>Cancel</button></div>
      ${info.team ? `<p class="sub">Read as <b>${esc(info.team)}</b>${info.mascot ? " " + esc(info.mascot) : ""}</p>` : ""}${note ? `<p class="err">${esc(note)}</p>` : ""}
      ${images.length ? `<div class="thumbs">${images.map((s) => `<img src="${s}" alt="">`).join("")}</div>` : ""}
      <div class="scroll" style="max-height:52vh;overflow:auto"><table class="t"><tr><th></th><th>#</th><th>First</th><th>Last</th><th>Pos</th><th>Yr</th><th>Ht</th></tr>
      ${rows.map((r, i) => `<tr data-i="${i}"><td><input type="checkbox" data-k="on" ${r.on ? "checked" : ""} style="width:auto"></td><td><input class="num" data-k="n" value="${esc(r.n)}" inputmode="numeric" ${dup.has(r.n) || !r.n ? 'style="border-color:#f59e0b"' : ""}></td><td><input data-k="f" value="${esc(r.f)}"></td><td><input data-k="l" value="${esc(r.l)}"></td><td><input class="sm" data-k="pos" value="${esc(r.pos)}"></td><td><input class="sm" data-k="yr" value="${esc(r.yr)}"></td><td><input class="sm" data-k="ht" value="${esc(r.ht)}"></td></tr>`).join("")}
      </table></div>
      <div class="row" style="margin-top:8px"><button class="ghost sm" data-add>+ Row</button><button class="ghost sm" data-again>Scan again</button><span class="muted" style="font-size:12px">${rows.length} found${dup.size ? ` · numbers in orange are missing or repeated` : ""}</span></div>
      <div class="row" style="margin-top:12px">${opts.allowReplace ? '<label><input type="checkbox" data-rep> Replace the current roster</label>' : ""}<div class="sp"></div><button class="red" data-ok>Add ${rows.filter((r) => r.on).length} players</button></div>`;
    d.querySelector("[data-x]").onclick = close;
    d.querySelector("[data-again]").onclick = () => pick();
    d.querySelector("[data-add]").onclick = () => { rows.push({ id: uid(6), n: "", f: "", l: "", pos: "", yr: "", ht: "", bio: "", on: true }); review(note, images); };
    d.querySelector("table").oninput = (e) => { const tr = e.target.closest("[data-i]"); if (!tr) return; const r = rows[+tr.dataset.i], k = e.target.dataset.k; r[k] = k === "on" ? e.target.checked : e.target.value.trim(); d.querySelector("[data-ok]").textContent = `Add ${rows.filter((x) => x.on).length} players`; };
    d.querySelector("[data-ok]").onclick = () => {
      const list = rows.filter((r) => r.on && (r.n || r.f || r.l)).map(({ on, ...r }) => ({ ...r, n: r.n.replace(/^#/, ""), pos: r.pos.toUpperCase() }));
      if (!list.length) return alert("No players checked.");
      const replace = !!(d.querySelector("[data-rep]") && d.querySelector("[data-rep]").checked);
      close(); opts.onDone && opts.onDone(list, { replace, ...info });
    };
  }
  pick(); d.showModal();
}
