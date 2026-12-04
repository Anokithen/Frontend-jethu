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
