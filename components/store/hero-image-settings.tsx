"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { cancelStorefrontHeroImages, saveStorefrontHeroImages, uploadHomepageVideo, uploadProductImage } from "@/lib/auth";
import { DEFAULT_HERO_IMAGE_URL, useStore } from "./store-context";
import { HeroStorefrontPreview } from "./hero-storefront-preview";
import { HeroImagePreview } from "./hero-image-preview";
import styles from "./hero-image-settings.module.css";
import { HERO_VIDEO_MAX_BYTES, heroVideoPoster } from "@/lib/hero-image";
import { validateImageFiles } from "@/lib/image-crop";
import type { EditorImage } from "./image-editor";

const ImageEditor = dynamic(() => import("./image-editor").then(module => module.ImageEditor), { ssr: false });
const MAX_SLIDES = 10;

type SlideshowChange = { id: string; controller: AbortController | null; publishAttempted: boolean };
type UploadJob = { file: File; kind: "image" | "video"; replaceIndex?: number };

export function HeroImageSettings() {
  const { heroImageUrls, setHeroImageUrls } = useStore();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<"upload" | "publish" | "cancel" | null>(null);
  const [notice, setNotice] = useState("");
  const [failedFiles, setFailedFiles] = useState<UploadJob[]>([]);
  const [editor, setEditor] = useState<{ images: EditorImage[]; initialIndex: number; replaceIndexes?: number[] } | null>(null);
  const [cancelFailed, setCancelFailed] = useState(false);
  const [publishAttempted, setPublishAttempted] = useState(false);
  const changeRef = useRef<SlideshowChange | null>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const slides = draft ?? heroImageUrls;
  const editingDisabled = Boolean(busy) || cancelFailed || publishAttempted;
  const pickerDisabled = editingDisabled || failedFiles.length > 0 || slides.length >= MAX_SLIDES;

  useEffect(() => () => {
    changeRef.current?.controller?.abort();
    changeRef.current = null;
  }, []);

  function beginChange() {
    if (!changeRef.current) {
      changeRef.current = { id: crypto.randomUUID(), controller: null, publishAttempted: false };
    }
    return changeRef.current;
  }

  function editSlides(next: string[]) {
    if (editingDisabled || failedFiles.length) return;
    beginChange();
    setDraft(next);
    setNotice("Slideshow updated. Publish to make these changes live.");
  }

  async function upload(files: UploadJob[]) {
    if (!files.length || editingDisabled || changeRef.current?.controller) return;
    if (slides.length + files.filter(job => job.replaceIndex === undefined).length > MAX_SLIDES) {
      setNotice(`You can publish up to ${MAX_SLIDES} slides. Remove a slide before adding more.`);
      return;
    }
    const photos = files.filter(job => job.kind === "image").map(job => job.file);
    try {
      if (photos.length) validateImageFiles(photos, MAX_SLIDES);
      for (const { file } of files.filter(job => job.kind === "video")) {
        if (!/\.mp4$/i.test(file.name) || (file.type && file.type !== "video/mp4")) {
          throw new Error(`${file.name} must be an MP4 video.`);
        }
        if (!file.size || file.size > HERO_VIDEO_MAX_BYTES) {
          throw new Error(`${file.name} must be between 1 byte and 5 MB.`);
        }
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Invalid upload.");
      return;
    }
    const change = beginChange();
    const controller = new AbortController();
    change.controller = controller;
    setBusy("upload");
    setFailedFiles([]);
    let uploaded = [...slides];
    let index = 0;
    try {
      for (; index < files.length; index++) {
        const job = files[index];
        setNotice(`Uploading ${job.kind} ${index + 1} of ${files.length} (${job.file.name})…`);
        const uploadFile = job.kind === "video" ? uploadHomepageVideo : uploadProductImage;
        const url = await uploadFile(job.file, controller.signal);
        if (changeRef.current !== change || controller.signal.aborted) return;
        if (job.replaceIndex === undefined) uploaded = [...uploaded, url];
        else uploaded = uploaded.map((previous, position) => position === job.replaceIndex ? url : previous);
        setDraft(uploaded);
      }
      setNotice(`${uploaded.length} slide${uploaded.length === 1 ? "" : "s"} ready to publish.`);
    } catch (error) {
      if (changeRef.current !== change || controller.signal.aborted) return;
      setFailedFiles(files.slice(index));
      setNotice(`${error instanceof Error ? error.message : "Upload failed."} Retry to upload the remaining files.`);
    } finally {
      if (changeRef.current === change && !controller.signal.aborted) {
        change.controller = null;
        setBusy(null);
      }
    }
  }

  function scrollSlides(direction: number) {
    const gallery = galleryRef.current;
    if (gallery) gallery.scrollBy({ left: direction * gallery.clientWidth * .8, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function cropSlide(index: number) {
    const photos = slides.flatMap((url, position) => heroVideoPoster(url) ? [] : [{ url, position }]);
    beginChange();
    setDraft([...slides]);
    setEditor({
      images: photos.map(({ url, position }) => ({ url, name: `Homepage image ${position + 1}` })),
      initialIndex: photos.findIndex(photo => photo.position === index),
      replaceIndexes: photos.map(photo => photo.position),
    });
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
      setNotice("Your homepage slideshow is live.");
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
      <p>Arrange and publish up to {MAX_SLIDES} slides. Photos appear for 3 seconds. Videos play muted to the end.</p>
      <div className={styles.uploadControls}>
        <label className={`hero-upload-control${busy === "upload" ? " is-uploading" : ""}`}>
          <span className="hero-upload-specs">JPEG, PNG, WebP · Up to 8 MB per image</span>
          <span className="button outline hero-browse-button">ADD IMAGES</span>
          <input type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Add homepage images" disabled={pickerDisabled} onChange={event => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (!files.length) return;
            try {
              validateImageFiles(files, MAX_SLIDES - slides.length);
              setEditor({ images: files.map(file => ({ name: file.name, file })), initialIndex: 0 });
            } catch (error) { setNotice(error instanceof Error ? error.message : "Invalid images."); }
          }}/>
        </label>
        <label className={`hero-upload-control${busy === "upload" ? " is-uploading" : ""}`}>
          <span className="hero-upload-specs">MP4 · Up to 5 MB per video</span>
          <span className="button outline hero-browse-button">ADD VIDEOS</span>
          <input type="file" multiple accept="video/mp4,.mp4" aria-label="Add homepage videos" disabled={pickerDisabled} onChange={event => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void upload(files.map(file => ({ file, kind: "video" })));
          }}/>
        </label>
      </div>
      <HeroStorefrontPreview images={slides}/>
      <div className={styles.galleryToolbar}><p>{slides.length}/{MAX_SLIDES} slides</p><div><button type="button" disabled={slides.length < 2} onClick={() => scrollSlides(-1)}>Previous slides</button><button type="button" disabled={slides.length < 2} onClick={() => scrollSlides(1)}>Next slides</button></div></div>
      <div ref={galleryRef} className={styles.previews} role="region" aria-label="Homepage slides" tabIndex={0}>
        {(slides.length ? slides : [DEFAULT_HERO_IMAGE_URL]).map((url, index) => {
          const poster = heroVideoPoster(url);
          const label = slides.length ? `${poster ? "Video" : "Image"} ${index + 1}` : "Default image";
          return (
          <div key={url} className={styles.imageCard}>
            <HeroImagePreview src={poster ?? url}/>
            <div className={styles.imageCaption}><b>{label}</b>{!poster && <small>3 seconds</small>}</div>
            {slides.length > 0 && <div className={styles.imageActions}>
              {!poster && <button type="button" disabled={editingDisabled || failedFiles.length > 0} aria-label={`View and crop ${label.toLowerCase()}`} onClick={() => cropSlide(index)}>View / crop</button>}
              <button type="button" disabled={editingDisabled || failedFiles.length > 0 || index === 0} aria-label={`Move ${label.toLowerCase()} earlier`} onClick={() => {
                const next = [...slides];
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                editSlides(next);
              }}>Move earlier</button>
              <button type="button" disabled={editingDisabled || failedFiles.length > 0} aria-label={`Remove ${label.toLowerCase()}`} onClick={() => editSlides(slides.filter((_, position) => position !== index))}>Remove</button>
            </div>}
          </div>
          );
        })}
      </div>
      {editor && <ImageEditor images={editor.images} initialIndex={editor.initialIndex} includeAll={!editor.replaceIndexes} target="homepage" onClose={() => setEditor(null)} onSave={results => {
        setEditor(null);
        void upload(results.map(result => ({ file: result.file, kind: "image", replaceIndex: editor.replaceIndexes?.[result.index] })));
      }}/>}
      {notice && <p className="admin-notice" role={failedFiles.length || cancelFailed ? "alert" : "status"}>{notice}</p>}
      <div className="form-actions hero-image-actions">
        {failedFiles.length > 0 && <button type="button" className="button outline" disabled={Boolean(busy) || cancelFailed} onClick={() => void upload(failedFiles)}>RETRY REMAINING UPLOADS</button>}
        <button type="button" className="button dark" aria-busy={busy === "publish"} disabled={!draft?.length || Boolean(busy) || failedFiles.length > 0 || cancelFailed} onClick={() => void publish()}>{busy === "publish" ? "PUBLISHING…" : "PUBLISH HOMEPAGE SLIDESHOW"}</button>
        <button type="button" className="button outline" disabled={!changeRef.current || busy === "cancel"} onClick={() => void cancel()}>{busy === "cancel" ? "CANCELLING…" : cancelFailed ? "RETRY CANCEL" : "CANCEL"}</button>
      </div>
    </section>
  );
}
