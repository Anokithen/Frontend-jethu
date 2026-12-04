"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { useBrandIntroVisible } from "./brand-intro";
import { DEFAULT_HERO_IMAGE_URL } from "./store-context";
import styles from "./hero-slideshow.module.css";

export function HeroSlideshow({ images }: { images: string[] }) {
  const introVisible = useBrandIntroVisible();
  const [cycle, setCycle] = useState(0);
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set());
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [inView, setInView] = useState(false);
  const regionRef = useRef<HTMLDivElement>(null);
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
    <div ref={regionRef} className={styles.slideshow} role="region" aria-roledescription="carousel" aria-label="The Everyday Edit" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setPaused(true)}>
      {slides.map((url, position) => (position === index || loaded.has(url) || (position === (index + 1) % slides.length && loaded.has(slides[index]))) && (
        <Image fill sizes="(max-width: 700px) 100vw, (max-width: 1023px) 56vw, (max-width: 1728px) 58vw, 1003px" loading={position === index ? "eager" : "lazy"} fetchPriority={position === index ? "high" : "low"} key={url} className={`${styles.image} ${position === index ? styles.active : ""}`} src={url} unoptimized={!/^https:\/\/(images\.unsplash\.com|res\.cloudinary\.com)\//.test(url)}
          alt={`The Everyday Edit — image ${position + 1} of ${slides.length}`} aria-hidden={position !== index} style={images.length ? { objectPosition: "center" } : undefined}
          ref={image => { if (image?.complete && image.naturalWidth) imageLoaded(url); }}
          onLoad={() => imageLoaded(url)}
          onError={() => setFailed(current => current.has(url) ? current : new Set([...current, url]))}
        />
      ))}
      {slides.length > 1 && <div className={styles.controls}>
        <button type="button" className={styles.arrow} aria-label="Previous image" onClick={() => changeSlide(-1)}><IconChevronLeft aria-hidden="true"/></button>
        <button type="button" className={styles.arrow} aria-label="Next image" onClick={() => changeSlide(1)}><IconChevronRight aria-hidden="true"/></button>
      </div>}
      <span>THE EVERYDAY EDIT — VOL. {String(index + 1).padStart(2, "0")}</span>
    </div>
  );
}
