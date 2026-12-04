"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { heroImageSource } from "@/lib/hero-image";
import { useBrandIntroVisible } from "./brand-intro";
import { DEFAULT_HERO_IMAGE_URL } from "./store-context";
import styles from "./hero-slideshow.module.css";

export function HeroSlideshow({ images }: { images: string[] }) {
  const introVisible = useBrandIntroVisible();
  const [cycle, setCycle] = useState(0);
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set());
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const [originalSources, setOriginalSources] = useState<Set<string>>(() => new Set());
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [inView, setInView] = useState(false);
  const regionRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const available = images.filter(url => !failed.has(url));
  const slides = available.length ? available : [DEFAULT_HERO_IMAGE_URL];
  const index = cycle % slides.length;
  const playing = !introVisible && !paused && !reducedMotion && !hovered && pageVisible && inView && loaded.has(slides[index]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motionChanged = () => setReducedMotion(motion.matches);
    motionChanged();
    motion.addEventListener("change", motionChanged);
    const visibilityChanged = () => setPageVisible(!document.hidden);
    visibilityChanged();
    document.addEventListener("visibilitychange", visibilityChanged);
    const observer = new IntersectionObserver(entries => setInView(entries[0].isIntersecting), { threshold: 0.2 });
    if (regionRef.current) observer.observe(regionRef.current);
    return () => {
      motion.removeEventListener("change", motionChanged);
      document.removeEventListener("visibilitychange", visibilityChanged);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!playing || slides.length < 2) return;
    const timer = setTimeout(() => setCycle(current => current + 1), 3000);
    return () => clearTimeout(timer);
  }, [playing, cycle, slides.length]);

  function imageLoaded(url: string) {
    setLoaded(current => current.has(url) ? current : new Set([...current, url]));
  }

  function changeSlide(direction: -1 | 1) {
    setPaused(true);
    setCycle(current => current + (direction === -1 ? slides.length - 1 : 1));
  }

  return (
    <div ref={regionRef} className={styles.slideshow} role="region" aria-roledescription="carousel" aria-label="The Everyday Edit" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setPaused(true)}
      onKeyDown={event => {
        if (slides.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        changeSlide(event.key === "ArrowLeft" ? -1 : 1);
      }}
      onPointerDown={event => {
        swipe.current = null;
        if (slides.length < 2 || event.pointerType === "mouse" || !event.isPrimary) return;
        if ((event.target as Element).closest("button")) return;
        swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }}
      onPointerUp={event => {
        const start = swipe.current;
        swipe.current = null;
        if (!start || start.id !== event.pointerId) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) changeSlide(dx < 0 ? 1 : -1);
      }}
      onPointerCancel={() => { swipe.current = null; }}
    >
      {slides.map((url, position) => {
        if (!(position === index || loaded.has(url) || (position === (index + 1) % slides.length && loaded.has(slides[index])))) return null;
        const src = originalSources.has(url) ? url : heroImageSource(url);
        const imageProps = {
          fill: true as const,
          sizes: "(max-width: 700px) 100vw, (max-width: 1023px) 56vw, (max-width: 1728px) 58vw, 1003px",
          loading: position === index ? "eager" as const : "lazy" as const,
          fetchPriority: position === index ? "high" as const : "low" as const,
          src,
          unoptimized: !/^https:\/\/(images\.unsplash\.com|res\.cloudinary\.com)\//.test(src),
        };
        return <div key={url} className={`${styles.slide} ${position === index ? styles.active : ""}`}>
          <Image {...imageProps} className={styles.image} style={images.length ? { objectPosition: "center top" } : undefined}
            alt={`The Everyday Edit — image ${position + 1} of ${slides.length}`} aria-hidden={position !== index}
            ref={image => { if (image?.complete && image.naturalWidth) imageLoaded(url); }}
            onLoad={() => imageLoaded(url)}
            onError={() => {
              if (src !== url) setOriginalSources(current => new Set([...current, url]));
              else setFailed(current => current.has(url) ? current : new Set([...current, url]));
            }}
          />
        </div>;
      })}
      {slides.length > 1 && <div className={styles.controls}>
        <button type="button" className={styles.arrow} aria-label="Previous image" onClick={() => changeSlide(-1)}><IconChevronLeft aria-hidden="true"/></button>
        <button type="button" className={styles.arrow} aria-label="Next image" onClick={() => changeSlide(1)}><IconChevronRight aria-hidden="true"/></button>
      </div>}
      <span>THE EVERYDAY EDIT — VOL. {String(index + 1).padStart(2, "0")}</span>
    </div>
  );
}
