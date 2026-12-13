import type { Product } from "@/lib/catalog";

export function normalizeMobile(value: string) {
  const phone = value.trim();
  return phone.length <= 20 && /^\+?[0-9 ()-]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, "")) ? phone : "";
}

export function isDiscountPercent(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100;
}

export function effectivePrice({ price, discountPercent }: Pick<Product, "price" | "discountPercent">): number {
  if (!isDiscountPercent(discountPercent)) return price;
  // Match the server's whole-rupee rounding for the discounted unit price.
  return Math.floor((price * (100 - discountPercent) + 50) / 100);
}

export function isProduct(value: unknown): value is Product {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return ["id", "slug", "name", "category", "image", "color", "colorName", "description", "material", "fit"].every(key => typeof item[key] === "string")
    && typeof item.price === "number" && Number.isSafeInteger(item.price) && item.price >= 0
    && Array.isArray(item.sizes) && item.sizes.every(size => typeof size === "string");
}

export function readStoredArray<T>(key: string, valid: (value: unknown) => value is T, fallback: T[] = []): T[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "null");
    return Array.isArray(value) ? value.filter(valid) : fallback;
  } catch { return fallback; }
}

export function safeReturnPath(value: string | undefined): string {
  if (!value?.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return "";
  try {
    const url = new URL(value, "https://jethu.invalid");
    return url.origin === "https://jethu.invalid" ? url.pathname + url.search + url.hash : "";
  } catch { return ""; }
}

export function sortProducts(products: Product[], sort: string): Product[] {
  const result = [...products];
  if (sort === "Price: Low to High") result.sort((a, b) => effectivePrice(a) - effectivePrice(b));
  if (sort === "Price: High to Low") result.sort((a, b) => effectivePrice(b) - effectivePrice(a));
  if (sort === "Newest") result.sort((a, b) => (Date.parse(b.createdAt || "") || 0) - (Date.parse(a.createdAt || "") || 0));
  return result;
}
