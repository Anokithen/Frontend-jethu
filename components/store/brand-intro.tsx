"use client";

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import styles from "./brand-intro.module.css";

const BrandIntroContext = createContext(false);
export function useBrandIntroVisible() { return useContext(BrandIntroContext); }

export function BrandIntro({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(true);
  const contentRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!visible) {
      try { sessionStorage.setItem("jf-intro-seen", "true"); } catch {}
      return;
    }
    let seen = false;
    try { seen = sessionStorage.getItem("jf-intro-seen") === "true"; } catch {}
    if (seen || window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(false);
      return;
    }

    const content = contentRef.current;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

    document.body.style.overflow = "hidden";
    if (content) content.inert = true;
    skipRef.current?.focus({ preventScroll: true });

    // Also dismiss if animation events are unavailable or styles fail to load.
    const timeout = window.setTimeout(() => setVisible(false), motionPreference.matches ? 250 : 3200);
    const dismiss = () => setVisible(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
      if (event.key === "Tab") {
        event.preventDefault();
        skipRef.current?.focus({ preventScroll: true });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    motionPreference.addEventListener("change", dismiss);

    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("keydown", onKeyDown);
      motionPreference.removeEventListener("change", dismiss);
      document.body.style.overflow = previousOverflow;
      if (content) content.inert = false;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [visible]);

  return (
    <BrandIntroContext.Provider value={visible}>
      {visible && (
        <div
          className={styles.intro}
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to Jethu Fashion"
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) setVisible(false);
          }}
        >
          <div className={styles.frame} aria-hidden="true" />
          <div className={styles.thread} aria-hidden="true" />
          <div className={styles.identity}>
            <p className={styles.eyebrow}>EVERY THREAD TELLS A STORY</p>
            <svg className={styles.monogram} viewBox="0 0 120 120" fill="none" aria-hidden="true">
              <circle className={styles.stitch} cx="60" cy="60" r="55" pathLength="1" />
              <path className={styles.letterStroke} d="M28 33H62M51 33V73C51 94 27 94 27 76M44 91H58M72 90V33H97M72 59H91M64 90H81" pathLength="1" />
              <path className={styles.spark} d="M60 0V10M55 5H65" />
            </svg>
            <p className={styles.name} aria-label="Jethu">
              {"JETHU".split("").map((letter, index) => (
                <span key={index} aria-hidden="true" style={{ "--letter-index": index } as CSSProperties}>
                  {letter}
                </span>
              ))}
            </p>
            <div className={styles.fashion}><span />FASHION<span /></div>
            <p className={styles.tagline}>Wear your style. <em>Own your story.</em></p>
          </div>
          <div className={styles.signature} aria-hidden="true"><span />A LITTLE STYLE. A LASTING IMPRESSION.</div>
          <button ref={skipRef} type="button" className={styles.skip} onClick={() => setVisible(false)}>
            Skip intro
          </button>
        </div>
      )}
      <noscript><style>{`.${styles.intro} { display: none !important; }`}</style></noscript>
      <div ref={contentRef} className={styles.content}>{children}</div>
    </BrandIntroContext.Provider>
  );
}
