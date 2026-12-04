// Store the crop choice with the published URL. Fragments are never sent to the image host.
const editorCrop = "#jethu-editor-crop";

export function savedHeroCrop(url: string): string {
  return url.split("#")[0] + editorCrop;
}

// Trim uniform padding using the corner pixels on ordinary versioned Cloudinary uploads. Leave signed,
// transformed and external URLs intact so their existing delivery rules still apply.
export function heroImageSource(url: string): string {
  if (url.endsWith(editorCrop)) return url.slice(0, -editorCrop.length);
  return url.replace(
    /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/[^?#]+)([?#].*)?$/,
    "$1e_trim:10/$2$3",
  );
}
