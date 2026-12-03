// Reads a team roster from photos or PDF pages with a vision model through the
// Vercel AI Gateway, and returns the players as JSON for the review screen.
//
// POST /api/roster-scan  { images: ["data:image/jpeg;base64,...", ...], sport: "basketball" }
// → { team, mascot, players: [{ n, f, l, pos, yr, ht }], model }
//
// Auth: on Vercel the function's OIDC token works with the AI Gateway, no key needed
// (the team must have AI Gateway turned on). AI_GATEWAY_API_KEY also works.
// ROSTER_MODEL overrides the model list.

const GATEWAY = "https://ai-gateway.vercel.sh/v1/chat/completions";
const MODELS = (process.env.ROSTER_MODEL ? [process.env.ROSTER_MODEL] : []).concat(["google/gemini-2.5-flash", "openai/gpt-4.1-mini", "anthropic/claude-sonnet-4.5"]);

const PROMPT = `This is a high school sports team roster (a photo, screenshot or PDF page).
Read every player on it. Return only JSON, no other text:
{"team":"school name if shown","mascot":"mascot if shown","players":[{"n":"jersey number","f":"first name","l":"last name","pos":"position","yr":"grade","ht":"height"}]}
Rules:
- One entry per player. Skip coaches, managers, trainers and staff.
- Rosters are often laid out in two or more columns, so one line of text can hold several players
  (e.g. "#00 AVA FOWLKES      #15 KHENEDI PURLEY" is two players). Every number + name pair is its own player.
- Write names in normal capitalization (AVA FOWLKES → Ava Fowlkes).
- n is the jersey number as written (keep leading zeros like "00"). Leave it "" if none is shown.
- Grade: use Fr, So, Jr or Sr (9th=Fr, 10th=So, 11th=Jr, 12th=Sr). Leave "" if not shown.
- Height like 6-2. Position like G, F, C, PG, G/F. Leave fields "" when not shown; never guess.
- If a name is written "Last, First", split it correctly.
- If more than one page or image is given, combine them and skip duplicates.`;

function readBody(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  return new Promise((ok, no) => {
    let s = ""; req.on("data", (c) => { s += c; if (s.length > 12e6) no(new Error("too large")); });
    req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch (e) { no(e); } }); req.on("error", no);
  });
}
function pullJson(text) {
  const t = String(text || "").replace(/```(?:json)?/gi, "");
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("no JSON in reply");
  return JSON.parse(t.slice(a, b + 1));
}
const clean = (v) => String(v == null ? "" : v).trim().slice(0, 40);
const nameCase = (s) => (/[a-z]/.test(s) || !/[A-Z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s\-'’.])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/(['’])([A-Z])(?=[a-z]?\b)/g, (m, a, b) => a + b.toLowerCase()));
// Safety net for column layouts: if the model glued two players into one name
// ("Ava Fowlkes #15 Khenedi Purley"), split them back out.
function unglue(p) {
  const full = `${p.f} ${p.l}`.trim();
  if (!/#\s?\d{1,2}\s+[A-Za-z]|[A-Za-z]\s+\d{1,2}\s+[A-Za-z]+\s+[A-Za-z]/.test(full)) return [p];
  const segs = (`#${p.n} ` + full).split(/\s+(?=#?\s?\d{1,2}\s+[A-Za-z])/);
  return segs.map((s) => { const m = s.match(/^#?\s?(\d{1,2})\s+(\S+)\s*(.*)$/); return m ? { ...p, n: m[1], f: m[2], l: m[3] } : null; }).filter(Boolean);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const token = req.headers["x-vercel-oidc-token"] || process.env.VERCEL_OIDC_TOKEN || process.env.AI_GATEWAY_API_KEY;
  if (!token) return res.status(503).json({ error: "no-ai", message: "AI Gateway isn't set up for this project." });
  let body;
  try { body = await readBody(req); } catch (e) { return res.status(400).json({ error: "bad-body", message: e.message }); }
  const images = (body.images || []).filter((x) => typeof x === "string" && x.startsWith("data:image/")).slice(0, 6);
  if (!images.length) return res.status(400).json({ error: "no-images", message: "Send at least one image." });

  const content = [{ type: "text", text: PROMPT + (body.sport ? `\nSport: ${String(body.sport).slice(0, 30)}.` : "") }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))];
  let lastErr = "";
  for (const model of MODELS) {
    try {
      const r = await fetch(GATEWAY, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ model, temperature: 0, max_tokens: 4000, messages: [{ role: "user", content }] }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { lastErr = `${model}: ${r.status} ${(j.error && (j.error.message || j.error)) || ""}`; if (r.status === 401 || r.status === 403) break; continue; }
      const out = pullJson(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
      const players = (out.players || []).map((p) => ({ n: clean(p.n).replace(/^#/, ""), f: clean(p.f), l: clean(p.l), pos: clean(p.pos).toUpperCase(), yr: clean(p.yr), ht: clean(p.ht) })).filter((p) => p.n || p.f || p.l)
        .flatMap(unglue).map((p) => ({ ...p, f: nameCase(p.f), l: nameCase(p.l) }));
      return res.status(200).json({ team: clean(out.team), mascot: clean(out.mascot), players, model });
    } catch (e) { lastErr = `${model}: ${e.message}`; }
  }
  return res.status(502).json({ error: "ai-failed", message: lastErr || "The AI couldn't read it." });
}
