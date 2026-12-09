// Shrink-to-fit for one-line text on the broadcast overlays. Text that's too long for its box
// gets a smaller font instead of being cut off. Each element goes back to its normal size
// whenever its text changes, so short names stay big.
//
// Elements need a width to fit into (a block or flex box with overflow hidden).
// Checked a few times a second; only elements whose text or width changed are measured.
export function autofit(selector, { min = 12, every = 250 } = {}) {
  const fitOne = (n) => {
    const w = n.clientWidth;
    if (!w) return; // hidden right now: try again when it's shown
    const key = n.textContent + "|" + w;
    if (n.__fitKey === key) return;
    n.__fitKey = key;
    if (n.__fs == null) { n.__orig = n.style.fontSize; n.__fs = parseFloat(getComputedStyle(n).fontSize) || 40; }
    let fs = n.__fs;
    n.style.fontSize = fs + "px";
    let guard = 0;
    while (n.scrollWidth > n.clientWidth + 1 && fs > min && guard++ < 40) { fs = Math.max(min, Math.floor(fs * 0.93)); n.style.fontSize = fs + "px"; }
  };
  const run = () => { try { document.querySelectorAll(selector).forEach(fitOne); } catch (e) {} };
  setInterval(run, every);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { document.querySelectorAll(selector).forEach((n) => (n.__fitKey = "")); run(); });
  run();
  // a new look can change the base sizes: call this after applying one
  return () => document.querySelectorAll(selector).forEach((n) => { if (n.__fs != null) n.style.fontSize = n.__orig || ""; n.__fs = null; n.__fitKey = ""; });
}
