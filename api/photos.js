// Latest Krazo Media photo galleries and photos from SmugMug (ozarktigers.smugmug.com), for the
// public home page. Uses SmugMug's public RSS feeds, so no API key is needed; only public
// galleries show up.
//
//   GET /api/photos -> { updated, galleries: [...], photos: [...] }

const NICK = "ozarktigers";
const FEED = (type, n) => `https://${NICK}.smugmug.com/hack/feed.mg?Type=${type}&Data=${NICK}&format=rss200&ImageCount=${n}`;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

async function get(url) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
  try { const r = await fetch(url, { headers: { "user-agent": UA }, signal: ac.signal }); if (!r.ok) throw new Error(String(r.status)); return await r.text(); }
  finally { clearTimeout(t); }
}
const dec = (s) => String(s || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#039;|&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? dec(m[1]).trim() : ""; };
// SmugMug image URLs carry a size code (Th, S, M, L, XL...). Any size works with the same key.
const size = (u, z) => String(u || "").replace(/^https:\/\/[^/]+\.smugmug\.com\//, "https://photos.smugmug.com/").replace(/\/(Ti|Th|S|M|L|XL|X2|X3)\/([^/]+)-(Ti|Th|S|M|L|XL|X2|X3)\.(jpe?g|png)$/i, `/${z}/$2-${z}.$4`);

const SPORT = { BBB: "Boys Basketball", GBB: "Girls Basketball", FB: "Football", VB: "Volleyball", XC: "Cross Country", WR: "Wrestling", BSB: "Baseball", SB: "Softball", BSOC: "Boys Soccer", GSOC: "Girls Soccer" };
// "26.12.7 BBB vs CC by Ava Wilson" -> { date: "2026-12-07", title: "Boys Basketball vs CC", by: "Ava Wilson" }
function parseTitle(raw) {
  let t = raw.replace(/\s+/g, " ").trim(), date = "", by = "";
  const d = t.match(/^(\d{2})\.(\d{1,2})\.(\d{1,2})\s+/);
  if (d) { date = `20${d[1]}-${d[2].padStart(2, "0")}-${d[3].padStart(2, "0")}`; t = t.slice(d[0].length); }
  const b = t.match(/\s*\bby\s+(.+)$/i);
  if (b) { by = b[1].replace(/^Krazo Media Alumni\s+/i, "").trim(); t = t.slice(0, b.index).trim(); }
  t = t.split(" ").map((w) => SPORT[w.toUpperCase()] || w).join(" ");
  return { date, title: t, by };
}
// "Boys-Basketball-26-27" -> "Boys Basketball 26-27"
const folder = (link) => { const seg = String(link || "").replace(/^https?:\/\/[^/]+\//, "").split("/").filter(Boolean); return seg.length > 1 ? seg[0].replace(/-/g, " ").replace(/ (\d\d) (\d\d)$/, " $1-$2") : ""; };

function parseGalleries(xml) {
  const out = [], seen = new Set();
  for (const it of xml.split("<item>").slice(1)) {
    const raw = tag(it, "title"), link = tag(it, "link"), when = tag(it, "pubDate");
    const img = (dec(it).match(/<img src="([^"]+)"/) || [])[1];
    if (!link || !img) continue;
    const p = parseTitle(raw);
    if (!p.date) continue; // sub-galleries like "3rd/4th qtr": their dated parent is listed instead
    if (seen.has(link)) continue; seen.add(link);
    out.push({ ...p, raw, url: link, folder: folder(link), cover: size(img, "L"), thumb: size(img, "M"), updated: when ? new Date(when).toISOString() : "" });
  }
  return out;
}
function parsePhotos(xml) {
  const out = [];
  for (const it of xml.split("<item>").slice(1)) {
    const link = tag(it, "link"), urls = [...it.matchAll(/<media:content url="([^"]+)"/g)].map((m) => m[1]);
    const any = urls[0] || (dec(it).match(/<img src="([^"]+)"/) || [])[1];
    if (!link || !any) continue;
    const gallery = link.replace(/\/i-[^/]+$/, "");
    out.push({ url: link, gallery, img: size(any, "L"), thumb: size(any, "M"), taken: tag(it, "exif:DateTimeOriginal") });
  }
  return out;
}

export default async function handler(req, res) {
  const [g, p] = await Promise.all([get(FEED("nickname", 30)).catch(() => ""), get(FEED("nicknameRecentPhotos", 40)).catch(() => "")]);
  const galleries = parseGalleries(g).slice(0, 12);
  const names = new Map(galleries.map((x) => [x.url, x]));
  const photos = parsePhotos(p).slice(0, 24).map((x) => { const gl = names.get(x.gallery); return { ...x, title: gl ? gl.title : "", by: gl ? gl.by : "" }; });
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=86400");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.status(g || p ? 200 : 502).json({ updated: new Date().toISOString(), all: `https://${NICK}.smugmug.com`, galleries, photos });
}

export { parseGalleries, parsePhotos, parseTitle };
