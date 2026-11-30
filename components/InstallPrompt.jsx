"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

/**
 * "Add to Home Screen" for the Three Keys members app.
 *
 * - Already running as the installed app: nothing shown.
 * - Android / desktop Chrome and Edge: waits for the browser's
 *   beforeinstallprompt event and offers its native install dialog.
 *   Browsers never fire it once the app is installed.
 * - iPhone / iPad: iOS has no install prompt, so this explains
 *   Share → Add to Home Screen.
 * - Anything else (Firefox, desktop Safari): nothing shown.
 *
 * Dismissing, or installing, is remembered in localStorage. On iOS the
 * installed app and Safari keep separate storage, so Safari can't know the
 * app was installed; there, only dismissing hides it.
 *
 * Also registers the service worker (public/sw.js) that Chrome requires
 * before it will offer installation.
 */

const DISMISSED = "tk-install-dismissed";
const INSTALLED = "tk-installed";

const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k) => { try { localStorage.setItem(k, "1"); } catch {} },
};

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function isIOS() {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch support gives it away.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export default function InstallPrompt() {
  const [mode, setMode] = useState(null); // null | "native" | "ios"
  const [deferred, setDeferred] = useState(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/members" }).catch((e) => console.warn("service worker", e));
    }

    if (isStandalone()) { store.set(INSTALLED); return; }
    if (store.get(DISMISSED) || store.get(INSTALLED)) return;

    if (isIOS()) { setMode("ios"); return; }

    const onPrompt = (e) => { e.preventDefault(); setDeferred(e); setMode("native"); };
    const onInstalled = () => { store.set(INSTALLED); setMode(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!mode) return null;

  const dismiss = () => { store.set(DISMISSED); setMode(null); };
  const install = async () => {
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === "accepted") store.set(INSTALLED);
    setMode(null); // the event can only be used once
  };

  return (
    <div role="region" aria-label="Add Three Keys to your home screen"
      className="relative mt-8 flex max-w-[40rem] items-start gap-4 rounded-tile border border-gold/40 bg-white/5 px-5 py-4 pr-12 text-white">
      <img src="/icons/icon-192.png" alt="" width={44} height={44} className="mt-0.5 h-11 w-11 shrink-0 rounded-[10px]" />
      <div className="text-[0.95rem] leading-relaxed">
        <p className="font-semibold">Keep Three Keys on your home screen</p>
        {mode === "native" ? (
          <>
            <p className="text-white/70">Your trips, the playbook and how to reach us, one tap away.</p>
            <button type="button" onClick={install}
              className="mt-3 rounded-tile bg-gold px-5 py-2.5 text-[0.82rem] font-semibold uppercase tracking-[0.09em] text-charcoal hover:brightness-110">
              Add to Home Screen
            </button>
          </>
        ) : (
          <p className="text-white/70">
            Tap <ShareIcon /> <span className="font-semibold text-white">Share</span>, then{" "}
            <span className="font-semibold text-white">Add to Home Screen</span>.
          </p>
        )}
      </div>
      <button type="button" onClick={dismiss} aria-label="Dismiss"
        className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
        <X size={18} />
      </button>
    </div>
  );
}

/** The iOS share glyph (square with an upward arrow). */
function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block -translate-y-0.5 text-white">
      <path d="M12 3v12" /><path d="M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}
