// Krazo Media → Production Truck graphics sync.
// The control panel writes one Firestore doc (pt/live). The overlay page listens
// to it and plays the requested graphic, then reports back on pt/status.
//
// Uses the Firebase SDK when it loads. If Production Truck's built-in web
// renderer can't run the SDK's live connection, it falls back to plain REST
// polling of the same doc, so it still works (with up to ~1 second of delay).

const CFG = {
  apiKey: "AIzaSyCz0pCY92VlNOWlKiCYlXc7Qd98QSTXaU8",
  authDomain: "krazo-media-app.firebaseapp.com",
  projectId: "krazo-media-app",
};
const REST = `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents`;
const SDK = "https://www.gstatic.com/firebasejs/10.12.0";

let sdk = null;
async function loadSdk() {
  if (sdk !== null) return sdk;
  try {
    const appMod = await import(`${SDK}/firebase-app.js`);
    const fs = await import(`${SDK}/firebase-firestore.js`);
    const app = appMod.initializeApp(CFG, "pt-graphics");
    const db = fs.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    sdk = { fs, db };
  } catch (e) {
    console.warn("[pt] Firebase SDK unavailable, using REST polling", e);
    sdk = false;
  }
  return sdk;
}

// --- REST helpers (flat docs: strings, numbers, booleans, null) ---
function enc(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined) fields[k] = { nullValue: null };
    else if (typeof v === "boolean") fields[k] = { booleanValue: v };
    else if (typeof v === "number") fields[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    else fields[k] = { stringValue: String(v) };
  }
  return { fields };
}
function dec(doc) {
  const o = {};
  for (const [k, v] of Object.entries((doc && doc.fields) || {})) {
    if ("stringValue" in v) o[k] = v.stringValue;
    else if ("integerValue" in v) o[k] = Number(v.integerValue);
    else if ("doubleValue" in v) o[k] = v.doubleValue;
    else if ("booleanValue" in v) o[k] = v.booleanValue;
    else o[k] = null;
  }
  return o;
}
async function restGet(id) {
  const r = await fetch(`${REST}/pt/${id}?key=${CFG.apiKey}`, { cache: "no-store" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("HTTP " + r.status);
  return dec(await r.json());
}
async function restSet(id, data) {
  const r = await fetch(`${REST}/pt/${id}?key=${CFG.apiKey}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(enc(data)),
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
}

// Write a doc in the pt collection.
export async function write(id, data) {
  // Plain REST first: one HTTPS request that answers in a fraction of a second on any
  // network. The SDK's setDoc waits for its live channel, which on school Wi-Fi can
  // take seconds per save and queued every play behind the last one. The SDK is the
  // backup, and the only path for nested values (REST here only encodes flat docs).
  // Firestore's SDK rejects fields set to undefined, so drop those first.
  const clean = Object.fromEntries(Object.entries(data || {}).filter(([, v]) => v !== undefined));
  const flat = Object.values(clean).every((v) => v === null || typeof v !== "object");
  if (flat) {
    try { return await Promise.race([restSet(id, clean), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 6000))]); }
    catch (e) { console.warn("[pt] REST write failed, trying the SDK", id, e); }
  }
  const s = await loadSdk();
  if (!s) return restSet(id, clean);
  return Promise.race([s.fs.setDoc(s.fs.doc(s.db, "pt", id), clean), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 8000))]);
}

// Listen to a doc in the pt collection. cb(data|null, via) on every change.
// onState('live'|'polling'|'error') reports the connection type.
// opts.backup: keep REST polling running even while the live link works. Production
// Truck's hidden output page can stall the live link without an error, so overlays
// use this; callers must ignore older versions (both paths can deliver).
// Resolves to a stop() function that ends the listener.
export async function listen(id, cb0, onState = () => {}, pollMs = 1000, opts = {}) {
  let gotSnap = false, polling = null, last = "", stopped = false, unsub = null;
  const cb = (d, via) => { if (!stopped) cb0(d, via); };
  const startPolling = () => {
    if (polling) return;
    onState("polling");
    const tick = async () => {
      try {
        const d = await restGet(id);
        const key = JSON.stringify(d);
        if (key !== last) { last = key; cb(d, "poll"); }
        onState("polling");
      } catch (e) { onState("error"); }
    };
    tick();
    polling = setInterval(tick, pollMs);
  };
  const s = await loadSdk();
  if (s) {
    try {
      unsub = s.fs.onSnapshot(
        s.fs.doc(s.db, "pt", id),
        (snap) => { gotSnap = true; onState("live"); const d = snap.exists() ? snap.data() : null; const key = JSON.stringify(d); if (key !== last) { last = key; cb(d, "live"); } },
        (err) => { console.warn("[pt] snapshot error", err); startPolling(); }
      );
    } catch (e) { startPolling(); }
    // Watchdog: if the live connection never delivers, fall back to polling.
    setTimeout(() => { if (!gotSnap && !stopped) startPolling(); }, 6000);
    // Backup poll in case the live connection silently stalls (seen in Production Truck's renderer).
    // Every REST read counts against the Firestore daily read quota, and several overlays each
    // polling 5 docs twice a second used it up in one afternoon. So while the live connection is
    // delivering, the backup only checks every 15 s; it speeds up to pollMs only if live never connects.
    if (opts.backup) setTimeout(() => {
      if (polling || stopped) return;
      let lastPoll = 0;
      const tick = async () => {
        if (gotSnap && Date.now() - lastPoll < 15000) return;
        lastPoll = Date.now();
        try { const d = await restGet(id); const key = JSON.stringify(d); if (key !== last) { last = key; cb(d, "poll"); } } catch (e) {}
      };
      polling = setInterval(tick, pollMs);
    }, 1500);
  } else {
    startPolling();
  }
  return () => { stopped = true; if (polling) clearInterval(polling); polling = 1; try { unsub && unsub(); } catch (e) {} };
}

// One-time read of a doc in the pt collection (null if missing).
export async function read(id) {
  // One-time reads use plain REST first: it answers quickly on every network. The SDK's
  // getDoc can hang for a long time on networks (like school Wi-Fi) that block
  // Firebase's live channel, which left pages like Stats stuck on "Loading".
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
  try { return await withTimeout(restGet(id), 8000); }
  catch (e) { console.warn("[pt] REST read failed, trying the SDK", e); }
  const s = await loadSdk();
  if (!s) throw new Error("No connection");
  const snap = await withTimeout(s.fs.getDoc(s.fs.doc(s.db, "pt", id)), 8000);
  return snap.exists() ? snap.data() : null;
}
