import { useEffect, useId, useRef, useState } from "react";

import "./TurnClock.css";

const clockKey = "themis.turnClock";

function readClock(id, seconds) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(clockKey));
    if (saved?.id === id) {
      const left =
        saved.deadline === null ? saved.left : saved.deadline - Date.now();
      if (Number.isFinite(left))
        return Math.max(0, Math.min(left, seconds * 1000));
    }
  } catch {
    // A clock can still run when tab storage is unavailable.
  }
  return seconds * 1000;
}

export default function TurnClock({ id, seconds, running }) {
  const glassId = useId();
  const [initial] = useState(() => readClock(id, seconds));
  const remaining = useRef(initial);
  const [shown, setShown] = useState(Math.ceil(initial / 1000));

  useEffect(() => {
    if (!seconds) return;
    const deadline = running ? Date.now() + remaining.current : null;
    try {
      sessionStorage.setItem(
        clockKey,
        JSON.stringify({ id, left: remaining.current, deadline }),
      );
    } catch {
      // Timing does not depend on storage.
    }
    if (!running || remaining.current <= 0) return;
    const timer = setInterval(() => {
      const left = Math.max(0, deadline - Date.now());
      setShown(Math.ceil(left / 1000));
      if (left === 0) clearInterval(timer);
    }, 100);
    return () => {
      clearInterval(timer);
      remaining.current = Math.max(0, deadline - Date.now());
    };
  }, [id, running, seconds]);

  if (!seconds) return <span className="turn-clock untimed">Untimed</span>;
  const time = `${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, "0")}`;
  const fraction = shown / seconds;
  // For a triangular chamber, the sand height scales with the square root of its volume.
  const sandTop = 21 - 13 * Math.sqrt(fraction);
  const moundHeight = 10 * Math.sqrt(1 - fraction);
  const glass = "M8 7h20c0 6-3 9-8 14q-2 2 0 4c5 5 8 8 8 14H8c0-6 3-9 8-14q2-2 0-4C11 16 8 13 8 7Z";
  return (
    <span
      className={`turn-clock${shown <= 10 ? " clock-low" : ""}`}
      role="timer"
      aria-label={shown ? `${shown} seconds remaining${running ? "" : ", paused"}` : "Time is up"}
    >
      <svg className="turn-glass" width="32" height="40" viewBox="0 0 36 46" aria-hidden="true">
        <defs>
          <clipPath id={glassId}><path d={glass} /></clipPath>
        </defs>
        <path d="M5 6v34m26-34v34" stroke="#bb965a" strokeWidth="1.3" />
        <path d={glass} fill="#594064" stroke="#dfc6e9" strokeWidth="1.1" />
        <g clipPath={`url(#${glassId})`}>
          {shown > 0 && <path d={`M7 ${sandTop}h22v0.5L18 22Z`} fill="#f6ca86" />}
          {running && shown > 0 && (
            <path className="sand-stream" d={`M18 22V${39 - moundHeight}`} stroke="#f3ce9b" strokeWidth="1.1" strokeDasharray="1.4 2.6" />
          )}
          <path d={`M7 39Q13 38.8 18 ${39 - moundHeight}Q23 38.8 29 39Z`} fill="#f2bf75" />
          <path d="M10.2 9.5q.6 4 3 6.3m-2.5 17q-1 1.5-1.2 3.5" fill="none" stroke="#fff5ff" strokeWidth="1.1" strokeLinecap="round" />
        </g>
        <path d="M4 4h28l-2 3H6ZM6 39h24l2 3H4Z" fill="#be945b" stroke="#ecc995" strokeWidth=".8" />
        <path d="M3 3h30M3 43h30" stroke="#f3d7a8" strokeLinecap="round" strokeWidth="1.5" />
      </svg>
      <span className="clock-face">
        <span className="clock-caption" aria-hidden="true">Turn time</span>
        <span className="clock-digits">
          {shown ? time : "Time is up"} {shown > 0 && !running && <small>paused</small>}
        </span>
      </span>
    </span>
  );
}
