// Procedural Web Audio API sounds — zero external dependencies
// All functions check isMuted() first and return early if muted.

const MUTE_KEY = "flare-dice-muted";

export function isMuted(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setMuted(v: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MUTE_KEY, v ? "true" : "false");
  } catch {
    // ignore
  }
}

function createAudioContext(): AudioContext | null {
  try {
    return new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  } catch {
    return null;
  }
}

export function playRollSound(): void {
  if (isMuted()) return;
  const ctx = createAudioContext();
  if (!ctx) return;

  const bufferSize = ctx.sampleRate * 1.2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Brown noise via running average of white noise
  let last = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.5;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  // Low-pass filter for brown noise character
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 400;

  // Gain for overall volume envelope
  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);

  source.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(ctx.destination);
  source.start();

  // Add 3 sharp clicks at t=0, 0.15, 0.35
  [0, 0.15, 0.35].forEach((t) => {
    const osc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1200, ctx.currentTime + t);
    osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + t + 0.04);
    clickGain.gain.setValueAtTime(0.5, ctx.currentTime + t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.05);
    osc.connect(clickGain);
    clickGain.connect(ctx.destination);
    osc.start(ctx.currentTime + t);
    osc.stop(ctx.currentTime + t + 0.06);
  });

  source.stop(ctx.currentTime + 1.2);
  source.onended = () => { try { ctx.close(); } catch { /* ignore */ } };
}

export function playWinSound(): void {
  if (isMuted()) return;
  const ctx = createAudioContext();
  if (!ctx) return;

  // C5(523) → E5(659) → G5(784) → C6(1047) ascending arpeggio
  const notes = [523, 659, 784, 1047];

  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.1;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const delay = ctx.createDelay(0.1);
    const feedback = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);

    gainNode.gain.setValueAtTime(0.35, t);
    gainNode.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    // Simple reverb via delay feedback
    delay.delayTime.value = 0.06;
    feedback.gain.value = 0.25;

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    gainNode.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    feedback.connect(ctx.destination);

    osc.start(t);
    osc.stop(t + 0.2);
  });

  // Close context after all notes
  setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 600);
}

export function playLoseSound(): void {
  if (isMuted()) return;
  const ctx = createAudioContext();
  if (!ctx) return;

  // G4(392) → Eb4(311) → C4(262) descending, sawtooth
  const notes = [392, 311, 262];

  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.12;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, t);

    gainNode.gain.setValueAtTime(0.2, t);
    gainNode.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  });

  // Low thud at end: 80Hz sine, 200ms
  const thudT = ctx.currentTime + 0.36;
  const thudOsc = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thudOsc.type = "sine";
  thudOsc.frequency.setValueAtTime(80, thudT);
  thudGain.gain.setValueAtTime(0.5, thudT);
  thudGain.gain.exponentialRampToValueAtTime(0.001, thudT + 0.2);
  thudOsc.connect(thudGain);
  thudGain.connect(ctx.destination);
  thudOsc.start(thudT);
  thudOsc.stop(thudT + 0.22);

  setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 700);
}

export function playClickSound(): void {
  if (isMuted()) return;
  const ctx = createAudioContext();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(800, ctx.currentTime);

  gainNode.gain.setValueAtTime(0.15, ctx.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + 0.04);
  osc.onended = () => { try { ctx.close(); } catch { /* ignore */ } };
}
