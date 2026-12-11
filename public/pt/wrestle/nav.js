// One way around every wrestling page: the Krazo logo goes to the wrestling hub, and
// "☰ Pages" (top right) lists every wrestling page plus basketball and the crew area.
// Add <script type="module" src="/pt/wrestle/nav.js"></script> to a page.
const PAGES = [
  ["hub", "/pt/hub.html", "Wrestling hub", "Crew links, test data, setup"],
  ["team", "/pt/wrestle/team.html", "Season setup", "Schedule from MSHSAA, events, teams & logos"],
  ["score", "/pt/wrestle/score.html", "Scorer", "Run the match at the table"],
  ["clock", "/pt/wrestle/clock.html", "Clock", "Phone clock operator"],
  ["graphics", "/pt/wrestle/graphics.html", "Graphics", "Mats, scorebug, cards, results"],
  ["broadcast", "/pt/wrestle/broadcast.html", "Announcer view", "Live bout, records, talking points"],
  ["stats", "/pt/wrestle/stats.html", "Season stats", "Records, leaders, import dual sheets"],
  ["twbridge", "/pt/wrestle/twbridge.html", "Trackwrestling bridge", "Run on each mat's Trackwrestling laptop"],
  ["spectator", "/pt/wrestle/spectator.html", "Spectator view", "What fans see on their phones"],
];
const MORE = [["/pt/hoops/index.html", "Basketball"], ["/crew", "Crew area"], ["/", "krazomedia.com"]];
const here = (location.pathname.split("/").pop() || "").replace(/\.html$/, "");
const css = `
.kzn-btn{font:700 14px -apple-system,Helvetica,Arial,sans-serif;color:#fff;background:#24242b;border:1px solid #34343c;border-radius:10px;padding:8px 12px;cursor:pointer;margin-left:auto;white-space:nowrap}
.kzn-btn.float{position:fixed;top:10px;right:10px;z-index:9998;margin:0}
.kzn-menu{position:fixed;top:56px;right:10px;z-index:9999;width:min(340px,calc(100vw - 20px));max-height:calc(100vh - 70px);overflow:auto;background:#17171c;border:1px solid #2b2b32;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.5);padding:6px;font-family:-apple-system,Helvetica,Arial,sans-serif;display:none}
.kzn-menu.open{display:block}
.kzn-menu a{display:block;padding:10px 12px;border-radius:10px;color:#fff;text-decoration:none}
.kzn-menu a:hover{background:#24242b}.kzn-menu a.on{background:#2a1416;box-shadow:inset 3px 0 0 #ED1C24}
.kzn-menu a b{display:block;font-size:15px}.kzn-menu a span{display:block;font-size:12px;color:#9a9aa3;margin-top:2px}
.kzn-menu .sep{height:1px;background:#2b2b32;margin:6px 4px}
.kzn-menu .more{display:flex;flex-wrap:wrap;gap:4px;padding:4px}.kzn-menu .more a{padding:8px 10px;font-size:13px;font-weight:600;background:#202027}`;
const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
function build() {
  const header = document.querySelector("header");
  // logo → wrestling hub
  const img = header && header.querySelector("img");
  if (img && !img.closest("a")) { const a = document.createElement("a"); a.href = "/pt/hub.html"; a.title = "Wrestling hub"; img.replaceWith(a); a.appendChild(img); }
  const btn = document.createElement("button");
  btn.className = "kzn-btn" + (header ? "" : " float"); btn.type = "button"; btn.textContent = "☰ Pages"; btn.title = "Go to another page";
  if (header) header.appendChild(btn); else document.body.appendChild(btn);
  const menu = document.createElement("div"); menu.className = "kzn-menu";
  menu.innerHTML = PAGES.map(([id, url, t, d]) => `<a href="${url}" class="${id === here ? "on" : ""}"><b>${t}</b><span>${d}</span></a>`).join("") +
    `<div class="sep"></div><div class="more">${MORE.map(([u, t]) => `<a href="${u}">${t}</a>`).join("")}</div>`;
  document.body.appendChild(menu);
  btn.onclick = (e) => { e.stopPropagation(); menu.classList.toggle("open"); menu.style.top = (btn.getBoundingClientRect().bottom + 8) + "px"; };
  document.addEventListener("click", (e) => { if (!menu.contains(e.target) && e.target !== btn) menu.classList.remove("open"); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") menu.classList.remove("open"); });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
