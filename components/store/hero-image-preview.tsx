"use client";

import { useCallback, useState } from "react";

import { heroImageSource } from "@/lib/hero-image";

export function HeroImagePreview({ src, busyLabel }: { src: string; busyLabel?: string }) {
  const [imageStatus, setImageStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [original, setOriginal] = useState(false);
  const displaySrc = original ? src : heroImageSource(src);
  const loading = Boolean(busyLabel) || imageStatus === "loading";
  const imageRef = useCallback((image: HTMLImageElement | null) => {
    // Cached images may finish before React attaches the load handler.
    if (image?.complete) setImageStatus(image.naturalWidth ? "loaded" : "error");
  }, []);

  return (
    <div className="hero-preview" aria-busy={loading} data-loaded={!loading && imageStatus === "loaded"}>
      <img
        ref={imageRef}
        className="admin-preview"
        src={displaySrc}
        alt="Everyday Edit homepage image preview"
        aria-hidden={loading || imageStatus === "error"}
        onLoad={() => setImageStatus("loaded")}
        onError={() => {
          if (displaySrc !== src) setOriginal(true);
          else setImageStatus("error");
        }}
      />
      {loading && <>
        <div className="hero-preview-skeleton" aria-hidden="true">
          <div className="hero-skeleton-image" />
          <div className="hero-skeleton-line" />
          <div className="hero-skeleton-line is-short" />
        </div>
        <span className="hero-preview-status" role="status">{busyLabel || "Loading image preview…"}</span>
      </>}
      {!loading && imageStatus === "error" && (
        <span className="hero-preview-error" role="status">Image preview unavailable. Try choosing the image again.</span>
      )}
    </div>
  );
}
