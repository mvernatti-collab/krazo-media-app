import React from "react";
import { Users, BarChart3, Globe } from "lucide-react";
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

// Coaches' side: rosters, schedules, imports and stats. Coaches see only their programs.
export default function TeamsTab({ role, programs = [] }) {
  const show = (p) => role !== "coach" || programs.includes(p);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {Object.keys(HOOPS).filter(show).map((p) => (
        <div key={p} className="rounded-md border p-4 space-y-2" style={{ borderColor: "#E2E5EA" }}>
          <div className="text-base font-semibold uppercase tracking-wide text-[#14171C]" style={oswald}>{HOOPS[p]}</div>
          <Row href={`/pt/hoops/team.html?p=${p}`} icon={Users} title="Roster + schedule" desc="Players, games, opponents, roster and stats imports" />
          {role !== "coach" && <Row href={`/pt/hoops/stats.html?p=${p}`} icon={BarChart3} title="Stats" desc="Box scores and season stats" />}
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
