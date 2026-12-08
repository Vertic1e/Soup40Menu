/** Tiny two-tone alert built with the Web Audio API — no sound file to host. */

let context: AudioContext | null = null;

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
  if (!Ctor) return null;
  context ??= new Ctor();
  return context;
}

/** Must be called from a user gesture once, otherwise mobile browsers stay muted. */
export function unlockAudio(): void {
  const ctx = ensureContext();
  if (ctx && ctx.state === "suspended") void ctx.resume();
}

/** True once the browser has let us make noise (i.e. after a tap). */
export function isAudioUnlocked(): boolean {
  const ctx = ensureContext();
  return Boolean(ctx && ctx.state === "running");
}

function beep(ctx: AudioContext, at: number, frequency: number, volume: number, length: number) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(at);
  oscillator.stop(at + length + 0.02);
}

/**
 * Two rising notes, played twice, plus a buzz on phones — loud enough to hear
 * over a busy room without being a siren.
 */
export function playChime(): void {
  const ctx = ensureContext();
  if (!ctx) return;

  // Still locked (no tap yet, or the page is in a muted iframe): ask once more
  // and play if the browser relents, instead of dropping the alert silently.
  if (ctx.state !== "running") {
    void ctx
      .resume()
      .then(() => {
        if (ctx.state !== "running") return;
        ring(ctx);
        vibrate();
      })
      .catch(() => {});
    return;
  }

  ring(ctx);
  vibrate();
}

function vibrate(): void {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try {
    navigator.vibrate([140, 70, 140]);
  } catch {
    /* not supported */
  }
}

function ring(ctx: AudioContext): void {
  const now = ctx.currentTime;
  for (const offset of [0, 0.5]) {
    beep(ctx, now + offset, 880, 0.3, 0.28);
    beep(ctx, now + offset + 0.16, 1174, 0.3, 0.3);
  }
}
