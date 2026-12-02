import type { Product } from "@/lib/catalog";

export type AuthUser = { id: number; name: string; email: string; role: "customer" | "admin" };
const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000/api/v1").replace(/\/$/, "");

function token() { return typeof window === "undefined" ? "" : localStorage.getItem("jf-access-token") || ""; }
async function request(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (token()) headers.set("Authorization", "Bearer " + token());
  const response = await fetch(apiBase + path, { ...options, headers, cache: "no-store" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "The account service could not complete the request.");
  return payload;
}

export async function signUp(name: string, email: string, password: string) {
  const result = await request("/auth/register", { method: "POST", body: JSON.stringify({ name, email, password }) });
  localStorage.setItem("jf-access-token", result.access_token);
  return result.user as AuthUser;
}
export async function signIn(email: string, password: string) {
  const result = await request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  localStorage.setItem("jf-access-token", result.access_token);
  return result.user as AuthUser;
}
export async function currentUser() {
  const result = await request("/auth/me");
  return result.user as AuthUser;
}
export async function checkAdmin() {
  await request("/auth/admin");
}
export async function listUsers() {
  const result = await request("/auth/admin/users");
  return result.users as AuthUser[];
}
export async function listProducts() {
  const result = await request("/products");
  return result.products as Product[];
}
export async function createCatalogProduct(product: Product) {
  const result = await request("/products", { method: "POST", body: JSON.stringify(product) });
  return result.product as Product;
}
export async function updateCatalogProduct(product: Product) {
  const result = await request("/products/" + encodeURIComponent(product.id), {
    method: "PATCH",
    body: JSON.stringify(product),
  });
  return result.product as Product;
}
export async function deleteCatalogProduct(id: string) {
  await request("/products/" + encodeURIComponent(id), { method: "DELETE" });
}
export async function uploadProductImage(file: File) {
  const form = new FormData();
  form.append("image", file);
  const headers = new Headers();
  if (token()) headers.set("Authorization", "Bearer " + token());
  const response = await fetch(apiBase + "/products/upload-image", {
    method: "POST",
    headers,
    body: form,
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "The image could not be uploaded.");
  return payload.image_url as string;
}
export async function getStorefrontSettings() {
  const result = await request("/storefront/settings");
  return result as { hero_image_url: string | null };
}
export async function saveStorefrontHeroImage(imageUrl: string) {
  const result = await request("/admin/storefront-settings/hero-image", {
    method: "PUT",
    body: JSON.stringify({ image_url: imageUrl }),
  });
  return result.hero_image_url as string;
}
export function signOut() { localStorage.removeItem("jf-access-token"); localStorage.removeItem("jf-customer"); }
