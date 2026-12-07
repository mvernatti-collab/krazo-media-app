import React from "react";
import { Radio } from "lucide-react";

const mono = { fontFamily: "'IBM Plex Mono', monospace" };

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

// The crew sign-in screen. status: "idle" | "busy" | "noaccess" | "error".
export default function GoogleGate({ status, email, message, onGoogle, onUsePin, onSignOut }) {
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
          Krazo Media crew
        </h1>

        {status === "noaccess" ? (
          <>
            <p className="text-sm text-[#14171C] mt-3">You're signed in as</p>
            <p className="text-sm font-semibold text-[#14171C] break-all">{email}</p>
            <p className="text-xs text-[#6B7280] mt-3 mb-5">
              That account isn't on the crew, coach or director list yet. Ask Mr. Vernatti to add it, then sign in again.
            </p>
            <button
              onClick={onSignOut}
              className="w-full text-xs uppercase tracking-wide font-medium py-2.5 rounded border"
              style={{ borderColor: "#E2E5EA", color: "#14171C", ...mono }}
            >
              Use a different account
            </button>
          </>
        ) : (
          <>
            <p className="text-xs text-[#6B7280] mb-5">Crew, coaches and directors sign in with their school Google account.</p>
            <button
              onClick={onGoogle}
              disabled={status === "busy"}
              className="w-full flex items-center justify-center gap-2 text-sm font-semibold py-2.5 rounded border disabled:opacity-60"
              style={{ borderColor: "#E2E5EA", color: "#14171C" }}
            >
              <GoogleMark /> {status === "busy" ? "Signing in…" : "Sign in with Google"}
            </button>
            {status === "error" && <p className="text-xs text-[#C42B22] mt-3">{message || "Google sign-in didn't finish. Try again."}</p>}
          </>
        )}

        <div className="mt-6 flex items-center justify-between text-[11px]" style={mono}>
          <a href="/" className="text-[#6B7280] hover:text-[#14171C]">← krazomedia.com</a>
          <button onClick={onUsePin} className="text-[#6B7280] hover:text-[#14171C] uppercase tracking-wide">Use a PIN instead</button>
        </div>
      </div>
    </div>
  );
}
