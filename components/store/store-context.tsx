"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { products as demoProducts, type Product } from "@/lib/catalog";
import { getAccessToken, getStorefrontSettings, getWishlist, listProducts, saveWishlist, syncCartInvoice } from "@/lib/auth";
import { checkoutLine, type CheckoutLine, type Invoice } from "@/lib/invoices";
import type { SeasonalEffectMode } from "@/lib/seasonal-effects";
import { isProduct, readStoredArray } from "@/lib/store-data";

type CartLine = { product: Product; size: string; quantity: number };
export const DEFAULT_HERO_IMAGE_URL = "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1300&q=90";
type StoreContextValue = {
  cart: CartLine[]; wishlist: string[]; catalog: Product[]; catalogLoading: boolean; catalogError: string;
  refreshCatalog: () => void; wishlistError: string; retryWishlist: () => void;
  cartInvoice: Invoice | null; cartInvoiceError: string; cartInvoiceSignedIn: boolean; retryCartInvoice: () => void;
  heroImageUrls: string[]; setHeroImageUrls: React.Dispatch<React.SetStateAction<string[]>>;
  pricesCheckoutEnabled: boolean; deliveryDetailsEnabled: boolean; settingsLoaded: boolean;
  setPricesCheckoutEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  seasonalEffect: SeasonalEffectMode; setSeasonalEffect: (mode: SeasonalEffectMode) => void;
  addProduct: (product: Product) => void; updateProduct: (product: Product) => void; deleteProduct: (id: string) => void;
  add: (product: Product, size: string) => void; remove: (id: string, size?: string) => void;
  setQuantity: (id: string, size: string, quantity: number) => void; toggleWish: (id: string) => void;
};
const StoreContext = createContext<StoreContextValue | null>(null);
const isCartLine = (value: unknown): value is CartLine => {
  if (!value || typeof value !== "object") return false;
  const line = value as CartLine;
  return isProduct(line.product) && typeof line.size === "string" && Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 99;
};
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<Product[]>(demoProducts);
  const [ready, setReady] = useState(false);
  const pathname = usePathname();
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [catalogRevision, setCatalogRevision] = useState(0);
  const catalogMutation = useRef(0);
  const refreshCatalog = useCallback(() => setCatalogRevision(revision => revision + 1), []);
  const [heroImageUrls, updateHeroImageUrls] = useState<string[]>([]);
  const [pricesCheckoutEnabled, updatePricesCheckoutEnabled] = useState(true);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [seasonalEffect, updateSeasonalEffect] = useState<SeasonalEffectMode>("off");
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
  const setSeasonalEffect = useCallback((mode: SeasonalEffectMode) => {
    settingsRevision.current += 1;
    updateSeasonalEffect(mode);
  }, []);
  const [cartToast, setCartToast] = useState(false);
  const cartToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wishlistSnapshot = useRef<string[]>([]);
  const wishlistRevision = useRef(0);
  const wishlistDirty = useRef(false);
  const wishlistSave = useRef<Promise<void>>(Promise.resolve());
  const [wishlistError, setWishlistError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setCart(readStoredArray("jf-cart", isCartLine));
      if (!getAccessToken()) {
        const saved = readStoredArray("jf-wishlist", (value): value is string => typeof value === "string");
        wishlistSnapshot.current = saved;
        setWishlist(saved);
      }
      if (catalogMutation.current === 0) setCatalog(readStoredArray("jf-products", isProduct, demoProducts));
      setReady(true);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    let latestRequest = 0;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      const requestId = ++latestRequest;
      const revision = catalogMutation.current;
      setCatalogError("");
      if (!navigator.onLine) {
        setCatalogLoading(false);
        setCatalogError("You are offline. Reconnect to load the catalogue.");
        return;
      }
      setCatalogLoading(true);
      listProducts().then(remoteProducts => {
        if (!active || requestId !== latestRequest) return;
        // Live catalogue is authoritative; never mix demo products into it.
        if (revision === catalogMutation.current) setCatalog(remoteProducts);
        setCatalogLoading(false);
      }).catch(() => {
        if (!active || requestId !== latestRequest) return;
        setCatalogError("We couldn't load the catalogue. Please try again.");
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
        if (!active || requestId !== latestRequest || revision !== settingsRevision.current) return;
        updateHeroImageUrls(settings.hero_image_urls);
        updatePricesCheckoutEnabled(settings.prices_checkout_enabled !== false);
        updateSeasonalEffect(settings.seasonal_effect);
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

  const persistWishlist = useCallback((ids: string[]) => {
    const owner = getAccessToken();
    if (!owner) return;
    const revision = wishlistRevision.current;
    const items = ids.map(id => catalog.find(product => product.id === id)).filter((item): item is Product => !!item);
    setWishlistError("");
    // Serialize writes so a slow earlier request cannot undo a later toggle.
    wishlistSave.current = wishlistSave.current.then(async () => {
      if (getAccessToken() !== owner) return;
      await saveWishlist(items);
      if (getAccessToken() === owner && revision === wishlistRevision.current) wishlistDirty.current = false;
    }).catch(() => {
      if (getAccessToken() === owner && revision === wishlistRevision.current) setWishlistError("Your wishlist changes haven't synced. Please try again.");
    });
  }, [catalog]);
  const retryWishlist = useCallback(() => persistWishlist(wishlistSnapshot.current), [persistWishlist]);
  useEffect(() => {
    let active = true;
    const sync = () => {
      const owner = getAccessToken();
      if (!navigator.onLine || !owner) return;
      if (wishlistDirty.current) { retryWishlist(); return; }
      const revision = wishlistRevision.current;
      getWishlist().then(items => {
        if (!active || getAccessToken() !== owner || revision !== wishlistRevision.current) return;
        const ids = items.map(item => String(item.id));
        wishlistSnapshot.current = ids;
        setWishlist(ids);
      }).catch(() => {});
    };
    const sessionChanged = () => {
      wishlistRevision.current += 1;
      wishlistDirty.current = false;
      wishlistSnapshot.current = [];
      setWishlist([]);
      setWishlistError("");
      sync();
    };
    window.addEventListener("jf-session-change", sessionChanged);
    window.addEventListener("online", sync);
    sync();
    return () => {
      active = false;
      window.removeEventListener("jf-session-change", sessionChanged);
      window.removeEventListener("online", sync);
    };
  }, [retryWishlist]);
  const currentCart = useMemo(() => {
    const productsById = new Map(catalog.map(product => [product.id, product]));
    return cart.map(line => ({ ...line, product: productsById.get(line.product.id) ?? line.product }));
  }, [cart, catalog]);
  const [invoiceSession, setInvoiceSession] = useState("");
  const [invoiceRevision, setInvoiceRevision] = useState(0);
  const [invoiceResult, setInvoiceResult] = useState<{ owner: string; key: string; invoice: Invoice | null; error: string } | null>(null);
  const syncedCartOwner = useRef("");
  const cartKey = JSON.stringify(currentCart.map(checkoutLine));
  const retryCartInvoice = useCallback(() => setInvoiceRevision(revision => revision + 1), []);
  useEffect(() => {
    const readSession = () => setInvoiceSession(getAccessToken());
    readSession();
    window.addEventListener("jf-session-change", readSession);
    window.addEventListener("storage", readSession);
    window.addEventListener("online", retryCartInvoice);
    return () => {
      window.removeEventListener("jf-session-change", readSession);
      window.removeEventListener("storage", readSession);
      window.removeEventListener("online", retryCartInvoice);
    };
  }, [retryCartInvoice]);
  useEffect(() => {
    if (!ready || !invoiceSession || catalogLoading || !settingsLoaded) return;
    const lines = JSON.parse(cartKey) as CheckoutLine[];
    if (lines.length ? !pricesCheckoutEnabled || !!catalogError : syncedCartOwner.current !== invoiceSession) return;
    let active = true;
    const timeout = setTimeout(() => {
      if (getAccessToken() !== invoiceSession) return;
      if (lines.length) syncedCartOwner.current = invoiceSession;
      syncCartInvoice(lines).then(invoice => {
        if (active) setInvoiceResult({ owner: invoiceSession, key: cartKey, invoice, error: "" });
      }).catch(error => {
        if (active) setInvoiceResult({ owner: invoiceSession, key: cartKey, invoice: null, error: error instanceof Error ? error.message : "Could not sync your cart invoice." });
      });
    }, 250);
    return () => { active = false; clearTimeout(timeout); };
  }, [ready, cartKey, invoiceSession, invoiceRevision, catalogLoading, catalogError, settingsLoaded, pricesCheckoutEnabled]);
  const matchingInvoice = invoiceResult?.owner === invoiceSession && invoiceResult.key === cartKey ? invoiceResult : null;
  useEffect(() => { if (ready) { try { localStorage.setItem("jf-cart", JSON.stringify(currentCart)); } catch {} } }, [currentCart, ready]);
  useEffect(() => { if (ready) { try { localStorage.setItem("jf-wishlist", JSON.stringify(wishlist)); } catch {} } }, [wishlist, ready]);
  useEffect(() => { if (ready) { try { localStorage.setItem("jf-products", JSON.stringify(catalog)); } catch {} } }, [catalog, ready]);
  useEffect(() => () => { if (cartToastTimer.current) clearTimeout(cartToastTimer.current); }, []);

  const value = useMemo<StoreContextValue>(() => ({
    cart: currentCart, wishlist, catalog, catalogLoading, catalogError, refreshCatalog, wishlistError, retryWishlist,
    cartInvoice: matchingInvoice?.invoice ?? null, cartInvoiceError: matchingInvoice?.error ?? "",
    cartInvoiceSignedIn: Boolean(invoiceSession), retryCartInvoice,
    heroImageUrls, setHeroImageUrls, settingsLoaded,
    seasonalEffect, setSeasonalEffect,
    pricesCheckoutEnabled: settingsLoaded && pricesCheckoutEnabled,
    deliveryDetailsEnabled: settingsLoaded && pricesCheckoutEnabled, setPricesCheckoutEnabled,
    addProduct: product => { catalogMutation.current += 1; setCatalog(old => [...old.filter(p => p.id !== product.id), product]); },
    updateProduct: product => { catalogMutation.current += 1; setCatalog(old => old.map(p => p.id === product.id ? product : p)); },
    deleteProduct: id => { catalogMutation.current += 1; setCatalog(old => old.filter(p => p.id !== id)); },
    add: (product, size) => {
      if (!product.sizes.includes(size)) return;
      setCart(old => {
        const line = old.find(item => item.product.id === product.id && item.size === size);
        return line ? old.map(item => item === line ? { ...item, quantity: Math.min(99, item.quantity + 1) } : item) : [...old, { product, size, quantity: 1 }];
      });
      setCartToast(true);
      if (cartToastTimer.current) clearTimeout(cartToastTimer.current);
      cartToastTimer.current = setTimeout(() => setCartToast(false), 2200);
    },
    remove: (id, size) => setCart(old => old.filter(line => line.product.id !== id || (size !== undefined && line.size !== size))),
    setQuantity: (id, size, quantity) => {
      if (!Number.isInteger(quantity)) return;
      setCart(old => old.map(line => line.product.id === id && line.size === size ? { ...line, quantity: Math.min(99, quantity) } : line).filter(line => line.quantity > 0));
    },
    toggleWish: id => {
      const current = wishlistSnapshot.current;
      const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id];
      wishlistSnapshot.current = next;
      wishlistRevision.current += 1;
      wishlistDirty.current = true;
      setWishlist(next);
      persistWishlist(next);
    },
  }), [currentCart, wishlist, catalog, catalogLoading, catalogError, refreshCatalog, wishlistError, retryWishlist, matchingInvoice, invoiceSession, retryCartInvoice, heroImageUrls, setHeroImageUrls, settingsLoaded, pricesCheckoutEnabled, setPricesCheckoutEnabled, seasonalEffect, setSeasonalEffect, persistWishlist]);
  return <StoreContext.Provider value={value}>{children}{cartToast && <div className="cart-toast" role="status" aria-live="polite"><span aria-hidden="true">✓</span>Added to cart</div>}</StoreContext.Provider>;
}
export function useStore() { const value = useContext(StoreContext); if (!value) throw new Error("StoreProvider is missing"); return value; }
