"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { uploadProductImage } from "@/lib/auth";
import { validateImageFiles } from "@/lib/image-crop";
import type { EditorImage } from "./image-editor";
import styles from "./image-upload-field.module.css";

const ImageEditor = dynamic(() => import("./image-editor").then(module => module.ImageEditor), { ssr: false });

export function ImageUploadField({ value, onChange, disabled, onBusyChange }: { value: string; onChange: (value: string) => void; disabled: boolean; onBusyChange: (busy: boolean) => void }) {
  const [editor, setEditor] = useState<EditorImage[] | null>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const controllerRef = useRef<AbortController | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; controllerRef.current?.abort(); onBusyChange(false); };
  }, [onBusyChange]);

  async function upload(file: File) {
    if (controllerRef.current) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setUploading(true);
    setPending(file);
    onBusyChange(true);
    setNotice("Uploading your cropped product image…");
    try {
      const url = await uploadProductImage(file, controller.signal);
      if (!active.current || controller.signal.aborted) return;
      onChange(url);
      setPending(null);
      onBusyChange(false);
      setNotice("Cropped image ready. Save the product to publish it.");
    } catch (error) {
      if (active.current && !controller.signal.aborted) setNotice(`${error instanceof Error ? error.message : "Upload failed."} Retry this crop or discard it before saving the product.`);
    } finally {
      if (active.current) { controllerRef.current = null; setUploading(false); }
    }
  }
  function closeEditor() { setEditor(null); onBusyChange(Boolean(pending)); }

  return <div className={styles.field}>
    <h3>Product image</h3><p>Upload a photo, preview it and crop the area to show on product cards. JPEG, PNG or WebP, up to 8 MB.</p>
    <label>Choose a product image<input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled || uploading} onChange={event => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = "";
      if (!files.length) return;
      try { validateImageFiles(files, 1); setEditor(files.map(file => ({ name: file.name, file }))); onBusyChange(true); }
      catch (error) { setNotice(error instanceof Error ? error.message : "Invalid image."); }
    }}/></label>
    {value && <div className={styles.preview}><img key={value} src={value} alt="Current product image preview" loading="lazy"/><button type="button" disabled={disabled || uploading} onClick={() => { setEditor([{ url: value, name: "Product image" }]); onBusyChange(true); }}>View / crop current image</button></div>}
    <label>Image URL<input required type="url" value={value} disabled={disabled || uploading || Boolean(pending)} onChange={event => onChange(event.target.value)}/></label>
    {notice && <p role={pending && !uploading ? "alert" : "status"}>{notice}</p>}
    {pending && !uploading && <div className={styles.actions}><button type="button" disabled={disabled} onClick={() => void upload(pending)}>Retry image upload</button><button type="button" disabled={disabled} onClick={() => { setPending(null); setNotice("Image upload discarded. The previous image is unchanged."); onBusyChange(false); }}>Discard crop</button></div>}
    {editor && <ImageEditor images={editor} includeAll target="product" onClose={closeEditor} onSave={results => { setEditor(null); void upload(results[0].file); }}/>}
  </div>;
}
