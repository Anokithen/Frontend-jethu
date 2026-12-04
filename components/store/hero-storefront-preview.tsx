"use client";

import { useEffect, useRef, useState } from "react";
import { HeroLayout } from "./hero-layout";
import { HeroSlideshow } from "./hero-slideshow";
import styles from "./hero-image-settings.module.css";

export function HeroStorefrontPreview({ images }: { images: string[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const layout = useRef<HTMLDivElement>(null);
  const [preset, setPreset] = useState(0);
  const [dimensions, setDimensions] = useState({ screen: 1440, available: 0, height: 0 });
  const width = preset || dimensions.screen;
  const scale = Math.min(1, dimensions.available / width);

  useEffect(() => {
    const measure = () => setDimensions({
      screen: document.documentElement.clientWidth,
      available: stage.current?.clientWidth ?? 0,
      height: layout.current?.offsetHeight ?? 0,
    });
    const observer = new ResizeObserver(measure);
    if (stage.current && layout.current) {
      observer.observe(stage.current);
      observer.observe(layout.current);
    }
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return <section aria-label="Storefront preview">
    <label>Storefront preview <select value={preset} onChange={event => setPreset(Number(event.target.value))}>
      <option value={0}>This screen</option>
      <option value={1440}>Desktop · 1440px</option>
      <option value={900}>Tablet · 900px</option>
      <option value={390}>Mobile · 390px</option>
    </select></label>
    <div ref={stage} className={styles.previewStage} style={{ height: dimensions.height * scale }}>
      <div ref={layout} className={styles.previewLayout} style={{ width, transform: `translateX(-50%) scale(${scale})` }}>
        <HeroLayout preview><HeroSlideshow key={images.join("|")} images={images}/></HeroLayout>
      </div>
    </div>
  </section>;
}
