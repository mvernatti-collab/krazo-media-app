// Stream dates are typed as "Aug 21" with no year, and times as "7:00 PM" or "TBA".
// A school season runs July to June, so the year comes from the month.
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

export function seasonStartYear(now = new Date()) {
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
}

// Returns a Date (local time), or null when the date can't be read.
// tbaHour is used when the time is "TBA" or blank.
export function streamDate(s, now = new Date(), tbaHour = 12) {
  const m = String((s && s.date) || "").trim().match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s*(\d{4}))?/);
  if (!m) return null;
  const mon = MON[m[1].toLowerCase()];
  if (mon === undefined) return null;
  const y0 = seasonStartYear(now);
  const year = m[3] ? +m[3] : mon >= 6 ? y0 : y0 + 1;
  let h = tbaHour, min = 0, timed = false;
  const t = String((s && s.time) || "").trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m?\.?/i);
  if (t) { h = (+t[1] % 12) + (t[3].toLowerCase() === "p" ? 12 : 0); min = +(t[2] || 0); timed = true; }
  const d = new Date(year, mon, +m[2], h, min);
  d.timed = timed;
  return d;
}

// "Basketball (Boys)" -> "Boys Basketball"
export function sportName(k) {
  const m = String(k || "").match(/^(.*?)\s*\((.+)\)$/);
  return m ? `${m[2]} ${m[1]}` : String(k || "");
}

// Livestreams only: content-only events are crew assignments, not broadcasts.
export const isBroadcast = (s) => s && !s.openSignup && s.includeInBoard !== false;
