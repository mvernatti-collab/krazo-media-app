// Light / dark for the Broadcast Hub and the wrestling pages. These pages are built dark, so
// light mode flips the page's colors and flips photos, logos, QR codes and video back.
// Same saved choice as the basketball pages ("krazo-hoops-theme": dark | light | auto).
(function () {
  var KEY = "krazo-hoops-theme";
  var css = "html.inv{filter:invert(1) hue-rotate(180deg);background:#fff}" +
    "html.inv img,html.inv video,html.inv iframe,html.inv canvas,html.inv svg,html.inv .noinv{filter:invert(1) hue-rotate(180deg)}" +
    ".kz-theme{font:600 14px -apple-system,Helvetica,Arial,sans-serif;color:inherit;background:transparent;border:1px solid #44444c;border-radius:10px;padding:6px 10px;cursor:pointer;margin-left:8px}" +
    ".kz-theme.float{position:fixed;right:10px;bottom:10px;z-index:9999;background:#17171c;color:#fff}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  function mode() { try { return localStorage.getItem(KEY) || "dark"; } catch (e) { return "dark"; } }
  function apply() { var m = mode(), light = m === "light" || (m === "auto" && window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches); document.documentElement.classList.toggle("inv", light); }
  apply();
  try { matchMedia("(prefers-color-scheme: light)").addEventListener("change", apply); } catch (e) {}
  function add() {
    var b = document.createElement("button"); b.className = "kz-theme"; b.type = "button"; b.title = "Light or dark screen"; b.textContent = "◐";
    b.onclick = function () { try { localStorage.setItem(KEY, document.documentElement.classList.contains("inv") ? "dark" : "light"); } catch (e) {} apply(); };
    var h = document.querySelector("header");
    if (h) h.appendChild(b); else { b.classList.add("float"); document.body.appendChild(b); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add); else add();
})();
