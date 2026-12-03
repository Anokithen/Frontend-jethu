import Image, { type ImageProps } from "next/image";

// Optimise known catalogue hosts; preserve support for other existing image URLs.
export function StoreImage({ src, alt, sizes = "(max-width: 700px) 50vw, (max-width: 1000px) 33vw, 25vw", ...props }: Omit<ImageProps, "width" | "height">) {
  const supported = typeof src === "string" && (src.startsWith("/") || /^https:\/\/(images\.unsplash\.com|res\.cloudinary\.com)\//.test(src));
  return <Image width={900} height={1200} src={src} alt={alt} sizes={sizes} unoptimized={!supported} {...props} />;
}
