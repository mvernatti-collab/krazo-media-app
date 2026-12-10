import React, { useEffect, useState } from "react";
import { Globe } from "lucide-react";

const mono = { fontFamily: "'IBM Plex Mono', monospace" };
const input = "w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none";

export const PUBLIC_DEFAULTS = {
  watchUrl: "", replaysUrl: "", announcement: "", eventStreams: {}, instagramFeed: "",
  socials: { instagram: "https://www.instagram.com/ozarkmotigers/", x: "", facebook: "", tiktok: "", youtube: "" },
};

const FIELDS = [
  ["watchUrl", "Main stream link", "Leave blank to use krazomedia.com/watch (our Hudl TV player). Each game can still have its own link."],
  ["replaysUrl", "All replays link", "Your YouTube channel or playlist"],
  ["announcement", "Banner message", "Optional line across the top, e.g. a schedule change"],
  ["instagramFeed", "Instagram feed (Feedframer key)", "This box, not the Instagram follow link below. Paste your Feedframer API key (Feedframer dashboard) — or a Behold feed URL — to show the latest @ozarkmotigers posts on the home page. Leave blank to hide."],
];
const SOCIALS = [["instagram", "Instagram"], ["x", "X"], ["facebook", "Facebook"], ["tiktok", "TikTok"], ["youtube", "YouTube"]];

// A pasted link or a whole <iframe ...> embed code -> { url, embed }.
function parseStream(raw) {
  const t = String(raw || "").trim();
  if (!t) return null;
  const src = (t.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i) || [])[1];
  const u = (src || t).trim();
  if (!/^https?:\/\//i.test(u)) return { bad: true };
  return src ? { embed: u, url: "" } : { url: u, embed: "" };
}
const showStream = (x) => (x ? x.url || x.embed || "" : "");

// Per-game stream links for games we don't stream ourselves (a tournament's YouTube, NFHS, a host school's Hudl).
function GameStreams({ value, onChange }) {
  const [nights, setNights] = useState(null);
  const [draft, setDraft] = useState({});
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/schedule?days=45").then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j) => setNights(j.nights || [])).catch(() => { setNights([]); setErr("Couldn't load the schedule right now."); });
  }, []);
  const key = (n) => n.date + "|" + n.title;
  const today = new Date(); const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const set = (k, patch) => {
    const next = { ...(value || {}) };
    const cur = { ...(next[k] || {}), ...patch };
    if (!cur.url && !cur.embed) delete next[k]; else next[k] = cur;
    // drop links for games more than 3 days old
    for (const kk of Object.keys(next)) { const d = kk.split("|")[0]; if (d && d < new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10)) delete next[kk]; }
    onChange(next);
  };
  const list = (nights || []).filter((n) => n.date >= ymd).slice(0, 60);
  return (
    <div className="space-y-2">
      <span className="text-xs font-medium text-[#14171C]">Game stream links</span>
      <p className="text-[11px] text-[#6B7280]">For games someone else streams (a tournament's YouTube, NFHS, the other school's Hudl). Paste the link or the whole embed code. YouTube plays right on the home page; anything else gets a Watch button. Our own broadcasts keep using the link on their Schedule event.</p>
      {err && <p className="text-[11px] text-[#A66A08]">{err}</p>}
      {nights === null ? <p className="text-[11px] text-[#6B7280]">Loading games…</p> : (
        <div className="max-h-[360px] overflow-auto rounded border divide-y" style={{ borderColor: "#E2E5EA" }}>
          {list.map((n) => {
            const k = key(n), x = (value || {})[k], d = draft[k] !== undefined ? draft[k] : showStream(x);
            return (
              <div key={k} className="px-3 py-2 space-y-1">
                <div className="text-xs text-[#14171C]"><b>{new Date(n.date + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</b> · {n.title} {n.home ? "vs" : "at"} {n.opp} <span className="text-[#6B7280]">· {n.first}</span></div>
                <div className="flex gap-2">
                  <input value={d} placeholder="Stream link or embed code" onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                    onBlur={(e) => { const p = parseStream(e.target.value); if (p && p.bad) { setErr("That doesn't look like a link or an embed code."); return; } setErr(""); set(k, p || { url: "", embed: "" }); setDraft({ ...draft, [k]: undefined }); }}
                    className={input} style={{ borderColor: x ? "#178A5E" : "#E2E5EA" }} />
                  <input value={(x && x.label) || ""} placeholder="Where (optional)" onChange={(e) => x && set(k, { label: e.target.value })} disabled={!x}
                    className={input} style={{ borderColor: "#E2E5EA", maxWidth: 170 }} />
                </div>
              </div>
            );
          })}
          {!list.length && <p className="px-3 py-2 text-[11px] text-[#6B7280]">No upcoming games found.</p>}
        </div>
      )}
    </div>
  );
}

// Settings for the public home page at krazomedia.com (settings/app → public).
export default function PublicSiteAdmin({ value, onSave }) {
  const [f, setF] = useState({ ...PUBLIC_DEFAULTS, ...(value || {}), socials: { ...PUBLIC_DEFAULTS.socials, ...((value && value.socials) || {}) } });
  const [saved, setSaved] = useState(false);
  useEffect(() => setSaved(false), [f]);
  const save = async () => { await onSave(f); setSaved(true); };

  return (
    <div className="space-y-4">
      <div className="rounded border px-3 py-3 space-y-1" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
        <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5" style={mono}><Globe size={12} /> Public home page</div>
        <p className="text-[11px] text-[#6B7280]">
          Anyone can see krazomedia.com. It shows the next livestream, live basketball scores, the broadcast schedule (livestream events from the Schedule tab) and replays.
          Crew pages stay behind sign-in. <a href="/" target="_blank" rel="noreferrer" className="underline">Open it</a>
        </p>
      </div>
      {FIELDS.map(([k, label, hint]) => (
        <label key={k} className="block space-y-1">
          <span className="text-xs font-medium text-[#14171C]">{label}</span>
          <input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={input} style={{ borderColor: "#E2E5EA" }} />
          <span className="block text-[11px] text-[#6B7280]">{hint}</span>
        </label>
      ))}
      <GameStreams value={f.eventStreams} onChange={(eventStreams) => setF({ ...f, eventStreams })} />
      <div className="space-y-1">
        <span className="text-xs font-medium text-[#14171C]">Follow links</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SOCIALS.map(([k, label]) => (
            <input key={k} value={f.socials[k]} onChange={(e) => setF({ ...f, socials: { ...f.socials, [k]: e.target.value } })}
              placeholder={`${label} link`} className={input} style={{ borderColor: "#E2E5EA" }} />
          ))}
        </div>
      </div>
      <button onClick={save} className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded" style={{ backgroundColor: "#E8362E", color: "#FFFFFF", ...mono }}>
        {saved ? "Saved" : "Save public page"}
      </button>
    </div>
  );
}
