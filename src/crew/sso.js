// One sign-in for everything. After someone signs in to the crew app with their
// school Google account, this hands the broadcast pages (/pt/...) the same keys
// they would get from the director PIN or a crew link, so nobody types a PIN or
// hunts for a link on game night. Signing out of the crew app clears them again.
//
// Keys match public/pt/wrestle/gate.js and public/pt/hoops/access.js.
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";

export const HOOPS = { boys: "Boys basketball", girls: "Girls basketball" };
export const PROGRAMS = { ...HOOPS, wrestling: "Wrestling" };
const WR_ROLES = ["score", "clock", "gfx", "design"];
const HP_ROLES = ["coach", "team", "score", "gfx", "ann"];

const ls = {
  set: (k, v) => { try { if (v) localStorage.setItem(k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};
const pt = async (id) => {
  try { const d = await getDoc(doc(db, "pt", id)); return d.exists() ? d.data() : null; } catch { return null; }
};

// The current crew codes for every program. { wrestle: {pin, score, ...}, boys: {coach, ...}, girls: {...} }
export async function loadCodes() {
  const [w, b, g] = await Promise.all([pt("wrestle-access"), pt("hoops-access-boys"), pt("hoops-access-girls")]);
  const hp = (d) => (d ? { coach: d.c_coach, score: d.c_score, gfx: d.c_gfx, ann: d.c_ann } : {});
  return {
    wrestle: w ? { pin: w.pin, score: w.c_score, clock: w.c_clock, gfx: w.c_gfx, design: w.c_design } : {},
    boys: hp(b), girls: hp(g),
  };
}

// role: "director" | "crew" | "coach". programs: for coaches, which of PROGRAMS they run.
export async function grantBroadcast(role, programs = []) {
  clearBroadcast();
  const C = await loadCodes();
  if (role === "director") { ls.set("krazo-wr-dir", C.wrestle.pin); return C; }
  const hoops = role === "coach" ? programs.filter((p) => HOOPS[p]) : Object.keys(HOOPS);
  for (const p of hoops) {
    // Coaches get the team page ("team" key, checked against the coach code in access.js) and the
    // scorer + clock ("score" key), so they can keep stats on games that aren't broadcast.
    if (role === "coach") { ls.set(`krazo-hp-${p}-team`, C[p].coach); ls.set(`krazo-hp-${p}-score`, C[p].score); }
    else for (const r of ["score", "gfx", "ann"]) ls.set(`krazo-hp-${p}-${r}`, C[p][r]);
  }
  if (role === "crew") for (const r of WR_ROLES) ls.set("krazo-wr-" + r, C.wrestle[r]);
  return C;
}

export function clearBroadcast() {
  ls.del("krazo-wr-dir");
  for (const r of WR_ROLES) ls.del("krazo-wr-" + r);
  for (const p of Object.keys(HOOPS)) for (const r of HP_ROLES) ls.del(`krazo-hp-${p}-${r}`);
}
