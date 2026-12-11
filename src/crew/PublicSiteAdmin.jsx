import React, { useEffect, useState } from "react";
import { Globe } from "lucide-react";

const mono = { fontFamily: "'IBM Plex Mono', monospace" };
const input = "w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none";

export const PUBLIC_DEFAULTS = {
  watchUrl: "", replaysUrl: "", announcement: "", eventStreams: {}, instagramFeed: "", achievements: [],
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
  const set = (k, patch, n) => {
    const next = { ...(value || {}) };
    // keep who it was against, so the home page can list it under Replays after the game
    const cur = { ...(next[k] || {}), ...(n ? { opp: n.opp, home: !!n.home } : {}), ...patch };
    if (!cur.url && !cur.embed) delete next[k]; else next[k] = cur;
    // links stay as replays for a year, then drop off
    for (const kk of Object.keys(next)) { const d = kk.split("|")[0]; if (d && d < new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)) delete next[kk]; }
    onChange(next);
  };
  const past = Object.entries(value || {}).filter(([k]) => k.split("|")[0] < ymd).sort((a, b) => b[0].localeCompare(a[0]));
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
                    onBlur={(e) => { const p = parseStream(e.target.value); if (p && p.bad) { setErr("That doesn't look like a link or an embed code."); return; } setErr(""); set(k, p || { url: "", embed: "" }, n); setDraft({ ...draft, [k]: undefined }); }}
                    className={input} style={{ borderColor: x ? "#178A5E" : "#E2E5EA" }} />
                  <input value={(x && x.label) || ""} placeholder="Where (optional)" onChange={(e) => x && set(k, { label: e.target.value }, n)} disabled={!x}
                    className={input} style={{ borderColor: "#E2E5EA", maxWidth: 170 }} />
                </div>
              </div>
            );
          })}
          {!list.length && <p className="px-3 py-2 text-[11px] text-[#6B7280]">No upcoming games found.</p>}
        </div>
      )}
      {past.length > 0 && (
        <div className="space-y-1">
          <span className="text-xs font-medium text-[#14171C]">Past streams · shown under Replays on the home page</span>
          <div className="max-h-[200px] overflow-auto rounded border divide-y" style={{ borderColor: "#E2E5EA" }}>
            {past.map(([k, x]) => (
              <div key={k} className="px-3 py-2 flex items-center gap-2 text-xs text-[#14171C]">
                <span className="flex-1 min-w-0 truncate"><b>{new Date(k.split("|")[0] + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</b> · {k.split("|").slice(1).join("|")}{x.opp ? ` ${x.home ? "vs" : "at"} ${x.opp}` : ""} <span className="text-[#6B7280]">· {showStream(x)}</span></span>
                <button type="button" className="text-[#A6192E] font-medium" onClick={() => { const nx = { ...(value || {}) }; delete nx[k]; onChange(nx); }}>Remove</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Achievements for individual sports (cross country, golf, tennis, track, swim, wrestling…).
// Wrestling tournament placements are added on the home page automatically from imported
// tournaments; anything else is added here.
const ACH_SPORTS = ["Wrestling", "Cross Country", "Track & Field", "Golf", "Tennis", "Swimming & Diving", "Bowling", "Other"];
const ACH_RESULTS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "Champion", "Medalist", "All-Conference", "All-District", "State qualifier", "State champion"];
function Achievements({ value, onChange }) {
  const list = Array.isArray(value) ? value : [];
  const blank = { date: new Date().toISOString().slice(0, 10), sport: "Cross Country", level: "Varsity", who: "", event: "", result: "1st", note: "" };
  const [d, setD] = useState(blank);
  const add = () => { if (!d.who.trim() || !d.event.trim()) return; onChange([{ ...d, id: Math.random().toString(36).slice(2, 8), who: d.who.trim(), event: d.event.trim() }, ...list].sort((a, b) => b.date.localeCompare(a.date))); setD({ ...blank, sport: d.sport, event: d.event, date: d.date }); };
  return (
    <div className="space-y-2">
      <span className="text-xs font-medium text-[#14171C]">Achievements</span>
      <p className="text-[11px] text-[#6B7280]">Shown in the Achievements section of the home page for 45 days. Wrestling tournament placements show up there on their own once a tournament is imported on Season stats; add anything else here (meet medalists, all-conference, state qualifiers…). Save the public page when you're done.</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <input type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} className={input} style={{ borderColor: "#E2E5EA" }} />
        <select value={d.sport} onChange={(e) => setD({ ...d, sport: e.target.value })} className={input} style={{ borderColor: "#E2E5EA" }}>{ACH_SPORTS.map((x) => <option key={x}>{x}</option>)}</select>
        <select value={d.level} onChange={(e) => setD({ ...d, level: e.target.value })} className={input} style={{ borderColor: "#E2E5EA" }}><option>Varsity</option><option>JV</option></select>
        <input list="achRes" value={d.result} onChange={(e) => setD({ ...d, result: e.target.value })} placeholder="Result" className={input} style={{ borderColor: "#E2E5EA" }} />
        <datalist id="achRes">{ACH_RESULTS.map((x) => <option key={x} value={x} />)}</datalist>
        <input value={d.who} onChange={(e) => setD({ ...d, who: e.target.value })} placeholder="Athlete(s) or team" className={input + " col-span-2"} style={{ borderColor: "#E2E5EA" }} />
        <input value={d.event} onChange={(e) => setD({ ...d, event: e.target.value })} placeholder="Meet / event" className={input + " col-span-2"} style={{ borderColor: "#E2E5EA" }} />
        <input value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} placeholder="Note (optional): time, score, event…" className={input + " col-span-2 sm:col-span-3"} style={{ borderColor: "#E2E5EA" }} />
        <button type="button" onClick={add} className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded" style={{ backgroundColor: "#14171C", color: "#FFFFFF", ...mono }}>+ Add</button>
      </div>
      {list.length > 0 && (
        <div className="max-h-[240px] overflow-auto rounded border divide-y" style={{ borderColor: "#E2E5EA" }}>
          {list.map((x) => (
            <div key={x.id} className="px-3 py-2 flex items-center gap-2 text-xs text-[#14171C]">
              <span className="flex-1 min-w-0 truncate"><b>{x.result}</b> · {x.who} · {x.event} <span className="text-[#6B7280]">· {x.sport}{x.level === "JV" ? " JV" : ""} · {new Date(x.date + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}{x.note ? " · " + x.note : ""}</span></span>
              <button type="button" className="text-[#A6192E] font-medium" onClick={() => onChange(list.filter((y) => y.id !== x.id))}>Remove</button>
            </div>
          ))}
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
      <Achievements value={f.achievements} onChange={(achievements) => setF({ ...f, achievements })} />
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
