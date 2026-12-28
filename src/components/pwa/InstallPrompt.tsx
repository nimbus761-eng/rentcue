"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "rentcue_pwa_install_dismissed";

export function InstallPrompt({ className = "" }: { className?: string }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;

    if (isStandalone) return;

    try {
      if (window.localStorage.getItem(DISMISS_KEY) === "1") {
        return;
      }
    } catch {
      // Ignore storage restrictions
    }

    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setDeferredPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!deferredPrompt || dismissed) return null;

  async function handleInstall() {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
    } catch {
      setDeferredPrompt(null);
    }
  }

  function handleDismiss() {
    setDismissed(true);
    setDeferredPrompt(null);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore
    }
  }

  return (
    <div
      role="region"
      aria-label="Install RentCue"
      className={`mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DDE5E8] bg-white px-4 py-3 text-xs shadow-xs print:hidden ${className}`.trim()}
    >
      <div className="flex items-center gap-2.5 text-[#1B2633]">
        <Download
          className="h-4 w-4 shrink-0 text-[#158A82]"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span>Install RentCue for faster access from your home screen.</span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleInstall}
          className="inline-flex h-8 items-center rounded-lg bg-[#158A82] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0F6D67]"
        >
          Install
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#6B7D8C] transition-colors hover:bg-[#F4F7F8] hover:text-[#1B2633]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Not now
        </button>
      </div>
    </div>
  );
}

export function IosInstallTip({ className = "" }: { className?: string }) {
  const [showTip, setShowTip] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    if (isStandalone) return;

    const ua = window.navigator.userAgent;
    const isIos =
      /iPad|iPhone|iPod/.test(ua) &&
      !(window as Window & { MSStream?: unknown }).MSStream;
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);

    if (isIos && isSafari) {
      const id = setTimeout(() => setShowTip(true), 0);
      return () => clearTimeout(id);
    }
  }, []);

  if (!showTip) return null;

  return (
    <p
      className={`inline-flex items-center justify-center gap-1.5 text-[11px] text-[#6B7D8C] print:hidden ${className}`.trim()}
    >
      <Share className="h-3 w-3" aria-hidden="true" />
      <span>On iPhone, tap Share → Add to Home Screen</span>
    </p>
  );
}
