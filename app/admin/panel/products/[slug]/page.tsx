"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { checkAdmin } from "@/lib/auth";
import { ProductGallery } from "@/components/store/product-gallery";
import { decodeProductSlug, money } from "@/lib/catalog";
import { useStore } from "@/components/store/store-context";
import { effectivePrice } from "@/lib/store-data";

export default function AdminProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const { catalog, catalogLoading, catalogError, refreshCatalog } = useStore();
  const [access, setAccess] = useState("checking");
  useEffect(() => {
    let active = true;
    checkAdmin().then(() => { if (active) setAccess("allowed"); }).catch(() => { if (active) setAccess("denied"); });
    return () => { active = false; };
  }, []);
  const productSlug = decodeProductSlug(slug);
  const product = catalog.find(item => item.slug === productSlug);
  if (access === "checking") return <main className="page-shell"><p role="status">Checking admin access…</p></main>;
  if (access === "denied") return <main className="page-shell"><h1>Admin sign in required</h1><Link href="/login">Sign in</Link></main>;
  if (catalogLoading) return <main className="page-shell"><p role="status">Loading product…</p></main>;
  if (catalogError && !product) return <main className="page-shell"><p role="alert">{catalogError}</p><button onClick={refreshCatalog}>Try again</button></main>;
  return <main className="page-shell admin-product-page">
    <Link className="button outline" href="/admin/panel">← BACK TO ADMIN PANEL</Link>
    {!product ? <section className="profile-card"><h1>Product not found</h1><p>Return to the admin panel and select a product from the catalogue.</p></section> : <article className="admin-product-detail">
      <div className="admin-product-gallery"><ProductGallery key={product.id} product={product}/></div>
      <div><p className="eyebrow">{product.category} · PRODUCT CATALOGUE</p><h1>{product.name}</h1><p>{product.description}</p><dl><div><dt>SKU</dt><dd>{product.sku ?? "Not assigned"}</dd></div>{product.productType && <div><dt>Clothing type</dt><dd>{product.productType}</dd></div>}<div><dt>Regular price</dt><dd>{money(product.price)}</dd></div>{product.discountPercent ? <><div><dt>Discount</dt><dd>{product.discountPercent}%</dd></div><div><dt>Sale price</dt><dd>{money(effectivePrice(product))}</dd></div></> : null}<div><dt>Colour</dt><dd>{product.colorName}</dd></div><div><dt>Sizes</dt><dd>{product.sizes.join(", ")}</dd></div><div><dt>Material</dt><dd>{product.material}</dd></div><div><dt>Fit</dt><dd>{product.fit}</dd></div></dl><Link className="button dark" href="/admin/products">BACK TO PRODUCT CATALOGUE</Link></div>
    </article>}
  </main>;
}
