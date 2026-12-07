// "Pick a design" strip for the Graphics pages: the built-in look, every saved design and
// the presets, each as a small picture of that sport's scorebug.
import { thumb, loadIndex, loadDesign, loadFonts } from "/pt/design/design.js";
import { allPresets } from "/pt/design/presets.js";

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const STYLE = `.dpk{display:flex;gap:10px;overflow-x:auto;padding:4px 2px 8px;-webkit-overflow-scrolling:touch}
.dpk button{flex:none;width:210px;padding:0;border-radius:12px;overflow:hidden;border:2px solid #2f2f37;background:#17171c;text-align:left;cursor:pointer;color:#fff}
.dpk button.on{border-color:#fff;box-shadow:0 0 0 2px #ED1C24}
.dpk .th{width:206px;aspect-ratio:16/9;background-color:#2a2a30;background-image:linear-gradient(45deg,#33333a 25%,transparent 25%,transparent 75%,#33333a 75%),linear-gradient(45deg,#33333a 25%,transparent 25%,transparent 75%,#33333a 75%);background-size:16px 16px;background-position:0 0,8px 8px}
.dpk .nm{display:block;padding:7px 9px;font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dpk .nm small{display:block;font-weight:500;color:#9a9aa3;font-size:11px}
.dpk .bi{display:flex;align-items:center;justify-content:center;font:400 26px Anton,Impact,sans-serif;text-transform:uppercase;color:#ddd}`;

// box: container; o: { gid: "hbug"|"wbug", current: id, onPick(id) }
export async function designPicker(box, o) {
  loadFonts();
  if (!document.getElementById("dpk-css")) { const st = document.createElement("style"); st.id = "dpk-css"; st.textContent = STYLE; document.head.appendChild(st); }
  let list = [];
  try { list = await loadIndex(); } catch (e) {}
  const presets = allPresets();
  const items = [{ id: "", name: "Built-in", sub: "The Krazo look" }].concat(list.map((d) => ({ id: d.id, name: d.name, sub: d.by ? "by " + d.by : "Saved design" })), presets.map((d) => ({ id: d.id, name: d.name, sub: "Preset", d })));
  let cur = o.current || "";
  function draw() {
    box.innerHTML = `<div class="dpk">${items.map((x) => `<button data-dz="${esc(x.id)}" class="${x.id === cur ? "on" : ""}"><div class="th ${x.id ? "" : "bi"}" data-th="${esc(x.id)}">${x.id ? "" : "Built-in"}</div><span class="nm">${esc(x.name)}<small>${esc(x.sub)}</small></span></button>`).join("")}</div>`;
    items.forEach(async (x) => {
      if (!x.id) return;
      const el = box.querySelector(`[data-th="${window.CSS && CSS.escape ? CSS.escape(x.id) : x.id}"]`); if (!el) return;
      const d = x.d || (await loadDesign(x.id)); if (d) thumb(el, d, o.gid);
    });
  }
  box.onclick = (e) => { const b = e.target.closest("[data-dz]"); if (!b) return; cur = b.dataset.dz; box.querySelectorAll("[data-dz]").forEach((x) => x.classList.toggle("on", x === b)); o.onPick(cur); };
  draw();
  return { set(id) { cur = id || ""; box.querySelectorAll("[data-dz]").forEach((x) => x.classList.toggle("on", x.dataset.dz === cur)); } };
}
