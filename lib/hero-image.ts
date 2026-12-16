// Trim uniform padding using the corner pixels on ordinary versioned Cloudinary uploads. Leave signed,
// transformed and external URLs intact so their existing delivery rules still apply.
export function heroImageSource(url: string): string {
  // Older editor exports can have white margins baked into the image.
  url = url.replace(/#jethu-editor-crop$/, "");
  return url.replace(
    /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/[^?#]+)([?#].*)?$/,
    "$1e_trim:10/$2$3",
  );
}

export const HERO_VIDEO_MAX_BYTES = 5_000_000;

export function heroVideoPoster(url: string): string | undefined {
  if (/^https:\/\/res\.cloudinary\.com\/[^/?#]+\/video\/upload\/v\d+\/[^?#]+\.mp4$/.test(url)) {
    return url.replace(/\.mp4$/, ".jpg");
  }
}
