"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { getProductImages, type Product } from "@/lib/catalog";
import { StoreImage } from "./store-image";
import styles from "./product-gallery.module.css";

type Props = { product: Pick<Product, "name" | "image" | "images"> };

export function ProductGallery({ product }: Props) {
  const photos = getProductImages(product);
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const [retry, setRetry] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const titleId = useId();
  const index = Math.max(0, photos.findIndex(photo => photo.url === selectedUrl));
  const current = photos[index];

  useEffect(() => {
    const selected = selectedRef.current;
    const strip = selected?.parentElement;
    if (!selectedUrl || !selected || !strip) return;
    // Keep the active thumbnail visible without scrolling the product page,
    // including when photos are changed inside the enlarged dialog.
    const left = selected.offsetLeft - 4;
    const right = selected.offsetLeft + selected.offsetWidth + 4;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
  }, [index, selectedUrl]);

  useEffect(() => {
    if (!expanded) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const dialog = dialogRef.current;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [expanded]);

  if (!current) return <p>No product photos available.</p>;

  function select(position: number) {
    setSelectedUrl(photos[(position + photos.length) % photos.length].url);
  }
  function keyboard(event: KeyboardEvent<HTMLElement>) {
    if (photos.length < 2 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    select(event.key === "Home" ? 0 : event.key === "End" ? photos.length - 1 : index + (event.key === "ArrowLeft" ? -1 : 1));
  }
  function retryPhoto() {
    setFailed(previous => { const next = new Set(previous); next.delete(current.url); return next; });
    setRetry(previous => previous + 1);
  }
  const error = failed.has(current.url);
  const navigation = <div className={styles.navigation}>
    <button type="button" disabled={photos.length < 2} aria-label="Previous product photo" onClick={() => select(index - 1)}>← Previous</button>
    <span>{index + 1} / {photos.length}</span>
    <button type="button" disabled={photos.length < 2} aria-label="Next product photo" onClick={() => select(index + 1)}>Next →</button>
  </div>;

  return <section className={styles.gallery} aria-label={`${product.name} product photos`} aria-roledescription="carousel" tabIndex={0} onKeyDown={keyboard}>
    <div className={styles.main} onPointerDown={event => {
      if (event.isPrimary && event.pointerType !== "mouse") swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }} onPointerUp={event => {
      const start = swipe.current;
      swipe.current = null;
      if (!start || start.id !== event.pointerId || photos.length < 2) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) select(index + (dx < 0 ? 1 : -1));
    }} onPointerCancel={() => { swipe.current = null; }}>
      <StoreImage key={`${current.url}:${retry}`} className={styles.mainImage} sizes="(max-width: 700px) 100vw, (max-width: 1399px) 50vw, 680px" loading="eager" fetchPriority="high" src={current.url} alt={`${product.name} — ${current.label}`} draggable={false} style={error ? { visibility: "hidden" } : undefined} onError={() => setFailed(previous => new Set([...previous, current.url]))}/>
      {error ? <div className={styles.error} role="status"><p>This photo could not be loaded. Try another view or retry.</p><button type="button" onClick={retryPhoto}>Retry photo</button></div> : <button type="button" className={styles.enlarge} onClick={() => setExpanded(true)}>Enlarge photo</button>}
    </div>
    <p className={styles.caption} role="status" aria-live="polite"><b>{current.label}</b><span>Photo {index + 1} of {photos.length}</span></p>
    {photos.length > 1 && <>
      {navigation}
      <div className={styles.thumbnails} role="group" aria-label="Choose a product view">
        {photos.map((photo, position) => <button key={photo.url} ref={position === index ? selectedRef : undefined} type="button" aria-label={`Show ${photo.label.toLowerCase()} photo ${position + 1} of ${photos.length}`} aria-pressed={position === index} onClick={() => select(position)}>
          <StoreImage src={photo.url} alt="" sizes="88px" loading="lazy" draggable={false}/><span>{photo.label}</span>
        </button>)}
      </div>
      <p className={styles.help}>Select a view, use the arrow keys, or swipe the photo to see the product from every angle.</p>
    </>}
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); setExpanded(false); }}>
      <div className={styles.dialogHeader}><h2 id={titleId}>{product.name} · {current.label}</h2><button type="button" onClick={() => setExpanded(false)}>Close photos</button></div>
      {expanded && <img key={`${current.url}:${retry}`} src={current.url} alt={`${product.name} — ${current.label}`} className={styles.largeImage} onError={() => setFailed(previous => new Set([...previous, current.url]))}/>}
      {expanded && error && <p className={styles.help}>This photo could not be loaded. Close this view to retry, or choose another photo.</p>}
      {navigation}
    </dialog>
  </section>;
}
