// Trim only white padding on ordinary versioned Cloudinary uploads. Leave signed,
// transformed and external URLs intact so their existing delivery rules still apply.
export function heroImageSource(url: string): string {
  return url.replace(
    /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/[^?#]+)([?#].*)?$/,
    "$1e_trim:10:white/$2$3",
  );
}
