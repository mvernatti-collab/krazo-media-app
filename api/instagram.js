// Instagram posts for the public home page, from a Behold JSON feed (behold.so connects the
// @ozarkmotigers account and refreshes it). The feed URL is saved in Admin → Public site.
// Cached here so Behold's free plan (limited monthly views) counts one fetch, not every visitor.
//
//   GET /api/instagram?feed=<Behold feed id or https://feeds.behold.so/... URL>

export default async function handler(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
  const id = String(q.feed || "").trim().replace(/^https?:\/\/feeds\.behold\.so\//i, "").replace(/[/?#].*$/, "");
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return res.status(400).json({ error: "feed must be a Behold feed URL or id" });
  try {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
    const r = await fetch(`https://feeds.behold.so/${id}`, { signal: ac.signal }).finally(() => clearTimeout(t));
    if (!r.ok) throw new Error("Behold " + r.status);
    const j = await r.json();
    const posts = (j.posts || []).slice(0, 12).map((p) => {
      const sz = p.sizes || {}, pick = (k) => sz[k] && sz[k].mediaUrl;
      return {
        url: p.permalink, type: p.mediaType,
        img: pick("medium") || pick("large") || p.thumbnailUrl || p.mediaUrl,
        caption: String(p.prunedCaption || p.caption || "").slice(0, 200), at: p.timestamp || "",
      };
    }).filter((p) => p.url && p.img);
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json({ username: j.username || "", posts });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
