"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { clamp, cropBackground, cropRect, exportCrop, fitCropZoom, initialCrop, loadCropImage, MIN_CROP_ZOOM, MAX_CROP_ZOOM, type CropSettings } from "@/lib/image-crop";
import { heroImageSource } from "@/lib/hero-image";
import { ImagePlacementPreview } from "./image-placement-preview";
import styles from "./image-editor.module.css";

export type EditorImage = { name: string; file?: File; url?: string };
export type EditedImage = { index: number; file: File };
type Props = { images: EditorImage[]; initialIndex?: number; includeAll?: boolean; target: "homepage" | "product"; onSave: (images: EditedImage[]) => void; onClose: () => void };
const views = [{ label: "Desktop", width: 1440 }, { label: "Tablet", width: 900 }, { label: "Mobile", width: 390 }];

async function loadEditorPhoto(src: string, target: Props["target"]) {
  const displaySrc = target === "homepage" ? heroImageSource(src) : src;
  if (displaySrc === src) return loadCropImage(src);
  try { return await loadCropImage(displaySrc); }
  catch { return loadCropImage(src); }
}

export function ImageEditor({ images, initialIndex = 0, includeAll = false, target, onSave, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const [sources, setSources] = useState<string[]>([]);
  const [index, setIndex] = useState(initialIndex);
  const [settings, setSettings] = useState<Record<number, CropSettings>>({});
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null);
  const [viewports, setViewports] = useState<Record<number, number>>({});
  const [guides, setGuides] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const drag = useRef<{ id: number; x: number; y: number; position: CropSettings } | null>(null);
  const active = useRef(true);
  const initial = initialCrop(target === "product" ? 3 / 4 : null);
  const current = settings[index] ?? initial;
  const src = sources[index];
  const image = loaded && loaded.src === src ? loaded.image : null;
  const crop = image ? cropRect(image.naturalWidth, image.naturalHeight, current) : null;
  const fitZoom = image ? fitCropZoom(image.naturalWidth, image.naturalHeight, current.ratio) : 1;
  const minimumZoom = target === "homepage" ? 1 : Math.min(MIN_CROP_ZOOM, fitZoom);
  const [screenWidth] = useState(() => target === "homepage" && typeof document !== "undefined"
    ? document.documentElement?.clientWidth || 1440
    : 1440);
  const viewportWidth = viewports[index] ?? screenWidth;
  const frameReady = Boolean(settings[index]);
  const viewLabel = views.find(view => view.width === viewportWidth)?.label ?? "Custom screen";
  const frameRatioChanged = useCallback((ratio: number) => {
    setSettings(previous => {
      const selected = previous[index];
      const minimum = target === "homepage" ? 1 : image ? Math.min(MIN_CROP_ZOOM, fitCropZoom(image.naturalWidth, image.naturalHeight, ratio)) : MIN_CROP_ZOOM;
      const zoom = clamp(selected?.zoom ?? 1, minimum, MAX_CROP_ZOOM);
      if (selected?.ratio && Math.abs(selected.ratio - ratio) < .000001 && selected.zoom === zoom) return previous;
      return { ...previous, [index]: { ...(selected ?? initialCrop()), y: selected?.y ?? (target === "homepage" ? 0 : 50), ratio, zoom } };
    });
  }, [index, image, target]);

  useEffect(() => {
    active.current = true;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const dialog = dialogRef.current;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      active.current = false;
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const urls = images.map(item => item.file ? URL.createObjectURL(item.file) : item.url || "");
    // Blob URLs must be created and revoked in the same effect lifecycle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSources(urls);
    return () => { urls.forEach((url, position) => { if (images[position].file) URL.revokeObjectURL(url); }); };
  }, [images]);

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setError("");
      return loadEditorPhoto(src, target).then(result => { if (!cancelled) setLoaded({ src, image: result }); });
    }).catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load image."); });
    return () => { cancelled = true; };
  }, [src, retry, target]);

  useEffect(() => {
    stripRef.current?.querySelector<HTMLButtonElement>(`button[data-index="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    drag.current = null;
  }, [index, sources]);

  function update(value: Partial<CropSettings>) { setSettings(old => ({ ...old, [index]: { ...current, ...value } })); }
  function close() { active.current = false; onClose(); }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (saving || !drag.current || !crop || !image || drag.current.id !== event.pointerId) return;
    const frame = event.currentTarget.getBoundingClientRect();
    const overflowX = frame.width * (image.naturalWidth / crop.width - 1);
    const overflowY = frame.height * (image.naturalHeight / crop.height - 1);
    update({ x: Math.abs(overflowX) > .01 ? clamp(drag.current.position.x - (event.clientX - drag.current.x) / overflowX * 100, 0, 100) : 50, y: Math.abs(overflowY) > .01 ? clamp(drag.current.position.y - (event.clientY - drag.current.y) / overflowY * 100, 0, 100) : 50 });
  }
  async function save() {
    if (!image || saving || !frameReady) return;
    setSaving(true);
    setError("");
    try {
      const indexes = includeAll ? images.map((_, position) => position) : [...new Set([...Object.keys(settings).map(Number), index])].sort((a, b) => a - b);
      const results: EditedImage[] = [];
      for (const position of indexes) {
        const source = position === index ? image : await loadEditorPhoto(sources[position], target);
        if (!active.current) return;
        const file = await exportCrop(source, settings[position] ?? initial, images[position].name);
        if (!active.current) return;
        results.push({ index: position, file });
      }
      onSave(results);
    } catch (reason) { if (active.current) setError(reason instanceof Error ? reason.message : "Could not prepare the images."); }
    finally { if (active.current) setSaving(false); }
  }

  return <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="image-editor-title" aria-describedby="image-editor-help" onCancel={event => { event.preventDefault(); close(); }}>
    <div className={styles.header}><div><h2 id="image-editor-title">Preview & crop {target === "homepage" ? "homepage images" : "product image"}</h2><p id="image-editor-help">See your image in its website placement. Drag or zoom to adjust what visitors will see.</p></div><button type="button" onClick={close} aria-label="Close image editor">Close</button></div>
    <div className={styles.body}>
      <div className={styles.gallery} aria-label="Image gallery"><button type="button" disabled={saving || index === 0} onClick={() => setIndex(index - 1)}>Previous</button><div ref={stripRef} className={styles.strip} role="group" aria-label="Scroll through selected images">{sources.map((url, position) => <button type="button" key={position} data-index={position} disabled={saving} aria-current={index === position ? "true" : undefined} aria-label={`Edit image ${position + 1}: ${images[position].name}`} onClick={() => setIndex(position)}><img src={url} crossOrigin="anonymous" alt="" loading="lazy" />Image {position + 1}{settings[position] && <span> · edited</span>}</button>)}</div><button type="button" disabled={saving || index === images.length - 1} onClick={() => setIndex(index + 1)}>Next</button></div>
      <p className={styles.help}>Image {index + 1} of {images.length} · {images[index]?.name}</p>
      {target === "homepage" && <div className={styles.viewSelector} role="group" aria-label="Choose website preview size">
        {views.map(view => <button type="button" key={view.width} aria-pressed={viewportWidth === view.width} disabled={saving} onClick={() => setViewports(previous => ({ ...previous, [index]: view.width }))}>{view.label}</button>)}
      </div>}
      <div className={styles.workspace}>
        <div>
          <h3 className={styles.previewTitle}>{target === "homepage" ? `Homepage · ${viewLabel} · ${viewportWidth}px screen` : "Product collection · Product card"}</h3>
          <ImagePlacementPreview key={index} target={target} viewportWidth={viewportWidth} image={image} crop={crop} background={cropBackground(current)} guides={guides} slideCount={images.length} slideIndex={index} onFrameRatioChange={frameRatioChanged} frameProps={{
            role: "group", tabIndex: 0, "aria-label": "Adjust image in website preview. Drag or use arrow keys to position the image.",
            onKeyDown: event => {
              if (saving || !image || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
              event.preventDefault();
              const step = event.shiftKey ? 10 : 2;
              update({ x: clamp(current.x + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0), 0, 100), y: clamp(current.y + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0), 0, 100) });
            },
            onPointerDown: event => {
              if (saving || !image || !event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, position: current };
            },
            onPointerMove: move,
            onPointerUp: () => { drag.current = null; },
            onPointerCancel: () => { drag.current = null; },
            onLostPointerCapture: () => { drag.current = null; },
          }}/>
          <p className={styles.help}>{target === "homepage" ? "Drag or zoom in to frame the photo. It fills the slideshow on every screen." : "Drag to position the image. Zoom out or choose Fit whole image to show more of the photo. Any space around it is saved using the background colour."}</p>
        </div>
        <div className={styles.controls}>
          {target === "homepage" && <label>Screen width · {viewportWidth}px<input type="range" min="320" max="1920" step="1" value={viewportWidth} disabled={saving} onChange={event => setViewports(previous => ({ ...previous, [index]: Number(event.target.value) }))}/></label>}
          <label>Zoom · {current.zoom.toFixed(2)}×<input aria-label="Image zoom" type="range" min={minimumZoom} max="4" step="any" value={current.zoom} disabled={saving || !image || !frameReady} onChange={event => update({ zoom: clamp(Number(event.target.value), minimumZoom, MAX_CROP_ZOOM) })}/></label>
          <div className={styles.zoomButtons} role="group" aria-label="Image zoom controls">
            <button type="button" disabled={saving || !image || !frameReady || current.zoom <= minimumZoom} onClick={() => update({ zoom: clamp(Math.round((current.zoom - .1) * 100) / 100, minimumZoom, MAX_CROP_ZOOM) })}>Zoom out −</button>
            <button type="button" disabled={saving || !image || !frameReady || current.zoom >= MAX_CROP_ZOOM} onClick={() => update({ zoom: clamp(Math.round((current.zoom + .1) * 100) / 100, minimumZoom, MAX_CROP_ZOOM) })}>Zoom in +</button>
          </div>
          {target === "product" && <button type="button" disabled={saving || !image || !frameReady} onClick={() => update({ zoom: fitZoom, x: 50, y: 50 })}>Fit whole image</button>}
          <label>Horizontal position<input type="range" min="0" max="100" value={current.x} disabled={saving || !image || !crop || Math.abs(image.naturalWidth - crop.width) < .01} onChange={event => update({ x: Number(event.target.value) })}/></label>
          <label>Vertical position<input type="range" min="0" max="100" value={current.y} disabled={saving || !image || !crop || Math.abs(image.naturalHeight - crop.height) < .01} onChange={event => update({ y: Number(event.target.value) })}/></label>
          {target === "product" && <label>Background colour<input aria-label="Crop background colour" type="color" value={cropBackground(current)} disabled={saving || !image} onChange={event => update({ background: event.target.value })}/></label>}
          <label className={styles.guideToggle}><input type="checkbox" checked={guides} onChange={event => setGuides(event.target.checked)}/>Show composition guides</label>
          <button type="button" disabled={saving || !image} onClick={() => update({ x: 50, y: 50 })}>Center image</button>
          <button type="button" disabled={saving || !image} onClick={() => update({ zoom: 1, x: 50, y: 50 })}>Reset crop</button>
        </div>
      </div>
      {target === "homepage" && image && crop && <section className={styles.otherViews} aria-label="Same crop on other screens">
        <h3>The same image on other screens</h3>
        <p className={styles.help}>One cropped image is used on every screen. These previews update as you adjust it. Select a view to fit and adjust the crop for that screen, then check the others before saving.</p>
        <div className={styles.samples}>{views.map(view => <figure key={view.width} className={styles.sample}>
          <ImagePlacementPreview target="homepage" viewportWidth={view.width} image={image} crop={crop} background={cropBackground(current)} slideCount={images.length} slideIndex={index}/>
          <figcaption>{view.label} · {view.width}px</figcaption>
          <button type="button" disabled={saving || viewportWidth === view.width} onClick={() => setViewports(previous => ({ ...previous, [index]: view.width }))}>Adjust {view.label.toLowerCase()} view</button>
        </figure>)}</div>
      </section>}
      {error && <div className={styles.error} role="alert">{error} {!image && <button type="button" onClick={() => setRetry(value => value + 1)}>Retry image</button>}</div>}
    </div>
    <div className={styles.footer}><p>{saving ? "Preparing your images…" : "Changes stay in your draft until you publish the slideshow or save the product."}</p><div className={styles.buttons}><button type="button" onClick={close}>Cancel</button><button type="button" className={styles.primary} disabled={saving || !image || !frameReady || sources.length !== images.length} onClick={() => void save()}>{saving ? "Preparing…" : includeAll ? `Use ${images.length} image${images.length === 1 ? "" : "s"}` : "Use crop changes"}</button></div></div>
  </dialog>;
}
