"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { cancelStorefrontHeroImages, saveStorefrontHeroImages, uploadProductImage } from "@/lib/auth";
import { DEFAULT_HERO_IMAGE_URL, useStore } from "./store-context";
import { savedHeroCrop } from "@/lib/hero-image";
import { HeroStorefrontPreview } from "./hero-storefront-preview";
import { HeroImagePreview } from "./hero-image-preview";
import styles from "./hero-image-settings.module.css";
import { validateImageFiles } from "@/lib/image-crop";
import type { EditorImage } from "./image-editor";

const ImageEditor = dynamic(() => import("./image-editor").then(module => module.ImageEditor), { ssr: false });

type ImageChange = { id: string; controller: AbortController | null; publishAttempted: boolean; previousUrls: string[] };
type UploadJob = { file: File; replaceIndex?: number };

export function HeroImageSettings() {
  const { heroImageUrls, setHeroImageUrls } = useStore();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<"upload" | "publish" | "cancel" | null>(null);
  const [notice, setNotice] = useState("");
  const [failedFiles, setFailedFiles] = useState<UploadJob[]>([]);
  const [editor, setEditor] = useState<{ images: EditorImage[]; initialIndex: number; adding: boolean } | null>(null);
  const [cancelFailed, setCancelFailed] = useState(false);
  const [publishAttempted, setPublishAttempted] = useState(false);
  const changeRef = useRef<ImageChange | null>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const images = draft ?? heroImageUrls;
  const editingDisabled = Boolean(busy) || cancelFailed || publishAttempted;

  useEffect(() => () => {
    changeRef.current?.controller?.abort();
    changeRef.current = null;
  }, []);

  function beginChange() {
    if (!changeRef.current) {
      changeRef.current = { id: crypto.randomUUID(), controller: null, publishAttempted: false, previousUrls: [...heroImageUrls] };
    }
    return changeRef.current;
  }

  function editImages(next: string[]) {
    if (editingDisabled || failedFiles.length) return;
    beginChange();
    setDraft(next);
    setNotice("Slideshow updated. Publish to make these changes live.");
  }

  async function upload(files: UploadJob[]) {
    if (!files.length || editingDisabled || changeRef.current?.controller) return;
    if (images.length + files.filter(job => job.replaceIndex === undefined).length > 10) { setNotice("You can publish up to 10 images. Remove an image before adding more."); return; }
    try { validateImageFiles(files.map(job => job.file), 10); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Invalid images."); return; }
    const change = beginChange();
    const controller = new AbortController();
    change.controller = controller;
    setBusy("upload");
    setFailedFiles([]);
    let uploaded = [...images];
    let index = 0;
    try {
      for (; index < files.length; index++) {
        const job = files[index];
        setNotice(`Uploading image ${index + 1} of ${files.length}: ${job.file.name}…`);
        const url = savedHeroCrop(await uploadProductImage(job.file, controller.signal));
        if (changeRef.current !== change || controller.signal.aborted) return;
        if (job.replaceIndex === undefined) uploaded = [...uploaded, url];
        else uploaded = uploaded.map((previous, position) => position === job.replaceIndex ? url : previous);
        setDraft(uploaded);
      }
      setNotice(`${uploaded.length} image${uploaded.length === 1 ? "" : "s"} ready. Publish the slideshow to show each image for 3 seconds.`);
    } catch (error) {
      if (changeRef.current !== change || controller.signal.aborted) return;
      setFailedFiles(files.slice(index));
      setNotice(`${error instanceof Error ? error.message : "Upload failed."} Successfully uploaded images are kept. Retry to upload the remaining files.`);
    } finally {
      if (changeRef.current === change && !controller.signal.aborted) {
        change.controller = null;
        setBusy(null);
      }
    }
  }

  function scrollImages(direction: number) {
    const gallery = galleryRef.current;
    if (gallery) gallery.scrollBy({ left: direction * gallery.clientWidth * .8, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  async function publish() {
    const change = changeRef.current;
    if (!change || change.controller || !draft?.length || failedFiles.length || busy || cancelFailed) return;
    const controller = new AbortController();
    change.controller = controller;
    change.publishAttempted = true;
    setPublishAttempted(true);
    setBusy("publish");
    setNotice("Publishing homepage slideshow…");
    try {
      const saved = await saveStorefrontHeroImages(draft, { operationId: change.id, signal: controller.signal });
      if (changeRef.current !== change || controller.signal.aborted) return;
      setHeroImageUrls(saved);
      setDraft(null);
      changeRef.current = null;
      setPublishAttempted(false);
      setBusy(null);
      setNotice("Your homepage slideshow is live. Each image is shown for 3 seconds.");
    } catch (error) {
      if (changeRef.current !== change || controller.signal.aborted) return;
      setNotice(error instanceof Error ? error.message : "The slideshow could not be published.");
    } finally {
      if (changeRef.current === change && !controller.signal.aborted) {
        change.controller = null;
        setBusy(null);
      }
    }
  }

  async function cancel() {
    const change = changeRef.current;
    if (!change || busy === "cancel") return;
    change.controller?.abort();
    change.controller = null;
    setDraft(null);
    setFailedFiles([]);
    setCancelFailed(false);
    if (!change.publishAttempted) {
      changeRef.current = null;
      setBusy(null);
      setNotice("Changes cancelled. Your published slideshow is unchanged.");
      return;
    }
    const controller = new AbortController();
    change.controller = controller;
    setBusy("cancel");
    setNotice("Cancelling publication and restoring the previous slideshow…");
    try {
      const restored = await cancelStorefrontHeroImages(change.id, controller.signal);
      if (changeRef.current !== change || controller.signal.aborted) return;
      setHeroImageUrls(restored);
      changeRef.current = null;
      setPublishAttempted(false);
      setNotice("Changes cancelled. The previous homepage slideshow has been restored.");
    } catch (error) {
      if (changeRef.current !== change || controller.signal.aborted) return;
      setCancelFailed(true);
      setNotice(`${error instanceof Error ? error.message : "Cancellation failed."} Select Retry cancel to confirm the slideshow is restored.`);
    } finally {
      if (!controller.signal.aborted) {
        if (changeRef.current === change) change.controller = null;
        setBusy(null);
      }
    }
  }

  return (
    <section className="profile-card hero-image-admin">
      <h2>EVERYDAY EDIT HOMEPAGE SLIDESHOW</h2>
      <p>Upload up to 10 images. Scroll through your gallery, preview and crop each image, then arrange and publish. Each image appears for 3 seconds.</p>
      <label className={`hero-upload-control${busy === "upload" ? " is-uploading" : ""}`}>
        <span className="hero-upload-heading">{busy === "upload" ? "Uploading your images…" : "Choose one or more homepage images"}</span>
        <span className="hero-upload-specs">JPEG, PNG, WebP · Up to 8 MB per image · {images.length}/10 images</span>
        <span className="button outline hero-browse-button">{busy === "upload" ? "UPLOADING…" : "ADD IMAGES"}</span>
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Add homepage images" disabled={editingDisabled || failedFiles.length > 0 || images.length >= 10} onChange={event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!files.length) return;
          try { validateImageFiles(files, 10 - images.length); setEditor({ images: files.map(file => ({ name: file.name, file })), initialIndex: 0, adding: true }); }
          catch (error) { setNotice(error instanceof Error ? error.message : "Invalid images."); }
        }} />
      </label>
      <HeroStorefrontPreview images={images}/>
      <div className={styles.galleryToolbar}><p>{images.length || 1} image{images.length > 1 ? "s" : ""} · Scroll or use the gallery buttons</p><div><button type="button" disabled={images.length < 2} onClick={() => scrollImages(-1)} aria-label="Scroll homepage images left">Previous images</button><button type="button" disabled={images.length < 2} onClick={() => scrollImages(1)} aria-label="Scroll homepage images right">Next images</button></div></div>
      <div ref={galleryRef} className={styles.previews} role="region" aria-label="Uploaded homepage images" tabIndex={0}>
        {(images.length ? images : [DEFAULT_HERO_IMAGE_URL]).map((url, index) => (
          <div key={url} className={styles.imageCard}>
            <HeroImagePreview src={url} />
            <div className={styles.imageCaption}><b>{images.length ? `Image ${index + 1}` : "Default image"}</b><small>3 seconds</small></div>
            {images.length > 0 && <div className={styles.imageActions}>
              <button type="button" disabled={editingDisabled || failedFiles.length > 0} aria-label={`View and crop image ${index + 1}`} onClick={() => { beginChange(); setDraft([...images]); setEditor({ images: images.map((url, position) => ({ url, name: `Homepage image ${position + 1}` })), initialIndex: index, adding: false }); }}>View / crop</button>
              <button type="button" disabled={editingDisabled || failedFiles.length > 0 || index === 0} aria-label={`Move image ${index + 1} earlier`} onClick={() => {
                const next = [...images];
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                editImages(next);
              }}>Move earlier</button>
              <button type="button" disabled={editingDisabled || failedFiles.length > 0} aria-label={`Remove image ${index + 1}`} onClick={() => editImages(images.filter((_, position) => position !== index))}>Remove</button>
            </div>}
          </div>
        ))}
      </div>
      {editor && <ImageEditor images={editor.images} initialIndex={editor.initialIndex} includeAll={editor.adding} target="homepage" onClose={() => setEditor(null)} onSave={results => { const adding = editor.adding; setEditor(null); void upload(results.map(result => ({ file: result.file, replaceIndex: adding ? undefined : result.index }))); }}/>}
      {notice && <p className="admin-notice" role={failedFiles.length || cancelFailed ? "alert" : "status"}>{notice}</p>}
      <div className="form-actions hero-image-actions">
        {failedFiles.length > 0 && <button type="button" className="button outline" disabled={Boolean(busy) || cancelFailed} onClick={() => void upload(failedFiles)}>RETRY REMAINING UPLOADS</button>}
        <button type="button" className="button dark" aria-busy={busy === "publish"} disabled={!draft?.length || Boolean(busy) || failedFiles.length > 0 || cancelFailed} onClick={() => void publish()}>{busy === "publish" ? "PUBLISHING…" : "PUBLISH HOMEPAGE SLIDESHOW"}</button>
        <button type="button" className="button outline" disabled={!changeRef.current || busy === "cancel"} onClick={() => void cancel()}>{busy === "cancel" ? "CANCELLING…" : cancelFailed ? "RETRY CANCEL" : "CANCEL"}</button>
      </div>
    </section>
  );
}
