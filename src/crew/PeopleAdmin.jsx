import React, { useState } from "react";
import { Trash2, Mail } from "lucide-react";
import { PROGRAMS } from "./sso";
import { SCHOOL_DOMAIN } from "../firebase";

const mono = { fontFamily: "'IBM Plex Mono', monospace" };
const input = "bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none";
const head = "text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5";
const clean = (e) => String(e || "").trim().toLowerCase();

// Who can sign in with Google, and as what. Directors are the Admin list
// (each gets an email), coaches are their own list, crew are the Roster.
export default function PeopleAdmin({ admins, onAddAdmin, roster, dmRoster = [], coaches, onSaveCoach, onDeleteCoach }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [progs, setProgs] = useState([]);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  // every PIN in use, so a coach's PIN can't collide with an admin, student or another coach
  const pinTaken = (v, exceptId) => [...admins, ...roster, ...dmRoster, ...coaches.filter((c) => c.id !== exceptId)].some((x) => x.pin && String(x.pin) === String(v));
  const newPin = () => { for (let i = 0; i < 50; i++) { const v = String(Math.floor(1000 + Math.random() * 9000)); if (!pinTaken(v)) return v; } return ""; };
  const crewWithEmail = roster.filter((r) => clean(r.email)).length;

  const addCoach = () => {
    setErr("");
    if (!name.trim()) return setErr("Add the coach's name.");
    if (!progs.length) return setErr("Pick at least one team.");
    const p = (pin || newPin()).trim();
    if (!/^\d{4,8}$/.test(p)) return setErr("PIN must be 4 to 8 digits.");
    if (pinTaken(p)) return setErr("That PIN is already used by someone else.");
    onSaveCoach({ id: "co" + Date.now(), name: name.trim(), email: clean(email), programs: progs, pin: p });
    setName(""); setEmail(""); setProgs([]); setPin("");
  };
  const toggle = (list, p) => (list.includes(p) ? list.filter((x) => x !== p) : [...list, p]);

  return (
    <div className="space-y-4">
      <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
        <div className={head} style={mono}><Mail size={12} /> Google sign-in</div>
        <p className="text-[11px] text-[#6B7280]">
          People sign in at krazomedia.com/crew with their school Google account. The email decides what they see:
          <b> directors</b> get everything, <b>crew</b> get Game night, Schedule and Content, and <b>coaches</b> get Game night and Teams for their programs only.
          Crew emails come from the Roster tab ({crewWithEmail} of {roster.length} have one).
        </p>
      </div>

      <div className="rounded border px-3 py-3 space-y-2" style={{ borderColor: "#E2E5EA" }}>
        <div className={head} style={mono}>Directors ({admins.length})</div>
        {admins.map((a) => (
          <div key={a.id} className="grid grid-cols-[1fr_1.4fr] gap-2 items-center">
            <span className="text-sm text-[#14171C]">{a.name}</span>
            <input
              defaultValue={a.email || ""}
              placeholder={`name@${SCHOOL_DOMAIN}`}
              onBlur={(e) => { const v = clean(e.target.value); if (v !== clean(a.email)) onAddAdmin({ ...a, email: v }); }}
              className={input}
              style={{ borderColor: "#E2E5EA" }}
            />
          </div>
        ))}
      </div>

      <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA" }}>
        <div className={head} style={mono}>Coaches ({coaches.length})</div>
        <p className="text-[11px] text-[#6B7280] -mt-1">Coaches sign in at krazomedia.com/crew with their PIN (tap "Use a PIN instead"), or with Google if you add their email. They only see their teams.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Coach name" className={input} style={{ borderColor: "#E2E5EA" }} />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Google email (optional)" className={input} style={{ borderColor: "#E2E5EA" }} />
          <div className="flex gap-2 sm:col-span-2">
            <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="PIN (blank = make one up)" inputMode="numeric" className={input + " flex-1"} style={{ borderColor: "#E2E5EA" }} />
            <button onClick={() => setPin(newPin())} className="text-[10px] uppercase tracking-wide px-3 rounded border" style={{ borderColor: "#E2E5EA", color: "#14171C", ...mono }}>New PIN</button>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          {Object.entries(PROGRAMS).map(([k, label]) => (
            <label key={k} className="flex items-center gap-1.5 text-xs text-[#14171C]">
              <input type="checkbox" checked={progs.includes(k)} onChange={() => setProgs(toggle(progs, k))} /> {label}
            </label>
          ))}
        </div>
        {err && <p className="text-xs text-[#C42B22]">{err}</p>}
        <button onClick={addCoach} className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded" style={{ backgroundColor: "#E8362E", color: "#FFFFFF", ...mono }}>
          Add coach
        </button>
        <div className="space-y-1.5 pt-1">
          {coaches.map((c) => (
            <div key={c.id} className="rounded border px-3 py-2 space-y-1.5" style={{ borderColor: "#E2E5EA" }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-[#14171C]">{c.name}{c.email ? <span className="text-[#6B7280]"> · {c.email}</span> : null}</span>
                <span className="flex items-center gap-1.5 ml-auto">
                  <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={mono}>PIN</span>
                  <input
                    defaultValue={c.pin || ""}
                    inputMode="numeric"
                    placeholder="none"
                    onBlur={(e) => {
                      const v = e.target.value.replace(/\D/g, "");
                      if (v === String(c.pin || "")) return;
                      if (v && (!/^\d{4,8}$/.test(v) || pinTaken(v, c.id))) { alert(!/^\d{4,8}$/.test(v) ? "PIN must be 4 to 8 digits." : "That PIN is already used by someone else."); e.target.value = c.pin || ""; return; }
                      onSaveCoach({ ...c, pin: v });
                    }}
                    className="w-20 bg-[#EEF1F4] border rounded px-2 py-1 text-sm text-[#14171C] text-center outline-none"
                    style={{ borderColor: "#E2E5EA", ...mono }}
                  />
                </span>
                <button onClick={() => { if (window.confirm(`Remove ${c.name}? They won't be able to sign in.`)) onDeleteCoach(c.id); }} className="text-[#6B7280] hover:text-[#C42B22]"><Trash2 size={13} /></button>
              </div>
              <div className="flex flex-wrap gap-3">
                {Object.entries(PROGRAMS).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-1.5 text-xs text-[#14171C]">
                    <input type="checkbox" checked={(c.programs || []).includes(k)} onChange={() => onSaveCoach({ ...c, programs: toggle(c.programs || [], k) })} /> {label}
                  </label>
                ))}
              </div>
            </div>
          ))}
          {!coaches.length && <p className="text-[11px] text-[#6B7280]">No coaches yet.</p>}
        </div>
      </div>
    </div>
  );
}
