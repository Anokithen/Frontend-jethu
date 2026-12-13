"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { checkAdmin } from "@/lib/auth";
import { INVOICE_ID, invoiceIdFromQr } from "@/lib/invoices";
import styles from "./invoices.module.css";

function captureFrame(canvas: HTMLCanvasElement, source: CanvasImageSource, width: number, height: number) {
  if (!width || !height) return null;
  const scale = Math.min(1, 960 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser cannot read QR images.");
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

export function AdminQrScanner() {
  const router = useRouter();
  const [access, setAccess] = useState<"checking" | "allowed" | "denied">("checking");
  const [camera, setCamera] = useState<"idle" | "starting" | "active">("idle");
  const [readingFile, setReadingFile] = useState(false);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const attempt = useRef(0);
  const stopCamera = useCallback(() => {
    attempt.current += 1;
    if (timer.current !== null) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  useEffect(() => {
    let active = true;
    checkAdmin().then(() => { if (active) setAccess("allowed"); }).catch(() => { if (active) setAccess("denied"); });
    return () => { active = false; stopCamera(); };
  }, [stopCamera]);

  function openInvoice(value: string, isReference = false) {
    stopCamera();
    setCamera("idle");
    const id = isReference ? (INVOICE_ID.test(value) ? value : null) : invoiceIdFromQr(value);
    if (!id) { setError("Use a Jethu Fashion invoice QR or a valid invoice reference."); return; }
    router.push(`/admin/invoices/${id}`);
  }

  async function startCamera() {
    const preview = video.current;
    if (!preview || camera !== "idle") return;
    if (!navigator.mediaDevices?.getUserMedia) { setError("Camera access requires HTTPS and a supported browser. Upload a QR image instead."); return; }
    const run = ++attempt.current;
    setError("");
    setCamera("starting");
    try {
      const { default: decodeQr } = await import("jsqr");
      if (run !== attempt.current) return;
      const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } });
      if (run !== attempt.current) {
        media.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = media;
      preview.srcObject = media;
      await preview.play();
      if (run !== attempt.current) return;
      setCamera("active");
      const canvas = document.createElement("canvas");
      timer.current = setInterval(() => {
        if (preview.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
        try {
          const frame = captureFrame(canvas, preview, preview.videoWidth, preview.videoHeight);
          const decoded = frame && decodeQr(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" });
          if (decoded) openInvoice(decoded.data);
        } catch {
          stopCamera();
          setCamera("idle");
          setError("Could not read the camera feed. Upload a QR image instead.");
        }
      }, 220);
    } catch {
      if (run !== attempt.current) return;
      stopCamera();
      setCamera("idle");
      setError("Could not open the camera. Check camera permissions or upload a QR image.");
    }
  }

  async function readImage(file?: File) {
    if (!file || readingFile) return;
    stopCamera();
    setCamera("idle");
    setError("");
    if (file.size > 12 * 1024 * 1024) { setError("Choose an image under 12 MB."); return; }
    setReadingFile(true);
    try {
      const { default: decodeQr } = await import("jsqr");
      const bitmap = await createImageBitmap(file);
      try {
        const frame = captureFrame(document.createElement("canvas"), bitmap, bitmap.width, bitmap.height);
        const decoded = frame && decodeQr(frame.data, frame.width, frame.height);
        if (!decoded) throw new Error("No QR code found. Try a clear image of the invoice QR.");
        openInvoice(decoded.data);
      } finally { bitmap.close(); }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not read this image.");
    } finally { setReadingFile(false); }
  }

  function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    openInvoice(reference.trim(), true);
  }

  return <main className="page-shell">
    <Link className="button outline" href="/admin/panel">Back to admin panel</Link>
    <h1>QR scanner</h1>
    {access === "checking" ? <p role="status">Checking admin access…</p> : access === "denied" ?
      <Link className="button dark" href="/login?next=%2Fadmin%2Fqr-scanner">Sign in as an administrator</Link> :
      <section className={styles.scanner} aria-label="Scan a Jethu Fashion invoice">
        <div className={styles.controls}>
          {camera === "idle" ?
            <button type="button" className="button dark" onClick={startCamera} disabled={readingFile}>Start camera</button> :
            <button type="button" className="button outline" onClick={() => { stopCamera(); setCamera("idle"); }}>Stop camera</button>}
        </div>
        <video ref={video} muted playsInline hidden={camera === "idle"} aria-label="Camera preview"/>
        {camera === "starting" && <p role="status">Opening camera…</p>}
        <label>Upload a QR image<input type="file" accept="image/*" disabled={readingFile} onChange={event => {
          void readImage(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}/></label>
        {readingFile && <p role="status">Reading image…</p>}
        <form onSubmit={lookup}>
          <label>Or enter the invoice reference<input value={reference} onChange={event => setReference(event.target.value)} required maxLength={24} autoCapitalize="none" spellCheck={false}/></label>
          <button className="button outline" disabled={readingFile}>Open invoice</button>
        </form>
        {error && <p role="alert">{error}</p>}
      </section>}
  </main>;
}
