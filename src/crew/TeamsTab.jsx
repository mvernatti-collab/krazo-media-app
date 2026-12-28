import React, { useEffect, useState } from "react";
import { Users, BarChart3, Globe, Play, LayoutGrid } from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { HOOPS } from "./sso";

const mono = { fontFamily: "'IBM Plex Mono', monospace" };
const oswald = { fontFamily: "'Oswald', sans-serif" };

function Row({ href, icon: Icon, title, desc }) {
  return (
    <a href={href} className="flex items-center gap-3 rounded border px-3 py-2.5 hover:bg-[#F6F7F9]" style={{ borderColor: "#E2E5EA" }}>
      <Icon size={16} color="#E8362E" />
      <span className="flex-1">
        <span className="block text-sm font-medium text-[#14171C]">{title}</span>
        <span className="block text-[11px] text-[#6B7280]">{desc}</span>
      </span>
      <span className="text-[#6B7280]">›</span>
    </a>
  );
}

const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const niceTime = (t) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`; };
const niceDate = (d) => new Date(d + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

// The program's next games (today first), each one tap from the scorer.
function NextGames({ p }) {
  const [P, setP] = useState(null);
  useEffect(() => {
    let on = true;
    getDoc(doc(db, "pt", "hoops-prog-" + p)).then((d) => { try { if (on) setP(d.exists() ? JSON.parse(d.data().json) : {}); } catch { if (on) setP({}); } }).catch(() => on && setP({}));
    return () => { on = false; };
  }, [p]);
  if (!P) return <div className="text-[11px] text-[#6B7280]">Loading games…</div>;
  const today = localDay();
  const games = (P.schedule || []).filter((g) => g && g.status !== "final" && (g.date || "") >= today).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""))).slice(0, 3);
  if (!games.length) return <div className="text-[11px] text-[#6B7280]">No upcoming games on the schedule.</div>;
  return (
    <div className="space-y-2">
      {games.map((g) => {
        const isToday = g.date === today, live = P.live === g.id;
        const where = /^a/i.test(g.site || "") ? "at" : "vs";
        return (
          <div key={g.id} className="flex items-center gap-3 rounded border px-3 py-2.5" style={{ borderColor: isToday ? "#E8362E" : "#E2E5EA", background: isToday ? "#FFF5F4" : "#FFFFFF" }}>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium text-[#14171C] truncate">{where} {g.opp}{g.level && g.level !== "Varsity" ? ` · ${g.level}` : ""}</span>
              <span className="block text-[11px]" style={{ color: isToday ? "#E8362E" : "#6B7280", fontWeight: isToday ? 600 : 400 }}>{isToday ? "TODAY" : niceDate(g.date)}{g.time ? ` · ${niceTime(g.time)}` : ""}{g.title ? ` · ${g.title}` : ""}</span>
            </span>
            <a href={`/pt/hoops/team.html?p=${p}&start=${encodeURIComponent(g.id)}`} className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-medium px-3 py-2 rounded" style={{ backgroundColor: isToday || live ? "#E8362E" : "#14171C", color: "#FFFFFF", ...mono }}>
              <Play size={13} /> {live ? "Resume" : "Score"}
            </a>
          </div>
        );
      })}
    </div>
  );
}

// Coaches' side: rosters, schedules, imports and stats. Coaches see only their programs.
export default function TeamsTab({ role, programs = [] }) {
  const show = (p) => role !== "coach" || programs.includes(p);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {Object.keys(HOOPS).filter(show).map((p) => (
        <div key={p} className="rounded-md border p-4 space-y-2" style={{ borderColor: "#E2E5EA" }}>
          <div className="text-base font-semibold uppercase tracking-wide text-[#14171C]" style={oswald}>{HOOPS[p]}</div>
          <div className="text-[11px] uppercase tracking-wide text-[#6B7280]" style={mono}>Next games</div>
          <NextGames p={p} />
          <Row href={`/pt/hoops/stats.html?p=${p}`} icon={BarChart3} title="Season stats" desc="Box scores, player stats and game log" />
          <Row href={`/pt/hoops/team.html?p=${p}`} icon={Users} title="Roster + schedule" desc="Players, games, opponents, roster and stats imports" />
          <Row href={`/pt/hoops/index.html?p=${p}`} icon={LayoutGrid} title="Game night pages" desc="Scorer, clock, graphics, announcer and crew links" />
          <Row href={`/pt/hoops/public.html?p=${p}`} icon={Globe} title="Public scores page" desc="Live scores, box scores and results fans see" />
        </div>
      ))}
      {show("wrestling") && (
        <div className="rounded-md border p-4 space-y-2" style={{ borderColor: "#E2E5EA" }}>
          <div className="text-base font-semibold uppercase tracking-wide text-[#14171C]" style={oswald}>Wrestling</div>
          {role !== "coach" && <Row href="/pt/wrestle/stats.html" icon={BarChart3} title="Stats + records" desc="Results, records and team scores" />}
          <Row href="/pt/wrestle/spectator.html" icon={Globe} title="Public match page" desc="What fans see during a dual" />
        </div>
      )}
      <div className="rounded-md border p-4 space-y-2" style={{ borderColor: "#E2E5EA" }}>
        <div className="text-base font-semibold uppercase tracking-wide text-[#14171C]" style={oswald}>Public pages</div>
        <Row href="/" icon={Globe} title="krazomedia.com" desc="Watch live, broadcast schedule, scores and replays" />
        <Row href="/live" icon={Globe} title="Basketball scores" desc="krazomedia.com/live" />
      </div>
      {role === "coach" && !programs.length && (
        <p className="text-sm text-[#6B7280]" style={mono}>No teams are assigned to you yet. Ask Mr. Vernatti.</p>
      )}
    </div>
  );
}
