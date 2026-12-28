import React, { useState, useEffect, useRef } from "react";
import Papa from "papaparse";
import {
  Radio, Video, Mic, Camera, Users, Clapperboard, CheckCircle2, Circle,
  PlusCircle, X, ChevronLeft, ChevronRight, Upload, Star, Calendar,
  Trash2, Link2, FileVideo, Image as ImageIcon, FileText, Megaphone,
  Settings, ExternalLink, Pencil, ListChecks, Download, Lock, LogOut, KeyRound, Archive,
  Zap, Trophy, Globe
} from "lucide-react";
import { db, auth, google, SCHOOL_DOMAIN } from "./firebase";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import GoogleGate from "./crew/GoogleGate";
import GameNight from "./crew/GameNight";
import TeamsTab from "./crew/TeamsTab";
import PeopleAdmin from "./crew/PeopleAdmin";
import PublicSiteAdmin from "./crew/PublicSiteAdmin";
import { grantBroadcast, clearBroadcast } from "./crew/sso";
import {
  collection, doc, getDoc, getDocs, onSnapshot,
  setDoc, updateDoc, deleteDoc, writeBatch, arrayUnion, runTransaction, FieldPath,
} from "firebase/firestore";

/* ---------------------------------------------------------
   KRAZO MEDIA — control room palette
   ink #EEF1F4 · panel #F6F7F9 · hairline #E2E5EA
   on-air #E8362E · standby #F2A93B · clear #3EC28F · signal #3E8EDE
--------------------------------------------------------- */

const ROLES = [
  "Producer/Switcher", "Main Camera", "Sideline Camera 1", "Sideline Camera 2",
  "Photographer", "Videographer", "Audio - Play by Play", "Audio - Analyst",
];
const VIDEO_BOARD_ROLE = "Video Board Operator";
const ALL_ROLES = [...ROLES, VIDEO_BOARD_ROLE];
const ROLE_NOTES = { "Producer/Switcher": "Student lead who runs switcher program" };

const STAGES = [
  { key: "requested", label: "Requested", color: "#8891A0", text: "#5B6472" },
  { key: "production", label: "In Production", color: "#F2A93B", text: "#A66A08" },
  { key: "review", label: "Review", color: "#3E8EDE", text: "#1D6FBD" },
  { key: "published", label: "Published", color: "#3EC28F", text: "#178A5E" },
];

const TYPE_ICON = {
  Video: FileVideo,
  Article: FileText,
  Graphic: ImageIcon,
  Promo: Megaphone,
};

// Sourced from ozarkmotigers.org varsity schedules, 2026-2027 season
const emptyRoles = {
  "Producer/Switcher": null, "Main Camera": null, "Sideline Camera 1": null, "Sideline Camera 2": null,
  Photographer: null, Videographer: null, "Audio - Play by Play": null, "Audio - Analyst": null,
  [VIDEO_BOARD_ROLE]: null,
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_OFFSET = { monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6 };
function nextMondayISO() {
  const t = new Date();
  const day = t.getDay(); // 0=Sun..6=Sat
  const daysUntilMon = day === 1 ? 0 : (8 - day) % 7;
  const monday = new Date(t.getFullYear(), t.getMonth(), t.getDate() + daysUntilMon);
  const mm = String(monday.getMonth() + 1).padStart(2, "0");
  const dd = String(monday.getDate()).padStart(2, "0");
  return `${monday.getFullYear()}-${mm}-${dd}`;
}
function parseScheduleText(text, mondayISO) {
  const [y, m, d] = mondayISO.split("-").map(Number);
  const monday = new Date(y, m - 1, d);
  const rawLines = text.split("\n");
  const jobs = [];
  let offset = null;
  let explicitDate = null; // Date, when the header itself has a real date like "Monday-9/7"
  let currentParent = null; // text of a tournament-style header whose children follow, indented

  const isIndented = (raw) => (raw.length - raw.trimStart().length) >= 3;

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const line = raw.trim();
    if (!line) continue;

    const lower = line.toLowerCase();
    // Match a day name at the START of the line, regardless of whatever follows
    // it (a colon, a dash, a date like "-9/7", extra spaces...).
    const dayKey = Object.keys(DAY_OFFSET).find((day) => lower.startsWith(day));
    if (dayKey) {
      offset = DAY_OFFSET[dayKey];
      explicitDate = null;
      currentParent = null;
      const dateMatch = line.match(/(\d{1,2})\s*\/\s*(\d{1,2})/);
      if (dateMatch) {
        const mm = parseInt(dateMatch[1], 10);
        const dd = parseInt(dateMatch[2], 10);
        if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) explicitDate = new Date(yearForMonth(mm - 1), mm - 1, dd);
      }
      continue;
    }
    if (offset === null && !explicitDate) continue;

    const indented = isIndented(raw);

    if (!indented) {
      // A tournament-style header (e.g. "Softball (V) - Ozark Fall Festival- TBD")
      // has no game of its own — the real matchups are the indented lines under
      // it. Detect that by peeking at the next non-empty line; if it's indented,
      // treat this line as a parent label rather than an event on its own.
      let nextIndented = false;
      for (let j = i + 1; j < rawLines.length; j++) {
        if (rawLines[j].trim() === "") continue;
        nextIndented = isIndented(rawLines[j]);
        break;
      }
      if (nextIndented) {
        currentParent = line.replace(/[-–]\s*$/, "").trim();
        continue;
      }
      currentParent = null;
    }

    const title = indented && currentParent ? `${currentParent} — ${line}` : line;

    let eventDate;
    if (explicitDate) {
      eventDate = explicitDate;
    } else {
      eventDate = new Date(monday);
      eventDate.setDate(eventDate.getDate() + offset);
    }
    const due = new Date(eventDate);
    due.setDate(due.getDate() - 2); // 48 hours before the event
    jobs.push({
      title,
      due: `${MONTHS[due.getMonth()]} ${due.getDate()}`,
      eventDate: `${MONTHS[eventDate.getMonth()]} ${eventDate.getDate()}`,
      type: "Graphic",
    });
  }
  return jobs;
}

// The app stores dates as "MMM D" with no year (e.g. "Sep 4"), because a
// school year spans a calendar-year rollover (fall sports in 2026, winter/
// spring sports in 2027). SEASON_START_YEAR is the year the school year
// *begins* (August). Any month from August (index 7) through December
// belongs to that start year; January through July belongs to the year
// after. yearForMonth() resolves the right year for a given month so this
// works correctly across the whole school year, not just the fall.
const SEASON_START_YEAR = 2026;
function yearForMonth(monthIdx) {
  return monthIdx >= 7 ? SEASON_START_YEAR : SEASON_START_YEAR + 1;
}

function parseStreamDate(dateStr) {
  const [mon, day] = dateStr.split(" ");
  const idx = MONTHS.indexOf(mon);
  return new Date(yearForMonth(idx), idx, parseInt(day, 10));
}
function parseStreamDateTime(s) {
  const base = parseStreamDate(s.date).getTime();
  const m = s.time.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!m) return base + 24 * 60 * 60000; // TBA sorts last within its day
  let h = parseInt(m[1], 10) % 12;
  if (/PM/i.test(m[3])) h += 12;
  return base + (h * 60 + parseInt(m[2], 10)) * 60000;
}
function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function isPastDate(stream) {
  const eventDate = parseStreamDate(stream.date);
  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return eventDate.getTime() < todayMidnight.getTime();
}
function isJobPast(job) {
  if (!job.eventDate) return false;
  const parts = job.eventDate.trim().split(" ");
  if (parts.length < 2 || MONTHS.indexOf(parts[0]) === -1) return false;
  const eventDate = parseStreamDate(job.eventDate);
  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return eventDate.getTime() < todayMidnight.getTime();
}
function isJobArchived(job) {
  return job.archived === true || isJobPast(job);
}
// Converts "Sep 4" -> "2026-09-04" for use as a native <input type="date"> value.
// Returns "" if the string doesn't cleanly parse (e.g. an old free-typed date
// that doesn't match the expected format) so the picker just shows unset.
function toDateInputValue(mmmD) {
  if (!mmmD) return "";
  const parts = mmmD.trim().split(" ");
  const idx = MONTHS.indexOf(parts[0]);
  const day = parseInt(parts[1], 10);
  if (idx === -1 || isNaN(day)) return "";
  return `${yearForMonth(idx)}-${String(idx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
// Converts a native date-input value "2026-09-04" back to "Sep 4" for storage,
// so the rest of the app (sorting, archiving) keeps working with one consistent format.
function fromDateInputValue(iso) {
  if (!iso) return "";
  const [, m, d] = iso.split("-").map(Number);
  if (!m || !d) return "";
  return `${MONTHS[m - 1]} ${d}`;
}
function parseBool(val, fallback) {
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const v = String(val).trim().toLowerCase();
  if (["true", "yes", "y", "1"].includes(v)) return true;
  if (["false", "no", "n", "0"].includes(v)) return false;
  return fallback;
}
function genPin() {
  return String(Math.floor(1000 + Math.random() * 9000));
}
function getRoleFills(stream, role) {
  const v = stream.roles ? stream.roles[role] : null;
  if (Array.isArray(v)) return v;
  if (v && v.name) return [v];
  return [];
}
function getRoleSlots(stream, role) {
  return (stream.roleSlots && stream.roleSlots[role]) || 1;
}
// Which positions (if any) are open for sign-up on this event — fully independent
// of whether it's categorized Livestream or Content Only. Content Only events
// default to open call (no positions) unless specific ones were deliberately added.
function getEffectiveOpenRoles(stream) {
  if (Array.isArray(stream.openRoles)) return stream.openRoles;
  if (stream.openSignup) return []; // legacy content-only events: open call, no positions
  return stream.needsVideoBoard ? ALL_ROLES : ROLES; // legacy broadcast events
}

const SPECIAL_EVENT_SPORT = "Special Event";

// Top-level sections. Some hold two views (a small toggle at the top switches them).
const TABS = [
  { key: "gamenight", label: "Game Night", shortLabel: "Game", icon: Zap, views: ["gamenight"], who: ["admin", "student"] },
  { key: "calendar", label: "Schedule", shortLabel: "Schedule", icon: Calendar, views: ["calendar", "live"], who: ["admin", "student"] },
  { key: "content", label: "Content", shortLabel: "Content", icon: Clapperboard, views: ["content", "focus"], who: ["admin", "student"] },
  { key: "teams", label: "Teams", shortLabel: "Teams", icon: Trophy, views: ["teams"], who: ["admin", "coach"] },
  { key: "links", label: "Links", shortLabel: "Links", icon: ExternalLink, views: ["links"], who: ["admin", "student"] },
];
const SUBVIEWS = {
  calendar: [["calendar", "Calendar"], ["live", "Crew sign-ups"]],
  content: [["content", "Content board"], ["focus", "Focus"]],
};
function SubToggle({ group, tab, setTab }) {
  return (
    <div className="inline-flex rounded border mb-4 overflow-hidden" style={{ borderColor: "#E2E5EA" }}>
      {SUBVIEWS[group].map(([k, label]) => (
        <button key={k} onClick={() => setTab(k)}
          className="text-[10px] uppercase tracking-wide font-medium px-3 py-1.5"
          style={{ fontFamily: "'IBM Plex Mono', monospace", backgroundColor: tab === k ? "#14171C" : "#FFFFFF", color: tab === k ? "#FFFFFF" : "#6B7280" }}>
          {label}
        </button>
      ))}
    </div>
  );
}
const SPORT_ABBR = {
  Football: "FB", Volleyball: "VB", "Boys Soccer": "SOC", Softball: "SB",
  "Basketball (Boys)": "BBB", "Basketball (Girls)": "GBB",
  [SPECIAL_EVENT_SPORT]: "EVT",
};
function sportAbbr(sportKey) {
  return SPORT_ABBR[sportKey] || sportKey.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
}
const SPORT_ORDER = ["Football", "Volleyball", "Boys Soccer", "Softball", "Basketball (Boys)", "Basketball (Girls)"];
function sportOrderIndex(sportKey) {
  const i = SPORT_ORDER.indexOf(sportKey);
  return i === -1 ? 999 : i;
}
const SPORT_SUGGESTIONS = [...SPORT_ORDER, "Basketball (Boys)", "Basketball (Girls)", "Wrestling", "Swim & Dive", "Baseball", "Track & Field"];

const CATEGORY_COLORS = { livestream: "#ED1C24", content: "#14171C", special: "#7C3AED" };
const CATEGORY_LABELS = { livestream: "Livestream", content: "Content Only", special: "Special Event" };
function eventCategory(ev) {
  if (ev.sportKey === SPECIAL_EVENT_SPORT) return "special";
  return ev.openSignup ? "content" : "livestream";
}
// Color = site (red Home / black Away). Fill = category (solid Livestream / outline Content).
// Special events keep their own purple, filled, unaffected by site.
function eventPillStyle(ev) {
  const cat = eventCategory(ev);
  if (cat === "special") {
    return { color: "#FFFFFF", backgroundColor: CATEGORY_COLORS.special, borderColor: CATEGORY_COLORS.special };
  }
  const siteColor = ev.site === "Home" ? "#ED1C24" : "#14171C";
  const filled = cat === "livestream";
  return filled
    ? { color: "#FFFFFF", backgroundColor: siteColor, borderColor: siteColor }
    : { color: siteColor, backgroundColor: siteColor + "18", borderColor: siteColor };
}

const mk = (id, sportKey, opponent, site, date, time, opts = {}) => {
  const needsVideoBoard = opts.needsVideoBoard || false;
  return {
    id, title: `Varsity ${sportKey}`, sportKey, opponent, site, date, time,
    status: "upcoming", roles: { ...emptyRoles }, evaluations: [],
    openSignup: false, attendees: [], needsVideoBoard, includeInBoard: true,
    openRoles: needsVideoBoard ? ALL_ROLES : ROLES,
    roleSlots: Object.fromEntries(ALL_ROLES.map((r) => [r, 1])),
    ...opts,
  };
};

const initialStreams = [
  // Football
  mk("fb1", "Football", "vs Kickapoo/Nixa (Jamboree)", "Home", "Aug 21", "7:00 PM", { openSignup: true }),
  mk("fb2", "Football", "vs Neosho", "Home", "Aug 28", "7:00 PM", { needsVideoBoard: true }),
  mk("fb4", "Football", "vs Webb City", "Home", "Sep 11", "7:00 PM", { needsVideoBoard: true }),
  mk("fb6", "Football", "vs Nixa", "Home", "Sep 25", "7:00 PM", { needsVideoBoard: true }),
  mk("fb8", "Football", "vs Lebanon (Senior Night)", "Home", "Oct 9", "7:00 PM", { needsVideoBoard: true }),
  mk("fb9", "Football", "vs Glendale (Homecoming)", "Home", "Oct 16", "7:00 PM", { needsVideoBoard: true }),
  // Volleyball
  mk("vb1", "Volleyball", "vs Jefferson City (Youth Night)", "Home", "Aug 27", "7:00 PM"),
  mk("vb2", "Volleyball", "vs Liberty North", "Home", "Aug 28", "4:00 PM"),
  mk("vb7", "Volleyball", "vs Webb City", "Home", "Sep 15", "7:30 PM"),
  mk("vb10", "Volleyball", "vs Neosho (Women's Cancer Awareness Night)", "Home", "Sep 22", "7:30 PM"),
  mk("vb12", "Volleyball", "vs Joplin", "Home", "Sep 29", "7:30 PM"),
  mk("vb13", "Volleyball", "vs Waynesville (Senior Night)", "Home", "Oct 1", "7:30 PM"),
  mk("vb15", "Volleyball", "vs Nixa", "Home", "Oct 6", "7:30 PM"),
  mk("vb17", "Volleyball", "vs Grand Slam Tournament", "Home", "Oct 9", "TBA"),
  mk("vb18", "Volleyball", "vs Grand Slam Tournament", "Home", "Oct 10", "TBA"),
  mk("vb19", "Volleyball", "vs Lebanon (Teacher Appreciation Night)", "Home", "Oct 13", "7:30 PM"),
  // Boys Soccer
  mk("soc1", "Boys Soccer", "vs Capital City", "Home", "Aug 27", "6:45 PM"),
  mk("soc3", "Boys Soccer", "vs Helias Catholic", "Home", "Sep 3", "6:30 PM"),
  mk("soc8", "Boys Soccer", "vs Chaminade College Prep", "Home", "Sep 17", "6:30 PM"),
  mk("soc9", "Boys Soccer", "vs Willard", "Home", "Sep 22", "6:30 PM"),
  mk("soc11", "Boys Soccer", "vs Springfield Catholic", "Home", "Sep 28", "6:30 PM"),
  mk("soc12", "Boys Soccer", "vs Neosho", "Home", "Sep 29", "6:30 PM"),
  mk("soc16", "Boys Soccer", "vs Republic", "Home", "Oct 6", "6:30 PM"),
  mk("soc20", "Boys Soccer", "vs Kickapoo", "Home", "Oct 13", "6:30 PM"),
  mk("soc23", "Boys Soccer", "vs Rockhurst", "Home", "Oct 17", "12:00 PM"),
  mk("soc24", "Boys Soccer", "vs Glendale", "Home", "Oct 19", "6:30 PM"),
  // Softball
  mk("sb1", "Softball", "vs Helias Catholic", "Home", "Aug 27", "4:00 PM"),
  mk("sb5", "Softball", "vs Owasso", "Home", "Sep 3", "5:00 PM"),
  mk("sb8", "Softball", "vs Carthage", "Home", "Sep 8", "5:00 PM"),
  mk("sb10", "Softball", "vs Ozark's Fall Festival", "Home", "Sep 11", "TBA"),
  mk("sb11", "Softball", "vs Ozark's Fall Festival", "Home", "Sep 12", "TBA"),
  mk("sb13", "Softball", "vs Joplin", "Home", "Sep 15", "5:00 PM"),
  mk("sb17", "Softball", "vs Webb City (Women's Cancer Awareness Night)", "Home", "Sep 22", "5:00 PM"),
  mk("sb18", "Softball", "vs Kickapoo", "Home", "Sep 24", "5:00 PM"),
  mk("sb21", "Softball", "vs Logan-Rogersville", "Home", "Sep 30", "5:00 PM"),
  mk("sb22", "Softball", "vs Glendale (Senior Night)", "Home", "Oct 1", "5:00 PM"),
  mk("sb24", "Softball", "vs Marshfield (Teacher Appreciation Night)", "Home", "Oct 7", "5:00 PM"),
];

// Empty on purpose — the Content Board should start blank for a fresh deployment,
// not pre-filled with placeholder demo jobs assigned to made-up names.
const initialJobs = [];

const initialLinks = [
  { id: "l1", title: "Ozark Tigers Athletics", url: "https://www.ozarkmotigers.org", note: "Official schedules & rosters" },
  { id: "l2", title: "MSHSAA", url: "https://www.mshsaa.org", note: "State schedules, rules, brackets" },
  { id: "l3", title: "Hudl", url: "https://www.hudl.com", note: "Production truck / live broadcast" },
  { id: "l4", title: "RepMore Sports", url: "https://www.repmoresports.com", note: "Press Row Gridiron overlay graphics" },
];

const initialRoster = [];
const initialAdmins = [{ id: "ad1", name: "Matthew Vernatti", pin: "4759" }];

function TallyDot({ color, pulse, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="relative flex h-2.5 w-2.5">
        {pulse && (
          <span
            className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-60"
            style={{ backgroundColor: color }}
          />
        )}
        <span className="relative inline-flex rounded-full h-2.5 w-2.5" style={{ backgroundColor: color }} />
      </span>
      {label && (
        <span className="text-[10px] tracking-[0.15em] uppercase font-medium" style={{ color, fontFamily: "'IBM Plex Mono', monospace" }}>
          {label}
        </span>
      )}
    </span>
  );
}

function statusMeta(status) {
  if (status === "live") return { color: "#E8362E", text: "#C42B22", label: "On Air", pulse: true };
  if (status === "upcoming") return { color: "#3E8EDE", text: "#1D6FBD", label: "Scheduled", pulse: false };
  return { color: "#5B6472", text: "#5B6472", label: "Wrapped", pulse: false };
}

function StreamCard({ stream, expanded, onToggle, onClaim, onRelease, onSubmitEval, onAddAttendee, onRemoveAttendee, roster = [], studentIdentity, accessLevel, onRequireSignIn, onEditEvent, jobs = [], onJumpToJob }) {
  const meta = statusMeta(stream.status);
  const [rating, setRating] = useState({ video: 0, audio: 0, commentary: 0, overall: 0 });
  const [notes, setNotes] = useState("");

  const roleList = getEffectiveOpenRoles(stream);
  const totalSlots = roleList.reduce((sum, r) => sum + getRoleSlots(stream, r), 0);
  const filledCount = roleList.reduce((sum, r) => sum + getRoleFills(stream, r).length, 0);
  const isOpenCall = roleList.length === 0;
  const dotColor = isOpenCall ? "#F2A93B" : meta.color;
  const labelColor = isOpenCall ? "#A66A08" : meta.text;
  const statusLabel = isOpenCall ? "Open Call" : meta.label;

  const claimRoleSlot = (role) => {
    if (!studentIdentity) { onRequireSignIn(); return; }
    onClaim(stream.id, role, studentIdentity.name, studentIdentity.email);
  };

  const canRemove = (name) => accessLevel === "admin" || (studentIdentity && studentIdentity.name === name);

  const joinOpenCall = () => {
    if (!studentIdentity) { onRequireSignIn(); return; }
    if (stream.attendees.some((a) => a.name === studentIdentity.name)) return;
    onAddAttendee(stream.id, { name: studentIdentity.name, email: studentIdentity.email });
  };

  const removeAttendee = (name) => {
    onRemoveAttendee(stream.id, name);
  };

  const submitEvaluation = () => {
    if (accessLevel !== "admin") return;
    const evaluatorName = studentIdentity ? studentIdentity.name : "Producer";
    onSubmitEval(stream.id, { evaluator: evaluatorName, ...rating, notes });
    setNotes("");
    setRating({ video: 0, audio: 0, commentary: 0, overall: 0 });
  };

  return (
    <div
      className="rounded-md border overflow-hidden transition-colors"
      style={{ backgroundColor: "#F6F7F9", borderColor: expanded ? meta.color + "66" : "#E2E5EA" }}
    >
      <button onClick={onToggle} className="w-full text-left px-4 py-3.5 flex items-center gap-4">
        <TallyDot color={dotColor} pulse={meta.pulse && !isOpenCall} />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3
              className="text-[15px] font-semibold uppercase tracking-wide text-[#14171C] truncate"
              style={{ fontFamily: "'Oswald', sans-serif" }}
            >
              {stream.title}
            </h3>
            <span className="text-xs text-[#14171C]">{stream.opponent}</span>
            <span
              className="text-[9px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded"
              style={{ color: eventPillStyle(stream).color, backgroundColor: eventPillStyle(stream).backgroundColor, border: `1px solid ${eventPillStyle(stream).borderColor}`, fontFamily: "'IBM Plex Mono', monospace" }}
            >
              {stream.site === "Home" ? "Home" : "Away"} · {CATEGORY_LABELS[eventCategory(stream)]}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-0.5 text-[11px] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
            <span className="flex items-center gap-1"><Calendar size={11} />{stream.date} · {stream.time}</span>
            <span>{stream.sport}</span>
            {isOpenCall ? (
              <span className="flex items-center gap-1"><Users size={11} />{stream.attendees.length} signed up</span>
            ) : (
              <span className="flex items-center gap-1"><Users size={11} />{filledCount}/{totalSlots} filled</span>
            )}
          </div>
        </div>
        <span className="text-[10px] tracking-widest uppercase font-medium" style={{ color: labelColor, fontFamily: "'IBM Plex Mono', monospace" }}>
          {statusLabel}
        </span>
      </button>

      {expanded && (
        <div className="border-t px-4 py-4 space-y-5" style={{ borderColor: "#E2E5EA" }}>
          {accessLevel === "admin" && onEditEvent && (
            <button
              onClick={() => onEditEvent(stream.id)}
              className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-medium px-2.5 py-1.5 rounded border"
              style={{ borderColor: "#1D6FBD", color: "#1D6FBD", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              <Pencil size={12} /> Edit Event Details
            </button>
          )}
          {(() => {
            const linkedJobs = jobs.filter((j) => j.linkedStreamId === stream.id);
            if (linkedJobs.length === 0) return null;
            return (
              <div className="rounded border px-3 py-2.5 space-y-1.5" style={{ borderColor: "#1D6FBD", backgroundColor: "#1D6FBD11" }}>
                <div className="text-[10px] uppercase tracking-[0.15em] text-[#1D6FBD]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                  Content Board Jobs ({linkedJobs.length})
                </div>
                {linkedJobs.map((j) => (
                  <button
                    key={j.id}
                    onClick={() => onJumpToJob && onJumpToJob()}
                    className="w-full flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-left"
                    style={{ borderColor: "#E2E5EA", backgroundColor: "#FFFFFF" }}
                  >
                    <span className="text-xs text-[#14171C] truncate">{j.title}</span>
                    <span
                      className="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded shrink-0"
                      style={{ color: STAGES.find((s) => s.key === j.stage).text, backgroundColor: STAGES.find((s) => s.key === j.stage).color + "22", fontFamily: "'IBM Plex Mono', monospace" }}
                    >
                      {STAGES.find((s) => s.key === j.stage).label}
                    </span>
                  </button>
                ))}
              </div>
            );
          })()}
          {isOpenCall ? (
            <div>
              <div className="text-[10px] uppercase tracking-[0.15em] text-[#14171C] mb-1" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                Open Call — Sign Up
              </div>
              <p className="text-xs text-[#6B7280] mb-3">
                No specific positions set for this one — anyone available is welcome to sign up.
              </p>
              {studentIdentity && stream.attendees.some((a) => a.name === studentIdentity.name) ? (
                <p className="text-xs text-[#178A5E]">You're signed up, {studentIdentity.name}.</p>
              ) : (
                <button
                  onClick={joinOpenCall}
                  className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
                  style={{ backgroundColor: "#F2A93B22", color: "#A66A08", fontFamily: "'IBM Plex Mono', monospace" }}
                >
                  {studentIdentity ? "I'm In" : "Sign In to Join"}
                </button>
              )}

              {stream.attendees.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                    Signed Up ({stream.attendees.length})
                  </div>
                  {stream.attendees.map((a, i) => (
                    <div key={i} className="flex items-center justify-between rounded border px-3 py-2" style={{ borderColor: "#E2E5EA" }}>
                      <span className="text-sm text-[#14171C]">{a.name}</span>
                      {canRemove(a.name) && (
                        <button onClick={() => removeAttendee(a.name)} className="text-[#6B7280] hover:text-[#E8362E]">
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
          <div>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#14171C] mb-2" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              Crew Sign-Up
            </div>
            {roleList.length === 0 ? (
              <p className="text-xs text-[#6B7280]">No positions have been opened for this event yet.</p>
            ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {roleList.map((role) => {
                const fills = getRoleFills(stream, role);
                const slots = getRoleSlots(stream, role);
                const full = fills.length >= slots;
                const alreadyIn = studentIdentity && fills.some((p) => p.name === studentIdentity.name);
                return (
                  <div
                    key={role}
                    className="rounded border px-2.5 py-2 flex flex-col gap-1"
                    style={{ borderColor: "#E2E5EA", backgroundColor: "#EEF1F4" }}
                  >
                    <span className="text-[10px] uppercase tracking-wide text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                      {role} {slots > 1 && <span className="text-[#6B7280]">({fills.length}/{slots})</span>}
                    </span>
                    {ROLE_NOTES[role] && (
                      <span className="text-[10px] text-[#6B7280] -mt-1">{ROLE_NOTES[role]}</span>
                    )}
                    {fills.map((p) => (
                      <div key={p.name} className="flex items-center justify-between gap-1">
                        <span className="text-sm text-[#14171C] truncate">{p.name}</span>
                        {canRemove(p.name) && (
                          <button onClick={() => onRelease(stream.id, role, p.name)} className="text-[#14171C] hover:text-[#E8362E] shrink-0">
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                    {!full && accessLevel === "admin" && roster.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const chosen = roster.find((r) => r.id === e.target.value);
                          if (chosen) onClaim(stream.id, role, chosen.name, chosen.email);
                        }}
                        className="text-[11px] bg-[#FFFFFF] border rounded px-1.5 py-1.5 text-[#14171C] outline-none font-medium"
                        style={{ borderColor: "#1D6FBD" }}
                      >
                        <option value="">+ Assign student…</option>
                        {roster
                          .filter((r) => !fills.some((p) => p.name === r.name))
                          .map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    )}
                    {!full && !alreadyIn && (
                      <button
                        onClick={() => claimRoleSlot(role)}
                        className="text-[11px] text-[#6B7280] hover:text-[#1D6FBD] text-left flex items-center gap-1"
                      >
                        <Circle size={10} />
                        {accessLevel === "admin"
                          ? "...or claim it yourself"
                          : (studentIdentity ? "Open — claim" : "Sign in to claim")}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            )}
          </div>
          )}

          {stream.status === "complete" && !isOpenCall && (
            <div>
              <div className="text-[10px] uppercase tracking-[0.15em] text-[#14171C] mb-2" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                Post-Stream Evaluation
              </div>

              {stream.evaluations.length > 0 && (
                <div className="space-y-2 mb-3">
                  {stream.evaluations.map((ev, i) => (
                    <div key={i} className="rounded border px-3 py-2" style={{ borderColor: "#E2E5EA", backgroundColor: "#EEF1F4" }}>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-[#14171C] font-medium">{ev.evaluator}</span>
                        <span className="text-xs text-[#178A5E]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                          avg {((ev.video + ev.audio + ev.commentary + ev.overall) / 4).toFixed(1)}
                        </span>
                      </div>
                      <div className="flex gap-3 mt-1 text-[11px] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                        <span>Video {ev.video}</span>
                        <span>Audio {ev.audio}</span>
                        <span>Commentary {ev.commentary}</span>
                        <span>Overall {ev.overall}</span>
                      </div>
                      {ev.notes && <p className="text-xs text-[#14171C] mt-1.5">{ev.notes}</p>}
                    </div>
                  ))}
                </div>
              )}

              {accessLevel === "admin" && (
              <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#EEF1F4" }}>
                <p className="text-xs text-[#14171C]">
                  Evaluating as {studentIdentity ? studentIdentity.name : "Producer"}
                </p>
                {["video", "audio", "commentary", "overall"].map((cat) => (
                  <div key={cat} className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wide text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                      {cat}
                    </span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} onClick={() => setRating((r) => ({ ...r, [cat]: n }))}>
                          <Star size={15} fill={rating[cat] >= n ? "#F2A93B" : "none"} color={rating[cat] >= n ? "#F2A93B" : "#6B7280"} />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notes..."
                  rows={2}
                  className="w-full bg-transparent border rounded text-sm text-[#14171C] placeholder-[#6B7280] outline-none p-2 resize-none"
                  style={{ borderColor: "#E2E5EA" }}
                />
                <button
                  onClick={submitEvaluation}
                  className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
                  style={{ backgroundColor: "#3EC28F22", color: "#178A5E", fontFamily: "'IBM Plex Mono', monospace" }}
                >
                  Submit Evaluation
                </button>
              </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function JobCard({ job, onMove, onDelete, onLinkChange, onPickUp, onKick, onEditJob, studentIdentity, accessLevel, onRequireSignIn, streams = [], onJumpToEvent, roster = [] }) {
  const stageIdx = STAGES.findIndex((s) => s.key === job.stage);
  const Icon = TYPE_ICON[job.type] || FileVideo;
  const showLoad = job.stage === "review" || job.stage === "published";
  const assignees = Array.isArray(job.assignees) ? job.assignees : (job.assignee ? [{ name: job.assignee }] : []);
  const alreadyOn = studentIdentity && assignees.some((a) => a.name === studentIdentity.name);
  const canKick = (name) => accessLevel === "admin" || (studentIdentity && studentIdentity.name === name);
  const canEdit = accessLevel === "admin" || (studentIdentity && job.createdBy === studentIdentity.name);
  const linkedStream = job.linkedStreamId ? streams.find((s) => s.id === job.linkedStreamId) : null;
  const jobLinks = Array.isArray(job.links) ? job.links : (job.link ? [job.link] : []);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(job.title);
  const [editType, setEditType] = useState(job.type);
  const [editDue, setEditDue] = useState(job.due);
  const [editEventDate, setEditEventDate] = useState(job.eventDate || "");
  const [editLinkedStreamId, setEditLinkedStreamId] = useState(job.linkedStreamId || "");
  const [newLinkInput, setNewLinkInput] = useState("");

  const addLink = () => {
    const v = newLinkInput.trim();
    if (!v) return;
    onLinkChange(job.id, [...jobLinks, v]);
    setNewLinkInput("");
  };
  const removeLinkAt = (i) => onLinkChange(job.id, jobLinks.filter((_, idx) => idx !== i));

  const pickUp = () => {
    if (!studentIdentity) { onRequireSignIn(); return; }
    if (alreadyOn) return;
    onPickUp(job.id, studentIdentity.name);
  };

  const saveEdit = () => {
    if (!editTitle.trim()) return;
    onEditJob(job.id, {
      title: editTitle.trim(), type: editType, due: editDue.trim() || "TBD",
      eventDate: editEventDate.trim(), linkedStreamId: editLinkedStreamId,
    });
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="rounded-md border px-3 py-3 space-y-2" style={{ borderColor: "#1D6FBD", backgroundColor: "#F6F7F9" }}>
        <input
          value={editTitle} onChange={(e) => setEditTitle(e.target.value)}
          className="w-full bg-[#EEF1F4] border rounded px-2 py-1.5 text-sm text-[#14171C] outline-none"
          style={{ borderColor: "#E2E5EA" }}
        />
        <div className="flex gap-2">
          <select
            value={editType} onChange={(e) => setEditType(e.target.value)}
            className="flex-1 bg-[#EEF1F4] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none"
            style={{ borderColor: "#E2E5EA" }}
          >
            {Object.keys(TYPE_ICON).map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
          <label className="flex-1">
            <span className="text-[9px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Event Date</span>
            <input
              type="date"
              value={toDateInputValue(editEventDate)}
              onChange={(e) => setEditEventDate(fromDateInputValue(e.target.value))}
              className="w-full bg-[#EEF1F4] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none"
              style={{ borderColor: "#E2E5EA" }}
            />
          </label>
          <label className="flex-1">
            <span className="text-[9px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Due Date</span>
            <input
              type="date"
              value={toDateInputValue(editDue)}
              onChange={(e) => setEditDue(fromDateInputValue(e.target.value))}
              className="w-full bg-[#EEF1F4] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none"
              style={{ borderColor: "#E2E5EA" }}
            />
          </label>
        </div>
        {streams.length > 0 && (
          <label className="block">
            <span className="text-[9px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Link to Calendar Event (optional)</span>
            <select
              value={editLinkedStreamId} onChange={(e) => setEditLinkedStreamId(e.target.value)}
              className="w-full bg-[#EEF1F4] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none"
              style={{ borderColor: "#E2E5EA" }}
            >
              <option value="">None</option>
              {streams.map((s) => <option key={s.id} value={s.id}>{s.title} {s.opponent} — {s.date}</option>)}
            </select>
          </label>
        )}
        <div className="flex gap-2">
          <button
            onClick={saveEdit}
            className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
            style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
          >
            Save
          </button>
          <button
            onClick={() => setEditing(false)}
            className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded border"
            style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-md border px-3 py-3 space-y-2" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <Icon size={14} className="mt-0.5 shrink-0 text-[#14171C]" />
          <div className="min-w-0">
            <span className="text-sm font-medium text-[#14171C] leading-tight block">{job.title}</span>
            {job.createdBy && (
              <span className="text-[10px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                posted by {job.createdBy}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {canEdit && (
            <button
              onClick={() => onEditJob(job.id, { archived: !job.archived })}
              title={job.archived ? "Unarchive" : "Archive"}
              className="text-[#14171C] hover:text-[#1D6FBD]"
            >
              <Archive size={13} />
            </button>
          )}
          {canEdit && (
            <button onClick={() => setEditing(true)} className="text-[#14171C] hover:text-[#1D6FBD]">
              <Pencil size={13} />
            </button>
          )}
          <button onClick={() => onDelete(job.id)} className="text-[#14171C] hover:text-[#E8362E]">
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
        {assignees.map((a) => (
          <span key={a.name} className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EEF1F4] border border-[#E2E5EA]">
            {a.name}
            {canKick(a.name) && (
              <button onClick={() => onKick(job.id, a.name)} className="text-[#6B7280] hover:text-[#E8362E]">
                <X size={11} />
              </button>
            )}
          </span>
        ))}
        {!alreadyOn && accessLevel === "admin" && roster.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              const chosen = roster.find((r) => r.id === e.target.value);
              if (chosen && !assignees.some((a) => a.name === chosen.name)) onPickUp(job.id, chosen.name);
            }}
            className="text-[11px] bg-[#FFFFFF] border rounded px-1.5 py-1 text-[#14171C] outline-none font-medium"
            style={{ borderColor: "#1D6FBD" }}
          >
            <option value="">+ Assign student…</option>
            {roster
              .filter((r) => !assignees.some((a) => a.name === r.name))
              .map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        )}
        {!alreadyOn && (
          <button
            onClick={pickUp}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded border"
            style={{ borderColor: "#1D6FBD", color: "#1D6FBD" }}
          >
            <Circle size={10} />
            {accessLevel === "admin"
              ? "...or pick it up yourself"
              : (studentIdentity ? "Pick up this job" : "Sign in to pick up")}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
        {job.eventDate && <span>Event {job.eventDate}</span>}
        <span>Due {job.due}</span>
        {linkedStream && onJumpToEvent && (
          <button
            onClick={() => onJumpToEvent(linkedStream.id)}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded"
            style={{ backgroundColor: "#1D6FBD22", color: "#1D6FBD" }}
          >
            <Calendar size={10} /> {linkedStream.title} {linkedStream.opponent}
          </button>
        )}
      </div>

      {showLoad && (
        <div className="space-y-1 pt-1">
          {jobLinks.map((url, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <Link2 size={12} className="text-[#14171C] shrink-0" />
              <a
                href={/^https?:\/\//i.test(url) ? url : `https://${url}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-0 truncate text-[11px] text-[#1D6FBD] underline"
                style={{ fontFamily: "'IBM Plex Mono', monospace" }}
              >
                {url}
              </a>
              <button onClick={() => removeLinkAt(i)} className="text-[#6B7280] hover:text-[#E8362E] shrink-0">
                <X size={11} />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <Link2 size={12} className="text-[#6B7280] shrink-0" />
            <input
              value={newLinkInput}
              onChange={(e) => setNewLinkInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addLink()}
              onBlur={addLink}
              placeholder={jobLinks.length === 0 ? "Paste upload / drive link, press Enter..." : "Add another link, press Enter..."}
              className="w-full bg-transparent border-b text-[11px] text-[#1D6FBD] placeholder-[#6B7280] outline-none pb-0.5"
              style={{ borderColor: "#E2E5EA", fontFamily: "'IBM Plex Mono', monospace" }}
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-1">
        <button
          disabled={stageIdx === 0}
          onClick={() => onMove(job.id, -1)}
          className="disabled:opacity-20 text-[#14171C] hover:text-[#14171C]"
        >
          <ChevronLeft size={16} />
        </button>
        <span
          className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded"
          style={{ color: STAGES[stageIdx].text, backgroundColor: STAGES[stageIdx].color + "22", fontFamily: "'IBM Plex Mono', monospace" }}
        >
          {STAGES[stageIdx].label}
        </span>
        <button
          disabled={stageIdx === STAGES.length - 1}
          onClick={() => onMove(job.id, 1)}
          className="disabled:opacity-20 text-[#14171C] hover:text-[#14171C]"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

function AddJobModal({ onClose, onAdd, studentIdentity, streams = [] }) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState("Graphic");
  const [due, setDue] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [linkedStreamId, setLinkedStreamId] = useState("");

  const submit = () => {
    if (!title.trim() || !studentIdentity) return;
    onAdd({
      id: "j" + Date.now(), title: title.trim(), type, stage: "requested",
      assignees: [], due: due || "TBD", eventDate: eventDate.trim(), links: [],
      linkedStreamId, createdBy: studentIdentity.name,
    });
    onClose();
  };

  const pickLinkedStream = (id) => {
    setLinkedStreamId(id);
    const s = streams.find((x) => x.id === id);
    if (s) setEventDate(s.date);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <div className="w-full max-w-sm rounded-md border p-5 space-y-3" style={{ backgroundColor: "#F6F7F9", borderColor: "#E2E5EA" }}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm uppercase tracking-wide font-semibold text-[#14171C]" style={{ fontFamily: "'Oswald', sans-serif" }}>
            Post New Job
          </h3>
          <button onClick={onClose} className="text-[#14171C] hover:text-[#14171C]"><X size={16} /></button>
        </div>
        <p className="text-xs text-[#6B7280]">
          {studentIdentity ? `Posting as ${studentIdentity.name}` : "You need to be signed in to post a job."}
        </p>
        <input
          value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Job title"
          className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
          style={{ borderColor: "#E2E5EA" }}
        />
        <select
          value={type} onChange={(e) => setType(e.target.value)}
          className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none"
          style={{ borderColor: "#E2E5EA" }}
        >
          {Object.keys(TYPE_ICON).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        {streams.length > 0 && (
          <select
            value={linkedStreamId} onChange={(e) => pickLinkedStream(e.target.value)}
            className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none"
            style={{ borderColor: "#E2E5EA" }}
          >
            <option value="">Link to a calendar event (optional)</option>
            {streams.map((s) => <option key={s.id} value={s.id}>{s.title} {s.opponent} — {s.date}</option>)}
          </select>
        )}
        <label className="block">
          <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
            Event Date (optional — needed for auto-archive to work)
          </span>
          <input
            type="date"
            value={toDateInputValue(eventDate)}
            onChange={(e) => setEventDate(fromDateInputValue(e.target.value))}
            className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none mt-1"
            style={{ borderColor: "#E2E5EA" }}
          />
        </label>
        <label className="block">
          <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Due Date</span>
          <input
            type="date"
            value={toDateInputValue(due)}
            onChange={(e) => setDue(fromDateInputValue(e.target.value))}
            className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none mt-1"
            style={{ borderColor: "#E2E5EA" }}
          />
        </label>
        <button
          onClick={submit}
          disabled={!studentIdentity}
          className="w-full text-xs uppercase tracking-wide font-medium py-2 rounded disabled:opacity-40"
          style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
        >
          Add to Requested
        </button>
      </div>
    </div>
  );
}

function BulkJobImportModal({ onClose, onBulkAdd, studentIdentity }) {
  const [mondayISO, setMondayISO] = useState(nextMondayISO);
  const [rawText, setRawText] = useState("");
  const [parsed, setParsed] = useState(null); // null until Parse clicked

  const doParse = () => {
    if (!rawText.trim()) return;
    setParsed(parseScheduleText(rawText, mondayISO));
  };

  const updateRow = (i, patch) => {
    setParsed((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  };
  const removeRow = (i) => setParsed((rows) => rows.filter((_, idx) => idx !== i));

  const confirmAdd = () => {
    if (!parsed || parsed.length === 0 || !studentIdentity) return;
    const jobs = parsed
      .filter((r) => r.title.trim())
      .map((r) => ({
        id: "j" + Date.now() + Math.random().toString(36).slice(2, 7),
        title: r.title.trim(), type: r.type, stage: "requested",
        assignees: [], due: r.due.trim() || "TBD", eventDate: r.eventDate.trim() || "",
        links: [], linkedStreamId: "",
        createdBy: studentIdentity.name,
      }));
    onBulkAdd(jobs);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 overflow-y-auto px-4 py-6">
      <div
        className="w-full max-w-lg mx-auto rounded-md border p-5 space-y-3"
        style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E5EA" }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm uppercase tracking-wide font-semibold text-[#14171C]" style={{ fontFamily: "'Oswald', sans-serif" }}>
            Import Jobs From Schedule
          </h3>
          <button onClick={onClose} className="text-[#14171C] hover:text-[#14171C]"><X size={16} /></button>
        </div>

        {!parsed ? (
          <>
            <p className="text-xs text-[#6B7280]">
              Paste a weekly schedule with day names on their own line (Monday, Tuesday, ...) followed by one event per line — like what you'd copy straight out of an email. Each line becomes a Graphic job, due 48 hours before that event (editable per row below).
            </p>
            <label className="block">
              <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                Monday of that week
              </span>
              <input
                type="date"
                value={mondayISO}
                onChange={(e) => setMondayISO(e.target.value)}
                className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none mt-1"
                style={{ borderColor: "#E2E5EA" }}
              />
            </label>
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={"Monday\nTennis (V/JV) @ Lebanon- 4:30 p.m.\nJV Football @ Neosho- 6:00 p.m.\n..."}
              rows={10}
              className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-xs text-[#14171C] placeholder-[#6B7280] outline-none resize-none"
              style={{ borderColor: "#E2E5EA", fontFamily: "'IBM Plex Mono', monospace" }}
            />
            <button
              onClick={doParse}
              className="w-full text-xs uppercase tracking-wide font-medium py-2 rounded"
              style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              Parse Schedule
            </button>
          </>
        ) : (
          <>
            <p className="text-xs text-[#6B7280]">
              Found {parsed.length} event{parsed.length === 1 ? "" : "s"}. Edit anything below, remove ones you don't want, then add them all as jobs.
            </p>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {parsed.length === 0 && (
                <p className="text-xs text-[#C42B22]">No day headers were recognized — make sure each day (Monday, Tuesday...) is on its own line.</p>
              )}
              {parsed.map((row, i) => (
                <div key={i} className="rounded border px-2.5 py-2 space-y-1.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
                  <div className="flex items-center gap-1.5">
                    <input
                      value={row.title}
                      onChange={(e) => updateRow(i, { title: e.target.value })}
                      className="flex-1 bg-[#EEF1F4] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none"
                      style={{ borderColor: "#E2E5EA" }}
                    />
                    <button onClick={() => removeRow(i)} className="text-[#6B7280] hover:text-[#E8362E] shrink-0"><X size={14} /></button>
                  </div>
                  <div className="flex gap-1.5">
                    <select
                      value={row.type}
                      onChange={(e) => updateRow(i, { type: e.target.value })}
                      className="flex-1 bg-[#EEF1F4] border rounded px-2 py-1 text-[11px] text-[#14171C] outline-none"
                      style={{ borderColor: "#E2E5EA" }}
                    >
                      {Object.keys(TYPE_ICON).map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="flex gap-1.5">
                    <label className="flex-1">
                      <span className="text-[9px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Event Date</span>
                      <input
                        type="date"
                        value={toDateInputValue(row.eventDate)}
                        onChange={(e) => updateRow(i, { eventDate: fromDateInputValue(e.target.value) })}
                        className="w-full bg-[#EEF1F4] border rounded px-2 py-1 text-[11px] text-[#14171C] outline-none"
                        style={{ borderColor: "#E2E5EA" }}
                      />
                    </label>
                    <label className="flex-1">
                      <span className="text-[9px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Due (Graphic)</span>
                      <input
                        type="date"
                        value={toDateInputValue(row.due)}
                        onChange={(e) => updateRow(i, { due: fromDateInputValue(e.target.value) })}
                        className="w-full bg-[#EEF1F4] border rounded px-2 py-1 text-[11px] text-[#14171C] outline-none"
                        style={{ borderColor: "#E2E5EA" }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={confirmAdd}
                disabled={parsed.length === 0}
                className="flex-1 text-xs uppercase tracking-wide font-medium py-2 rounded disabled:opacity-40"
                style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                Add {parsed.length} Job{parsed.length === 1 ? "" : "s"} to Board
              </button>
              <button
                onClick={() => setParsed(null)}
                className="text-xs uppercase tracking-wide font-medium px-3 py-2 rounded border"
                style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                Back
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function CalendarView({ streams, onSelectStream, onEditStream, accessLevel }) {
  const [viewMode, setViewMode] = useState("month"); // 'month' | 'week'
  const [viewMonth, setViewMonth] = useState(() => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), 1);
  });
  const [weekStart, setWeekStart] = useState(() => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate() - t.getDay());
  });
  const [selectedDay, setSelectedDay] = useState(null);

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const startWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);

  const eventsOn = (date) =>
    streams
      .filter((s) => sameDay(parseStreamDate(s.date), date))
      .sort((a, b) => parseStreamDateTime(a) - parseStreamDateTime(b));

  const monthLabel = viewMonth.toLocaleDateString([], { month: "long", year: "numeric" });
  const today = new Date();

  const goMonth = (dir) => {
    setViewMonth(new Date(year, month + dir, 1));
    setSelectedDay(null);
  };

  const goWeek = (dir) => {
    setWeekStart((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() + dir * 7);
      return d;
    });
  };

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });
  const weekLabel = `${weekStart.toLocaleDateString([], { month: "short", day: "numeric" })} – ${weekDays[6].toLocaleDateString([], { month: "short", day: "numeric" })}`;

  const selectedEvents = selectedDay ? eventsOn(selectedDay) : [];

  const EventRow = ({ ev }) => (
    <div
      className="w-full flex items-center gap-2 rounded border px-3 py-2"
      style={{ borderColor: "#E2E5EA", backgroundColor: "#FFFFFF" }}
    >
      <button onClick={() => onSelectStream(ev.id)} className="flex-1 min-w-0 text-left">
        <div className="text-sm font-medium text-[#14171C] truncate">{ev.title}</div>
        <div className="text-xs text-[#6B7280] truncate">{ev.opponent}</div>
      </button>
      <span
        className="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded shrink-0"
        style={{ color: eventPillStyle(ev).color, backgroundColor: eventPillStyle(ev).backgroundColor, border: `1px solid ${eventPillStyle(ev).borderColor}`, fontFamily: "'IBM Plex Mono', monospace" }}
      >
        {ev.site === "Home" ? "Home" : "Away"} · {CATEGORY_LABELS[eventCategory(ev)]}
      </span>
      <span className="text-[11px] text-[#6B7280] shrink-0" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
        {ev.time}
      </span>
      {accessLevel === "admin" && onEditStream && (
        <button onClick={() => onEditStream(ev.id)} className="text-[#6B7280] hover:text-[#1D6FBD] shrink-0" title="Edit event details">
          <Pencil size={13} />
        </button>
      )}
    </div>
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-y-2">
        <h2 className="text-[11px] uppercase tracking-[0.15em] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          Season Calendar
        </h2>
        <div className="flex gap-1">
          {[{ key: "month", label: "Month" }, { key: "week", label: "Week" }].map((opt) => (
            <button
              key={opt.key}
              onClick={() => setViewMode(opt.key)}
              className="text-[10px] uppercase tracking-wide px-2.5 py-1.5 rounded border"
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                color: viewMode === opt.key ? "#FFFFFF" : "#14171C",
                backgroundColor: viewMode === opt.key ? "#14171C" : "#F6F7F9",
                borderColor: viewMode === opt.key ? "#14171C" : "#E2E5EA",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-3">
        <span className="flex items-center gap-1 text-[10px] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: "#ED1C24" }} /> Home
        </span>
        <span className="flex items-center gap-1 text-[10px] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: "#14171C" }} /> Away
        </span>
        <span className="flex items-center gap-1 text-[10px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: "#6B7280" }} /> Filled = Livestream
        </span>
        <span className="flex items-center gap-1 text-[10px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          <span className="h-2 w-2 rounded-sm" style={{ border: "1px solid #6B7280" }} /> Outline = Content Only
        </span>
        <span className="flex items-center gap-1 text-[10px] text-[#7C3AED]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: "#7C3AED" }} /> Special Event
        </span>
      </div>

      {viewMode === "month" ? (
        <>
          <div className="rounded-md border overflow-hidden" style={{ borderColor: "#E2E5EA" }}>
            <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
              <button onClick={() => goMonth(-1)} className="text-[#14171C] hover:text-[#1D6FBD]">
                <ChevronLeft size={18} />
              </button>
              <span className="text-sm font-semibold uppercase tracking-wide text-[#14171C]" style={{ fontFamily: "'Oswald', sans-serif" }}>
                {monthLabel}
              </span>
              <button onClick={() => goMonth(1)} className="text-[#14171C] hover:text-[#1D6FBD]">
                <ChevronRight size={18} />
              </button>
            </div>

            <div className="grid grid-cols-7 text-center text-[9px] uppercase tracking-wide text-[#6B7280] py-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace", backgroundColor: "#F6F7F9" }}>
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <div key={i}>{d}</div>)}
            </div>

            <div className="grid grid-cols-7 gap-px" style={{ backgroundColor: "#E2E5EA" }}>
              {cells.map((date, i) => {
                if (!date) return <div key={i} className="min-h-[62px] sm:min-h-[76px]" style={{ backgroundColor: "#FAFBFC" }} />;
                const dayEvents = eventsOn(date);
                const isSelected = selectedDay && sameDay(selectedDay, date);
                const isToday = sameDay(date, today);
                return (
                  <button
                    key={i}
                    onClick={() => dayEvents.length > 0 && setSelectedDay(isSelected ? null : date)}
                    disabled={dayEvents.length === 0}
                    className="min-h-[62px] sm:min-h-[76px] p-1 flex flex-col items-start gap-0.5 text-left disabled:cursor-default"
                    style={{ backgroundColor: isSelected ? "#EEF1F4" : "#FFFFFF" }}
                  >
                    <span
                      className="text-[10px] px-1 rounded"
                      style={{
                        fontFamily: "'IBM Plex Mono', monospace",
                        color: isToday ? "#FFFFFF" : "#14171C",
                        backgroundColor: isToday ? "#14171C" : "transparent",
                      }}
                    >
                      {date.getDate()}
                    </span>
                    {dayEvents.slice(0, 3).map((ev) => {
                      const style = eventPillStyle(ev);
                      return (
                        <span
                          key={ev.id}
                          className="text-[8px] sm:text-[9px] uppercase tracking-wide px-1 rounded truncate w-full"
                          style={{ color: style.color, backgroundColor: style.backgroundColor, border: `1px solid ${style.borderColor}`, fontFamily: "'IBM Plex Mono', monospace" }}
                        >
                          {sportAbbr(ev.sportKey)}
                        </span>
                      );
                    })}
                    {dayEvents.length > 3 && (
                      <span className="text-[8px] text-[#6B7280]">+{dayEvents.length - 3} more</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedDay && (
            <div className="mt-3 rounded-md border px-4 py-3 space-y-2" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
              <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                {selectedDay.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}
              </div>
              {selectedEvents.map((ev) => <EventRow key={ev.id} ev={ev} />)}
            </div>
          )}
        </>
      ) : (
        <div className="rounded-md border overflow-hidden" style={{ borderColor: "#E2E5EA" }}>
          <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <button onClick={() => goWeek(-1)} className="text-[#14171C] hover:text-[#1D6FBD]">
              <ChevronLeft size={18} />
            </button>
            <span className="text-sm font-semibold uppercase tracking-wide text-[#14171C]" style={{ fontFamily: "'Oswald', sans-serif" }}>
              {weekLabel}
            </span>
            <button onClick={() => goWeek(1)} className="text-[#14171C] hover:text-[#1D6FBD]">
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="divide-y" style={{ borderColor: "#E2E5EA" }}>
            {weekDays.map((date, i) => {
              const dayEvents = eventsOn(date);
              const isToday = sameDay(date, today);
              return (
                <div key={i} className="px-4 py-3" style={{ borderColor: "#E2E5EA" }}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className="text-[11px] uppercase tracking-wide px-1.5 py-0.5 rounded"
                      style={{
                        fontFamily: "'IBM Plex Mono', monospace",
                        color: isToday ? "#FFFFFF" : "#14171C",
                        backgroundColor: isToday ? "#14171C" : "transparent",
                        fontWeight: isToday ? 600 : 400,
                      }}
                    >
                      {date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}
                    </span>
                  </div>
                  {dayEvents.length === 0 ? (
                    <p className="text-xs text-[#6B7280] pl-1">No events</p>
                  ) : (
                    <div className="space-y-1.5">
                      {dayEvents.map((ev) => <EventRow key={ev.id} ev={ev} />)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const AUDIENCE_LABELS = { all: "Everyone", krazo: "Krazo Only", dm: "Digital Media Only" };

function FocusBoard({ items, streams, jobs, onAdd, onEdit, onToggleDone, onToggleArchived, onDelete, onJumpToEvent, onJumpToJob, studentIdentity, readOnly }) {
  const [text, setText] = useState("");
  const [linkedStreamId, setLinkedStreamId] = useState("");
  const [linkedJobId, setLinkedJobId] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const [editLinkedStreamId, setEditLinkedStreamId] = useState("");
  const [editLinkedJobId, setEditLinkedJobId] = useState("");

  const submit = () => {
    if (!text.trim()) return;
    onAdd({
      id: "fi" + Date.now(), text: text.trim(), linkedStreamId, linkedJobId,
      done: false, archived: false, createdBy: studentIdentity ? studentIdentity.name : "Producer",
    });
    setText(""); setLinkedStreamId(""); setLinkedJobId("");
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditText(item.text);
    setEditLinkedStreamId(item.linkedStreamId || "");
    setEditLinkedJobId(item.linkedJobId || "");
  };
  const saveEdit = () => {
    if (!editText.trim()) return;
    onEdit(editingId, { text: editText.trim(), linkedStreamId: editLinkedStreamId, linkedJobId: editLinkedJobId });
    setEditingId(null);
  };

  const visible = items.filter((i) => !!i.archived === showArchived);

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-y-2">
        <h2 className="text-[11px] uppercase tracking-[0.15em] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          Weekly Focus
        </h2>
        <div className="flex items-center gap-1.5">
          {[{ key: false, label: `Active (${items.filter((i) => !i.archived).length})` }, { key: true, label: `Archived (${items.filter((i) => i.archived).length})` }].map((opt) => (
            <button
              key={String(opt.key)}
              onClick={() => setShowArchived(opt.key)}
              className="text-[10px] uppercase tracking-wide px-2.5 py-1.5 rounded border"
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                color: showArchived === opt.key ? "#FFFFFF" : "#14171C",
                backgroundColor: showArchived === opt.key ? "#14171C" : "#F6F7F9",
                borderColor: showArchived === opt.key ? "#14171C" : "#E2E5EA",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {readOnly ? (
        <p className="text-xs text-[#6B7280] mb-4">What the team's focused on this week — your producer keeps this list updated.</p>
      ) : (
        <div className="rounded-md border px-3 py-3 space-y-2 mb-4" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
          <input
            value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder="Something to bring up or keep an eye on..."
            className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
            style={{ borderColor: "#E2E5EA" }}
          />
          <div className="flex gap-2">
            <select
              value={linkedStreamId} onChange={(e) => setLinkedStreamId(e.target.value)}
              className="flex-1 bg-[#EEF1F4] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none"
              style={{ borderColor: "#E2E5EA" }}
            >
              <option value="">Link to event (optional)</option>
              {streams.map((s) => <option key={s.id} value={s.id}>{s.title} {s.opponent} — {s.date}</option>)}
            </select>
            <select
              value={linkedJobId} onChange={(e) => setLinkedJobId(e.target.value)}
              className="flex-1 bg-[#EEF1F4] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none"
              style={{ borderColor: "#E2E5EA" }}
            >
              <option value="">Link to job (optional)</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
          </div>
          <button
            onClick={submit}
            className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
            style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
          >
            Add to Focus List
          </button>
        </div>
      )}

      <div className="space-y-2">
        {visible.map((item) => {
          if (editingId === item.id) {
            return (
              <div key={item.id} className="rounded-md border px-3 py-3 space-y-2" style={{ borderColor: "#1D6FBD", backgroundColor: "#F6F7F9" }}>
                <input
                  value={editText} onChange={(e) => setEditText(e.target.value)}
                  className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none"
                  style={{ borderColor: "#E2E5EA" }}
                />
                <div className="flex gap-2">
                  <select
                    value={editLinkedStreamId} onChange={(e) => setEditLinkedStreamId(e.target.value)}
                    className="flex-1 bg-[#EEF1F4] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none"
                    style={{ borderColor: "#E2E5EA" }}
                  >
                    <option value="">Link to event (optional)</option>
                    {streams.map((s) => <option key={s.id} value={s.id}>{s.title} {s.opponent} — {s.date}</option>)}
                  </select>
                  <select
                    value={editLinkedJobId} onChange={(e) => setEditLinkedJobId(e.target.value)}
                    className="flex-1 bg-[#EEF1F4] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none"
                    style={{ borderColor: "#E2E5EA" }}
                  >
                    <option value="">Link to job (optional)</option>
                    {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
                  </select>
                </div>
                <div className="flex gap-2">
                  <button onClick={saveEdit} className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded" style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}>Save</button>
                  <button onClick={() => setEditingId(null)} className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded border" style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}>Cancel</button>
                </div>
              </div>
            );
          }
          const linkedStream = item.linkedStreamId ? streams.find((s) => s.id === item.linkedStreamId) : null;
          const linkedJob = item.linkedJobId ? jobs.find((j) => j.id === item.linkedJobId) : null;
          return (
            <div key={item.id} className="rounded-md border px-3 py-2.5 flex items-start gap-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
              {readOnly ? (
                <CheckCircle2 size={16} color={item.done ? "#178A5E" : "#6B7280"} fill={item.done ? "#178A5E22" : "none"} className="mt-0.5 shrink-0" />
              ) : (
                <button onClick={() => onToggleDone(item.id, !item.done)} className="mt-0.5 shrink-0">
                  <CheckCircle2 size={16} color={item.done ? "#178A5E" : "#6B7280"} fill={item.done ? "#178A5E22" : "none"} />
                </button>
              )}
              <div className="flex-1 min-w-0">
                <div className="text-sm text-[#14171C]" style={item.done ? { textDecoration: "line-through", color: "#6B7280" } : {}}>
                  {item.text}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {linkedStream && (
                    <button onClick={() => onJumpToEvent(linkedStream.id)} className="text-[10px] flex items-center gap-1 px-1.5 py-0.5 rounded" style={{ backgroundColor: "#1D6FBD22", color: "#1D6FBD", fontFamily: "'IBM Plex Mono', monospace" }}>
                      <Calendar size={9} /> {linkedStream.title} {linkedStream.opponent}
                    </button>
                  )}
                  {linkedJob && (
                    <button onClick={() => onJumpToJob()} className="text-[10px] flex items-center gap-1 px-1.5 py-0.5 rounded" style={{ backgroundColor: "#E8362E22", color: "#E8362E", fontFamily: "'IBM Plex Mono', monospace" }}>
                      <Clapperboard size={9} /> {linkedJob.title}
                    </button>
                  )}
                </div>
              </div>
              {!readOnly && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button onClick={() => startEdit(item)} className="text-[#6B7280] hover:text-[#1D6FBD]"><Pencil size={13} /></button>
                  <button
                    onClick={() => onToggleArchived(item.id, !item.archived)}
                    title={item.archived ? "Unarchive" : "Archive"}
                    className="text-[#6B7280] hover:text-[#1D6FBD]"
                  >
                    <Archive size={13} />
                  </button>
                  <button onClick={() => onDelete(item.id)} className="text-[#6B7280] hover:text-[#C42B22]"><Trash2 size={13} /></button>
                </div>
              )}
            </div>
          );
        })}
        {visible.length === 0 && (
          <div className="rounded border border-dashed px-3 py-6 text-center text-xs text-[#6B7280]" style={{ borderColor: "#E2E5EA" }}>
            {showArchived ? "No archived items." : "Nothing on the focus list yet."}
          </div>
        )}
      </div>
    </div>
  );
}

function LinksView({ links, onAdd, onEdit, onDelete, studentIdentity, onRequireSignIn, accessLevel, viewerAudience }) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [audience, setAudience] = useState("all");
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editAudience, setEditAudience] = useState("all");

  const openForm = () => {
    if (!studentIdentity) { onRequireSignIn(); return; }
    setShowForm((v) => !v);
  };

  const submit = () => {
    if (!title.trim() || !url.trim() || !studentIdentity) return;
    const fullUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    onAdd({ id: "l" + Date.now(), title: title.trim(), url: fullUrl, note: note.trim(), audience, createdBy: studentIdentity.name });
    setTitle(""); setUrl(""); setNote(""); setAudience("all"); setShowForm(false);
  };

  const startEdit = (l) => {
    setEditingId(l.id);
    setEditTitle(l.title);
    setEditUrl(l.url);
    setEditNote(l.note || "");
    setEditAudience(l.audience || "all");
  };

  const saveEdit = () => {
    if (!editTitle.trim() || !editUrl.trim()) return;
    const fullUrl = /^https?:\/\//i.test(editUrl.trim()) ? editUrl.trim() : `https://${editUrl.trim()}`;
    onEdit(editingId, { title: editTitle.trim(), url: fullUrl, note: editNote.trim(), audience: editAudience });
    setEditingId(null);
  };

  // Admins see and manage every link regardless of audience. Everyone else only
  // sees links tagged for them (or "Everyone"), so Digital Media never sees
  // Krazo-only links and vice versa.
  const visibleLinks = accessLevel === "admin"
    ? links
    : links.filter((l) => (l.audience || "all") === "all" || (l.audience || "all") === viewerAudience);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[11px] uppercase tracking-[0.15em] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          Important Links
        </h2>
        <button
          onClick={openForm}
          className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
          style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
        >
          <PlusCircle size={13} /> Add Link
        </button>
      </div>

      {showForm && (
        <div className="rounded-md border px-3 py-3 space-y-2 mb-4" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
          <p className="text-xs text-[#6B7280]">Posting as {studentIdentity && studentIdentity.name}</p>
          <input
            value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Link title"
            className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
            style={{ borderColor: "#E2E5EA" }}
          />
          <input
            value={url} onChange={(e) => setUrl(e.target.value)} placeholder="URL (e.g. hudl.com)"
            className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
            style={{ borderColor: "#E2E5EA" }}
          />
          <input
            value={note} onChange={(e) => setNote(e.target.value)} placeholder="Short note (optional)"
            className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
            style={{ borderColor: "#E2E5EA" }}
          />
          <select
            value={audience} onChange={(e) => setAudience(e.target.value)}
            className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none"
            style={{ borderColor: "#E2E5EA" }}
          >
            {Object.entries(AUDIENCE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <button
            onClick={submit}
            className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
            style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
          >
            Save Link
          </button>
        </div>
      )}

      <div className="space-y-2">
        {visibleLinks.map((l) => (
          editingId === l.id ? (
            <div key={l.id} className="rounded-md border px-3 py-3 space-y-2" style={{ borderColor: "#1D6FBD", backgroundColor: "#F6F7F9" }}>
              <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none" style={{ borderColor: "#E2E5EA" }} />
              <input value={editUrl} onChange={(e) => setEditUrl(e.target.value)} className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none" style={{ borderColor: "#E2E5EA" }} />
              <input value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Short note (optional)" className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none" style={{ borderColor: "#E2E5EA" }} />
              <select value={editAudience} onChange={(e) => setEditAudience(e.target.value)} className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none" style={{ borderColor: "#E2E5EA" }}>
                {Object.entries(AUDIENCE_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <div className="flex gap-2">
                <button onClick={saveEdit} className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded" style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}>Save</button>
                <button onClick={() => setEditingId(null)} className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded border" style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}>Cancel</button>
              </div>
            </div>
          ) : (
          <div
            key={l.id}
            className="rounded-md border px-4 py-3 flex items-center justify-between gap-3"
            style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}
          >
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 min-w-0 group flex-1">
              <ExternalLink size={14} className="mt-0.5 shrink-0 text-[#1D6FBD]" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-medium text-[#14171C] group-hover:text-[#1D6FBD] truncate">{l.title}</span>
                  {accessLevel === "admin" && (l.audience || "all") !== "all" && (
                    <span className="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded" style={{ backgroundColor: "#1D6FBD22", color: "#1D6FBD", fontFamily: "'IBM Plex Mono', monospace" }}>
                      {AUDIENCE_LABELS[l.audience]}
                    </span>
                  )}
                </div>
                {l.note && <div className="text-xs text-[#6B7280] truncate">{l.note}</div>}
                {l.createdBy && (
                  <div className="text-[10px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                    added by {l.createdBy}
                  </div>
                )}
              </div>
            </a>
            <div className="flex items-center gap-2 shrink-0">
              {accessLevel === "admin" && (
                <button onClick={() => startEdit(l)} className="text-[#6B7280] hover:text-[#1D6FBD]">
                  <Pencil size={14} />
                </button>
              )}
              <button onClick={() => onDelete(l.id)} className="text-[#6B7280] hover:text-[#C42B22]">
                <Trash2 size={14} />
              </button>
            </div>
          </div>
          )
        ))}
        {visibleLinks.length === 0 && (
          <div className="rounded border border-dashed px-3 py-6 text-center text-xs text-[#6B7280]" style={{ borderColor: "#E2E5EA" }}>
            No links yet.
          </div>
        )}
      </div>
    </div>
  );
}

function emptyEventForm() {
  return {
    category: "sport", sportKey: "", customTitle: "", opponent: "", site: "Home",
    date: "", time: "", kind: "broadcast", openRoles: [...ROLES],
    roleSlots: Object.fromEntries(ALL_ROLES.map((r) => [r, 1])),
    includeInBoard: true, status: "upcoming", watchUrl: "", replayUrl: "",
  };
}

function buildEditForm(s) {
  const isSpecial = s.sportKey === SPECIAL_EVENT_SPORT;
  return {
    category: isSpecial ? "special" : "sport",
    sportKey: isSpecial ? "" : s.sportKey,
    customTitle: isSpecial ? s.title : "",
    opponent: s.opponent, site: s.site, date: s.date, time: s.time,
    kind: s.openSignup ? "content" : "broadcast",
    openRoles: getEffectiveOpenRoles(s),
    roleSlots: s.roleSlots || Object.fromEntries(ALL_ROLES.map((r) => [r, 1])),
    includeInBoard: s.includeInBoard !== false,
    status: s.status || "upcoming",
    watchUrl: s.watchUrl || "", replayUrl: s.replayUrl || "",
  };
}

function DmSignupDetail({ slot, weekId, person, onMoveStage, onUpdateLinks, canEdit }) {
  const [newLink, setNewLink] = useState("");
  const stageIdx = Math.max(0, STAGES.findIndex((s) => s.key === (person.stage || "requested")));
  const links = person.links || [];

  const addLink = () => {
    const v = newLink.trim();
    if (!v) return;
    onUpdateLinks(weekId, slot.id, person.name, [...links, v]);
    setNewLink("");
  };
  const removeLink = (i) => onUpdateLinks(weekId, slot.id, person.name, links.filter((_, idx) => idx !== i));

  return (
    <div className="rounded border px-2.5 py-2 space-y-1.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#FFFFFF" }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-[#14171C]">{person.name}</span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            disabled={stageIdx === 0 || !canEdit}
            onClick={() => onMoveStage(weekId, slot.id, person.name, -1)}
            className="disabled:opacity-20 text-[#14171C]"
          >
            <ChevronLeft size={14} />
          </button>
          <span
            className="text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded"
            style={{ color: STAGES[stageIdx].text, backgroundColor: STAGES[stageIdx].color + "22", fontFamily: "'IBM Plex Mono', monospace" }}
          >
            {STAGES[stageIdx].label}
          </span>
          <button
            disabled={stageIdx === STAGES.length - 1 || !canEdit}
            onClick={() => onMoveStage(weekId, slot.id, person.name, 1)}
            className="disabled:opacity-20 text-[#14171C]"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
      {links.map((url, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <Link2 size={11} className="text-[#14171C] shrink-0" />
          <a
            href={/^https?:\/\//i.test(url) ? url : `https://${url}`}
            target="_blank" rel="noopener noreferrer"
            className="flex-1 min-w-0 truncate text-[11px] text-[#1D6FBD] underline"
            style={{ fontFamily: "'IBM Plex Mono', monospace" }}
          >
            {url}
          </a>
          {canEdit && (
            <button onClick={() => removeLink(i)} className="text-[#6B7280] hover:text-[#E8362E] shrink-0"><X size={11} /></button>
          )}
        </div>
      ))}
      {canEdit && (
        <div className="flex items-center gap-1.5">
          <Link2 size={11} className="text-[#6B7280] shrink-0" />
          <input
            value={newLink}
            onChange={(e) => setNewLink(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addLink()}
            onBlur={addLink}
            placeholder={links.length === 0 ? "Paste your graphic link, press Enter..." : "Add another link..."}
            className="w-full bg-transparent border-b text-[11px] text-[#1D6FBD] placeholder-[#6B7280] outline-none pb-0.5"
            style={{ borderColor: "#E2E5EA", fontFamily: "'IBM Plex Mono', monospace" }}
          />
        </div>
      )}
    </div>
  );
}

function DigitalMediaAdmin({
  sections, roster, weeks,
  onAddSection, onDeleteSection,
  onAddRosterEntry, onAddRosterEntries, onDeleteRosterEntry,
  onPublishWeek, onUpdateWeek, onArchiveWeek, onDeleteWeek,
  onClaimSlot, onReleaseSlot, onMoveStage, onUpdateLinks,
}) {
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [dmSubTab, setDmSubTab] = useState("sheet"); // 'sheet' | 'roster' | 'dashboard'
  const [newSectionName, setNewSectionName] = useState("");
  const [studentName, setStudentName] = useState("");
  const [rosterUploadSummary, setRosterUploadSummary] = useState(null);
  const rosterFileInputRef = useRef(null);

  // --- weekly sheet builder state ---
  const [mondayISO, setMondayISO] = useState(nextMondayISO);
  const [quotaInput, setQuotaInput] = useState("2");
  const [rawText, setRawText] = useState("");
  const [parsedRows, setParsedRows] = useState(null);
  const [newSlotTitle, setNewSlotTitle] = useState("");
  const [newSlotDate, setNewSlotDate] = useState("");
  const [newSlotCap, setNewSlotCap] = useState("2");

  const sectionRoster = roster.filter((r) => r.sectionId === selectedSectionId);
  const activeWeek = weeks.find((w) => w.sectionId === selectedSectionId && !w.archived);
  const pastWeeks = weeks.filter((w) => w.sectionId === selectedSectionId && w.archived).sort((a, b) => (b.label || "").localeCompare(a.label || ""));

  const addSection = () => {
    if (!newSectionName.trim()) return;
    onAddSection({ id: "dms" + Date.now(), name: newSectionName.trim() });
    setNewSectionName("");
  };

  const addStudent = () => {
    if (!studentName.trim() || !selectedSectionId) return;
    onAddRosterEntry({ id: "dmst" + Date.now(), name: studentName.trim(), pin: genPin(), sectionId: selectedSectionId });
    setStudentName("");
  };
  const regeneratePin = (r) => onAddRosterEntry({ ...r, pin: genPin() });

  const downloadRosterTemplate = () => {
    const csv = ["name,pin", "Mia Fields,1234", "Josh Turner,"].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "digital-media-roster-template.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };
  const handleRosterCSVUpload = (e) => {
    const file = e.target.files[0];
    if (!file || !selectedSectionId) return;
    Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete: (results) => {
        let added = 0, skipped = 0;
        const entries = [];
        results.data.forEach((row) => {
          const name = (row.name || "").trim();
          const pin = (row.pin || "").trim() || genPin();
          if (!name) { skipped++; return; }
          entries.push({ id: "dmst" + Date.now() + Math.random().toString(36).slice(2, 7), name, pin, sectionId: selectedSectionId });
          added++;
        });
        onAddRosterEntries(entries);
        setRosterUploadSummary({ added, skipped });
        if (rosterFileInputRef.current) rosterFileInputRef.current.value = "";
      },
    });
  };

  const doParse = () => {
    if (!rawText.trim()) return;
    const rows = parseScheduleText(rawText, mondayISO).map((r) => ({ title: r.title, date: r.eventDate, cap: "2", include: true }));
    setParsedRows(rows);
  };
  const updateParsedRow = (i, patch) => setParsedRows((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const publishWeek = () => {
    if (!parsedRows || !selectedSectionId) return;
    const slots = parsedRows
      .filter((r) => r.include && r.title.trim())
      .map((r) => ({
        id: "slot" + Date.now() + Math.random().toString(36).slice(2, 6),
        title: r.title.trim(), date: r.date, cap: Math.max(1, parseInt(r.cap, 10) || 1), signups: [],
      }));
    if (slots.length === 0) return;
    onPublishWeek({
      id: "dmw" + Date.now(), sectionId: selectedSectionId,
      label: `Week of ${mondayISO}`, quota: Math.max(1, parseInt(quotaInput, 10) || 1),
      archived: false, slots,
    });
    setParsedRows(null);
    setRawText("");
  };

  const addManualSlot = () => {
    if (!newSlotTitle.trim() || !activeWeek) return;
    const slot = { id: "slot" + Date.now() + Math.random().toString(36).slice(2, 6), title: newSlotTitle.trim(), date: newSlotDate.trim(), cap: Math.max(1, parseInt(newSlotCap, 10) || 1), signups: [] };
    onUpdateWeek(activeWeek.id, { slots: [...(activeWeek.slots || []), slot] });
    setNewSlotTitle(""); setNewSlotDate(""); setNewSlotCap("2");
  };
  const removeSlot = (slotId) => {
    if (!activeWeek) return;
    onUpdateWeek(activeWeek.id, { slots: (activeWeek.slots || []).filter((s) => s.id !== slotId) });
  };
  const adjustCap = (slotId, delta) => {
    if (!activeWeek) return;
    onUpdateWeek(activeWeek.id, {
      slots: (activeWeek.slots || []).map((s) => (s.id === slotId ? { ...s, cap: Math.max(1, s.cap + delta) } : s)),
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
        <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          Sections ({sections.length})
        </div>
        <div className="flex gap-2">
          <input
            value={newSectionName} onChange={(e) => setNewSectionName(e.target.value)} placeholder="e.g. 1st Hour"
            className="flex-1 bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
            style={{ borderColor: "#E2E5EA" }}
          />
          <button onClick={addSection} className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded" style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}>
            Add Section
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sections.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedSectionId(s.id)}
              className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide px-2.5 py-1.5 rounded border"
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                color: selectedSectionId === s.id ? "#FFFFFF" : "#14171C",
                backgroundColor: selectedSectionId === s.id ? "#14171C" : "#FFFFFF",
                borderColor: selectedSectionId === s.id ? "#14171C" : "#E2E5EA",
              }}
            >
              {s.name}
              <span
                onClick={(e) => { e.stopPropagation(); if (window.confirm(`Delete section "${s.name}"? Its roster and sign-up sheets stay in the database but won't be reachable from here.`)) onDeleteSection(s.id); }}
                className="hover:text-[#E8362E]"
              ><X size={11} /></span>
            </button>
          ))}
          {sections.length === 0 && <p className="text-xs text-[#6B7280]">No sections yet — add one above to get started.</p>}
        </div>
      </div>

      {!selectedSectionId ? (
        <p className="text-xs text-[#6B7280]">Pick a section above to manage its roster and weekly sign-up sheet.</p>
      ) : (
        <>
          <div className="flex gap-1 border-b overflow-x-auto" style={{ borderColor: "#E2E5EA" }}>
            {[
              { key: "sheet", label: "Weekly Sheet" },
              { key: "roster", label: `Roster (${sectionRoster.length})` },
              { key: "dashboard", label: "Dashboard" },
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => setDmSubTab(t.key)}
                className="text-[10px] uppercase tracking-wide font-medium px-3 py-2 rounded-t whitespace-nowrap"
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  color: dmSubTab === t.key ? "#14171C" : "#6B7280",
                  borderBottom: dmSubTab === t.key ? "2px solid #1D6FBD" : "2px solid transparent",
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {dmSubTab === "roster" && (
            <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
              <p className="text-[11px] text-[#6B7280]">Students here sign in directly with their PIN — no shared class code needed, same as your Krazo roster.</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="Student name"
                  className="bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                  style={{ borderColor: "#E2E5EA" }}
                />
                <button onClick={addStudent} className="text-xs uppercase tracking-wide font-medium px-3 py-2 rounded" style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}>
                  Add Student
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={downloadRosterTemplate} className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-medium px-3 py-1.5 rounded border" style={{ borderColor: "#E2E5EA", color: "#14171C", fontFamily: "'IBM Plex Mono', monospace" }}>
                  <Download size={12} /> Template
                </button>
                <button onClick={() => rosterFileInputRef.current && rosterFileInputRef.current.click()} className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-medium px-3 py-1.5 rounded" style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}>
                  <Upload size={12} /> Upload CSV
                </button>
                <input ref={rosterFileInputRef} type="file" accept=".csv" onChange={handleRosterCSVUpload} className="hidden" />
              </div>
              {rosterUploadSummary && (
                <p className="text-[11px]" style={{ color: rosterUploadSummary.skipped > 0 ? "#A66A08" : "#178A5E" }}>
                  Added {rosterUploadSummary.added} student{rosterUploadSummary.added === 1 ? "" : "s"}.
                  {rosterUploadSummary.skipped > 0 && ` Skipped ${rosterUploadSummary.skipped} row${rosterUploadSummary.skipped === 1 ? "" : "s"} (missing name).`}
                </p>
              )}
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {sectionRoster.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 rounded border px-3 py-1.5" style={{ borderColor: "#E2E5EA" }}>
                    <span className="text-sm text-[#14171C]">{r.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs px-2 py-1 rounded" style={{ backgroundColor: "#EEF1F4", color: "#14171C", fontFamily: "'IBM Plex Mono', monospace" }}>{r.pin || "----"}</span>
                      <button onClick={() => regeneratePin(r)} title="Generate a new PIN" className="text-[#6B7280] hover:text-[#1D6FBD]"><KeyRound size={13} /></button>
                      <button onClick={() => { if (window.confirm(`Remove ${r.name}?`)) onDeleteRosterEntry(r.id); }} className="text-[#6B7280] hover:text-[#C42B22]"><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))}
                {sectionRoster.length === 0 && <p className="text-xs text-[#6B7280]">No students in this section yet.</p>}
              </div>
            </div>
          )}

          {dmSubTab === "sheet" && (
            <div className="space-y-3">
              {activeWeek ? (
                <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#178A5E", backgroundColor: "#178A5E11" }}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-[#14171C]">{activeWeek.label}</div>
                      <div className="text-[11px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Quota: {activeWeek.quota} per student · different events only</div>
                    </div>
                    <button
                      onClick={() => { if (window.confirm("Archive this week's sheet? Students will no longer be able to sign up on it.")) onArchiveWeek(activeWeek.id); }}
                      className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded border"
                      style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
                    >
                      Archive Week
                    </button>
                  </div>

                  <div className="space-y-2">
                    {(activeWeek.slots || []).map((slot) => (
                      <div key={slot.id} className="rounded border px-3 py-2.5 space-y-1.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#FFFFFF" }}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm text-[#14171C] truncate">{slot.title}</div>
                            {slot.date && <div className="text-[11px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{slot.date}</div>}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button onClick={() => adjustCap(slot.id, -1)} className="text-[#6B7280] hover:text-[#14171C] px-1">–</button>
                            <span className="text-xs text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{(slot.signups || []).length}/{slot.cap}</span>
                            <button onClick={() => adjustCap(slot.id, 1)} className="text-[#6B7280] hover:text-[#14171C] px-1">+</button>
                            <button onClick={() => removeSlot(slot.id)} className="text-[#6B7280] hover:text-[#E8362E]"><Trash2 size={13} /></button>
                          </div>
                        </div>
                        {(slot.signups || []).length > 0 && (
                          <div className="space-y-1.5">
                            {(slot.signups || []).map((p) => (
                              <div key={p.name} className="space-y-1">
                                <DmSignupDetail
                                  slot={slot}
                                  weekId={activeWeek.id}
                                  person={p}
                                  onMoveStage={onMoveStage}
                                  onUpdateLinks={onUpdateLinks}
                                  canEdit={true}
                                />
                                <button
                                  onClick={() => onReleaseSlot(activeWeek.id, slot.id, p.name)}
                                  className="text-[10px] uppercase tracking-wide text-[#6B7280] hover:text-[#E8362E]"
                                  style={{ fontFamily: "'IBM Plex Mono', monospace" }}
                                >
                                  Remove {p.name} from this slot
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        {(slot.signups || []).length < slot.cap && sectionRoster.length > 0 && (
                          <select
                            value=""
                            onChange={(e) => { if (e.target.value) onClaimSlot(activeWeek.id, slot.id, e.target.value); }}
                            className="text-[11px] bg-[#EEF1F4] border rounded px-2 py-1 text-[#14171C] outline-none"
                            style={{ borderColor: "#E2E5EA" }}
                          >
                            <option value="">+ Assign student…</option>
                            {sectionRoster.filter((r) => !(slot.signups || []).some((p) => p.name === r.name)).map((r) => (
                              <option key={r.id} value={r.name}>{r.name}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="rounded border px-2.5 py-2 flex flex-wrap items-end gap-2" style={{ borderColor: "#E2E5EA", backgroundColor: "#EEF1F4" }}>
                    <label className="flex-1 min-w-[120px]">
                      <span className="text-[9px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Add Slot — Title</span>
                      <input value={newSlotTitle} onChange={(e) => setNewSlotTitle(e.target.value)} className="w-full bg-[#FFFFFF] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none" style={{ borderColor: "#E2E5EA" }} />
                    </label>
                    <label className="w-28">
                      <span className="text-[9px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Date</span>
                      <input type="date" value={toDateInputValue(newSlotDate)} onChange={(e) => setNewSlotDate(fromDateInputValue(e.target.value))} className="w-full bg-[#FFFFFF] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none" style={{ borderColor: "#E2E5EA" }} />
                    </label>
                    <label className="w-16">
                      <span className="text-[9px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Cap</span>
                      <input type="number" min="1" value={newSlotCap} onChange={(e) => setNewSlotCap(e.target.value)} className="w-full bg-[#FFFFFF] border rounded px-2 py-1.5 text-xs text-[#14171C] outline-none" style={{ borderColor: "#E2E5EA" }} />
                    </label>
                    <button onClick={addManualSlot} className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded" style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}>Add</button>
                  </div>
                </div>
              ) : !parsedRows ? (
                <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
                  <p className="text-[11px] text-[#6B7280]">No active sheet for this section. Paste the week's schedule email — same tool as the Content Board import — and build this section's slots from it.</p>
                  <div className="flex gap-2">
                    <label className="flex-1">
                      <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Monday of that week</span>
                      <input type="date" value={mondayISO} onChange={(e) => setMondayISO(e.target.value)} className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none mt-1" style={{ borderColor: "#E2E5EA" }} />
                    </label>
                    <label className="w-28">
                      <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Quota / student</span>
                      <input type="number" min="1" value={quotaInput} onChange={(e) => setQuotaInput(e.target.value)} className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none mt-1" style={{ borderColor: "#E2E5EA" }} />
                    </label>
                  </div>
                  <textarea
                    value={rawText} onChange={(e) => setRawText(e.target.value)}
                    placeholder={"Monday\nTennis (V/JV) @ Lebanon- 4:30 p.m.\n..."}
                    rows={8}
                    className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-xs text-[#14171C] placeholder-[#6B7280] outline-none resize-none"
                    style={{ borderColor: "#E2E5EA", fontFamily: "'IBM Plex Mono', monospace" }}
                  />
                  <button onClick={doParse} className="w-full text-xs uppercase tracking-wide font-medium py-2 rounded" style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}>
                    Parse Schedule
                  </button>
                </div>
              ) : (
                <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
                  <p className="text-[11px] text-[#6B7280]">Uncheck anything this section doesn't need a slot for (sub-varsity games you're not covering, etc.), set caps, then publish.</p>
                  <div className="space-y-1.5 max-h-72 overflow-y-auto">
                    {parsedRows.map((row, i) => (
                      <div key={i} className="rounded border px-2.5 py-2 flex items-center gap-2" style={{ borderColor: "#E2E5EA", backgroundColor: "#FFFFFF" }}>
                        <input type="checkbox" checked={row.include} onChange={(e) => updateParsedRow(i, { include: e.target.checked })} />
                        <input value={row.title} onChange={(e) => updateParsedRow(i, { title: e.target.value })} className="flex-1 bg-[#EEF1F4] border rounded px-2 py-1 text-xs text-[#14171C] outline-none" style={{ borderColor: "#E2E5EA" }} />
                        <span className="text-[10px] text-[#6B7280] shrink-0" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{row.date}</span>
                        <input type="number" min="1" value={row.cap} onChange={(e) => updateParsedRow(i, { cap: e.target.value })} className="w-14 bg-[#EEF1F4] border rounded px-2 py-1 text-xs text-[#14171C] outline-none shrink-0" style={{ borderColor: "#E2E5EA" }} title="Cap" />
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={publishWeek} className="flex-1 text-xs uppercase tracking-wide font-medium py-2 rounded" style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}>
                      Publish Week
                    </button>
                    <button onClick={() => setParsedRows(null)} className="text-xs uppercase tracking-wide font-medium px-3 py-2 rounded border" style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}>
                      Back
                    </button>
                  </div>
                </div>
              )}

              {pastWeeks.length > 0 && (
                <div className="rounded border px-3 py-3 space-y-1.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
                  <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Past Weeks ({pastWeeks.length})</div>
                  {pastWeeks.map((w) => (
                    <div key={w.id} className="flex items-center justify-between gap-2 rounded border px-3 py-1.5" style={{ borderColor: "#E2E5EA" }}>
                      <span className="text-sm text-[#14171C]">{w.label}</span>
                      <button onClick={() => { if (window.confirm("Delete this archived week permanently?")) onDeleteWeek(w.id); }} className="text-[#6B7280] hover:text-[#C42B22]"><Trash2 size={13} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {dmSubTab === "dashboard" && (
            <div className="rounded border px-3 py-3" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
              {!activeWeek ? (
                <p className="text-xs text-[#6B7280]">No active sheet this week — nothing to show yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {sectionRoster.map((r) => {
                    const claimed = (activeWeek.slots || []).filter((s) => (s.signups || []).some((p) => p.name === r.name));
                    const atQuota = claimed.length >= activeWeek.quota;
                    return (
                      <div key={r.id} className="flex items-center justify-between gap-2 rounded border px-3 py-2" style={{ borderColor: atQuota ? "#3EC28F" : "#F2A93B", backgroundColor: atQuota ? "#3EC28F11" : "#F2A93B11" }}>
                        <div className="min-w-0">
                          <div className="text-sm text-[#14171C]">{r.name}</div>
                          {claimed.length > 0 && (
                            <div className="text-[11px] text-[#6B7280] truncate">{claimed.map((s) => s.title).join(", ")}</div>
                          )}
                        </div>
                        <span className="text-xs font-medium shrink-0" style={{ color: atQuota ? "#178A5E" : "#A66A08", fontFamily: "'IBM Plex Mono', monospace" }}>
                          {claimed.length}/{activeWeek.quota}
                        </span>
                      </div>
                    );
                  })}
                  {sectionRoster.length === 0 && <p className="text-xs text-[#6B7280]">No students in this section yet.</p>}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AdminPanel({
  streams, onAdd, onUpdate, onDelete, passcodes, onUpdatePasscodes,
  roster, onAddRosterEntry, onAddRosterEntries, onDeleteRosterEntry,
  admins, onAddAdmin, onDeleteAdmin,
  coaches = [], onSaveCoach, onDeleteCoach, publicSettings, onSavePublic,
  dmSections, dmRoster, dmWeeks,
  onAddDmSection, onDeleteDmSection,
  onAddDmRosterEntry, onAddDmRosterEntries, onDeleteDmRosterEntry,
  onPublishDmWeek, onUpdateDmWeek, onArchiveDmWeek, onDeleteDmWeek,
  onClaimDmSlot, onReleaseDmSlot, onMoveDmSignupStage, onUpdateDmSignupLinks,
  reminderHours, onUpdateReminderHours, adminName, onUpdateAdminName,
  dismissedCategoryFix, dismissedPositionsFix, onUpdateDismissedFixes,
  initialEditId, onConsumedInitialEdit,
}) {
  const [adminTab, setAdminTab] = useState("schedule");
  const [scheduleSortBy, setScheduleSortBy] = useState("date"); // 'date' | 'type' | 'sport'
  const [editingId, setEditingId] = useState(() => {
    if (!initialEditId) return null;
    return streams.some((s) => s.id === initialEditId) ? initialEditId : null;
  });
  const [form, setForm] = useState(() => {
    if (initialEditId) {
      const match = streams.find((s) => s.id === initialEditId);
      if (match) return buildEditForm(match);
    }
    return emptyEventForm();
  });
  const [uploadSummary, setUploadSummary] = useState(null);
  const [studentCode, setStudentCode] = useState(passcodes.student);
  const [adminCode, setAdminCode] = useState(passcodes.admin);
  const [codesSaved, setCodesSaved] = useState(false);
  const [adminNameInput, setAdminNameInput] = useState(adminName);
  const [adminNameSaved, setAdminNameSaved] = useState(false);
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [adminAddName, setAdminAddName] = useState("");
  const [adminAddPin, setAdminAddPin] = useState("");
  const [rosterUploadSummary, setRosterUploadSummary] = useState(null);
  const [reminderInput, setReminderInput] = useState(String(reminderHours));
  const [reminderSaved, setReminderSaved] = useState(false);
  const fileInputRef = useRef(null);
  const rosterFileInputRef = useRef(null);

  const saveAdminName = () => {
    if (!adminNameInput.trim()) return;
    onUpdateAdminName(adminNameInput.trim());
    setAdminNameSaved(true);
    setTimeout(() => setAdminNameSaved(false), 2000);
  };

  const saveCodes = () => {
    if (!studentCode.trim() || !adminCode.trim()) return;
    onUpdatePasscodes({ student: studentCode.trim(), admin: adminCode.trim() });
    setCodesSaved(true);
    setTimeout(() => setCodesSaved(false), 2000);
  };

  const addStudent = () => {
    if (!studentName.trim() || !studentEmail.trim()) return;
    onAddRosterEntry({ id: "st" + Date.now(), name: studentName.trim(), email: studentEmail.trim(), pin: genPin() });
    setStudentName("");
    setStudentEmail("");
  };

  const regeneratePin = (r) => onAddRosterEntry({ ...r, pin: genPin() });

  const addAdminEntry = () => {
    if (!adminAddName.trim()) return;
    const pin = adminAddPin.trim() || genPin();
    onAddAdmin({ id: "ad" + Date.now(), name: adminAddName.trim(), pin });
    setAdminAddName("");
    setAdminAddPin("");
  };

  const regenerateAdminPin = (a) => onAddAdmin({ ...a, pin: genPin() });

  const downloadRosterTemplate = () => {
    const csv = ["name,email,pin", "Mia Fields,mia.fields@example.com,1234", "Josh Turner,josh.turner@example.com,"].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "krazo-roster-template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRosterCSVUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        let added = 0, skipped = 0;
        const entries = [];
        results.data.forEach((row) => {
          const name = (row.name || "").trim();
          const email = (row.email || "").trim();
          const pin = (row.pin || "").trim() || genPin();
          if (!name || !email) { skipped++; return; }
          entries.push({ id: "st" + Date.now() + Math.random().toString(36).slice(2, 7), name, email, pin });
          added++;
        });
        onAddRosterEntries(entries);
        setRosterUploadSummary({ added, skipped });
        if (rosterFileInputRef.current) rosterFileInputRef.current.value = "";
      },
    });
  };

  const saveReminderHours = () => {
    const n = parseInt(reminderInput, 10);
    if (isNaN(n) || n <= 0) return;
    onUpdateReminderHours(n);
    setReminderSaved(true);
    setTimeout(() => setReminderSaved(false), 2000);
  };

  const now = new Date();
  const reminderWindowMs = reminderHours * 60 * 60 * 1000;
  const upcomingForReminder = streams
    .filter((s) => s.includeInBoard)
    .map((s) => ({ s, at: parseStreamDateTime(s) }))
    .filter(({ at }) => at > now.getTime() && at - now.getTime() <= reminderWindowMs)
    .sort((a, b) => a.at - b.at);

  const recipientsFor = (s) => {
    const emails = new Set();
    Object.values(s.roles || {}).forEach((r) => { if (r && r.email) emails.add(r.email); });
    (s.attendees || []).forEach((a) => { if (a.email) emails.add(a.email); });
    return Array.from(emails);
  };

  const catOrder = { livestream: 0, content: 1, special: 2 };
  const sortedStreams = [...streams].sort((a, b) => {
    const aPast = a.status === "complete" || isPastDate(a);
    const bPast = b.status === "complete" || isPastDate(b);
    if (aPast !== bPast) return aPast ? 1 : -1; // past/completed always sink to the bottom

    if (scheduleSortBy === "sport") {
      const diff = sportOrderIndex(a.sportKey) - sportOrderIndex(b.sportKey);
      if (diff !== 0) return diff;
    } else if (scheduleSortBy === "type") {
      const diff = catOrder[eventCategory(a)] - catOrder[eventCategory(b)];
      if (diff !== 0) return diff;
    }
    return parseStreamDateTime(a) - parseStreamDateTime(b);
  });

  const effectiveRoles = (s) =>
    Array.isArray(s.openRoles) ? s.openRoles : (s.needsVideoBoard ? ALL_ROLES : ROLES);

  const awayWithOpenPositions = streams.filter(
    (s) => s.site === "Away" && s.sportKey !== SPECIAL_EVENT_SPORT && !s.openSignup && effectiveRoles(s).length > 0
  );
  const fixAwayBroadcasts = () => {
    if (awayWithOpenPositions.length === 0) return;
    if (!window.confirm(`Clear open crew positions on ${awayWithOpenPositions.length} away game(s)? Crew sign-up stays available on each — this just starts them at zero open positions instead of the full list. You can open specific positions back up per event any time.`)) return;
    awayWithOpenPositions.forEach((s) => onUpdate(s.id, { openRoles: [], needsVideoBoard: false }));
  };

  const awayMarkedLivestream = streams.filter(
    (s) => s.site === "Away" && s.sportKey !== SPECIAL_EVENT_SPORT && !s.openSignup
  );
  const fixAwayCategory = () => {
    if (awayMarkedLivestream.length === 0) return;
    if (!window.confirm(`Recategorize ${awayMarkedLivestream.length} away game(s) from Livestream to Content Only? This is just the calendar color/type — you can flip any of them back individually any time.`)) return;
    awayMarkedLivestream.forEach((s) => onUpdate(s.id, { openSignup: true }));
  };

  const downloadTemplate = () => {
    const csv = [
      "category,sport,title,opponent,site,date,time,kind,needsvideoboard,includeinboard",
      "sport,Football,,vs Neosho,Home,Aug 28,7:00 PM,broadcast,true,true",
      "sport,Volleyball,,at Willard,Away,Sep 10,7:30 PM,broadcast,false,false",
      "sport,Basketball (Boys),JV Boys Basketball,at Willard,Away,Feb 5,4:30 PM,content,false,false",
      "special,,Meet the Tigers,Fall festival at the stadium,Home,Aug 15,5:00 PM,content,false,true",
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "krazo-schedule-template.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCSVUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        let added = 0, skipped = 0;
        results.data.forEach((row) => {
          const category = (row.category || "sport").trim().toLowerCase();
          const site = (row.site || "Home").trim().toLowerCase() === "away" ? "Away" : "Home";
          const date = (row.date || "").trim();
          const time = (row.time || "").trim() || "TBA";
          const kind = (row.kind || "broadcast").trim().toLowerCase() === "content" ? "content" : "broadcast";
          const needsVideoBoard = parseBool(row.needsvideoboard, false);
          const includeInBoard = parseBool(row.includeinboard, site === "Home");

          if (!date) { skipped++; return; }

          let sportKey, title, opponent;
          if (category === "special") {
            title = (row.title || "").trim();
            opponent = (row.opponent || "").trim();
            if (!title) { skipped++; return; }
            sportKey = SPECIAL_EVENT_SPORT;
          } else {
            sportKey = (row.sport || "").trim();
            opponent = (row.opponent || "").trim();
            if (!sportKey || !opponent) { skipped++; return; }
            title = (row.title || "").trim() || `Varsity ${sportKey}`;
          }

          onAdd({
            id: "ev" + Date.now() + Math.random().toString(36).slice(2, 7),
            sportKey, title, opponent, site, date, time,
            openSignup: kind === "content",
            needsVideoBoard,
            openRoles: kind === "content" ? [] : (needsVideoBoard ? ALL_ROLES : ROLES),
            includeInBoard,
            status: "upcoming", roles: { ...emptyRoles }, evaluations: [], attendees: [],
          });
          added++;
        });
        setUploadSummary({ added, skipped });
        if (fileInputRef.current) fileInputRef.current.value = "";
      },
    });
  };

  // Home varsity basketball from MSHSAA (boys + girls) -> livestream events, skipping ones already here.
  const [msBusy, setMsBusy] = useState(false);
  const importMshsaa = async () => {
    setMsBusy(true);
    try {
      const sets = await Promise.all([[5, "Basketball (Boys)"], [6, "Basketball (Girls)"]].map(async ([alg, sportKey]) => {
        const r = await fetch("/api/mshsaa?alg=" + alg); if (!r.ok) throw new Error("MSHSAA " + r.status);
        return ((await r.json()).games || []).map((g) => ({ ...g, sportKey }));
      }));
      const today = new Date().toISOString().slice(0, 10);
      const fmtDate = (d) => new Date(d + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const fmtTime = (t) => { if (!t) return "TBA"; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
      const sameDate = (a, b) => String(a || "").trim().toLowerCase().replace(/\.|,\s*\d{4}/g, "") === b.toLowerCase();
      const todo = sets.flat().filter((g) => g.site === "H" && !g.played && !g.tournament && g.date >= today)
        .filter((g) => !streams.some((s) => s.sportKey === g.sportKey && sameDate(s.date, fmtDate(g.date))))
        .sort((a, b) => a.date.localeCompare(b.date));
      if (!todo.length) { window.alert("Every upcoming home basketball game on MSHSAA is already on the schedule."); return; }
      if (!window.confirm(`Add ${todo.length} home basketball broadcast${todo.length > 1 ? "s" : ""} from MSHSAA?\n\n` + todo.map((g) => `${fmtDate(g.date)}  ${g.sportKey.replace(/Basketball \((\w+)\)/, "$1")}  vs ${g.opp}  ${fmtTime(g.time)}`).join("\n"))) return;
      todo.forEach((g, i) => onAdd({
        id: "ev" + Date.now() + i + Math.random().toString(36).slice(2, 6),
        sportKey: g.sportKey, title: `Varsity ${g.sportKey}`, opponent: `vs ${g.opp}${g.title ? " (" + g.title + ")" : ""}`, site: "Home",
        date: fmtDate(g.date), time: fmtTime(g.time),
        openSignup: false, needsVideoBoard: false, openRoles: ROLES, includeInBoard: true,
        status: "upcoming", roles: { ...emptyRoles }, evaluations: [], attendees: [],
      }));
      setUploadSummary({ added: todo.length, skipped: 0 });
    } catch (e) { window.alert("Couldn't load the schedule right now: " + e.message); }
    finally { setMsBusy(false); }
  };

  const startEdit = (s) => {
    setEditingId(s.id);
    setForm(buildEditForm(s));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // The form/editingId above are already correctly initialized from initialEditId
  // on first render (see the lazy useState initializers) — this just scrolls into
  // view and tells the parent the pending-edit request has been used, once, on mount.
  useEffect(() => {
    if (initialEditId) window.scrollTo({ top: 0, behavior: "smooth" });
    onConsumedInitialEdit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setRoleSlotCount = (role, n) => {
    setForm((f) => ({ ...f, roleSlots: { ...f.roleSlots, [role]: Math.max(1, n) } }));
  };

  const toggleFormRole = (role) => {
    setForm((f) => ({
      ...f,
      openRoles: f.openRoles.includes(role) ? f.openRoles.filter((r) => r !== role) : [...f.openRoles, role],
    }));
  };

  const resetForm = () => { setEditingId(null); setForm(emptyEventForm()); };

  const setSite = (site) => {
    // New events: Home defaults to Livestream + included + full crew.
    // Away defaults to Content Only + excluded + no positions.
    // Editing an existing event never auto-resets these — only the person editing chooses to change them.
    setForm((f) => ({
      ...f,
      site,
      includeInBoard: editingId ? f.includeInBoard : site === "Home",
      openRoles: editingId ? f.openRoles : (site === "Home" ? [...ROLES] : []),
      kind: editingId ? f.kind : (site === "Home" ? "broadcast" : "content"),
    }));
  };

  // Category (Livestream/Content Only) is just the calendar color — it's fully
  // independent of positions. Switching to Content Only on a new event clears
  // positions back to a plain open call by default; switching to Livestream
  // restores the full position list. Editing an existing event never
  // auto-resets positions — only the person editing chooses to change them.
  const setKind = (kind) => {
    setForm((f) => ({
      ...f,
      kind,
      openRoles: editingId ? f.openRoles : (kind === "broadcast" ? [...ROLES] : []),
    }));
  };

  const submit = () => {
    const isSpecial = form.category === "special";
    if (isSpecial) {
      if (!form.customTitle.trim() || !form.date.trim()) return;
    } else {
      if (!form.sportKey.trim() || !form.opponent.trim() || !form.date.trim()) return;
    }
    const payload = isSpecial
      ? {
          sportKey: SPECIAL_EVENT_SPORT,
          title: form.customTitle.trim(),
          opponent: form.opponent.trim(),
          site: form.site,
          date: form.date.trim(),
          time: form.time.trim() || "TBA",
          openSignup: form.kind === "content",
          openRoles: form.openRoles,
          roleSlots: form.roleSlots,
          needsVideoBoard: form.openRoles.includes(VIDEO_BOARD_ROLE),
          includeInBoard: form.includeInBoard,
          status: form.status,
          watchUrl: (form.watchUrl || "").trim(),
          replayUrl: (form.replayUrl || "").trim(),
        }
      : {
          sportKey: form.sportKey.trim(),
          title: `Varsity ${form.sportKey.trim()}`,
          opponent: form.opponent.trim(),
          site: form.site,
          date: form.date.trim(),
          time: form.time.trim() || "TBA",
          openSignup: form.kind === "content",
          openRoles: form.openRoles,
          roleSlots: form.roleSlots,
          needsVideoBoard: form.openRoles.includes(VIDEO_BOARD_ROLE),
          includeInBoard: form.includeInBoard,
          status: form.status,
          watchUrl: (form.watchUrl || "").trim(),
          replayUrl: (form.replayUrl || "").trim(),
        };
    if (editingId) {
      onUpdate(editingId, payload);
    } else {
      onAdd({
        id: "ev" + Date.now(),
        ...payload,
        roles: { ...emptyRoles },
        evaluations: [],
        attendees: [],
      });
    }
    resetForm();
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Settings size={15} className="text-[#14171C]" />
        <h3 className="text-sm uppercase tracking-wide font-semibold text-[#14171C]" style={{ fontFamily: "'Oswald', sans-serif" }}>
          Admin
        </h3>
      </div>

      <div className="flex gap-1 border-b overflow-x-auto mb-4" style={{ borderColor: "#E2E5EA" }}>
          {[
            { key: "schedule", label: "Schedule" },
            { key: "roster", label: `Roster (${roster.length})` },
            { key: "admins", label: `Admins (${admins.length})` },
            { key: "people", label: "People & sign-in" },
            { key: "public", label: "Public site" },
            { key: "digitalmedia", label: "Digital Media" },
            { key: "reminders", label: "Reminders" },
            { key: "security", label: "Security" },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setAdminTab(t.key)}
              className="text-[10px] uppercase tracking-wide font-medium px-3 py-2 rounded-t whitespace-nowrap"
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                color: adminTab === t.key ? "#14171C" : "#6B7280",
                borderBottom: adminTab === t.key ? "2px solid #E8362E" : "2px solid transparent",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 space-y-4">
          {adminTab === "schedule" && (
            <>
          {awayMarkedLivestream.length > 0 && !dismissedCategoryFix && (
            <div className="rounded border px-3 py-3 space-y-2" style={{ borderColor: "#14171C", backgroundColor: "#14171C11" }}>
              <div className="flex items-center justify-between">
                <div className="text-[10px] uppercase tracking-[0.15em] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                  Quick Fix — Calendar Color
                </div>
                <button onClick={() => onUpdateDismissedFixes({ category: true })} className="text-[#6B7280] hover:text-[#14171C]"><X size={14} /></button>
              </div>
              <p className="text-[11px] text-[#14171C]">
                {awayMarkedLivestream.length} away game{awayMarkedLivestream.length === 1 ? " is" : "s are"} still marked Livestream, so they show up red on the Calendar even though they're not being broadcast. If you only cover a handful of these (like varsity football), it's totally fine to dismiss this and just fix those specific ones by hand — this button is only here in case you'd rather clean them all up at once.
              </p>
              <button
                onClick={fixAwayCategory}
                className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
                style={{ backgroundColor: "#14171C", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                Recategorize All {awayMarkedLivestream.length} to Content Only
              </button>
            </div>
          )}

          {awayWithOpenPositions.length > 0 && !dismissedPositionsFix && (
            <div className="rounded border px-3 py-3 space-y-2" style={{ borderColor: "#ED1C24", backgroundColor: "#ED1C2411" }}>
              <div className="flex items-center justify-between">
                <div className="text-[10px] uppercase tracking-[0.15em] text-[#ED1C24]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                  Quick Fix — Positions
                </div>
                <button onClick={() => onUpdateDismissedFixes({ positions: true })} className="text-[#6B7280] hover:text-[#ED1C24]"><X size={14} /></button>
              </div>
              <p className="text-[11px] text-[#14171C]">
                {awayWithOpenPositions.length} away game{awayWithOpenPositions.length === 1 ? " has" : "s have"} open crew positions students can sign up for, even though nothing's actually being covered. This is entirely optional — dismiss it if you're only actively managing a few events (like varsity football) and don't need to bulk-clean the rest.
              </p>
              <button
                onClick={fixAwayBroadcasts}
                className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
                style={{ backgroundColor: "#ED1C24", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                Clear Positions on All {awayWithOpenPositions.length}
              </button>
            </div>
          )}

          {/* Bulk CSV import */}
          <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              Bulk Import (CSV)
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Columns: category (sport/special), sport, title, opponent, site (Home/Away), date, time, kind (broadcast/content), needsvideoboard, includeinboard.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={downloadTemplate}
                className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-medium px-3 py-1.5 rounded border"
                style={{ borderColor: "#E2E5EA", color: "#14171C", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                <Download size={12} /> Download Template
              </button>
              <button
                onClick={() => fileInputRef.current && fileInputRef.current.click()}
                className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-medium px-3 py-1.5 rounded"
                style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                <Upload size={12} /> Upload CSV
              </button>
              <input ref={fileInputRef} type="file" accept=".csv" onChange={handleCSVUpload} className="hidden" />
              <button
                onClick={importMshsaa}
                disabled={msBusy}
                className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-medium px-3 py-1.5 rounded border"
                style={{ borderColor: "#E2E5EA", color: "#14171C", fontFamily: "'IBM Plex Mono', monospace", opacity: msBusy ? 0.5 : 1 }}
                title="Adds upcoming home varsity basketball games (boys + girls) from MSHSAA as livestreams"
              >
                <Download size={12} /> {msBusy ? "Checking MSHSAA…" : "Home basketball from MSHSAA"}
              </button>
            </div>
            {uploadSummary && (
              <p className="text-[11px]" style={{ color: uploadSummary.skipped > 0 ? "#A66A08" : "#178A5E" }}>
                Added {uploadSummary.added} event{uploadSummary.added === 1 ? "" : "s"}.
                {uploadSummary.skipped > 0 && ` Skipped ${uploadSummary.skipped} row${uploadSummary.skipped === 1 ? "" : "s"} (missing required fields).`}
              </p>
            )}
          </div>

          {editingId && (
            <div className="rounded border px-3 py-2.5" style={{ borderColor: "#178A5E", backgroundColor: "#178A5E22" }}>
              <div className="text-[10px] uppercase tracking-[0.15em] text-[#178A5E]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                Now Editing
              </div>
              <div className="text-sm font-medium text-[#14171C]">
                {(() => {
                  const s = streams.find((x) => x.id === editingId);
                  return s ? `${s.title} ${s.opponent} — ${s.date}` : editingId;
                })()}
              </div>
            </div>
          )}

          {/* Entry form */}
          <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              {editingId ? "Edit Event" : "Add Event"}
            </div>

            <div className="flex gap-1.5">
              {[{ key: "sport", label: "Sporting Event" }, { key: "special", label: "Special Event" }].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, category: opt.key }))}
                  className="flex-1 text-[10px] uppercase tracking-wide px-2 py-1.5 rounded border"
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    color: form.category === opt.key ? "#FFFFFF" : "#14171C",
                    backgroundColor: form.category === opt.key ? "#14171C" : "#EEF1F4",
                    borderColor: form.category === opt.key ? "#14171C" : "#E2E5EA",
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {form.category === "sport" ? (
              <>
                <input
                  list="sport-suggestions"
                  value={form.sportKey}
                  onChange={(e) => setForm((f) => ({ ...f, sportKey: e.target.value }))}
                  placeholder="Sport (e.g. Football)"
                  className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                  style={{ borderColor: "#E2E5EA" }}
                />
                <datalist id="sport-suggestions">
                  {SPORT_SUGGESTIONS.map((s) => <option key={s} value={s} />)}
                </datalist>
                <input
                  value={form.opponent}
                  onChange={(e) => setForm((f) => ({ ...f, opponent: e.target.value }))}
                  placeholder="Opponent (e.g. vs Neosho or at Willard)"
                  className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                  style={{ borderColor: "#E2E5EA" }}
                />
              </>
            ) : (
              <>
                <input
                  value={form.customTitle}
                  onChange={(e) => setForm((f) => ({ ...f, customTitle: e.target.value }))}
                  placeholder="Event name (e.g. Meet the Tigers)"
                  className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                  style={{ borderColor: "#E2E5EA" }}
                />
                <input
                  value={form.opponent}
                  onChange={(e) => setForm((f) => ({ ...f, opponent: e.target.value }))}
                  placeholder="Description (optional, e.g. Fall festival at the stadium)"
                  className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                  style={{ borderColor: "#E2E5EA" }}
                />
              </>
            )}

            <div className="grid grid-cols-3 gap-2">
              <select
                value={form.site}
                onChange={(e) => setSite(e.target.value)}
                className="bg-[#EEF1F4] border rounded px-2 py-2 text-sm text-[#14171C] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              >
                <option value="Home">Home</option>
                <option value="Away">Away</option>
              </select>
              <input
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                placeholder="Aug 21"
                className="bg-[#EEF1F4] border rounded px-2 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              />
              <input
                value={form.time}
                onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                placeholder="7:00 PM"
                className="bg-[#EEF1F4] border rounded px-2 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                value={form.watchUrl || ""}
                onChange={(e) => setForm((f) => ({ ...f, watchUrl: e.target.value }))}
                placeholder="Watch link (blank = main stream link)"
                className="bg-[#EEF1F4] border rounded px-2 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              />
              <input
                value={form.replayUrl || ""}
                onChange={(e) => setForm((f) => ({ ...f, replayUrl: e.target.value }))}
                placeholder="Replay link (YouTube, after the game)"
                className="bg-[#EEF1F4] border rounded px-2 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              />
            </div>
            <p className="text-[11px] text-[#6B7280] -mt-1">Livestream games show on the public home page at krazomedia.com. Replay links fill the "Missed the game?" list.</p>

            <div className="rounded border px-2.5 py-2" style={{ borderColor: "#1D6FBD", backgroundColor: "#1D6FBD11" }}>
              <label className="flex items-center gap-2 text-xs font-medium text-[#14171C]">
                <input
                  type="checkbox" checked={form.includeInBoard}
                  onChange={(e) => setForm((f) => ({ ...f, includeInBoard: e.target.checked }))}
                />
                Include on Stream / Content Board
              </label>
              <p className="text-[10px] text-[#6B7280] mt-1 pl-6">
                Every event shows on the Calendar regardless. Home games default to included; Away games default to excluded. This checkbox is always editable, on new events and existing ones — flip it any time to add or remove an event from the board.
              </p>
            </div>

            <div className="flex flex-col gap-1.5 pt-1">
              <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                Category (Calendar Color — separate from positions below)
              </span>
              <label className="flex items-center gap-2 text-xs text-[#14171C]">
                <input
                  type="radio" name="kind" checked={form.kind === "broadcast"}
                  onChange={() => setKind("broadcast")}
                />
                Livestream <span style={{ color: "#ED1C24" }}>(red on calendar)</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-[#14171C]">
                <input
                  type="radio" name="kind" checked={form.kind === "content"}
                  onChange={() => setKind("content")}
                />
                Content Only <span style={{ color: "#14171C" }}>(black on calendar)</span>
              </label>
            </div>

            <div className="flex flex-col gap-1.5 pt-1">
              <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                Sign-Up Mechanism
              </span>
              <label className="flex items-center gap-2 text-xs text-[#14171C]">
                <input
                  type="radio" name="signupMode" checked={form.openRoles.length > 0}
                  onChange={() => setForm((f) => ({ ...f, openRoles: [...ROLES] }))}
                />
                Structured positions (specific roles, listed below)
              </label>
              <label className="flex items-center gap-2 text-xs text-[#14171C]">
                <input
                  type="radio" name="signupMode" checked={form.openRoles.length === 0}
                  onChange={() => setForm((f) => ({ ...f, openRoles: [] }))}
                />
                Open call (anyone signs up with their own name, no fixed roles)
              </label>
            </div>

            <div className="rounded border px-2.5 py-2" style={{ borderColor: "#E2E5EA", backgroundColor: "#EEF1F4" }}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                    Open Positions for This Event ({form.openRoles.length} of {ALL_ROLES.length} open)
                  </span>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setForm((f) => ({ ...f, openRoles: [...ALL_ROLES] }))} className="text-[10px] text-[#1D6FBD]">All</button>
                    <button type="button" onClick={() => setForm((f) => ({ ...f, openRoles: [] }))} className="text-[10px] text-[#6B7280]">None</button>
                  </div>
                </div>
                <p className="text-[10px] text-[#6B7280] mb-1.5">
                  Only matters if Structured Positions is selected above — check specific roles here to build your crew list.
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {ALL_ROLES.map((role) => (
                    <div key={role} className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-xs text-[#14171C]">
                        <input
                          type="checkbox"
                          checked={form.openRoles.includes(role)}
                          onChange={() => toggleFormRole(role)}
                        />
                        {role}
                      </label>
                      {form.openRoles.includes(role) && (
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>slots</span>
                          <button type="button" onClick={() => setRoleSlotCount(role, (form.roleSlots[role] || 1) - 1)} className="text-[#6B7280] hover:text-[#14171C] px-1">–</button>
                          <span className="text-xs text-[#14171C] w-4 text-center">{form.roleSlots[role] || 1}</span>
                          <button type="button" onClick={() => setRoleSlotCount(role, (form.roleSlots[role] || 1) + 1)} className="text-[#6B7280] hover:text-[#14171C] px-1">+</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

            <div className="rounded border px-2.5 py-2" style={{ borderColor: "#E2E5EA", backgroundColor: "#EEF1F4" }}>
              <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Status</span>
              <div className="flex gap-1.5 mt-1.5">
                {[{ key: "upcoming", label: "Upcoming" }, { key: "live", label: "Live" }, { key: "complete", label: "Completed" }].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, status: opt.key }))}
                    className="flex-1 text-[10px] uppercase tracking-wide px-2 py-1.5 rounded border"
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      color: form.status === opt.key ? "#FFFFFF" : "#14171C",
                      backgroundColor: form.status === opt.key ? "#14171C" : "#FFFFFF",
                      borderColor: form.status === opt.key ? "#14171C" : "#E2E5EA",
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={submit}
                className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
                style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                {editingId ? "Save Changes" : "Add to Schedule"}
              </button>
              {editingId && (
                <button
                  onClick={resetForm}
                  className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded border"
                  style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          {/* Existing events list */}
          <div>
            <div className="flex items-center justify-between mb-2 flex-wrap gap-y-1.5">
              <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                <ListChecks size={12} /> All Events ({sortedStreams.length})
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[10px] uppercase tracking-wide text-[#6B7280] mr-0.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Sort</span>
                {[{ key: "date", label: "Date" }, { key: "type", label: "Type" }, { key: "sport", label: "Sport" }].map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setScheduleSortBy(opt.key)}
                    className="text-[10px] uppercase tracking-wide px-2 py-1 rounded border"
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      color: scheduleSortBy === opt.key ? "#FFFFFF" : "#14171C",
                      backgroundColor: scheduleSortBy === opt.key ? "#14171C" : "#FFFFFF",
                      borderColor: scheduleSortBy === opt.key ? "#14171C" : "#E2E5EA",
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[10px] text-[#6B7280] mb-2">Past and completed events always sink to the bottom, regardless of sort.</p>
            <div className="space-y-1.5 max-h-[32rem] overflow-y-auto pr-1">
              {sortedStreams.map((s) => {
                const past = s.status === "complete" || isPastDate(s);
                return (
                <div key={s.id} className="flex items-center justify-between gap-2 rounded border px-3 py-2" style={{ borderColor: "#E2E5EA", opacity: past ? 0.55 : 1 }}>
                  <div className="min-w-0">
                    <div className="text-sm text-[#14171C] truncate">{s.title} <span className="text-[#6B7280]">{s.opponent}</span></div>
                    <div className="text-[11px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                      {s.date} · {s.time} · {s.site}{past ? " · Past" : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onUpdate(s.id, { openSignup: !s.openSignup })}
                      title="Click to toggle Livestream / Content Only"
                      className="text-[9px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded"
                      style={{ color: "#FFFFFF", backgroundColor: CATEGORY_COLORS[eventCategory(s)], fontFamily: "'IBM Plex Mono', monospace" }}
                    >
                      {s.openSignup ? "Content" : "Livestream"}
                    </button>
                    <span
                      className="text-[9px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded"
                      style={
                        s.includeInBoard
                          ? { color: "#178A5E", backgroundColor: "#3EC28F22", fontFamily: "'IBM Plex Mono', monospace" }
                          : { color: "#6B7280", backgroundColor: "#E2E5EA", fontFamily: "'IBM Plex Mono', monospace" }
                      }
                    >
                      {s.includeInBoard ? "On Board" : "Calendar Only"}
                    </span>
                    {s.status === "complete" && !isPastDate(s) && (
                      <button
                        onClick={() => onUpdate(s.id, { status: "upcoming" })}
                        title="This was auto-marked Complete but its date isn't actually in the past — click to reopen it"
                        className="text-[9px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded"
                        style={{ color: "#A66A08", backgroundColor: "#F2A93B22", fontFamily: "'IBM Plex Mono', monospace" }}
                      >
                        Reopen
                      </button>
                    )}
                    <button onClick={() => startEdit(s)} className="text-[#6B7280] hover:text-[#1D6FBD]"><Pencil size={14} /></button>
                    <button onClick={() => onDelete(s.id)} className="text-[#6B7280] hover:text-[#C42B22]"><Trash2 size={14} /></button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
            </>
          )}

          {adminTab === "roster" && (
          <>
          {/* Roster */}
          <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              <Users size={12} /> Student Roster ({roster.length})
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Add students here so their names autocomplete with email pre-filled during sign-up. Not required — anyone can still type their own name and email directly on a sign-up.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="Name"
                className="bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              />
              <input
                value={studentEmail} onChange={(e) => setStudentEmail(e.target.value)} placeholder="Email"
                className="bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              />
            </div>
            <button
              onClick={addStudent}
              className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
              style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              Add Student
            </button>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                onClick={downloadRosterTemplate}
                className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-medium px-3 py-1.5 rounded border"
                style={{ borderColor: "#E2E5EA", color: "#14171C", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                <Download size={12} /> Template
              </button>
              <button
                onClick={() => rosterFileInputRef.current && rosterFileInputRef.current.click()}
                className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-medium px-3 py-1.5 rounded"
                style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                <Upload size={12} /> Upload CSV
              </button>
              <input ref={rosterFileInputRef} type="file" accept=".csv" onChange={handleRosterCSVUpload} className="hidden" />
            </div>
            {rosterUploadSummary && (
              <p className="text-[11px]" style={{ color: rosterUploadSummary.skipped > 0 ? "#A66A08" : "#178A5E" }}>
                Added {rosterUploadSummary.added} student{rosterUploadSummary.added === 1 ? "" : "s"}.
                {rosterUploadSummary.skipped > 0 && ` Skipped ${rosterUploadSummary.skipped} row${rosterUploadSummary.skipped === 1 ? "" : "s"} (missing name or email).`}
              </p>
            )}

            {roster.length > 0 && (
              <div className="space-y-1.5 pt-1 max-h-56 overflow-y-auto">
                {roster.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 rounded border px-3 py-1.5" style={{ borderColor: "#E2E5EA" }}>
                    <div className="min-w-0">
                      <div className="text-sm text-[#14171C]">{r.name}</div>
                      <div className="text-[11px] text-[#6B7280]">{r.email}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className="text-xs px-2 py-1 rounded"
                        style={{ backgroundColor: "#EEF1F4", color: "#14171C", fontFamily: "'IBM Plex Mono', monospace" }}
                        title="Sign-in PIN"
                      >
                        {r.pin || "----"}
                      </span>
                      <button onClick={() => regeneratePin(r)} title="Generate a new PIN" className="text-[#6B7280] hover:text-[#1D6FBD]"><KeyRound size={13} /></button>
                      <button
                        onClick={() => { if (window.confirm(`Remove ${r.name} from the roster? They'll no longer be able to sign in with their PIN.`)) onDeleteRosterEntry(r.id); }}
                        className="text-[#6B7280] hover:text-[#C42B22]"
                      ><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          </>
          )}

          {adminTab === "admins" && (
          <>
          {/* Admins */}
          <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              <CheckCircle2 size={12} /> Admin Logins ({admins.length})
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Anyone with one of these PINs signs in as an admin directly under their own name — no separate sign-in step, no PIN-sharing, and their actions (postings, assignments, evaluations) are attributed to them personally instead of a generic name. This is separate from the shared Admin Code below, which still works too.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={adminAddName} onChange={(e) => setAdminAddName(e.target.value)} placeholder="Name"
                className="bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              />
              <input
                value={adminAddPin} onChange={(e) => setAdminAddPin(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="4-digit PIN (blank = random)"
                className="bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              />
            </div>
            <button
              onClick={addAdminEntry}
              className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
              style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              Add Admin
            </button>

            {admins.length > 0 && (
              <div className="space-y-1.5 pt-1 max-h-56 overflow-y-auto">
                {admins.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 rounded border px-3 py-1.5" style={{ borderColor: "#E2E5EA" }}>
                    <span className="text-sm text-[#14171C]">{a.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className="text-xs px-2 py-1 rounded"
                        style={{ backgroundColor: "#EEF1F4", color: "#14171C", fontFamily: "'IBM Plex Mono', monospace" }}
                        title="Admin sign-in PIN"
                      >
                        {a.pin || "----"}
                      </span>
                      <button onClick={() => regenerateAdminPin(a)} title="Generate a new PIN" className="text-[#6B7280] hover:text-[#1D6FBD]"><KeyRound size={13} /></button>
                      <button
                        onClick={() => { if (admins.length <= 1) { window.alert("You need at least one admin PIN — add a new one before removing this one."); return; } if (window.confirm(`Remove ${a.name} as an admin? They'll no longer be able to sign in with this PIN.`)) onDeleteAdmin(a.id); }}
                        className="text-[#6B7280] hover:text-[#C42B22]"
                      ><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          </>
          )}

          {adminTab === "digitalmedia" && (
            <DigitalMediaAdmin
              sections={dmSections}
              roster={dmRoster}
              weeks={dmWeeks}
              onAddSection={onAddDmSection}
              onDeleteSection={onDeleteDmSection}
              onAddRosterEntry={onAddDmRosterEntry}
              onAddRosterEntries={onAddDmRosterEntries}
              onDeleteRosterEntry={onDeleteDmRosterEntry}
              onPublishWeek={onPublishDmWeek}
              onUpdateWeek={onUpdateDmWeek}
              onArchiveWeek={onArchiveDmWeek}
              onDeleteWeek={onDeleteDmWeek}
              onClaimSlot={onClaimDmSlot}
              onReleaseSlot={onReleaseDmSlot}
              onMoveStage={onMoveDmSignupStage}
              onUpdateLinks={onUpdateDmSignupLinks}
            />
          )}

          {adminTab === "reminders" && (
          <>
          {/* Reminders */}
          <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              <Calendar size={12} /> Reminders
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Preview only for now — actual email sending needs the backend we're setting up next (Firebase + a scheduled job). Once that's live, this setting controls how far ahead reminders go out to anyone with an email on file for that event.
            </p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#14171C]">Send reminders</span>
              <input
                type="number" min="1" value={reminderInput}
                onChange={(e) => setReminderInput(e.target.value)}
                className="w-16 bg-[#EEF1F4] border rounded px-2 py-1.5 text-sm text-[#14171C] outline-none"
                style={{ borderColor: "#E2E5EA" }}
              />
              <span className="text-xs text-[#14171C]">hours before each event</span>
              <button
                onClick={saveReminderHours}
                className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
                style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                {reminderSaved ? "Saved ✓" : "Save"}
              </button>
            </div>

            <div className="pt-1">
              <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] mb-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                Would Trigger Right Now ({upcomingForReminder.length})
              </div>
              {upcomingForReminder.length === 0 ? (
                <p className="text-[11px] text-[#6B7280]">No board events currently fall inside the reminder window.</p>
              ) : (
                <div className="space-y-1.5">
                  {upcomingForReminder.map(({ s }) => {
                    const recipients = recipientsFor(s);
                    return (
                      <div key={s.id} className="rounded border px-3 py-2" style={{ borderColor: "#E2E5EA" }}>
                        <div className="text-sm text-[#14171C]">{s.title} <span className="text-[#6B7280]">{s.opponent}</span></div>
                        <div className="text-[11px] text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                          {s.date} · {s.time} · {recipients.length} email{recipients.length === 1 ? "" : "s"} on file
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          </>
          )}

          {adminTab === "people" && (
            <PeopleAdmin admins={admins} onAddAdmin={onAddAdmin} roster={roster} dmRoster={dmRoster} coaches={coaches} onSaveCoach={onSaveCoach} onDeleteCoach={onDeleteCoach} />
          )}
          {adminTab === "public" && (
            publicSettings ? <PublicSiteAdmin value={publicSettings} onSave={onSavePublic} /> : <p className="text-[11px] text-[#6B7280]">Loading…</p>
          )}

          {adminTab === "security" && (
          <>
          {/* Admin identity */}
          <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              <CheckCircle2 size={12} /> Your Name
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Whatever's here is what shows up when you sign up for a position, post a job, add a link, or submit an evaluation — you never need a PIN, the admin code alone is enough to act under this name.
            </p>
            <input
              value={adminNameInput}
              onChange={(e) => setAdminNameInput(e.target.value)}
              className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none"
              style={{ borderColor: "#E2E5EA" }}
            />
            <button
              onClick={saveAdminName}
              className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
              style={{ backgroundColor: "#178A5E22", color: "#178A5E", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              {adminNameSaved ? "Saved ✓" : "Save Name"}
            </button>
          </div>

          {/* Security */}
          <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              <KeyRound size={12} /> Access Codes
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Change these periodically. Students use their code for sign-ups; the admin code also unlocks this panel. Everyone currently signed in stays signed in until they tap the lock icon.
            </p>
            <label className="block">
              <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Student Code</span>
              <input
                value={studentCode}
                onChange={(e) => setStudentCode(e.target.value)}
                className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none mt-1"
                style={{ borderColor: "#E2E5EA" }}
              />
            </label>
            <label className="block">
              <span className="text-[10px] uppercase tracking-wide text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Admin Code</span>
              <input
                value={adminCode}
                onChange={(e) => setAdminCode(e.target.value)}
                className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] outline-none mt-1"
                style={{ borderColor: "#E2E5EA" }}
              />
            </label>
            <button
              onClick={saveCodes}
              className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
              style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              {codesSaved ? "Saved ✓" : "Save Codes"}
            </button>
          </div>

          {/* Quick Fix alerts */}
          <div className="rounded border px-3 py-3 space-y-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#6B7280] flex items-center gap-1.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              <ListChecks size={12} /> Quick Fix Alerts
            </div>
            <p className="text-[11px] text-[#6B7280]">
              {dismissedCategoryFix || dismissedPositionsFix
                ? "You've dismissed one or both of the away-game nudges on the Schedule tab. Bring them back if you want a fresh sweep before next season."
                : "Both away-game nudges are currently active on the Schedule tab."}
            </p>
            <button
              onClick={() => onUpdateDismissedFixes({ category: false, positions: false })}
              disabled={!dismissedCategoryFix && !dismissedPositionsFix}
              className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded border disabled:opacity-40"
              style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              Show Quick Fix Alerts Again
            </button>
          </div>
          </>
          )}
        </div>
      </div>
  );
}

function PasscodeGate({ passcodes, admins = [], coaches = [], dmRoster = [], onUnlock, onBack }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);

  const submit = () => {
    const v = value.trim();
    if (!v) return;
    const adminMatch = admins.find((a) => a.pin && a.pin === v);
    if (adminMatch) { onUnlock("admin", { id: adminMatch.id, name: adminMatch.name, email: "" }); return; }
    if (v.toLowerCase() === passcodes.admin.toLowerCase()) { onUnlock("admin"); return; }
    const coachMatch = coaches.find((c) => c.pin && String(c.pin) === v);
    if (coachMatch) { onUnlock("coach", { id: coachMatch.id, name: coachMatch.name, email: coachMatch.email || "" }, coachMatch.programs || []); return; }
    const dmMatch = dmRoster.find((r) => r.pin && r.pin === v);
    if (dmMatch) { onUnlock("dm", { id: dmMatch.id, name: dmMatch.name, email: "", sectionId: dmMatch.sectionId }); return; }
    if (v.toLowerCase() === passcodes.student.toLowerCase()) { onUnlock("student"); return; }
    setError(true);
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center px-4" style={{ backgroundColor: "#FFFFFF" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
        * { font-family: 'Inter', sans-serif; }
      `}</style>
      <div className="w-full max-w-sm rounded-md border px-6 py-8 text-center" style={{ borderColor: "#E2E5EA" }}>
        <div className="h-10 w-10 rounded flex items-center justify-center mx-auto mb-3" style={{ backgroundColor: "#E8362E" }}>
          <Radio size={20} color="#FFFFFF" />
        </div>
        <h1 className="text-lg font-bold uppercase tracking-wider text-[#14171C]" style={{ fontFamily: "'Oswald', sans-serif" }}>
          Krazo Media
        </h1>
        <p className="text-xs text-[#6B7280] mb-5">Enter your access code to continue</p>
        <input
          type="password"
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(false); }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Access code"
          autoFocus
          className="w-full bg-[#EEF1F4] border rounded px-3 py-2.5 text-sm text-[#14171C] text-center outline-none mb-3"
          style={{ borderColor: error ? "#E8362E" : "#E2E5EA" }}
        />
        {error && <p className="text-xs text-[#C42B22] mb-3">That code doesn't match. Check with your producer.</p>}
        <button
          onClick={submit}
          className="w-full text-xs uppercase tracking-wide font-medium py-2.5 rounded"
          style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
        >
          Enter
        </button>
        {onBack && (
          <button onClick={onBack} className="mt-5 text-[11px] uppercase tracking-wide text-[#6B7280] hover:text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
            ← Sign in with Google
          </button>
        )}
      </div>
    </div>
  );
}

// Student school emails look like firstnamelastname2028@ga.ozark.k12.mo.us.
const STUDENT_EMAIL = /^[a-z0-9._%+-]+@(ga\.ozark\.k12\.mo\.us|ozarktigers\.org)$/i;

function StudentSignInModal({ roster, onSignIn, onClose, onSaveEmail }) {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [needEmail, setNeedEmail] = useState(null); // roster entry with no email yet
  const [email, setEmail] = useState("");
  const [emailErr, setEmailErr] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = () => {
    const match = roster.find(
      (r) => r.name.trim().toLowerCase() === name.trim().toLowerCase() && r.pin && r.pin === pin.trim()
    );
    if (!match) { setError(true); return; }
    if (onSaveEmail && !String(match.email || "").trim()) { setNeedEmail(match); return; }
    onSignIn(match);
  };
  const saveEmail = async () => {
    const v = email.trim().toLowerCase();
    if (!STUDENT_EMAIL.test(v)) { setEmailErr("Use your school email, like firstnamelastname2028@ga.ozark.k12.mo.us"); return; }
    if (roster.some((r) => r.id !== needEmail.id && String(r.email || "").trim().toLowerCase() === v)) { setEmailErr("Someone else on the crew already has that email. Check with your producer."); return; }
    setSaving(true);
    try {
      await onSaveEmail(needEmail.id, v);
      onSignIn({ ...needEmail, email: v });
    } catch {
      setEmailErr("Couldn't save. Check your connection and try again.");
      setSaving(false);
    }
  };

  if (needEmail) {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-4">
        <div className="w-full max-w-sm rounded-md border p-5 space-y-3" style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E5EA" }}>
          <h3 className="text-sm uppercase tracking-wide font-semibold text-[#14171C]" style={{ fontFamily: "'Oswald', sans-serif" }}>
            One more step, {needEmail.name.split(" ")[0]}
          </h3>
          <p className="text-xs text-[#6B7280]">
            Add your school email to finish signing in. You only do this once. It's how the crew site will know you without a PIN.
          </p>
          <input
            value={email}
            onChange={(e) => { setEmail(e.target.value); setEmailErr(""); }}
            onKeyDown={(e) => e.key === "Enter" && saveEmail()}
            placeholder="firstnamelastname2028@ga.ozark.k12.mo.us"
            type="email"
            autoFocus
            autoCapitalize="none"
            autoCorrect="off"
            className="w-full bg-[#EEF1F4] border rounded px-3 py-2.5 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
            style={{ borderColor: emailErr ? "#E8362E" : "#E2E5EA" }}
          />
          {emailErr && <p className="text-xs text-[#C42B22]">{emailErr}</p>}
          <button
            onClick={saveEmail}
            disabled={saving}
            className="w-full text-xs uppercase tracking-wide font-medium py-2.5 rounded disabled:opacity-60"
            style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
          >
            {saving ? "Saving…" : "Save and sign in"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-md border p-5 space-y-3"
        style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E5EA" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm uppercase tracking-wide font-semibold text-[#14171C]" style={{ fontFamily: "'Oswald', sans-serif" }}>
            Sign In
          </h3>
          <button onClick={onClose} className="text-[#6B7280] hover:text-[#14171C]"><X size={16} /></button>
        </div>
        <p className="text-xs text-[#6B7280]">
          Sign in with your name and PIN to sign up for positions, post jobs, add links, or leave an evaluation. Ask your producer if you don't have a PIN yet.
        </p>
        <input
          list="roster-names-signin"
          value={name}
          onChange={(e) => { setName(e.target.value); setError(false); }}
          placeholder="Your name"
          className="w-full bg-[#EEF1F4] border rounded px-3 py-2 text-sm text-[#14171C] placeholder-[#6B7280] outline-none"
          style={{ borderColor: "#E2E5EA" }}
        />
        <datalist id="roster-names-signin">
          {roster.map((r) => <option key={r.id} value={r.name} />)}
        </datalist>
        <input
          value={pin}
          onChange={(e) => { setPin(e.target.value.replace(/\D/g, "").slice(0, 4)); setError(false); }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="4-digit PIN"
          inputMode="numeric"
          className="w-full bg-[#EEF1F4] border rounded px-3 py-2.5 text-sm text-[#14171C] placeholder-[#6B7280] outline-none text-center tracking-[0.4em]"
          style={{ borderColor: error ? "#E8362E" : "#E2E5EA" }}
        />
        {error && <p className="text-xs text-[#C42B22]">That name/PIN combo didn't match. Check with your producer.</p>}
        <button
          onClick={submit}
          className="w-full text-xs uppercase tracking-wide font-medium py-2.5 rounded"
          style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
        >
          Sign In
        </button>
      </div>
    </div>
  );
}

function DigitalMediaView({ identity, sections, weeks, links, onClaim, onRelease, onMoveStage, onUpdateLinks, onLogout }) {
  const section = sections.find((s) => s.id === identity.sectionId);
  const week = weeks.find((w) => w.sectionId === identity.sectionId && !w.archived);
  const [showLinks, setShowLinks] = useState(false);

  const slots = week ? (week.slots || []) : [];
  const quota = week ? (week.quota || 1) : 0;
  const mySignups = slots.reduce((sum, s) => sum + (s.signups || []).filter((p) => p.name === identity.name).length, 0);

  return (
    <div className="min-h-screen w-full" style={{ backgroundColor: "#FFFFFF" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
        * { font-family: 'Inter', sans-serif; }
      `}</style>

      <div className="border-b sticky top-0 z-30" style={{ borderColor: "#E2E5EA", backgroundColor: "#FFFFFFee", backdropFilter: "blur(6px)" }}>
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded flex items-center justify-center" style={{ backgroundColor: "#1D6FBD" }}>
              <ImageIcon size={16} color="#FFFFFF" />
            </div>
            <div>
              <h1 className="text-base font-bold uppercase tracking-wider text-[#14171C] leading-none" style={{ fontFamily: "'Oswald', sans-serif" }}>
                Digital Media
              </h1>
              <span className="text-[10px] text-[#14171C] tracking-wide">Gameday Graphics Sign-Up{section ? ` · ${section.name}` : ""}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowLinks((v) => !v)}
              className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-medium px-2.5 py-1.5 rounded border"
              style={{ borderColor: "#E2E5EA", color: "#14171C", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              <ExternalLink size={13} /> <span className="hidden sm:inline">Links</span>
            </button>
            <button
              onClick={onLogout}
              title="Sign out"
              className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-medium px-2.5 py-1.5 rounded border"
              style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              <Lock size={13} />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 space-y-4">
        <div className="rounded border px-3 py-2.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
          <p className="text-sm text-[#14171C]">
            Signed in as <span className="font-medium">{identity.name}</span>
          </p>
        </div>

        {showLinks && (
          <div className="rounded border px-3 py-3" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
            <LinksView links={links} onAdd={() => {}} onEdit={() => {}} onDelete={() => {}} studentIdentity={null} onRequireSignIn={() => {}} accessLevel="dm" viewerAudience="dm" />
          </div>
        )}

        {!week ? (
          <div className="rounded border border-dashed px-4 py-10 text-center text-sm text-[#6B7280]" style={{ borderColor: "#E2E5EA" }}>
            No sign-up sheet posted yet for your section this week. Check back soon.
          </div>
        ) : (
          <>
            <div className="rounded border px-3 py-2.5" style={{ borderColor: mySignups >= quota ? "#178A5E" : "#F2A93B", backgroundColor: mySignups >= quota ? "#178A5E11" : "#F2A93B11" }}>
              <p className="text-sm font-medium" style={{ color: mySignups >= quota ? "#178A5E" : "#A66A08" }}>
                You've signed up for {mySignups} of {quota} required
              </p>
            </div>

            <div className="space-y-2">
              {slots.map((slot) => {
                const signups = slot.signups || [];
                const full = signups.length >= slot.cap;
                const alreadyIn = signups.some((p) => p.name === identity.name);
                const canClaim = !full && !alreadyIn && mySignups < quota;
                return (
                  <div key={slot.id} className="rounded-md border px-3 py-3 space-y-1.5" style={{ borderColor: "#E2E5EA", backgroundColor: "#F6F7F9" }}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium text-[#14171C]">{slot.title}</div>
                        {slot.date && <div className="text-xs text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{slot.date}</div>}
                      </div>
                      <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded shrink-0" style={{ backgroundColor: full ? "#E2E5EA" : "#3EC28F22", color: full ? "#6B7280" : "#178A5E", fontFamily: "'IBM Plex Mono', monospace" }}>
                        {signups.length}/{slot.cap}
                      </span>
                    </div>
                    {signups.filter((p) => p.name !== identity.name).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {signups.filter((p) => p.name !== identity.name).map((p) => (
                          <span key={p.name} className="text-[11px] px-1.5 py-0.5 rounded bg-[#EEF1F4] border border-[#E2E5EA] text-[#14171C]">
                            {p.name}
                          </span>
                        ))}
                      </div>
                    )}
                    {alreadyIn ? (
                      <>
                        <DmSignupDetail
                          slot={slot}
                          weekId={week.id}
                          person={signups.find((p) => p.name === identity.name)}
                          onMoveStage={onMoveStage}
                          onUpdateLinks={onUpdateLinks}
                          canEdit={true}
                        />
                        <button
                          onClick={() => onRelease(week.id, slot.id, identity.name)}
                          className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded border"
                          style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
                        >
                          Remove My Sign-Up
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => canClaim && onClaim(week.id, slot.id, identity.name)}
                        disabled={!canClaim}
                        className="text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded disabled:opacity-40"
                        style={{ backgroundColor: "#1D6FBD", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
                      >
                        {full ? "Full" : mySignups >= quota ? "At Quota" : "Sign Up"}
                      </button>
                    )}
                  </div>
                );
              })}
              {slots.length === 0 && (
                <div className="rounded border border-dashed px-3 py-6 text-center text-xs text-[#6B7280]" style={{ borderColor: "#E2E5EA" }}>
                  No games posted for this week yet.
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function AppInner() {
  const [accessLevel, setAccessLevel] = useState(null); // null | 'student' | 'admin'
  const [studentIdentity, setStudentIdentity] = useState(null); // null | {id, name, email}
  const [showSignIn, setShowSignIn] = useState(false);
  const [passcodes, setPasscodesLocal] = useState({ student: "TIGERS2026", admin: "KRAZOADMIN" });
  const [adminName, setAdminNameLocal] = useState("Producer");
  const [dismissedFixes, setDismissedFixesLocal] = useState({ category: false, positions: false });
  const [reminderHours, setReminderHoursLocal] = useState(24);
  const [tab, setTab] = useState("gamenight");
  const [coaches, setCoaches] = useState([]);
  const [coachPrograms, setCoachPrograms] = useState([]);
  const [publicSettings, setPublicSettings] = useState(null);
  const [gateState, setGateState] = useState({ status: "busy" }); // Google sign-in screen
  const [usePin, setUsePin] = useState(false);
  const [streams, setStreams] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [links, setLinks] = useState([]);
  const [focusItems, setFocusItems] = useState([]);
  const [roster, setRoster] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [dmSections, setDmSections] = useState([]);
  const [dmRoster, setDmRoster] = useState([]);
  const [dmWeeks, setDmWeeks] = useState([]);
  const [dataReady, setDataReady] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [showAddJob, setShowAddJob] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [clock, setClock] = useState(new Date());
  const [sortBy, setSortBy] = useState("date"); // 'date' | 'sport'
  const [sportFilter, setSportFilter] = useState("All");
  const [showCompleted, setShowCompleted] = useState(false);
  const [jobSortBy, setJobSortBy] = useState("due"); // 'due' | 'title'
  const [showArchivedJobs, setShowArchivedJobs] = useState(false);
  const [calendarStreamId, setCalendarStreamId] = useState(null);
  const [pendingEditId, setPendingEditId] = useState(null);

  const requireSignIn = () => setShowSignIn(true);

  const openEventEditor = (streamId) => {
    setPendingEditId(streamId);
    setTab("admin");
    setCalendarStreamId(null);
  };

  const jumpToEvent = (streamId) => setCalendarStreamId(streamId);
  const jumpToJobBoard = () => {
    setCalendarStreamId(null);
    setTab("content");
  };

  // ---- Digital Media ----
  const addDmSection = (section) => setDoc(doc(db, "dmSections", section.id), section);
  const deleteDmSection = (id) => deleteDoc(doc(db, "dmSections", id));

  const addDmRosterEntry = (entry) => setDoc(doc(db, "dmRoster", entry.id), entry);
  const addDmRosterEntries = async (entries) => {
    const batch = writeBatch(db);
    entries.forEach((e) => batch.set(doc(db, "dmRoster", e.id), e));
    await batch.commit();
  };
  const deleteDmRosterEntry = (id) => deleteDoc(doc(db, "dmRoster", id));

  const publishDmWeek = async (week) => {
    const batch = writeBatch(db);
    dmWeeks
      .filter((w) => w.sectionId === week.sectionId && !w.archived)
      .forEach((w) => batch.update(doc(db, "dmWeeks", w.id), { archived: true }));
    batch.set(doc(db, "dmWeeks", week.id), week);
    await batch.commit();
  };
  const updateDmWeek = (id, patch) => updateDoc(doc(db, "dmWeeks", id), patch);
  const archiveDmWeek = (id) => updateDoc(doc(db, "dmWeeks", id), { archived: true });
  const deleteDmWeek = (id) => deleteDoc(doc(db, "dmWeeks", id));

  // Capped, different-event-only, quota-aware — same transaction pattern as
  // claimRole, for the same reason: prevents lost sign-ups under quick clicks.
  const claimDmSlot = async (weekId, slotId, studentName) => {
    const ref = doc(db, "dmWeeks", weekId);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const data = snap.data();
        const slots = data.slots || [];
        const slotIdx = slots.findIndex((s) => s.id === slotId);
        if (slotIdx === -1) return;
        const slot = slots[slotIdx];
        const signups = slot.signups || [];
        if (signups.some((p) => p.name === studentName)) return; // already in this slot
        if (signups.length >= slot.cap) return; // full
        const totalForStudent = slots.reduce(
          (sum, s) => sum + (s.signups || []).filter((p) => p.name === studentName).length, 0
        );
        if (totalForStudent >= (data.quota || 1)) return; // already at quota
        const newSlots = slots.map((s, i) => (i === slotIdx ? { ...s, signups: [...signups, { name: studentName, stage: "requested", links: [] }] } : s));
        tx.update(ref, { slots: newSlots });
      });
    } catch (err) {
      console.error("claimDmSlot failed:", err);
    }
  };

  const releaseDmSlot = async (weekId, slotId, studentName) => {
    const ref = doc(db, "dmWeeks", weekId);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const data = snap.data();
        const slots = data.slots || [];
        const slotIdx = slots.findIndex((s) => s.id === slotId);
        if (slotIdx === -1) return;
        const slot = slots[slotIdx];
        const newSlots = slots.map((s, i) =>
          i === slotIdx ? { ...s, signups: (s.signups || []).filter((p) => p.name !== studentName) } : s
        );
        tx.update(ref, { slots: newSlots });
      });
    } catch (err) {
      console.error("releaseDmSlot failed:", err);
    }
  };

  const moveDmSignupStage = (weekId, slotId, studentName, dir) => {
    const week = dmWeeks.find((w) => w.id === weekId);
    if (!week) return;
    const newSlots = (week.slots || []).map((s) => {
      if (s.id !== slotId) return s;
      return {
        ...s,
        signups: (s.signups || []).map((p) => {
          if (p.name !== studentName) return p;
          const idx = STAGES.findIndex((st) => st.key === (p.stage || "requested"));
          const next = Math.min(Math.max(idx + dir, 0), STAGES.length - 1);
          return { ...p, stage: STAGES[next].key };
        }),
      };
    });
    updateDmWeek(weekId, { slots: newSlots });
  };

  const updateDmSignupLinks = (weekId, slotId, studentName, links) => {
    const week = dmWeeks.find((w) => w.id === weekId);
    if (!week) return;
    const newSlots = (week.slots || []).map((s) => {
      if (s.id !== slotId) return s;
      return { ...s, signups: (s.signups || []).map((p) => (p.name === studentName ? { ...p, links } : p)) };
    });
    updateDmWeek(weekId, { slots: newSlots });
  };

  // Signing in as admin drops you straight into your own Admin tab instead of
  // the student-facing boards — it's just another tab from here on, so you can
  // freely switch to Calendar/Stream Board/etc. and back without losing anything.
  // ---- Sign-in (school Google account, PIN as a backup) ----
  // One place that opens the app: sets the role, lands on Game Night and hands
  // the broadcast pages the same access (see crew/sso.js).
  const unlock = (level, identity, programs = []) => {
    setAccessLevel(level);
    setStudentIdentity(identity || null);
    setCoachPrograms(programs);
    setTab(level === "coach" ? "teams" : "gamenight");
    if (level === "student" && !identity) setShowSignIn(true); // shared student code: say who you are
    try { localStorage.setItem("krazo-crew", JSON.stringify({ name: (identity && identity.name) || "", level, identity: identity || null, programs, at: Date.now() })); } catch {}
    if (level !== "dm") grantBroadcast(level === "admin" ? "director" : level === "coach" ? "coach" : "crew", programs).catch(() => {});
  };
  // Stay signed in on this device (PIN or Google) for 30 days, or until Sign out.
  useEffect(() => {
    try {
      const x = JSON.parse(localStorage.getItem("krazo-crew") || "null");
      if (x && x.level && x.at && Date.now() - x.at < 30 * 864e5) {
        setAccessLevel(x.level); setStudentIdentity(x.identity || null); setCoachPrograms(x.programs || []);
        setTab(x.level === "coach" ? "teams" : "gamenight");
        if (x.level !== "dm") grantBroadcast(x.level === "admin" ? "director" : x.level === "coach" ? "coach" : "crew", x.programs || []).catch(() => {});
      }
    } catch {}
  }, []);
  const lockOut = () => {
    setAccessLevel(null); setStudentIdentity(null); setCoachPrograms([]); setUsePin(false);
    clearBroadcast();
    try { localStorage.removeItem("krazo-crew"); } catch {}
    setGateState({ status: "idle" });
    signOut(auth).catch(() => {});
  };
  // Match a Google account to a director (Admin list), coach or crew member (Roster).
  const resolveGoogle = async (user) => {
    const email = String(user.email || "").toLowerCase();
    const list = async (c) => (await getDocs(collection(db, c))).docs.map((d) => ({ id: d.id, ...d.data() }));
    const same = (x) => String(x.email || "").trim().toLowerCase() === email;
    try {
      const [a, c, r] = await Promise.all([list("admins"), list("coaches"), list("roster")]);
      const ad = a.find(same), co = c.find(same), st = r.find(same);
      if (ad) return unlock("admin", { id: ad.id, name: ad.name, email });
      if (co) return unlock("coach", { id: co.id, name: co.name, email }, co.programs || []);
      if (st) return unlock("student", { id: st.id, name: st.name, email });
      setGateState({ status: "noaccess", email: email || (user.email || "") });
    } catch (err) {
      setGateState({ status: "error", message: "Couldn't load the crew list. Check your connection and try again." });
    }
  };
  useEffect(() => onAuthStateChanged(auth, (user) => {
    if (user) resolveGoogle(user);
    else setGateState((g) => (g.status === "busy" ? { status: "idle" } : g));
  }), []);
  const googleSignIn = async () => {
    setGateState({ status: "busy" });
    try {
      await signInWithPopup(auth, google); // onAuthStateChanged takes it from here
    } catch (err) {
      const code = (err && err.code) || "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") { setGateState({ status: "idle" }); return; }
      const off = code === "auth/unauthorized-domain" || code === "auth/operation-not-allowed" || code === "auth/configuration-not-found";
      setGateState({ status: "error", message: off ? "Google sign-in isn't switched on for this site yet. Use a PIN for now." : code === "auth/popup-blocked" ? "Your browser blocked the sign-in window. Allow pop-ups for krazomedia.com and try again." : "Google sign-in didn't finish. Try again." });
    }
  };

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // One-time seed: if the streams collection is empty (fresh Firebase project),
  // populate it with the starting schedule/jobs/links so the app isn't blank.
  useEffect(() => {
    (async () => {
      const streamsSnap = await getDocs(collection(db, "streams"));
      if (streamsSnap.empty) {
        const batch = writeBatch(db);
        initialStreams.forEach((s) => batch.set(doc(db, "streams", s.id), s));
        initialJobs.forEach((j) => batch.set(doc(db, "jobs", j.id), j));
        initialLinks.forEach((l) => batch.set(doc(db, "links", l.id), l));
        await batch.commit();
      }
      const adminsSnap = await getDocs(collection(db, "admins"));
      if (adminsSnap.empty) {
        const batch = writeBatch(db);
        initialAdmins.forEach((a) => batch.set(doc(db, "admins", a.id), a));
        await batch.commit();
      }
      const settingsSnap = await getDoc(doc(db, "settings", "app"));
      if (!settingsSnap.exists()) {
        await setDoc(doc(db, "settings", "app"), {
          passcodes: { student: "TIGERS2026", admin: "KRAZOADMIN" },
          reminderHours: 24,
          adminName: "Producer",
        });
      }
      setDataReady(true);
    })();
  }, []);

  // Live sync: every device reading these listeners sees the same data within ~1s of a change.
  useEffect(() => {
    if (!dataReady) return;
    const unsubs = [
      onSnapshot(collection(db, "streams"), (snap) => setStreams(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(collection(db, "jobs"), (snap) => setJobs(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(collection(db, "links"), (snap) => setLinks(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(collection(db, "roster"), (snap) => setRoster(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(collection(db, "admins"), (snap) => setAdmins(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(collection(db, "focusItems"), (snap) => setFocusItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(collection(db, "dmSections"), (snap) => setDmSections(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(collection(db, "dmRoster"), (snap) => setDmRoster(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(collection(db, "dmWeeks"), (snap) => setDmWeeks(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(collection(db, "coaches"), (snap) => setCoaches(snap.docs.map((d) => ({ id: d.id, ...d.data() })))),
      onSnapshot(doc(db, "settings", "app"), (d) => {
        if (!d.exists()) return;
        const data = d.data();
        if (data.passcodes) setPasscodesLocal(data.passcodes);
        if (typeof data.reminderHours === "number") setReminderHoursLocal(data.reminderHours);
        if (data.adminName) setAdminNameLocal(data.adminName);
        if (data.dismissedFixes) setDismissedFixesLocal(data.dismissedFixes);
        setPublicSettings(data.public || {});
      }),
    ];
    return () => unsubs.forEach((u) => u());
  }, [dataReady]);

  // Auto-complete: once an event's calendar date is in the past, flip it to
  // "complete" so it moves to the Completed tab without needing a manual edit.
  // "Live" is included here too, so a stale on-air flag doesn't linger forever —
  // but only once the date itself has passed, never mid-broadcast that same day.
  useEffect(() => {
    if (!dataReady || streams.length === 0) return;
    const toComplete = streams.filter((s) => s.status !== "complete" && isPastDate(s));
    if (toComplete.length === 0) return;
    const batch = writeBatch(db);
    toComplete.forEach((s) => batch.update(doc(db, "streams", s.id), { status: "complete" }));
    batch.commit();
  }, [dataReady, streams]);

  if (!dataReady) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center" style={{ backgroundColor: "#FFFFFF" }}>
        <p className="text-sm text-[#6B7280]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>Loading Krazo Media…</p>
      </div>
    );
  }

  if (!accessLevel) {
    if (!usePin) {
      return (
        <GoogleGate
          status={gateState.status}
          email={gateState.email}
          message={gateState.message}
          onGoogle={googleSignIn}
          onUsePin={() => setUsePin(true)}
          onSignOut={lockOut}
        />
      );
    }
    return (
      <PasscodeGate
        passcodes={passcodes}
        admins={admins}
        coaches={coaches}
        dmRoster={dmRoster}
        onBack={() => setUsePin(false)}
        onUnlock={(level, identity, programs) => unlock(level, identity, programs || [])}
      />
    );
  }

  if (accessLevel === "dm") {
    return (
      <DigitalMediaView
        identity={studentIdentity}
        sections={dmSections}
        weeks={dmWeeks}
        links={links}
        onClaim={claimDmSlot}
        onRelease={releaseDmSlot}
        onMoveStage={moveDmSignupStage}
        onUpdateLinks={updateDmSignupLinks}
        onLogout={lockOut}
      />
    );
  }

  const boardStreams = streams.filter((s) => s.includeInBoard);
  const activeBoardStreams = boardStreams.filter((s) => s.status !== "complete");
  const completedBoardStreams = boardStreams.filter((s) => s.status === "complete");
  const visibleStreams = showCompleted ? completedBoardStreams : activeBoardStreams;

  const presentSports = Array.from(new Set(visibleStreams.map((s) => s.sportKey))).sort(
    (a, b) => sportOrderIndex(a) - sportOrderIndex(b) || a.localeCompare(b)
  );
  const SPORT_FILTERS = ["All", ...presentSports];

  const displayedStreams = visibleStreams
    .filter((s) => sportFilter === "All" || s.sportKey === sportFilter)
    .slice()
    .sort((a, b) => {
      if (sortBy === "sport") {
        const diff = sportOrderIndex(a.sportKey) - sportOrderIndex(b.sportKey);
        if (diff !== 0) return diff;
      }
      return parseStreamDateTime(a) - parseStreamDateTime(b);
    });

  const claimRole = async (streamId, role, name, email) => {
    const ref = doc(db, "streams", streamId);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const data = snap.data();
        const raw = data.roles ? data.roles[role] : null;
        const current = Array.isArray(raw) ? raw : (raw && raw.name ? [raw] : []);
        const slots = (data.roleSlots && data.roleSlots[role]) || 1;
        if (current.length >= slots || current.some((p) => p.name === name)) return;
        tx.update(ref, new FieldPath("roles", role), [...current, { name, email }]);
      });
    } catch (err) {
      console.error("claimRole failed:", err);
    }
  };

  const releaseRole = (streamId, role, name) => {
    const stream = streams.find((s) => s.id === streamId);
    if (!stream) return;
    const current = getRoleFills(stream, role).filter((p) => p.name !== name);
    updateDoc(doc(db, "streams", streamId), new FieldPath("roles", role), current);
  };

  const submitEval = (streamId, ev) =>
    updateDoc(doc(db, "streams", streamId), { evaluations: arrayUnion(ev) });

  const addAttendee = (streamId, attendee) =>
    updateDoc(doc(db, "streams", streamId), { attendees: arrayUnion(attendee) });

  const removeAttendee = (streamId, name) => {
    const stream = streams.find((s) => s.id === streamId);
    if (!stream) return;
    const current = (stream.attendees || []).filter((a) => a.name !== name);
    updateDoc(doc(db, "streams", streamId), { attendees: current });
  };

  const addStream = (stream) => setDoc(doc(db, "streams", stream.id), stream);
  const updateStream = (id, patch) => updateDoc(doc(db, "streams", id), patch);
  const deleteStream = (id) => deleteDoc(doc(db, "streams", id));

  const addLink = (link) => setDoc(doc(db, "links", link.id), link);
  const editLink = (id, patch) => updateDoc(doc(db, "links", id), patch);

  const addFocusItem = (item) => setDoc(doc(db, "focusItems", item.id), item);
  const editFocusItem = (id, patch) => updateDoc(doc(db, "focusItems", id), patch);
  const toggleFocusDone = (id, done) => updateDoc(doc(db, "focusItems", id), { done });
  const toggleFocusArchived = (id, archived) => updateDoc(doc(db, "focusItems", id), { archived });
  const deleteFocusItem = (id) => deleteDoc(doc(db, "focusItems", id));
  const deleteLink = (id) => deleteDoc(doc(db, "links", id));

  const addRosterEntry = (entry) => setDoc(doc(db, "roster", entry.id), entry);
  const addRosterEntries = async (entries) => {
    const batch = writeBatch(db);
    entries.forEach((e) => batch.set(doc(db, "roster", e.id), e));
    await batch.commit();
  };
  const deleteRosterEntry = (id) => deleteDoc(doc(db, "roster", id));

  const addAdmin = (entry) => setDoc(doc(db, "admins", entry.id), entry);
  const deleteAdmin = (id) => deleteDoc(doc(db, "admins", id));

  const moveJob = (id, dir) => {
    const job = jobs.find((j) => j.id === id);
    if (!job) return;
    const idx = STAGES.findIndex((s) => s.key === job.stage);
    const next = Math.min(Math.max(idx + dir, 0), STAGES.length - 1);
    updateDoc(doc(db, "jobs", id), { stage: STAGES[next].key });
  };

  const deleteJob = (id) => deleteDoc(doc(db, "jobs", id));
  const linkChange = (id, links) => updateDoc(doc(db, "jobs", id), { links, link: "" });
  const addJob = (job) => setDoc(doc(db, "jobs", job.id), job);
  const editJob = (id, patch) => updateDoc(doc(db, "jobs", id), patch);
  const bulkAddJobs = async (newJobs) => {
    const batch = writeBatch(db);
    newJobs.forEach((j) => batch.set(doc(db, "jobs", j.id), j));
    await batch.commit();
  };

  const pickUpJob = async (id, name) => {
    const ref = doc(db, "jobs", id);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const data = snap.data();
        const current = Array.isArray(data.assignees) ? data.assignees : (data.assignee ? [{ name: data.assignee }] : []);
        if (current.some((a) => a.name === name)) return;
        tx.update(ref, { assignees: [...current, { name }], assignee: "" });
      });
    } catch (err) {
      console.error("pickUpJob failed:", err);
    }
  };

  const kickFromJob = (id, name) => {
    const job = jobs.find((j) => j.id === id);
    if (!job) return;
    const current = Array.isArray(job.assignees) ? job.assignees : (job.assignee ? [{ name: job.assignee }] : []);
    updateDoc(doc(db, "jobs", id), { assignees: current.filter((a) => a.name !== name), assignee: "" });
  };

  const setPasscodes = (newPasscodes) => setDoc(doc(db, "settings", "app"), { passcodes: newPasscodes }, { merge: true });
  const setReminderHours = (n) => setDoc(doc(db, "settings", "app"), { reminderHours: n }, { merge: true });
  const setAdminName = (name) => setDoc(doc(db, "settings", "app"), { adminName: name }, { merge: true });
  const updateDismissedFixes = (patch) =>
    setDoc(doc(db, "settings", "app"), { dismissedFixes: { ...dismissedFixes, ...patch } }, { merge: true });

  // Admins act under their own name without ever needing a student PIN.
  // Students still go through the sign-in modal (name + PIN) as before.
  const effectiveIdentity = studentIdentity || (accessLevel === "admin" ? { id: "admin", name: adminName, email: "" } : null);

  const liveCount = streams.filter((s) => s.status === "live").length;
  const roleTabs = TABS.filter((t) => t.who.includes(accessLevel));
  const visibleTabs = accessLevel === "admin"
    ? [...roleTabs, { key: "admin", label: "Admin", shortLabel: "Admin", icon: Settings, views: ["admin"] }]
    : roleTabs;
  const groupOf = (k) => (visibleTabs.find((t) => (t.views || [t.key]).includes(k)) || {}).key;
  const crewRole = accessLevel === "admin" ? "director" : accessLevel === "coach" ? "coach" : "crew";

  return (
    <div className="min-h-screen w-full" style={{ backgroundColor: "#FFFFFF" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
        * { font-family: 'Inter', sans-serif; }
      `}</style>

      {/* Header */}
      <div className="border-b sticky top-0 z-30" style={{ borderColor: "#E2E5EA", backgroundColor: "#FFFFFFee", backdropFilter: "blur(6px)" }}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded flex items-center justify-center" style={{ backgroundColor: "#E8362E" }}>
              <Radio size={16} color="#FFFFFF" />
            </div>
            <div>
              <h1 className="text-base font-bold uppercase tracking-wider text-[#14171C] leading-none" style={{ fontFamily: "'Oswald', sans-serif" }}>
                Krazo Media
              </h1>
              <span className="text-[10px] text-[#14171C] tracking-wide">Ozark Tigers Production Desk</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
              {liveCount > 0 && <TallyDot color="#C42B22" pulse label={`${liveCount} ON AIR`} />}
              <span className="ml-2">{clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
            </div>
            {accessLevel === "admin" ? (
              <span
                className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-medium px-2.5 py-1.5 rounded border"
                style={{ borderColor: "#178A5E", color: "#178A5E", fontFamily: "'IBM Plex Mono', monospace" }}
                title="Admins act under this name without needing a PIN — set it in Admin → Security"
              >
                <CheckCircle2 size={13} /> <span className="hidden sm:inline">{adminName}</span>
              </span>
            ) : studentIdentity ? (
              <button
                onClick={() => setStudentIdentity(null)}
                title="Sign out"
                className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-medium px-2.5 py-1.5 rounded border"
                style={{ borderColor: "#178A5E", color: "#178A5E", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                <CheckCircle2 size={13} /> <span className="hidden sm:inline">{studentIdentity.name}</span>
              </button>
            ) : (
              <button
                onClick={() => setShowSignIn(true)}
                className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-medium px-2.5 py-1.5 rounded border"
                style={{ borderColor: "#1D6FBD", color: "#1D6FBD", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                <KeyRound size={13} /> <span className="hidden sm:inline">Sign In</span>
              </button>
            )}
            <a
              href="/"
              title="Public site (krazomedia.com)"
              className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-medium px-2.5 py-1.5 rounded border"
              style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              <Globe size={13} /> <span className="hidden sm:inline">Public site</span>
            </a>
            <button
              onClick={lockOut}
              title="Sign out"
              className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide font-medium px-2.5 py-1.5 rounded border"
              style={{ borderColor: "#E2E5EA", color: "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              <Lock size={13} />
            </button>
          </div>
        </div>

        {/* Tab / tally switcher — desktop only, mobile uses the bottom nav bar */}
        <div className="hidden sm:flex max-w-5xl mx-auto px-4 sm:px-6 gap-1 pb-2">
          {visibleTabs.map(({ key, label, icon: Icon }) => {
            const active = groupOf(tab) === key;
            return (
              <button
                key={key}
                onClick={() => setTab(key)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-t text-xs uppercase tracking-wide font-medium transition-colors"
                style={{
                  color: active ? "#14171C" : "#14171C",
                  backgroundColor: active ? "#F6F7F9" : "transparent",
                  borderTop: active ? "2px solid #E8362E" : "2px solid transparent",
                  fontFamily: "'IBM Plex Mono', monospace",
                }}
              >
                <Icon size={13} /> {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-6">
        {(tab === "calendar" || tab === "live") && <SubToggle group="calendar" tab={tab} setTab={setTab} />}
        {(tab === "content" || tab === "focus") && <SubToggle group="content" tab={tab} setTab={setTab} />}
        {tab === "gamenight" && <GameNight role={crewRole} programs={coachPrograms} streams={streams} />}
        {tab === "teams" && <TeamsTab role={crewRole} programs={coachPrograms} />}

        {tab === "live" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-1 flex-wrap gap-y-2">
              <div className="flex items-center gap-1.5">
                {[{ key: false, label: `Active (${activeBoardStreams.length})` }, { key: true, label: `Completed (${completedBoardStreams.length})` }].map((opt) => (
                  <button
                    key={String(opt.key)}
                    onClick={() => setShowCompleted(opt.key)}
                    className="text-[10px] uppercase tracking-wide px-2.5 py-1.5 rounded border"
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      color: showCompleted === opt.key ? "#FFFFFF" : "#14171C",
                      backgroundColor: showCompleted === opt.key ? "#14171C" : "#F6F7F9",
                      borderColor: showCompleted === opt.key ? "#14171C" : "#E2E5EA",
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wide text-[#6B7280] mr-0.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                    Sort
                  </span>
                  {[{ key: "date", label: "Date" }, { key: "sport", label: "Sport" }].map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => setSortBy(opt.key)}
                      className="text-[10px] uppercase tracking-wide px-2 py-1 rounded border"
                      style={{
                        fontFamily: "'IBM Plex Mono', monospace",
                        color: sortBy === opt.key ? "#FFFFFF" : "#14171C",
                        backgroundColor: sortBy === opt.key ? "#14171C" : "#F6F7F9",
                        borderColor: sortBy === opt.key ? "#14171C" : "#E2E5EA",
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <select
                  value={sportFilter}
                  onChange={(e) => setSportFilter(e.target.value)}
                  className="text-[10px] uppercase tracking-wide px-2 py-1.5 rounded border bg-[#F6F7F9] text-[#14171C] outline-none"
                  style={{ borderColor: "#E2E5EA", fontFamily: "'IBM Plex Mono', monospace" }}
                >
                  {SPORT_FILTERS.map((f) => (
                    <option key={f} value={f}>{f === "All" ? "All Sports" : f}</option>
                  ))}
                </select>
              </div>
            </div>
            {displayedStreams.length === 0 && (
              <div className="rounded border border-dashed px-3 py-6 text-center text-xs text-[#6B7280]" style={{ borderColor: "#E2E5EA" }}>
                {showCompleted ? "No completed events yet." : "No games match this filter."}
              </div>
            )}
            {displayedStreams.map((s) => (
              <StreamCard
                key={s.id}
                stream={s}
                expanded={expandedId === s.id}
                onToggle={() => setExpandedId(expandedId === s.id ? null : s.id)}
                onClaim={claimRole}
                onRelease={releaseRole}
                onSubmitEval={submitEval}
                onAddAttendee={addAttendee}
                onRemoveAttendee={removeAttendee}
                roster={roster}
                studentIdentity={effectiveIdentity}
                accessLevel={accessLevel}
                onRequireSignIn={requireSignIn}
                onEditEvent={openEventEditor}
                jobs={jobs}
                onJumpToJob={jumpToJobBoard}
              />
            ))}
          </div>
        )}

        {tab === "calendar" && (
          <CalendarView streams={streams} onSelectStream={setCalendarStreamId} onEditStream={openEventEditor} accessLevel={accessLevel} />
        )}

        {tab === "content" && (
          <div>
            <div className="flex items-center justify-between mb-2 flex-wrap gap-y-2">
              <h2 className="text-[11px] uppercase tracking-[0.15em] text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                Production Pipeline
              </h2>
              <div className="flex items-center gap-1.5">
                {[{ key: false, label: `Active (${jobs.filter((j) => !isJobArchived(j)).length})` }, { key: true, label: `Archived (${jobs.filter(isJobArchived).length})` }].map((opt) => (
                  <button
                    key={String(opt.key)}
                    onClick={() => setShowArchivedJobs(opt.key)}
                    className="text-[10px] uppercase tracking-wide px-2.5 py-1.5 rounded border"
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      color: showArchivedJobs === opt.key ? "#FFFFFF" : "#14171C",
                      backgroundColor: showArchivedJobs === opt.key ? "#14171C" : "#F6F7F9",
                      borderColor: showArchivedJobs === opt.key ? "#14171C" : "#E2E5EA",
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[10px] text-[#6B7280] mb-2">
              A job archives automatically once its Event Date has passed, or you can archive it manually anytime with the archive button on the card — handy for jobs with no Event Date set, like ones without a specific game tied to them.
            </p>
            <div className="flex items-center justify-end gap-2 mb-2">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wide text-[#6B7280] mr-0.5" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                    Sort
                  </span>
                  {[{ key: "due", label: "Due Date" }, { key: "title", label: "Title" }].map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => setJobSortBy(opt.key)}
                      className="text-[10px] uppercase tracking-wide px-2 py-1 rounded border"
                      style={{
                        fontFamily: "'IBM Plex Mono', monospace",
                        color: jobSortBy === opt.key ? "#FFFFFF" : "#14171C",
                        backgroundColor: jobSortBy === opt.key ? "#14171C" : "#F6F7F9",
                        borderColor: jobSortBy === opt.key ? "#14171C" : "#E2E5EA",
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => (effectiveIdentity ? setShowBulkImport(true) : requireSignIn())}
                  className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded border"
                  style={{ borderColor: "#1D6FBD", color: "#1D6FBD", fontFamily: "'IBM Plex Mono', monospace" }}
                >
                  <Upload size={13} /> Import From Schedule
                </button>
                <button
                  onClick={() => (effectiveIdentity ? setShowAddJob(true) : requireSignIn())}
                  className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-medium px-3 py-1.5 rounded"
                  style={{ backgroundColor: "#E8362E", color: "#FFFFFF", fontFamily: "'IBM Plex Mono', monospace" }}
                >
                  <PlusCircle size={13} /> Post Job
                </button>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
              {STAGES.map((stage) => {
                const stageJobs = jobs
                  .filter((j) => j.stage === stage.key && isJobArchived(j) === showArchivedJobs)
                  .slice()
                  .sort((a, b) => (jobSortBy === "title" ? a.title.localeCompare(b.title) : (a.due || "").localeCompare(b.due || "")));
                return (
                  <div key={stage.key} className="flex-shrink-0 w-64">
                    <div className="flex items-center gap-1.5 mb-2 px-0.5">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: stage.color }} />
                      <span className="text-[11px] uppercase tracking-wide text-[#14171C]" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
                        {stage.label}
                      </span>
                      <span className="text-[11px] text-[#14171C] opacity-60">({stageJobs.length})</span>
                    </div>
                    <div className="space-y-2 min-h-[60px] max-h-[65vh] overflow-y-auto pr-1">
                      {stageJobs.map((job) => (
                        <JobCard
                          key={job.id}
                          job={job}
                          onMove={moveJob}
                          onDelete={deleteJob}
                          onLinkChange={linkChange}
                          onPickUp={pickUpJob}
                          onKick={kickFromJob}
                          onEditJob={editJob}
                          studentIdentity={effectiveIdentity}
                          accessLevel={accessLevel}
                          onRequireSignIn={requireSignIn}
                          streams={streams}
                          onJumpToEvent={jumpToEvent}
                          roster={roster}
                        />
                      ))}
                      {stageJobs.length === 0 && (
                        <div className="rounded border border-dashed px-3 py-4 text-center text-[11px] text-[#14171C] opacity-50" style={{ borderColor: "#E2E5EA" }}>
                          Empty
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "links" && (
          <LinksView links={links} onAdd={addLink} onEdit={editLink} onDelete={deleteLink} studentIdentity={effectiveIdentity} onRequireSignIn={requireSignIn} accessLevel={accessLevel} viewerAudience="krazo" />
        )}

        {tab === "focus" && (
          <FocusBoard
            items={focusItems}
            streams={streams}
            jobs={jobs}
            onAdd={addFocusItem}
            onEdit={editFocusItem}
            onToggleDone={toggleFocusDone}
            onToggleArchived={toggleFocusArchived}
            onDelete={deleteFocusItem}
            onJumpToEvent={jumpToEvent}
            onJumpToJob={jumpToJobBoard}
            studentIdentity={effectiveIdentity}
            readOnly={accessLevel !== "admin"}
          />
        )}

        {tab === "admin" && accessLevel === "admin" && (
          <AdminPanel
            streams={streams}
            onAdd={addStream}
            onUpdate={updateStream}
            onDelete={deleteStream}
            passcodes={passcodes}
            onUpdatePasscodes={setPasscodes}
            roster={roster}
            onAddRosterEntry={addRosterEntry}
            onAddRosterEntries={addRosterEntries}
            onDeleteRosterEntry={deleteRosterEntry}
            admins={admins}
            onAddAdmin={addAdmin}
            onDeleteAdmin={deleteAdmin}
            coaches={coaches}
            onSaveCoach={(c) => setDoc(doc(db, "coaches", c.id), c)}
            onDeleteCoach={(id) => deleteDoc(doc(db, "coaches", id))}
            publicSettings={publicSettings}
            onSavePublic={(v) => setDoc(doc(db, "settings", "app"), { public: v }, { merge: true })}
            dmSections={dmSections}
            dmRoster={dmRoster}
            dmWeeks={dmWeeks}
            onAddDmSection={addDmSection}
            onDeleteDmSection={deleteDmSection}
            onAddDmRosterEntry={addDmRosterEntry}
            onAddDmRosterEntries={addDmRosterEntries}
            onDeleteDmRosterEntry={deleteDmRosterEntry}
            onPublishDmWeek={publishDmWeek}
            onUpdateDmWeek={updateDmWeek}
            onArchiveDmWeek={archiveDmWeek}
            onDeleteDmWeek={deleteDmWeek}
            onClaimDmSlot={claimDmSlot}
            onReleaseDmSlot={releaseDmSlot}
            onMoveDmSignupStage={moveDmSignupStage}
            onUpdateDmSignupLinks={updateDmSignupLinks}
            reminderHours={reminderHours}
            onUpdateReminderHours={setReminderHours}
            adminName={adminName}
            onUpdateAdminName={setAdminName}
            dismissedCategoryFix={dismissedFixes.category}
            dismissedPositionsFix={dismissedFixes.positions}
            onUpdateDismissedFixes={updateDismissedFixes}
            initialEditId={pendingEditId}
            onConsumedInitialEdit={() => setPendingEditId(null)}
          />
        )}
      </div>

      {calendarStreamId && (() => {
        const s = streams.find((x) => x.id === calendarStreamId);
        if (!s) return null;
        return (
          <div
            className="fixed inset-0 z-50 bg-black/40 overflow-y-auto px-4 py-6"
            onClick={() => setCalendarStreamId(null)}
          >
            <div className="w-full max-w-md mx-auto relative" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setCalendarStreamId(null)}
                className="absolute -top-3 -right-3 z-10 rounded-full p-1.5 shadow"
                style={{ backgroundColor: "#14171C" }}
              >
                <X size={14} color="#FFFFFF" />
              </button>
              <StreamCard
                stream={s}
                expanded={true}
                onToggle={() => setCalendarStreamId(null)}
                onClaim={claimRole}
                onRelease={releaseRole}
                onSubmitEval={submitEval}
                onAddAttendee={addAttendee}
                onRemoveAttendee={removeAttendee}
                roster={roster}
                studentIdentity={effectiveIdentity}
                accessLevel={accessLevel}
                onRequireSignIn={requireSignIn}
                onEditEvent={openEventEditor}
                jobs={jobs}
                onJumpToJob={jumpToJobBoard}
              />
            </div>
          </div>
        );
      })()}

      {showAddJob && (
        <AddJobModal
          onClose={() => setShowAddJob(false)}
          onAdd={addJob}
          studentIdentity={effectiveIdentity}
          streams={streams}
        />
      )}

      {showBulkImport && (
        <BulkJobImportModal
          onClose={() => setShowBulkImport(false)}
          onBulkAdd={bulkAddJobs}
          studentIdentity={effectiveIdentity}
        />
      )}

      {/* Mobile bottom nav — hidden on desktop, fixed on small screens */}
      <div
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 flex border-t"
        style={{ borderColor: "#E2E5EA", backgroundColor: "#FFFFFFf7", backdropFilter: "blur(6px)", paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {visibleTabs.map(({ key, shortLabel, icon: Icon }) => {
          const active = groupOf(tab) === key;
          return (
            <button
              key={key}
              onClick={() => setTab(key)}
              className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5"
            >
              <Icon size={20} color={active ? "#E8362E" : "#6B7280"} />
              <span
                className="text-[9px] uppercase tracking-wide font-medium"
                style={{ color: active ? "#14171C" : "#6B7280", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                {shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {showSignIn && (
        <StudentSignInModal
          roster={roster}
          onClose={() => setShowSignIn(false)}
          onSaveEmail={(id, email) => updateDoc(doc(db, "roster", id), { email })}
          onSignIn={(match) => { setStudentIdentity({ id: match.id, name: match.name, email: match.email }); setShowSignIn(false); }}
        />
      )}
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    this.setState({ info });
    console.error(error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ minHeight: "100vh", padding: "24px 16px", backgroundColor: "#FFFFFF", fontFamily: "Inter, sans-serif" }}>
          <div style={{ maxWidth: 640, margin: "0 auto" }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: "#C42B22", marginBottom: 8 }}>
              Something broke — here's exactly what happened
            </h2>
            <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 12 }}>
              Screenshot or copy everything in the box below and send it over — no need to open DevTools, this is the full error.
            </p>
            <pre style={{
              whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 12, lineHeight: 1.5,
              backgroundColor: "#F6F7F9", border: "1px solid #E2E5EA", borderRadius: 8,
              padding: 14, color: "#14171C", fontFamily: "'IBM Plex Mono', monospace",
            }}>
              {String(this.state.error && (this.state.error.stack || this.state.error.message || this.state.error))}
              {this.state.info && this.state.info.componentStack ? "\n\n--- component stack ---" + this.state.info.componentStack : ""}
            </pre>
            <button
              onClick={() => this.setState({ error: null, info: null })}
              style={{
                marginTop: 14, padding: "8px 16px", backgroundColor: "#E8362E", color: "#FFFFFF",
                border: "none", borderRadius: 6, fontSize: 12, textTransform: "uppercase",
                letterSpacing: "0.05em", cursor: "pointer",
              }}
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
