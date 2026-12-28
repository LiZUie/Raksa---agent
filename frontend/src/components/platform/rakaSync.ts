'use client';

const SYNCED_AMBIENT_ANIMATIONS = new Set([
  'raka-idle',
  'raka-shadow-breathe',
  'raka-crest-sway',
  'raka-wing-rest',
  'raka-tail-wag',
  'raka-blink',
  'raka-lens-spin',
]);

// Shared document.timeline epoch captured from the first already-running SSR animation
// so hydration NEVER jumps the visible intro mascot, while hidden Hero Raka locks onto
// that exact same epoch for a 0.00deg / 0.00px atomic handoff.
let sharedEpochMs: number | null = null;

/**
 * Phase-lock all continuous ambient Raka CSS animations inside `root` to one shared
 * document.timeline epoch.
 *
 * Pass `adoptExisting = true` from the visible intro mascot so on first hydration it
 * preserves its smooth SSR startTime (zero jump!) and publishes that epoch for Hero Raka.
 */
export function syncRakaAmbientAnimations(
  root: Element | null,
  adoptExisting = false
): void {
  if (!root || typeof root.getAnimations !== 'function') return;
  const animations = root.getAnimations({ subtree: true });

  // First visible mascot on initial load: adopt its already-running SSR startTime
  if (adoptExisting && sharedEpochMs === null) {
    for (const anim of animations) {
      const cssName = (anim as CSSAnimation).animationName;
      if (
        cssName &&
        SYNCED_AMBIENT_ANIMATIONS.has(cssName) &&
        typeof anim.startTime === 'number'
      ) {
        sharedEpochMs = anim.startTime;
        break;
      }
    }
  }

  const targetStart = sharedEpochMs ?? 0;

  for (const anim of animations) {
    const cssName = (anim as CSSAnimation).animationName;
    if (cssName && SYNCED_AMBIENT_ANIMATIONS.has(cssName)) {
      if (typeof anim.startTime !== 'number' || Math.abs(anim.startTime - targetStart) > 0.5) {
        anim.startTime = targetStart;
      }
    }
  }
}
