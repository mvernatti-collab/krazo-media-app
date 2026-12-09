import React from "react";
import { Radio, ExternalLink, Palette, LayoutGrid, Video } from "lucide-react";
import { HOOPS } from "./sso";
import { streamDate, sportName, isBroadcast } from "./dates";

const mono = { fontFamily: "'IBM Plex Mono', monospace" };
const oswald = { fontFamily: "'Oswald', sans-serif" };

function Btn({ href, children, primary }) {
  return (
    <a
      href={href}
      className="text-xs uppercase tracking-wide font-medium px-3 py-2 rounded border text-center"
      style={primary ? { backgroundColor: "#E8362E", borderColor: "#E8362E", color: "#FFFFFF", ...mono } : { borderColor: "#E2E5EA", color: "#14171C", ...mono }}
    >
      {children}
    </a>
  );
}

function Card({ title, sub, children }) {
  return (
    <div className="rounded-md border p-4 space-y-3" style={{ borderColor: "#E2E5EA", backgroundColor: "#FFFFFF" }}>
      <div>
        <div className="text-base font-semibold uppercase tracking-wide text-[#14171C]" style={oswald}>{title}</div>
        {sub && <div className="text-[11px] text-[#6B7280]">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

// Everything needed during a game, in one place. Pages open already signed in
// (see sso.js), so there are no PINs or crew links to find.
export default function GameNight({ role, programs = [], streams = [] }) {
  const director = role === "director";
  const coach = role === "coach";
  const hoops = Object.keys(HOOPS).filter((p) => !coach || programs.includes(p));
  const wrestling = !coach || programs.includes("wrestling");

  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const next = streams
    .filter((s) => isBroadcast(s) && s.status !== "complete")
    .map((s) => ({ s, d: streamDate(s, now) }))
    .filter((x) => x.d && x.d >= start)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);

  return (
    <div className="space-y-4">
      {!coach && (
        <div className="rounded-md border p-4" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
          <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5 mb-2" style={mono}>
            <Radio size={12} /> Next broadcasts
          </div>
          {next.length ? (
            <div className="space-y-1.5">
              {next.map(({ s, d }) => (
                <div key={s.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-[#14171C]"><b>{sportName(s.sportKey) || s.title}</b> {s.opponent}</span>
                  <span className="text-[#6B7280] whitespace-nowrap" style={mono}>
                    {d.toDateString() === now.toDateString() ? "Today" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · {s.time}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#6B7280]">No livestreams on the schedule yet.</p>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {hoops.map((p) => {
          const q = "?p=" + p;
          return (
            <Card key={p} title={HOOPS[p]} sub="Pages follow the program's live game">
              <div className="grid grid-cols-3 gap-2">
                <Btn primary href={`/pt/hoops/score.html${q}`}>Scorer</Btn>
                <Btn primary href={`/pt/hoops/graphics.html${q}`}>Graphics</Btn>
                <Btn primary href={`/pt/hoops/announcer.html${q}`}>Announcer</Btn>
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn href={`/pt/hoops/graphics.html${q}&practice`}>Practice graphics</Btn>
                <Btn href={`/pt/hoops/clock.html${q}`}>Clock</Btn>
                <Btn href={`/pt/hoops/remote.html${q}`}>Phone graphics</Btn>
                <Btn href={`/pt/hoops/stats.html${q}`}>Stats</Btn>
                {(coach || director) && <Btn href={`/pt/hoops/team.html${q}`}>Roster + schedule</Btn>}
              </div>
            </Card>
          );
        })}
        {wrestling && (
          <Card title="Wrestling" sub="Duals and tournaments">
            <div className="grid grid-cols-3 gap-2">
              <Btn primary href="/pt/wrestle/score.html">Scorer</Btn>
              <Btn primary href="/pt/wrestle/graphics.html">Graphics</Btn>
              <Btn primary href="/pt/wrestle/clock.html">Clock</Btn>
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn href="/pt/wrestle/broadcast.html">Broadcast view</Btn>
              <Btn href="/pt/wrestle/stats.html">Stats</Btn>
              {director && <Btn href="/pt/wrestle/twbridge.html">Trackwrestling bridge</Btn>}
            </div>
          </Card>
        )}
      </div>

      {!coach && (
        <div className="grid gap-4 md:grid-cols-2">
          <a href="/pt/design/index.html" className="rounded-md border p-4 flex items-center gap-3" style={{ borderColor: "#E2E5EA" }}>
            <Palette size={20} color="#E8362E" />
            <span>
              <span className="block text-sm font-semibold uppercase tracking-wide text-[#14171C]" style={oswald}>Design studio</span>
              <span className="block text-[11px] text-[#6B7280]">Build and save scorebug and graphics looks</span>
            </span>
          </a>
          <a href="/pt/crew.html" className="rounded-md border p-4 flex items-center gap-3" style={{ borderColor: "#E2E5EA" }}>
            <Radio size={20} color="#E8362E" />
            <span>
              <span className="block text-sm font-semibold uppercase tracking-wide text-[#14171C]" style={oswald}>Crew profiles</span>
              <span className="block text-[11px] text-[#6B7280]">Names, jobs and photos for announcer graphics and crew credits</span>
            </span>
          </a>
          <a href="/cameras" className="rounded-md border p-4 flex items-center gap-3" style={{ borderColor: "#E2E5EA" }}>
            <Video size={20} color="#E8362E" />
            <span>
              <span className="block text-sm font-semibold uppercase tracking-wide text-[#14171C]" style={oswald}>Camera guide</span>
              <span className="block text-[11px] text-[#6B7280]">Where each camera goes and what it shoots, for 2, 3 or 4 cameras</span>
            </span>
          </a>
          {director && (
            <a href="/pt/hub.html" className="rounded-md border p-4 flex items-center gap-3" style={{ borderColor: "#E2E5EA" }}>
              <LayoutGrid size={20} color="#E8362E" />
              <span className="flex-1">
                <span className="block text-sm font-semibold uppercase tracking-wide text-[#14171C]" style={oswald}>Broadcast hub</span>
                <span className="block text-[11px] text-[#6B7280]">Production Truck links, crew links + QR, Press Row, setup</span>
              </span>
              <ExternalLink size={14} color="#6B7280" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
