import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedGlobal = false;
const listeners = new Set<() => void>();

function notifyAll() {
  listeners.forEach((fn) => fn());
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    installedGlobal ||
    window.matchMedia?.('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

// Listener globale a livello di modulo per non perdere l'evento prima che l'utente apra Profilo/Bussola
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notifyAll();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedGlobal = true;
    notifyAll();
  });
}

export function usePwaInstall() {
  const [, setTick] = useState(0);

  useEffect(() => {
    const onChange = () => setTick((t) => t + 1);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  const isStandalone = detectStandalone();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const canPrompt = Boolean(deferredPrompt) && !isStandalone;

  const triggerInstall = async (): Promise<'accepted' | 'dismissed' | 'manual'> => {
    if (!deferredPrompt) return 'manual';
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    notifyAll();
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        installedGlobal = true;
        notifyAll();
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'manual';
    }
  };

  return {
    isStandalone,
    isIos,
    isAndroid,
    canPrompt,
    triggerInstall,
  };
}
