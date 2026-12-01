"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { products as demoProducts, type Product } from "@/lib/catalog";

type CartLine = { product: Product; size: string; quantity: number };
type StoreContextValue = { cart: CartLine[]; wishlist: string[]; catalog: Product[]; addProduct: (product: Product) => void; updateProduct: (product: Product) => void; deleteProduct: (id: string) => void; add: (product: Product, size: string) => void; remove: (id: string, size?: string) => void; setQuantity: (id: string, size: string, quantity: number) => void; toggleWish: (id: string) => void };
const StoreContext = createContext<StoreContextValue | null>(null);
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>([]); const [wishlist, setWishlist] = useState<string[]>([]); const [catalog, setCatalog] = useState<Product[]>(demoProducts); const [ready, setReady] = useState(false);
  useEffect(() => { try { setCart(JSON.parse(localStorage.getItem("jf-cart") || "[]")); setWishlist(JSON.parse(localStorage.getItem("jf-wishlist") || "[]")); setCatalog(JSON.parse(localStorage.getItem("jf-products") || "null") || demoProducts); } catch {} setReady(true); }, []);
  useEffect(() => { if (ready) { localStorage.setItem("jf-cart", JSON.stringify(cart)); localStorage.setItem("jf-wishlist", JSON.stringify(wishlist)); localStorage.setItem("jf-products", JSON.stringify(catalog)); } }, [cart, wishlist, catalog, ready]);
  const value = useMemo(() => ({ cart, wishlist, catalog, addProduct: (product: Product) => setCatalog(old => [...old.filter(p => p.id !== product.id), product]), updateProduct: (product: Product) => setCatalog(old => old.map(p => p.id === product.id ? product : p)), deleteProduct: (id: string) => setCatalog(old => old.filter(p => p.id !== id)), add: (product: Product, size: string) => setCart(old => { const line = old.find(item => item.product.id === product.id && item.size === size); return line ? old.map(item => item === line ? { ...item, quantity: item.quantity + 1 } : item) : [...old, { product, size, quantity: 1 }]; }), remove: (id: string, size?: string) => setCart(old => old.filter(line => line.product.id !== id || (size && line.size !== size))), setQuantity: (id: string, size: string, quantity: number) => setCart(old => old.map(line => line.product.id === id && line.size === size ? { ...line, quantity } : line).filter(line => line.quantity > 0)), toggleWish: (id: string) => setWishlist(old => old.includes(id) ? old.filter(item => item !== id) : [...old, id]) }), [cart, wishlist, catalog]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
export function useStore() { const value = useContext(StoreContext); if (!value) throw new Error("StoreProvider is missing"); return value; }
