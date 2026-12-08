import React, { useEffect, useState } from "react";
import { Globe } from "lucide-react";

const mono = { fontFamily: "'IBM Plex Mono', monospace" };
const input = "w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none";

export const PUBLIC_DEFAULTS = {
  watchUrl: "", replaysUrl: "", announcement: "",
  socials: { instagram: "https://www.instagram.com/ozarkmotigers/", x: "", facebook: "", tiktok: "", youtube: "" },
};

const FIELDS = [
  ["watchUrl", "Main stream link", "Leave blank to use krazomedia.com/watch (our Hudl TV player). Each game can still have its own link."],
  ["replaysUrl", "All replays link", "Your YouTube channel or playlist"],
  ["announcement", "Banner message", "Optional line across the top, e.g. a schedule change"],
];
const SOCIALS = [["instagram", "Instagram"], ["x", "X"], ["facebook", "Facebook"], ["tiktok", "TikTok"], ["youtube", "YouTube"]];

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
