"use client";

import { useEffect, useRef, useState, type HTMLAttributes } from "react";
import { CROP_BACKGROUND, displayCropRect, type CropRect } from "@/lib/image-crop";
import { HeroLayout } from "./hero-layout";
import styles from "./image-placement-preview.module.css";
import slideshowStyles from "./hero-slideshow.module.css";

type Props = {
  target: "homepage" | "product";
  image: HTMLImageElement | null;
  crop: CropRect | null;
  background?: string;
  viewportWidth?: number;
  guides?: boolean;
  slideCount?: number;
  slideIndex?: number;
  frameProps?: HTMLAttributes<HTMLDivElement>;
  onFrameRatioChange?: (ratio: number) => void;
};

export function ImagePlacementPreview({ target, image, crop, background = CROP_BACKGROUND, viewportWidth = 1440, guides = false, slideCount = 1, slideIndex = 0, frameProps, onFrameRatioChange }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 600, height: 420, layoutHeight: 900, frameWidth: 0, frameHeight: 0 });
  const layoutWidth = target === "homepage" ? viewportWidth : 280;
  const scale = Math.max(.01, Math.min((size.width - 24) / layoutWidth, (size.height - 24) / size.layoutHeight));
  const visible = crop && size.frameWidth > 0 && size.frameHeight > 0 ? displayCropRect(crop, size.frameWidth / size.frameHeight) : crop;

  useEffect(() => {
    const observer = new ResizeObserver(entries => {
      setSize(previous => {
        const next = { ...previous };
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (entry.target === stageRef.current) { next.width = width; next.height = height; }
          if (entry.target === layoutRef.current) next.layoutHeight = height;
          if (entry.target === frameRef.current) { next.frameWidth = width; next.frameHeight = height; }
        }
        return Object.keys(next).every(key => next[key as keyof typeof next] === previous[key as keyof typeof previous]) ? previous : next;
      });
    });
    for (const region of [stageRef.current, layoutRef.current, frameRef.current]) if (region) observer.observe(region);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (size.frameWidth > 0 && size.frameHeight > 0) onFrameRatioChange?.(size.frameWidth / size.frameHeight);
  }, [size.frameWidth, size.frameHeight, onFrameRatioChange]);

  const frame = <div ref={frameRef} className={`${styles.frame}${frameProps ? ` ${styles.adjustable}` : ""}`} {...frameProps} style={{ ...frameProps?.style, backgroundColor: background }}>
    {image && visible ? <img src={image.src} alt="Image as displayed on the website" draggable={false} className={styles.image} style={{ width: `${image.naturalWidth / visible.width * 100}%`, height: `${image.naturalHeight / visible.height * 100}%`, left: `${-visible.x / visible.width * 100}%`, top: `${-visible.y / visible.height * 100}%` }}/> : <p className={styles.loading} role="status">Loading image…</p>}
    {target === "homepage" && <div className={styles.overlays} aria-hidden="true">
      {slideCount > 1 && <div className={slideshowStyles.controls} style={viewportWidth <= 700 ? { top: 12, left: 16, right: 16, gap: 10 } : { top: 22, left: 22, right: 22, gap: 14 }}>
        <div className={slideshowStyles.progress} style={{ gap: viewportWidth <= 700 ? 5 : 8 }}>{Array.from({ length: slideCount }, (_, position) => <span className={slideshowStyles.slideButton} key={position}><i className={slideshowStyles.track}><i className={position <= slideIndex ? slideshowStyles.complete : slideshowStyles.empty}/></i></span>)}</div>
        <span className={slideshowStyles.pause}>Pause</span>
      </div>}
      <span className={styles.caption} style={{ fontSize: viewportWidth <= 700 ? 8 : 12 }}>THE EVERYDAY EDIT — VOL. {String(slideIndex + 1).padStart(2, "0")}</span>
    </div>}
    {guides && <div className={styles.guides} aria-hidden="true"/>}
  </div>;

  return <div ref={stageRef} className={styles.stage}>
    <div ref={layoutRef} className={styles.layout} style={{ width: layoutWidth, transform: `translate(-50%, -50%) scale(${scale})` }}>
      {target === "homepage" ? <HeroLayout preview>{frame}</HeroLayout> : <article className={styles.product}>
        <div className="product-image-wrap">{frame}</div>
        <div className={styles.productMeta}><b>Product image</b><span>As shown in your product collection</span></div>
      </article>}
    </div>
  </div>;
}
