"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useBrandIntroVisible } from "./brand-intro";
import { DEFAULT_HERO_IMAGE_URL } from "./store-context";
import styles from "./hero-slideshow.module.css";

export function HeroSlideshow({ images }: { images: string[] }) {
  const introVisible = useBrandIntroVisible();
  const [cycle, setCycle] = useState(0);
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set());
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const [paused, setPaused] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [inView, setInView] = useState(false);
  const regionRef = useRef<HTMLDivElement>(null);
  const available = images.filter(url => !failed.has(url));
  const slides = available.length ? available : [DEFAULT_HERO_IMAGE_URL];
  const index = cycle % slides.length;
  const playing = !introVisible && !paused && pageVisible && inView && loaded.has(slides[index]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motionChanged = () => setPaused(motion.matches);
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

  function imageLoaded(url: string) {
    setLoaded(current => current.has(url) ? current : new Set([...current, url]));
  }

  return (
    <div ref={regionRef} className={styles.slideshow} role="region" aria-roledescription="carousel" aria-label="The Everyday Edit">
      {slides.map((url, position) => (position === index || loaded.has(url) || (position === (index + 1) % slides.length && loaded.has(slides[index]))) && (
        <Image fill sizes="(max-width: 700px) 100vw, (max-width: 1023px) 56vw, (max-width: 1728px) 58vw, 1003px" loading={position === index ? "eager" : "lazy"} fetchPriority={position === index ? "high" : "low"} key={url} className={`${styles.image} ${position === index ? styles.active : ""}`} src={url} unoptimized={!/^https:\/\/(images\.unsplash\.com|res\.cloudinary\.com)\//.test(url)}
          alt={`The Everyday Edit — image ${position + 1} of ${slides.length}`} aria-hidden={position !== index} style={images.length ? { objectPosition: "center" } : undefined}
          ref={image => { if (image?.complete && image.naturalWidth) imageLoaded(url); }}
          onLoad={() => imageLoaded(url)}
          onError={() => setFailed(current => current.has(url) ? current : new Set([...current, url]))}
        />
      ))}
      {slides.length > 1 && <div className={styles.controls}>
        <div className={styles.progress} aria-label="Choose slideshow image">
          {slides.map((url, position) => (
            <button key={url} type="button" className={styles.slideButton} aria-label={`Show image ${position + 1} of ${slides.length}`} aria-current={position === index ? "true" : undefined} onClick={() => setCycle(current => current + slides.length - current % slides.length + position)}>
              <i className={styles.track} aria-hidden="true">
                <i key={`${cycle}-${index}`} className={position === index ? styles.fill : position < index ? styles.complete : styles.empty}
                  style={{ animationPlayState: playing ? "running" : "paused" }}
                  onAnimationEnd={position === index ? () => setCycle(current => current + 1) : undefined} />
              </i>
            </button>
          ))}
        </div>
        <button type="button" className={styles.pause} aria-label={paused ? "Play slideshow" : "Pause slideshow"} onClick={() => setPaused(current => !current)}>{paused ? "Play" : "Pause"}</button>
      </div>}
      <span>THE EVERYDAY EDIT — VOL. {String(index + 1).padStart(2, "0")}</span>
    </div>
  );
}
