"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useBrandIntroVisible } from "@/components/store/brand-intro";
import styles from "./pwa-manager.module.css";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaManager() {
  const pathname = usePathname();
  const introVisible = useBrandIntroVisible();
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [offline, setOffline] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [updating, setUpdating] = useState(false);
  const [installing, setInstalling] = useState(false);
  const reloadRequested = useRef(false);

  useEffect(() => {
    const display = window.matchMedia("(display-mode: standalone)");
    const standalone = () => display.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try { setDismissed(Date.now() - Number(localStorage.getItem("jf-install-dismissed") || 0) < 7 * 86400000); } catch { setDismissed(false); }
      setIos(!standalone() && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)));
    });
    const connectionChanged = () => setOffline(!navigator.onLine);
    connectionChanged();
    const beforeInstall = (event: Event) => {
      event.preventDefault();
      if (!standalone()) setInstall(event as InstallEvent);
    };
    const installed = () => { setInstall(null); setIos(false); setDismissed(true); };
    const controllerChanged = () => { if (reloadRequested.current) window.location.reload(); };
    window.addEventListener("online", connectionChanged);
    window.addEventListener("offline", connectionChanged);
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", installed);
    display.addEventListener("change", installed);

    let registration: ServiceWorkerRegistration | undefined;
    let worker: ServiceWorker | null = null;
    const checkWorker = () => {
      if (active && registration?.waiting && navigator.serviceWorker.controller) setWaiting(registration.waiting);
    };
    const stateChanged = () => { if (worker?.state === "installed") checkWorker(); };
    const updateFound = () => {
      worker?.removeEventListener("statechange", stateChanged);
      worker = registration?.installing || null;
      worker?.addEventListener("statechange", stateChanged);
    };
    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
        if (!active) return;
        checkWorker();
        registration.addEventListener("updatefound", updateFound);
        updateFound();
      } catch (error) { console.warn("Jethu offline support could not start.", error); }
    };
    const supported = process.env.NODE_ENV === "production" && "serviceWorker" in navigator && window.isSecureContext;
    if (supported) {
      navigator.serviceWorker.addEventListener("controllerchange", controllerChanged);
      if (document.readyState === "complete") void register();
      else window.addEventListener("load", register, { once: true });
    }
    return () => {
      active = false;
      window.removeEventListener("online", connectionChanged);
      window.removeEventListener("offline", connectionChanged);
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", installed);
      display.removeEventListener("change", installed);
      window.removeEventListener("load", register);
      if (supported) navigator.serviceWorker.removeEventListener("controllerchange", controllerChanged);
      registration?.removeEventListener("updatefound", updateFound);
      worker?.removeEventListener("statechange", stateChanged);
    };
  }, []);

  function dismiss() {
    setDismissed(true);
    try { localStorage.setItem("jf-install-dismissed", String(Date.now())); } catch {}
  }
  async function installApp() {
    if (!install) return;
    setInstalling(true);
    try {
      await install.prompt();
      const choice = await install.userChoice;
      if (choice.outcome === "dismissed") dismiss();
      setInstall(null);
    } catch { setInstall(null); } finally { setInstalling(false); }
  }

  if (introVisible) return null;
  if (offline) return <aside className={styles.panel} aria-label="Connection status"><strong role="status">You’re offline</strong><p>Your saved bag stays on this device. Reconnect to sync your wishlist or check out.</p><div className={styles.actions}><a href="/offline.html">Browse saved catalogue</a></div></aside>;
  // Keep installation/update prompts away from account forms and checkout.
  const shopping = pathname === "/" || pathname.startsWith("/products/") || /^\/collections\/(?!bag$|checkout$|account$|admin$)/.test(pathname);
  if (!shopping) return null;
  if (waiting) return <aside className={styles.panel} aria-label="App update"><strong role="status">A fresh edit is ready</strong><p>Update Jethu Fashion when you’re ready to reload this page.</p><div className={styles.actions}><button className={styles.primary} disabled={updating} onClick={() => { reloadRequested.current = true; setUpdating(true); waiting.postMessage({ type: "SKIP_WAITING" }); }}>{updating ? "Updating…" : "Update now"}</button><button onClick={() => setWaiting(null)}>Later</button></div></aside>;
  if (dismissed || (!install && !ios)) return null;
  return <aside className={styles.panel} aria-label="Install Jethu Fashion"><strong>Your everyday edit. One tap away.</strong><p>{install ? "Add Jethu Fashion to your home screen for quick access and a saved catalogue when you’re offline." : "To install, open your browser’s Share menu and choose Add to Home Screen, then Add."}</p><div className={styles.actions}>{install && <button className={styles.primary} disabled={installing} onClick={installApp}>{installing ? "Opening…" : "Install app"}</button>}<button onClick={dismiss}>{ios && !install ? "Got it" : "Maybe later"}</button></div></aside>;
}
