// Instagram posts for the public home page. Admin → Public site → "Instagram feed" holds either:
//   • a Feedframer API key, or any feedframer.com link containing ?api_key=…   (feedframer.com)
//   • a Behold JSON feed URL (feeds.behold.so/…)                              (behold.so)
// Either service connects @ozarkmotigers and keeps Instagram's token refreshed. We cache for an hour.
//
//   GET /api/instagram?feed=<that value>

function source(raw) {
  const v = String(raw || "").trim();
  if (/behold\.so/i.test(v)) {
    const id = v.replace(/^.*feeds\.behold\.so\//i, "").replace(/[/?#].*$/, "");
    return /^[A-Za-z0-9_-]{8,40}$/.test(id) ? { kind: "behold", url: `https://feeds.behold.so/${id}` } : null;
  }
  let key = v;
  if (/feedframer\.com/i.test(v)) { try { key = new URL(v.startsWith("http") ? v : "https://" + v).searchParams.get("api_key") || ""; } catch { key = ""; } }
  return /^[A-Za-z0-9_.|-]{8,200}$/.test(key) ? { kind: "feedframer", url: `https://feedframer.com/api/v1/me?api_key=${encodeURIComponent(key)}` } : null;
}

function posts(kind, j) {
  if (kind === "feedframer") return (j.posts || []).map((p) => ({
    url: p.permalink, type: p.mediaType,
    img: p.mediaType === "VIDEO" ? p.thumbnailUrl : p.mediaUrl,
    caption: p.caption, at: p.timestamp,
  }));
  return (j.posts || []).map((p) => {
    const sz = p.sizes || {}, pick = (k) => sz[k] && sz[k].mediaUrl;
    return { url: p.permalink, type: p.mediaType, img: pick("medium") || pick("large") || p.thumbnailUrl || p.mediaUrl, caption: p.prunedCaption || p.caption, at: p.timestamp };
  });
}

export default async function handler(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
  const src = source(q.feed);
  if (!src) return res.status(400).json({ error: "feed must be a Feedframer API key/link or a Behold feed URL" });
  try {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
    const r = await fetch(src.url, { signal: ac.signal }).finally(() => clearTimeout(t));
    if (!r.ok) throw new Error(src.kind + " " + r.status);
    const j = await r.json();
    const list = posts(src.kind, j).filter((p) => p.url && p.img).slice(0, 12)
      .map((p) => ({ ...p, caption: String(p.caption || "").slice(0, 200), at: p.at || "" }));
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json({ username: j.username || "", status: j.status || "", posts: list });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
