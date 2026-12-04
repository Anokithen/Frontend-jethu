"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { products as demoProducts, type Product } from "@/lib/catalog";
import { getStorefrontSettings, getWishlist, listProducts, saveWishlist } from "@/lib/auth";

type CartLine = { product: Product; size: string; quantity: number };
export const DEFAULT_HERO_IMAGE_URL = "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1300&q=90";
type StoreContextValue = { cart: CartLine[]; wishlist: string[]; catalog: Product[]; catalogLoading: boolean; catalogError: string; refreshCatalog: () => void; heroImageUrls: string[]; setHeroImageUrls: React.Dispatch<React.SetStateAction<string[]>>; pricesCheckoutEnabled: boolean; deliveryDetailsEnabled: boolean; setPricesCheckoutEnabled: React.Dispatch<React.SetStateAction<boolean>>; addProduct: (product: Product) => void; updateProduct: (product: Product) => void; deleteProduct: (id: string) => void; add: (product: Product, size: string) => void; remove: (id: string, size?: string) => void; setQuantity: (id: string, size: string, quantity: number) => void; toggleWish: (id: string) => void };
const StoreContext = createContext<StoreContextValue | null>(null);
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>([]); const [wishlist, setWishlist] = useState<string[]>([]); const [catalog, setCatalog] = useState<Product[]>(demoProducts); const [ready, setReady] = useState(false);
  const pathname = usePathname();
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [catalogRevision, setCatalogRevision] = useState(0);
  const refreshCatalog = useCallback(() => setCatalogRevision(revision => revision + 1), []);
  const [heroImageUrls, updateHeroImageUrls] = useState<string[]>([]);
  const [pricesCheckoutEnabled, updatePricesCheckoutEnabled] = useState(true);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const settingsRevision = useRef(0);
  const setHeroImageUrls = useCallback<React.Dispatch<React.SetStateAction<string[]>>>(value => {
    settingsRevision.current += 1;
    updateHeroImageUrls(value);
  }, []);
  const setPricesCheckoutEnabled = useCallback<React.Dispatch<React.SetStateAction<boolean>>>(value => {
    settingsRevision.current += 1;
    updatePricesCheckoutEnabled(value);
    setSettingsLoaded(true);
  }, []);
  const [cartToast, setCartToast] = useState(false); const cartToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    try {
      setCart(JSON.parse(localStorage.getItem("jf-cart") || "[]"));
      setWishlist(JSON.parse(localStorage.getItem("jf-wishlist") || "[]"));
      setCatalog(JSON.parse(localStorage.getItem("jf-products") || "null") || demoProducts);
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    let active = true;
    let latestRequest = 0;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      const requestId = ++latestRequest;
      setCatalogError("");
      if (!navigator.onLine) {
        setCatalogLoading(false);
        setCatalogError("You are offline. Reconnect to load this product.");
        return;
      }
      setCatalogLoading(true);
      listProducts().then(remoteProducts => {
        if (!active || requestId !== latestRequest) return;
        setCatalog(current => {
          const remoteIds = new Set(remoteProducts.map(product => product.id));
          const productsById = new Map<string, Product>(current.filter(product => !product.id.startsWith("p-") || remoteIds.has(product.id)).map(product => [product.id, product] as const));
          remoteProducts.forEach(product => productsById.set(product.id, product));
          return [...productsById.values()];
        });
        setCatalogLoading(false);
      }).catch(() => {
        if (!active || requestId !== latestRequest) return;
        setCatalogError("We couldn't load this product. Please try again.");
        setCatalogLoading(false);
      });
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname, catalogRevision]);
  useEffect(() => {
    let active = true;
    let latestRequest = 0;
    const refreshSettings = () => {
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      const requestId = ++latestRequest;
      const revision = settingsRevision.current;
      getStorefrontSettings().then(settings => {
        // A delayed read must never undo a successful admin publish.
        if (!active || requestId !== latestRequest || revision !== settingsRevision.current) return;
        updateHeroImageUrls(settings.hero_image_urls);
        updatePricesCheckoutEnabled(settings.prices_checkout_enabled !== false);
        setSettingsLoaded(true);
      }).catch(() => {});
    };
    refreshSettings();
    window.addEventListener("focus", refreshSettings);
    window.addEventListener("online", refreshSettings);
    document.addEventListener("visibilitychange", refreshSettings);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshSettings);
      window.removeEventListener("online", refreshSettings);
      document.removeEventListener("visibilitychange", refreshSettings);
    };
  }, [pathname]);
  useEffect(() => {
    const sync = () => {
      if (!navigator.onLine || !localStorage.getItem("jf-access-token")) return;
      getWishlist().then(items => setWishlist(items.map(item => String(item.id)))).catch(() => {});
    };
    window.addEventListener("jf-session-change", sync);
    window.addEventListener("online", sync);
    sync();
    return () => { window.removeEventListener("jf-session-change", sync); window.removeEventListener("online", sync); };
  }, []);
  useEffect(() => { if (ready) { try { localStorage.setItem("jf-cart", JSON.stringify(cart)); } catch {} } }, [cart, ready]);
  useEffect(() => { if (ready) { try { localStorage.setItem("jf-wishlist", JSON.stringify(wishlist)); } catch {} } }, [wishlist, ready]);
  useEffect(() => { if (ready) { try { localStorage.setItem("jf-products", JSON.stringify(catalog)); } catch {} } }, [catalog, ready]);
  useEffect(() => () => { if (cartToastTimer.current) clearTimeout(cartToastTimer.current); }, []);
  const value = useMemo(() => ({ cart, wishlist, catalog, catalogLoading, catalogError, refreshCatalog, heroImageUrls, setHeroImageUrls, pricesCheckoutEnabled, deliveryDetailsEnabled: settingsLoaded && pricesCheckoutEnabled, setPricesCheckoutEnabled, addProduct: (product: Product) => setCatalog(old => [...old.filter(p => p.id !== product.id), product]), updateProduct: (product: Product) => setCatalog(old => old.map(p => p.id === product.id ? product : p)), deleteProduct: (id: string) => setCatalog(old => old.filter(p => p.id !== id)), add: (product: Product, size: string) => { setCart(old => { const line = old.find(item => item.product.id === product.id && item.size === size); return line ? old.map(item => item === line ? { ...item, quantity: item.quantity + 1 } : item) : [...old, { product, size, quantity: 1 }]; }); setCartToast(true); if (cartToastTimer.current) clearTimeout(cartToastTimer.current); cartToastTimer.current = setTimeout(() => setCartToast(false), 2200); }, remove: (id: string, size?: string) => setCart(old => old.filter(line => line.product.id !== id || (size && line.size !== size))), setQuantity: (id: string, size: string, quantity: number) => setCart(old => old.map(line => line.product.id === id && line.size === size ? { ...line, quantity } : line).filter(line => line.quantity > 0)), toggleWish: (id: string) => setWishlist(old => { const next = old.includes(id) ? old.filter(item => item !== id) : [...old, id]; if (localStorage.getItem("jf-access-token")) { const products = next.map(productId => catalog.find(product => product.id === productId)).filter((product): product is Product => !!product); void saveWishlist(products).catch(() => {}); } return next; }) }), [cart, wishlist, catalog, catalogLoading, catalogError, refreshCatalog, heroImageUrls, pricesCheckoutEnabled, settingsLoaded, setHeroImageUrls, setPricesCheckoutEnabled]);
  return <StoreContext.Provider value={value}>{children}{cartToast && <div className="cart-toast" role="status" aria-live="polite"><span aria-hidden="true">✓</span>Added to cart</div>}</StoreContext.Provider>;
}
export function useStore() { const value = useContext(StoreContext); if (!value) throw new Error("StoreProvider is missing"); return value; }
