export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

declare global {
  // eslint-disable-next-line no-var
  var __dragendaDeferredInstallPrompt: BeforeInstallPromptEvent | null | undefined;
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return globalThis.__dragendaDeferredInstallPrompt ?? null;
}

export function setDeferredInstallPrompt(ev: BeforeInstallPromptEvent | null) {
  globalThis.__dragendaDeferredInstallPrompt = ev;
}

export function clearDeferredInstallPrompt() {
  globalThis.__dragendaDeferredInstallPrompt = null;
}

export function isRunningAsPwa(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
    window.matchMedia?.('(display-mode: minimal-ui)')?.matches ||
    // iOS
    (window.navigator as any).standalone === true
  );
}
