"use client";

import { useEffect, useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { uploadProductImage } from "@/lib/auth";
import { MAX_PRODUCT_IMAGES, productImageViews, type ProductImage } from "@/lib/catalog";
import { validateImageFiles } from "@/lib/image-crop";
import type { EditorImage } from "./image-editor";
import styles from "./image-upload-field.module.css";

const ImageEditor = dynamic(() => import("./image-editor").then(module => module.ImageEditor), { ssr: false });
type UploadJob = { file: File; replaceIndex?: number; label: string };
type Editor = { images: EditorImage[]; replaceIndex?: number };
type Props = { value: ProductImage[]; onChange: (value: ProductImage[]) => void; disabled: boolean; onBusyChange: (busy: boolean) => void };

export function ImageUploadField({ value, onChange, disabled, onBusyChange }: Props) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pending, setPending] = useState<UploadJob[]>([]);
  const [uploading, setUploading] = useState(false);
  const [manualUrl, setManualUrl] = useState("");
  const [notice, setNotice] = useState("");
  const viewsId = useId();
  const controllerRef = useRef<AbortController | null>(null);
  const active = useRef(true);
  const busy = uploading || Boolean(editor) || pending.length > 0 || Boolean(manualUrl.trim());
  const blocked = disabled || uploading || Boolean(editor) || pending.length > 0;

  useEffect(() => { onBusyChange(busy); }, [busy, onBusyChange]);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; controllerRef.current?.abort(); onBusyChange(false); };
  }, [onBusyChange]);

  async function upload(jobs: UploadJob[]) {
    if (controllerRef.current || disabled || !jobs.length) return;
    if (value.length + jobs.filter(job => job.replaceIndex === undefined).length > MAX_PRODUCT_IMAGES) {
      setNotice("You can add up to 10 photos per product. Remove a photo before adding more.");
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setUploading(true);
    setPending(jobs);
    let uploaded = [...value];
    let position = 0;
    try {
      for (; position < jobs.length; position++) {
        const job = jobs[position];
        setNotice(`Uploading photo ${position + 1} of ${jobs.length}…`);
        const url = await uploadProductImage(job.file, controller.signal);
        if (!active.current || controller.signal.aborted) return;
        const photo = { url, label: job.label };
        uploaded = job.replaceIndex === undefined ? [...uploaded, photo] : uploaded.map((previous, index) => index === job.replaceIndex ? photo : previous);
        onChange(uploaded);
      }
      setPending([]);
      setNotice(`${uploaded.length} product photo${uploaded.length === 1 ? "" : "s"} ready. Label each view, choose the cover, then save the product.`);
    } catch (error) {
      if (active.current && !controller.signal.aborted) {
        setPending(jobs.slice(position));
        setNotice(`${error instanceof Error ? error.message : "Upload failed."} Uploaded photos are kept. Retry the remaining photos or discard those uploads before saving.`);
      }
    } finally {
      if (active.current) { controllerRef.current = null; setUploading(false); }
    }
  }

  function addUrl() {
    if (blocked || value.length >= MAX_PRODUCT_IMAGES) return;
    const url = manualUrl.trim();
    try {
      const parsed = new URL(url);
      if (!/^https?:\/\//i.test(url) || !["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || url.length > 2048 || /\s/.test(url)) throw new Error();
      if (value.some(photo => photo.url === url)) { setNotice("This photo is already in the product gallery."); return; }
      onChange([...value, { url, label: "Product view" }]);
      setManualUrl("");
      setNotice("Photo added. Label its view and save the product to publish the gallery.");
    } catch { setNotice("Enter a valid HTTP or HTTPS image URL, up to 2048 characters."); }
  }

  function move(index: number, nextIndex: number) {
    if (blocked || nextIndex < 0 || nextIndex >= value.length) return;
    const images = [...value];
    const [photo] = images.splice(index, 1);
    images.splice(nextIndex, 0, photo);
    onChange(images);
  }

  return <section className={styles.field} aria-label="Product photo gallery">
    <h3>Product photos · {value.length}/{MAX_PRODUCT_IMAGES}</h3>
    <p>Add front, back, left, right and detail photos of this product. Crop each photo and label its view. The first photo is the cover shown in the catalogue. JPEG, PNG or WebP, up to 8 MB per photo.</p>
    <label>Choose one or more product photos<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={blocked || value.length >= MAX_PRODUCT_IMAGES} onChange={event => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = "";
      if (!files.length) return;
      try { validateImageFiles(files, MAX_PRODUCT_IMAGES - value.length); setEditor({ images: files.map(file => ({ name: file.name, file })) }); }
      catch (error) { setNotice(error instanceof Error ? error.message : "Invalid images."); }
    }}/></label>
    <datalist id={viewsId}>{productImageViews.map(view => <option key={view} value={view}/>)}</datalist>
    {value.length > 0 && <div className={styles.gallery}>
      {value.map((photo, index) => <article className={styles.photo} key={photo.url}>
        <div className={styles.preview}><img src={photo.url} alt={`Photo ${index + 1}: ${photo.label}`} loading="lazy"/>{index === 0 && <span className={styles.cover}>Cover photo</span>}</div>
        <label>View label<input aria-label={`View label for photo ${index + 1}`} required maxLength={80} list={viewsId} value={photo.label} disabled={blocked} onChange={event => onChange(value.map((item, position) => position === index ? { ...item, label: event.target.value } : item))}/></label>
        <div className={styles.actions}>
          <button type="button" disabled={blocked} onClick={() => setEditor({ images: [{ url: photo.url, name: photo.label || `Photo ${index + 1}` }], replaceIndex: index })}>View / crop</button>
          <button type="button" disabled={blocked || index === 0} onClick={() => move(index, 0)}>Use as cover</button>
          <button type="button" disabled={blocked || index === 0} aria-label={`Move photo ${index + 1} earlier`} onClick={() => move(index, index - 1)}>Move earlier</button>
          <button type="button" disabled={blocked || index === value.length - 1} aria-label={`Move photo ${index + 1} later`} onClick={() => move(index, index + 1)}>Move later</button>
          <button type="button" className={styles.remove} disabled={blocked} aria-label={`Remove photo ${index + 1}`} onClick={() => onChange(value.filter((_, position) => position !== index))}>Remove</button>
        </div>
      </article>)}
    </div>}
    <div className={styles.urlEntry}>
      <label>Or add a photo by URL<input type="url" aria-label="Additional product photo URL" value={manualUrl} placeholder="https://…" disabled={blocked || value.length >= MAX_PRODUCT_IMAGES} onChange={event => setManualUrl(event.target.value)}/></label>
      <button type="button" disabled={blocked || !manualUrl.trim() || value.length >= MAX_PRODUCT_IMAGES} onClick={addUrl}>Add photo URL</button>
      {manualUrl && <button type="button" disabled={blocked} onClick={() => setManualUrl("")}>Clear URL</button>}
    </div>
    {notice && <p role={pending.length && !uploading ? "alert" : "status"}>{notice}</p>}
    {pending.length > 0 && !uploading && <div className={styles.recovery}>
      <button type="button" disabled={disabled} onClick={() => void upload(pending)}>Retry remaining photo uploads</button>
      <button type="button" disabled={disabled} onClick={() => { setPending([]); setNotice("Remaining uploads discarded. Successfully uploaded photos are kept in your draft."); }}>Discard remaining uploads</button>
    </div>}
    {editor && <ImageEditor images={editor.images} includeAll target="product" onClose={() => setEditor(null)} onSave={results => {
      const replaceIndex = editor.replaceIndex;
      const jobs = results.map(result => ({ file: result.file, replaceIndex, label: replaceIndex === undefined ? "Product view" : value[replaceIndex].label }));
      setEditor(null);
      void upload(jobs);
    }}/>}
  </section>;
}
