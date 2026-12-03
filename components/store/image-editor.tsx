"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { clamp, cropRect, exportCrop, initialCrop, loadCropImage, type CropSettings, type CropRect } from "@/lib/image-crop";
import styles from "./image-editor.module.css";

export type EditorImage = { name: string; file?: File; url?: string };
export type EditedImage = { index: number; file: File };
type Props = { images: EditorImage[]; initialIndex?: number; includeAll?: boolean; target: "homepage" | "product"; onSave: (images: EditedImage[]) => void; onClose: () => void };
const presets = [{ label: "Original proportions", ratio: null }, { label: "Portrait · 3:4", ratio: 3 / 4 }, { label: "Landscape · 16:9", ratio: 16 / 9 }, { label: "Square · 1:1", ratio: 1 }, { label: "Mobile portrait · 4:5", ratio: 4 / 5 }];

function imageStyle(image: HTMLImageElement, crop: CropRect): CSSProperties {
  return { width: `${image.naturalWidth / crop.width * 100}%`, height: `${image.naturalHeight / crop.height * 100}%`, left: `${-crop.x / crop.width * 100}%`, top: `${-crop.y / crop.height * 100}%` };
}

function DisplayPreview({ image, crop, ratio, label }: { image: HTMLImageElement; crop: CropRect; ratio: number; label: string }) {
  const selectedRatio = crop.width / crop.height;
  const width = Math.max(1, selectedRatio / ratio) * 100;
  const height = Math.max(1, ratio / selectedRatio) * 100;
  return <figure className={styles.sample}><div style={{ aspectRatio: ratio }}><div style={{ position: "absolute", width: `${width}%`, height: `${height}%`, left: `${(100 - width) / 2}%`, top: `${(100 - height) / 2}%`, overflow: "hidden" }}><img src={image.src} alt={label} className={styles.cropImage} style={imageStyle(image, crop)} /></div></div><figcaption>{label}</figcaption></figure>;
}

export function ImageEditor({ images, initialIndex = 0, includeAll = false, target, onSave, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const [sources, setSources] = useState<string[]>([]);
  const [index, setIndex] = useState(initialIndex);
  const [settings, setSettings] = useState<Record<number, CropSettings>>({});
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null);
  const [stage, setStage] = useState({ width: 600, height: 420 });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const drag = useRef<{ id: number; x: number; y: number; position: CropSettings } | null>(null);
  const active = useRef(true);
  const initial = initialCrop(includeAll && target === "product" ? 3 / 4 : null);
  const current = settings[index] ?? initial;
  const src = sources[index];
  const image = loaded && loaded.src === src ? loaded.image : null;
  const crop = image ? cropRect(image.naturalWidth, image.naturalHeight, current) : null;
  const ratio = crop ? crop.width / crop.height : 1;
  const frameWidth = Math.max(1, Math.min(stage.width - 4, (stage.height - 4) * ratio));
  const frameHeight = frameWidth / ratio;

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
    setSources(urls);
    return () => { urls.forEach((url, position) => { if (images[position].file) URL.revokeObjectURL(url); }); };
  }, [images]);

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    setError("");
    loadCropImage(src).then(result => { if (!cancelled) setLoaded({ src, image: result }); }).catch(reason => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load image."); });
    return () => { cancelled = true; };
  }, [src, retry]);

  useEffect(() => {
    const region = stageRef.current;
    if (!region) return;
    const observer = new ResizeObserver(entries => { const rect = entries[0].contentRect; setStage({ width: rect.width, height: rect.height }); });
    observer.observe(region);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    stripRef.current?.querySelector<HTMLButtonElement>(`button[data-index="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    drag.current = null;
  }, [index, sources]);

  function update(value: Partial<CropSettings>) { setSettings(old => ({ ...old, [index]: { ...current, ...value } })); }
  function close() { active.current = false; onClose(); }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || !crop || !image || drag.current.id !== event.pointerId) return;
    const overflowX = frameWidth * (image.naturalWidth / crop.width - 1);
    const overflowY = frameHeight * (image.naturalHeight / crop.height - 1);
    update({ x: overflowX > 0 ? clamp(drag.current.position.x - (event.clientX - drag.current.x) / overflowX * 100, 0, 100) : 50, y: overflowY > 0 ? clamp(drag.current.position.y - (event.clientY - drag.current.y) / overflowY * 100, 0, 100) : 50 });
  }
  async function save() {
    if (!image || saving) return;
    setSaving(true);
    setError("");
    try {
      const indexes = includeAll ? images.map((_, position) => position) : [...new Set([...Object.keys(settings).map(Number), index])].sort((a, b) => a - b);
      const results: EditedImage[] = [];
      for (const position of indexes) {
        const source = position === index ? image : await loadCropImage(sources[position]);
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
    <div className={styles.header}><div><h2 id="image-editor-title">Preview & crop {target === "homepage" ? "homepage images" : "product image"}</h2><p id="image-editor-help">Drag the image or use the sliders to choose the area visitors will see.</p></div><button type="button" onClick={close} aria-label="Close image editor">Close</button></div>
    <div className={styles.body}>
      <div className={styles.gallery} aria-label="Image gallery"><button type="button" disabled={saving || index === 0} onClick={() => setIndex(index - 1)}>Previous</button><div ref={stripRef} className={styles.strip} role="group" aria-label="Scroll through selected images">{sources.map((url, position) => <button type="button" key={position} data-index={position} disabled={saving} aria-current={index === position ? "true" : undefined} aria-label={`Edit image ${position + 1}: ${images[position].name}`} onClick={() => setIndex(position)}><img src={url} crossOrigin="anonymous" alt="" loading="lazy" />Image {position + 1}{settings[position] && <span> · edited</span>}</button>)}</div><button type="button" disabled={saving || index === images.length - 1} onClick={() => setIndex(index + 1)}>Next</button></div>
      <p className={styles.help}>Image {index + 1} of {images.length} · {images[index]?.name}. Choose a crop shape or zoom in to reposition.</p>
      <div className={styles.workspace}>
        <div><div ref={stageRef} className={styles.stage}>{image && crop ? <div className={styles.viewport} style={{ width: frameWidth, height: frameHeight }} role="group" tabIndex={0} aria-label="Crop preview. Drag or use arrow keys to position the image." onKeyDown={event => { if (saving || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return; event.preventDefault(); const step = event.shiftKey ? 10 : 2; update({ x: clamp(current.x + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0), 0, 100), y: clamp(current.y + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0), 0, 100) }); }} onPointerDown={event => { if (saving || !event.isPrimary || event.button !== 0) return; event.currentTarget.setPointerCapture(event.pointerId); drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, position: current }; }} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}><img src={image.src} alt="Selected crop" draggable={false} className={styles.cropImage} style={imageStyle(image, crop)} /><div className={styles.grid} /></div> : <p className={styles.empty}>{error ? "Preview unavailable" : "Loading image…"}</p>}</div><p className={styles.help}>Only the area inside the frame is saved. Each image keeps its own crop while you browse.</p></div>
        <div className={styles.controls}>
          <label>Crop shape<select value={current.ratio ?? "original"} disabled={saving || !image} onChange={event => update({ ratio: event.target.value === "original" ? null : Number(event.target.value), zoom: 1, x: 50, y: 50 })}>{presets.map(preset => <option key={preset.label} value={preset.ratio ?? "original"}>{preset.label}</option>)}</select></label>
          <label>Zoom · {current.zoom.toFixed(2)}×<input type="range" min="1" max="4" step="0.01" value={current.zoom} disabled={saving || !image} onChange={event => update({ zoom: Number(event.target.value) })}/></label>
          <label>Horizontal position<input type="range" min="0" max="100" value={current.x} disabled={saving || !image} onChange={event => update({ x: Number(event.target.value) })}/></label>
          <label>Vertical position<input type="range" min="0" max="100" value={current.y} disabled={saving || !image} onChange={event => update({ y: Number(event.target.value) })}/></label>
          <button type="button" disabled={saving || !image} onClick={() => setSettings(old => ({ ...old, [index]: initialCrop(initial.ratio) }))}>Reset crop</button>
        </div>
      </div>
      {image && crop && <div className={styles.samples}>{target === "homepage" ? <><DisplayPreview image={image} crop={crop} ratio={16 / 9} label="Desktop preview (approximate)"/><DisplayPreview image={image} crop={crop} ratio={4 / 5} label="Mobile preview (approximate)"/></> : <DisplayPreview image={image} crop={crop} ratio={3 / 4} label="Product card preview"/>}<p className={styles.help}>Images fill the website’s responsive frames. Keep the main subject inside both previews.</p></div>}
      {error && <div className={styles.error} role="alert">{error} {!image && <button type="button" onClick={() => setRetry(value => value + 1)}>Retry image</button>}</div>}
    </div>
    <div className={styles.footer}><p>{saving ? "Preparing your images…" : "Changes stay in your draft until you publish the slideshow or save the product."}</p><div className={styles.buttons}><button type="button" onClick={close}>Cancel</button><button type="button" className={styles.primary} disabled={saving || !image || sources.length !== images.length} onClick={() => void save()}>{saving ? "Preparing…" : includeAll ? `Use ${images.length} image${images.length === 1 ? "" : "s"}` : "Use crop changes"}</button></div></div>
  </dialog>;
}
