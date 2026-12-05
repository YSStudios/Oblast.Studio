// Tiny store so the floating Intro tune launcher and IntroExperience share
// one open flag (and so opening the panel can force an intro replay).

let open = false;
const listeners = new Set<() => void>();

export function subscribeIntroTune(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getIntroTuneOpen() {
  return open;
}

export function setIntroTuneOpen(next: boolean) {
  if (open === next) return;
  open = next;
  listeners.forEach((listener) => listener());
}
