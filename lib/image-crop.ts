export type CropSettings = { ratio: number | null; zoom: number; x: number; y: number; background?: string };
export type CropRect = { x: number; y: number; width: number; height: number };
export const MIN_CROP_ZOOM = .1;
export const MAX_CROP_ZOOM = 4;
export const CROP_BACKGROUND = "#ffffff";
export const initialCrop = (ratio: number | null = null): CropSettings => ({ ratio, zoom: 1, x: 50, y: 50 });
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const cropBackground = (settings: CropSettings) => /^#[0-9a-f]{6}$/i.test(settings.background ?? "") ? settings.background! : CROP_BACKGROUND;

export function fitCropZoom(width: number, height: number, ratio: number | null): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error("Invalid image dimensions.");
  const aspect = ratio ?? width / height;
  if (!Number.isFinite(aspect) || aspect <= 0) throw new Error("Invalid crop settings.");
  return Math.min(width, height * aspect) / Math.max(width, height * aspect);
}

export function cropRect(width: number, height: number, settings: CropSettings): CropRect {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error("Invalid image dimensions.");
  const ratio = settings.ratio ?? width / height;
  if (!Number.isFinite(ratio) || ratio <= 0 || ![settings.zoom, settings.x, settings.y].every(Number.isFinite)) throw new Error("Invalid crop settings.");
  const minimumZoom = Math.min(MIN_CROP_ZOOM, fitCropZoom(width, height, ratio));
  const cropWidth = Math.min(width, height * ratio) / clamp(settings.zoom, minimumZoom, MAX_CROP_ZOOM);
  const cropHeight = cropWidth / ratio;
  return { width: cropWidth, height: cropHeight, x: (width - cropWidth) * clamp(settings.x, 0, 100) / 100, y: (height - cropHeight) * clamp(settings.y, 0, 100) / 100 };
}

// Match object-fit: cover and object-position: center on the exported crop.
// Work in source pixels so previews never require an asynchronous canvas export.
export function displayCropRect(crop: CropRect, ratio: number, verticalPosition = 50): CropRect {
  const visible = cropRect(crop.width, crop.height, { ...initialCrop(ratio), y: verticalPosition });
  return { ...visible, x: crop.x + visible.x, y: crop.y + visible.y };
}

export function validateImageFiles(files: File[], available: number) {
  if (!files.length) throw new Error("Choose at least one image.");
  if (files.length > available) throw new Error(`You can add ${available} more image${available === 1 ? "" : "s"}.`);
  for (const file of files) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size > 8 * 1024 * 1024) {
      throw new Error(`${file.name}: choose a JPEG, PNG, or WebP image between 1 byte and 8 MB.`);
    }
  }
}

export function loadCropImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => { image.src = ""; reject(new Error("Image loading timed out. Check your connection and try again.")); }, 20000);
    image.onload = () => {
      window.clearTimeout(timer);
      if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) {
        reject(new Error("Choose an image with valid dimensions, up to 40 megapixels."));
      } else resolve(image);
    };
    image.onerror = () => { window.clearTimeout(timer); reject(new Error("This image could not be opened for cropping. Try again or upload the original file from your device.")); };
    image.src = src;
  });
}

export async function exportCrop(image: HTMLImageElement, settings: CropSettings, name: string): Promise<File> {
  const crop = cropRect(image.naturalWidth, image.naturalHeight, settings);
  const scale = Math.min(1, 2048 / Math.max(crop.width, crop.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(crop.width * scale));
  canvas.height = Math.max(1, Math.round(crop.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare the crop. Try another browser.");
  context.imageSmoothingQuality = "high";
  context.fillStyle = cropBackground(settings);
  context.fillRect(0, 0, canvas.width, canvas.height);
  // Clip to real source pixels and place them inside the padded output frame.
  const left = Math.max(0, crop.x);
  const top = Math.max(0, crop.y);
  const width = Math.min(image.naturalWidth, crop.x + crop.width) - left;
  const height = Math.min(image.naturalHeight, crop.y + crop.height) - top;
  const scaleX = canvas.width / crop.width;
  const scaleY = canvas.height / crop.height;
  context.drawImage(image, left, top, width, height, (left - crop.x) * scaleX, (top - crop.y) * scaleY, width * scaleX, height * scaleY);
  const blob = await new Promise<Blob>((resolve, reject) => {
    try { canvas.toBlob(value => value ? resolve(value) : reject(new Error("The crop could not be exported. Try a smaller image.")), "image/webp", .88); }
    catch { reject(new Error("This image host does not allow cropping. Upload the original file from your device instead.")); }
  });
  canvas.width = canvas.height = 0;
  if (blob.size > 8 * 1024 * 1024) throw new Error("The cropped image is too large. Choose a smaller crop.");
  const extension = blob.type === "image/webp" ? "webp" : "png";
  return new File([blob], `${name.replace(/\.[^.]+$/, "") || "image"}-crop.${extension}`, { type: blob.type });
}
