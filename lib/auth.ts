import type { Product } from "@/lib/catalog";
import { heroVideoPoster } from "@/lib/hero-image";
import { isSeasonalEffectMode, type SeasonalEffectMode } from "@/lib/seasonal-effects";
import type { CheckoutLine, Invoice, InvoiceSummary, PurchaseMethod } from "@/lib/invoices";

export type AuthUser = { id: number; name: string; email: string; phone?: string | null; role: "customer" | "admin"; is_banned?: boolean; created_at?: string };
const configuredApiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
const apiBase = configuredApiBase || (process.env.NODE_ENV === "development" ? "http://localhost:5000/api/v1" : "");

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
    this.name = "ApiError";
  }
}

function apiUrl(path: string) {
  if (!apiBase) {
    throw new Error("The API URL is not configured. Set NEXT_PUBLIC_API_BASE_URL in the deployment environment and rebuild.");
  }

  let url: URL;
  try {
    url = new URL(apiBase);
  } catch {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must be a full URL such as https://your-api.up.railway.app/api/v1.");
  }

  if (url.protocol !== "https:" && !(process.env.NODE_ENV === "development" && url.protocol === "http:")) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must use HTTPS in deployed environments.");
  }
  if (url.pathname.replace(/\/$/, "") !== "/api/v1" || url.search || url.hash || url.username || url.password) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must point to the API version root, ending in /api/v1, without credentials or query parameters.");
  }

  return `${url.origin}/api/v1${path}`;
}

export function getAccessToken() { try { return typeof window === "undefined" ? "" : localStorage.getItem("jf-access-token") || ""; } catch { return ""; } }
async function request(path: string, options: RequestInit = {}, timeoutMs = 20000) {
  const headers = new Headers(options.headers);
  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const accessToken = getAccessToken();
  if (accessToken) headers.set("Authorization", "Bearer " + accessToken);
  const url = apiUrl(path);
  let response: Response;
  let payload;
  try {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = options.signal ? AbortSignal.any([options.signal, timeoutSignal]) : timeoutSignal;
    response = await fetch(url, { ...options, headers, cache: "no-store", signal });
    payload = await response.json().catch(error => {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw error;
      return {};
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new Error("The server took too long to respond. Please check your connection and try again.");
    }
    if (error instanceof TypeError) {
      throw new Error(`Could not reach the API at ${url}. Check that the Railway service is online and that FRONTEND_ORIGINS on Railway includes this site's exact origin (${window.location.origin}). Also confirm the Vercel NEXT_PUBLIC_API_BASE_URL points to the Railway domain.`);
    }
    throw error;
  }
  if (!response.ok) throw new ApiError(payload.error || payload.msg || "The service could not complete the request.", response.status, payload.error_code);
  return payload;
}

export async function signUp(name: string, email: string, phone: string, password: string) {
  const result = await request("/auth/register", { method: "POST", body: JSON.stringify({ name, email, phone, password }) });
  localStorage.setItem("jf-access-token", result.access_token);
  window.dispatchEvent(new Event("jf-session-change"));
  return result.user as AuthUser;
}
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
export async function getMyOrders() { const result=await request("/auth/orders"); return result.orders as {id:string;total:number;created:string;status:string;method?:PurchaseMethod;lines:{name:string;category?:string;size?:string;quantity:number;price:number}[]}[]; }

let invoiceWrites: Promise<unknown> = Promise.resolve();
function writeInvoice(path: string, method: "POST" | "PUT", body: object): Promise<Invoice | null> {
  const token = getAccessToken();
  const next = invoiceWrites.then(async () => {
    if (!token || token !== getAccessToken()) throw new ApiError("Sign in to continue.", 401);
    const result = await request(path, { method, body: JSON.stringify(body) });
    return result.invoice as Invoice | null;
  });
  invoiceWrites = next.catch(() => {});
  return next;
}

export function syncCartInvoice(lines: CheckoutLine[]) {
  return writeInvoice("/auth/cart-invoice", "PUT", { lines });
}

export async function submitCheckout(details: { lines: CheckoutLine[]; method: PurchaseMethod; phone: string; address?: string; requestId: string }) {
  const invoice = await writeInvoice("/auth/checkout", "POST", details);
  if (!invoice?.id) throw new Error("Checkout did not return your invoice. Please retry.");
  return invoice;
}

export async function getInvoice(id: string, admin = false) {
  const result = await request(`/${admin ? "admin" : "auth"}/invoices/${encodeURIComponent(id)}`);
  return result.invoice as Invoice;
}

export async function listAdminInvoices(page: number) {
  const result = await request(`/admin/invoices?page=${page}`);
  return result as { invoices: InvoiceSummary[]; pages: number };
}
export async function listProducts() {
  const result = await request("/products");
  return result.products as Product[];
}
export async function createCatalogProduct(product: Omit<Product, "id">) {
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
export async function uploadProductImage(file: File, signal?: AbortSignal) {
  const form = new FormData();
  form.append("image", file);
  const payload = await request("/products/upload-image", { method: "POST", body: form, signal }, 45000);
  if (typeof payload.image_url !== "string" || !payload.image_url.startsWith("https://res.cloudinary.com/")) {
    throw new Error("The upload did not return a valid Cloudinary image URL. Please try again.");
  }
  return payload.image_url;
}
export async function uploadHomepageVideo(file: File, signal?: AbortSignal) {
  const form = new FormData();
  form.append("video", file);
  const payload = await request("/admin/storefront-settings/hero-video", { method: "POST", body: form, signal }, 45000);
  if (typeof payload.video_url !== "string" || !heroVideoPoster(payload.video_url)) {
    throw new Error("The upload did not return a valid Cloudinary video URL. Please try again.");
  }
  return payload.video_url;
}
export async function getStorefrontSettings() {
  const result = await request("/storefront/settings");
  const images = Array.isArray(result.hero_image_urls) ? result.hero_image_urls : result.hero_image_url ? [result.hero_image_url] : [];
  return {
    ...result,
    hero_image_urls: images,
    hero_slide_urls: Array.isArray(result.hero_slide_urls) ? result.hero_slide_urls : images,
    seasonal_effect: isSeasonalEffectMode(result.seasonal_effect) ? result.seasonal_effect : "off",
  } as { hero_image_url: string | null; hero_image_urls: string[]; hero_slide_urls: string[]; prices_checkout_enabled: boolean; seasonal_effect: SeasonalEffectMode };
}
export async function savePricesCheckoutEnabled(enabled: boolean) {
  const result = await request("/admin/storefront-settings/prices-checkout", {
    method: "PUT",
    body: JSON.stringify({ enabled }),
  });
  return result.prices_checkout_enabled as boolean;
}
export async function saveSeasonalEffect(mode: SeasonalEffectMode): Promise<SeasonalEffectMode> {
  const result = await request("/admin/storefront-settings/seasonal-effect", {
    method: "PUT",
    body: JSON.stringify({ mode }),
  });
  if (result.seasonal_effect !== mode) throw new Error("The server did not confirm the selected seasonal effect.");
  return mode;
}
export async function saveStorefrontHeroImage(imageUrl: string, options: { operationId?: string; signal?: AbortSignal } = {}) {
  const result = await request("/admin/storefront-settings/hero-image", {
    method: "PUT",
    body: JSON.stringify({ image_url: imageUrl, operation_id: options.operationId }),
    signal: options.signal,
  });
  if (typeof result.hero_image_url !== "string" || result.hero_image_url !== imageUrl) {
    throw new Error("The server did not confirm the homepage image. Please try publishing again.");
  }
  return result.hero_image_url;
}
export async function cancelStorefrontHeroImage(operationId: string, signal?: AbortSignal) {
  const result = await request("/admin/storefront-settings/hero-image/cancel", {
    method: "POST",
    body: JSON.stringify({ operation_id: operationId }),
    signal,
  });
  if (result.cancelled !== true || !(result.hero_image_url === null || typeof result.hero_image_url === "string")) {
    throw new Error("The server did not confirm cancellation. Please try cancelling again.");
  }
  return result.hero_image_url as string | null;
}
export async function saveStorefrontHeroImages(slideUrls: string[], options: { operationId: string; signal?: AbortSignal }) {
  const result = await request("/admin/storefront-settings/hero-image", {
    method: "PUT",
    body: JSON.stringify({ image_urls: slideUrls, operation_id: options.operationId }),
    signal: options.signal,
  });
  const confirmed = result.hero_slide_urls ?? result.hero_image_urls;
  if (!Array.isArray(confirmed) || JSON.stringify(confirmed) !== JSON.stringify(slideUrls)) {
    throw new Error("The server did not confirm all homepage slides. Please try publishing again.");
  }
  return confirmed as string[];
}
export async function cancelStorefrontHeroImages(operationId: string, signal?: AbortSignal) {
  const result = await request("/admin/storefront-settings/hero-image/cancel", {
    method: "POST",
    body: JSON.stringify({ operation_id: operationId }),
    signal,
  });
  const restored = result.hero_slide_urls ?? result.hero_image_urls;
  if (result.cancelled !== true || !Array.isArray(restored) || !restored.every((url: unknown) => typeof url === "string")) {
    throw new Error("The server did not confirm slideshow cancellation. Please try cancelling again.");
  }
  return restored as string[];
}
export function signOut() { try { localStorage.removeItem("jf-access-token"); localStorage.removeItem("jf-customer"); localStorage.removeItem("jf-wishlist"); } finally { if(typeof window!=="undefined") window.dispatchEvent(new Event("jf-session-change")); } }
