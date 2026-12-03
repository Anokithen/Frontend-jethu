export type CropSettings = { ratio: number | null; zoom: number; x: number; y: number };
export type CropRect = { x: number; y: number; width: number; height: number };
export const initialCrop = (ratio: number | null = null): CropSettings => ({ ratio, zoom: 1, x: 50, y: 50 });
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function cropRect(width: number, height: number, settings: CropSettings): CropRect {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error("Invalid image dimensions.");
  const ratio = settings.ratio ?? width / height;
  if (!Number.isFinite(ratio) || ratio <= 0 || ![settings.zoom, settings.x, settings.y].every(Number.isFinite)) throw new Error("Invalid crop settings.");
  const cropWidth = Math.min(width, height * ratio) / clamp(settings.zoom, 1, 4);
  const cropHeight = cropWidth / ratio;
  return { width: cropWidth, height: cropHeight, x: Math.max(0, width - cropWidth) * clamp(settings.x, 0, 100) / 100, y: Math.max(0, height - cropHeight) * clamp(settings.y, 0, 100) / 100 };
}

// Match object-fit: cover and object-position: center on the exported crop.
// Work in source pixels so previews never require an asynchronous canvas export.
export function displayCropRect(crop: CropRect, ratio: number): CropRect {
  const visible = cropRect(crop.width, crop.height, initialCrop(ratio));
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
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) => {
    try { canvas.toBlob(value => value ? resolve(value) : reject(new Error("The crop could not be exported. Try a smaller image.")), "image/webp", .88); }
    catch { reject(new Error("This image host does not allow cropping. Upload the original file from your device instead.")); }
  });
  canvas.width = canvas.height = 0;
  if (blob.size > 8 * 1024 * 1024) throw new Error("The cropped image is too large. Choose a smaller crop.");
  const extension = blob.type === "image/webp" ? "webp" : "png";
  return new File([blob], `${name.replace(/\.[^.]+$/, "") || "image"}-crop.${extension}`, { type: blob.type });
}
