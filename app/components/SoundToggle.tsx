"use client";

import { useState, useEffect } from "react";
import { isMuted, setMuted } from "@/lib/sounds";

export function SoundToggle() {
  const [muted, setMutedState] = useState(false);

  // Sync with localStorage on mount
  useEffect(() => {
    setMutedState(isMuted());
  }, []);

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  return (
    <button
      onClick={toggle}
      title={muted ? "Unmute sounds" : "Mute sounds"}
      className="flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-150"
      style={{
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.08)",
        color: muted ? "#475569" : "#94a3b8",
        fontSize: 16,
      }}
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
