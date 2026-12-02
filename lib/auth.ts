import type { Product } from "@/lib/catalog";

export type AuthUser = { id: number; name: string; email: string; role: "customer" | "admin"; is_verified?: boolean; is_banned?: boolean; created_at?: string };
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
  return result as { status: string; email: string; expires_in_minutes: number };
}
export async function verifyEmail(email: string, code: string) { const result = await request("/auth/verification/confirm", { method: "POST", body: JSON.stringify({ email, code }) }); localStorage.setItem("jf-access-token", result.access_token); window.dispatchEvent(new Event("jf-session-change")); return result.user as AuthUser; }
export async function resendVerification(email: string) { return request("/auth/verification/resend", { method: "POST", body: JSON.stringify({ email }) }); }
export async function requestPasswordReset(email: string) { return request("/auth/password-reset/request", { method: "POST", body: JSON.stringify({ email }) }); }
export async function confirmPasswordReset(email: string, code: string, new_password: string) { return request("/auth/password-reset/confirm", { method: "POST", body: JSON.stringify({ email, code, new_password }) }); }
export async function signIn(email: string, password: string) {
  const result = await request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  localStorage.setItem("jf-access-token", result.access_token);
  window.dispatchEvent(new Event("jf-session-change"));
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
export async function listAdminOrders() { const result=await request("/auth/admin/orders"); return result.orders as {id:string;email:string;created:string;total:number;status:string;lines:{id:string;name:string;price:number;quantity:number;image:string}[]}[]; }
export async function getUserActivity(id: number) { return request(`/auth/admin/users/${id}/activity`) as Promise<{user: AuthUser; wishlist: Product[]; orders: {id:string;total:number;created:string;status:string;lines:{name:string;category?:string;size?:string;quantity:number;price:number}[]}[]}>; }
export async function setUserBanned(id:number, is_banned:boolean) { const result=await request(`/auth/admin/users/${id}/ban`,{method:"PATCH",body:JSON.stringify({is_banned})}); return result.user as AuthUser; }
export async function getWishlist() { const result=await request("/auth/wishlist"); return result.items as Product[]; }
export async function saveWishlist(items: Product[]) { await request("/auth/wishlist",{method:"PUT",body:JSON.stringify({items})}); }
export async function getMyOrders() { const result=await request("/auth/orders"); return result.orders as {id:string;total:number;created:string;status:string;lines:{name:string;category?:string;size?:string;quantity:number;price:number}[]}[]; }
export async function createOrder(lines:{id:string;name:string;price:number;quantity:number;image:string;category?:string;size?:string}[]) { const result=await request("/auth/orders",{method:"POST",body:JSON.stringify({lines})}); return result.order; }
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
export function signOut() { localStorage.removeItem("jf-access-token"); localStorage.removeItem("jf-customer"); if(typeof window!=="undefined") window.dispatchEvent(new Event("jf-session-change")); }
