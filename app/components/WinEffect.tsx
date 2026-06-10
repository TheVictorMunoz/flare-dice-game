"use client";

import confetti from "canvas-confetti";

export function triggerWin() {
  // Burst from center
  confetti({
    particleCount: 120,
    spread: 80,
    origin: { x: 0.5, y: 0.5 },
    colors: ["#e8491d", "#ff6b35", "#ffd700", "#ffffff", "#ff4500"],
  });
  // Side cannons
  setTimeout(() => {
    confetti({
      particleCount: 60,
      angle: 60,
      spread: 55,
      origin: { x: 0 },
    });
    confetti({
      particleCount: 60,
      angle: 120,
      spread: 55,
      origin: { x: 1 },
    });
  }, 200);
}

export function triggerLose() {
  // red flash handled in CSS
}
