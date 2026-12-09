// Text color that reads on a given background: near-black on light colors (white, yellow,
// light gold, sky blue...), white on everything else. Accepts #rgb, #rrggbb and rgb().
export function ink(bg, dark = "#111111", light = "#ffffff") {
  const c = String(bg || "").trim();
  let r, g, b, m;
  if ((m = c.match(/^#([0-9a-f]{3})$/i))) [r, g, b] = m[1].split("").map((h) => parseInt(h + h, 16));
  else if ((m = c.match(/^#([0-9a-f]{6})/i))) [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  else if ((m = c.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i))) [r, g, b] = [+m[1], +m[2], +m[3]];
  else if (/^white$/i.test(c)) return dark;
  else return light;
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  // Pick whichever of the two has more contrast (WCAG ratio).
  return (L + 0.05) / 0.0559 > 1.05 / (L + 0.05) ? dark : light;
}
export const isLight = (bg) => ink(bg) !== "#ffffff";
