"use client";

import { useEffect, useRef, useState } from "react";
import { cancelStorefrontHeroImages, saveStorefrontHeroImages, uploadProductImage } from "@/lib/auth";
import { DEFAULT_HERO_IMAGE_URL, useStore } from "./store-context";
import { HeroImagePreview } from "./hero-image-preview";
import styles from "./hero-image-settings.module.css";

type ImageChange = { id: string; controller: AbortController | null; publishAttempted: boolean; previousUrls: string[] };

export function HeroImageSettings() {
  const { heroImageUrls, setHeroImageUrls } = useStore();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<"upload" | "publish" | "cancel" | null>(null);
  const [notice, setNotice] = useState("");
  const [failedFiles, setFailedFiles] = useState<File[]>([]);
  const [cancelFailed, setCancelFailed] = useState(false);
  const [publishAttempted, setPublishAttempted] = useState(false);
  const changeRef = useRef<ImageChange | null>(null);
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
    if (editingDisabled) return;
    beginChange();
    setDraft(next);
    setNotice("Slideshow updated. Publish to make these changes live.");
  }

  async function upload(files: File[]) {
    if (!files.length || editingDisabled || changeRef.current?.controller) return;
    if (images.length + files.length > 10) { setNotice("You can publish up to 10 images. Remove an image before adding more."); return; }
    for (const file of files) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size > 8 * 1024 * 1024) {
        setNotice(`${file.name}: choose a JPEG, PNG, or WebP image between 1 byte and 8 MB.`);
        return;
      }
    }
    const change = beginChange();
    const controller = new AbortController();
    change.controller = controller;
    setBusy("upload");
    setFailedFiles([]);
    let uploaded = [...images];
    let index = 0;
    try {
      for (; index < files.length; index++) {
        setNotice(`Uploading image ${index + 1} of ${files.length}: ${files[index].name}…`);
        const url = await uploadProductImage(files[index], controller.signal);
        if (changeRef.current !== change || controller.signal.aborted) return;
        uploaded = [...new Set([...uploaded, url])];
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
      <p>Upload up to 10 images. Each image appears for 3 seconds with a progress bar. Arrange your images, then publish for every visitor.</p>
      <label className={`hero-upload-control${busy === "upload" ? " is-uploading" : ""}`}>
        <span className="hero-upload-heading">{busy === "upload" ? "Uploading your images…" : "Choose one or more homepage images"}</span>
        <span className="hero-upload-specs">JPEG, PNG, WebP · Up to 8 MB per image · {images.length}/10 images</span>
        <span className="button outline hero-browse-button">{busy === "upload" ? "UPLOADING…" : "ADD IMAGES"}</span>
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Add homepage images" disabled={editingDisabled || failedFiles.length > 0 || images.length >= 10} onChange={event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          void upload(files);
        }} />
      </label>
      <div className={styles.previews}>
        {(images.length ? images : [DEFAULT_HERO_IMAGE_URL]).map((url, index) => (
          <div key={url} className={styles.imageCard}>
            <HeroImagePreview src={url} />
            <div className={styles.imageCaption}><b>{images.length ? `Image ${index + 1}` : "Default image"}</b><small>3 seconds</small></div>
            {images.length > 0 && <div className={styles.imageActions}>
              <button type="button" disabled={editingDisabled || index === 0} aria-label={`Move image ${index + 1} earlier`} onClick={() => {
                const next = [...images];
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                editImages(next);
              }}>Move earlier</button>
              <button type="button" disabled={editingDisabled} aria-label={`Remove image ${index + 1}`} onClick={() => editImages(images.filter((_, position) => position !== index))}>Remove</button>
            </div>}
          </div>
        ))}
      </div>
      {notice && <p className="admin-notice" role={failedFiles.length || cancelFailed ? "alert" : "status"}>{notice}</p>}
      <div className="form-actions hero-image-actions">
        {failedFiles.length > 0 && <button type="button" className="button outline" disabled={Boolean(busy) || cancelFailed} onClick={() => void upload(failedFiles)}>RETRY REMAINING UPLOADS</button>}
        <button type="button" className="button dark" aria-busy={busy === "publish"} disabled={!draft?.length || Boolean(busy) || failedFiles.length > 0 || cancelFailed} onClick={() => void publish()}>{busy === "publish" ? "PUBLISHING…" : "PUBLISH HOMEPAGE SLIDESHOW"}</button>
        <button type="button" className="button outline" disabled={!changeRef.current || busy === "cancel"} onClick={() => void cancel()}>{busy === "cancel" ? "CANCELLING…" : cancelFailed ? "RETRY CANCEL" : "CANCEL"}</button>
      </div>
    </section>
  );
}
