"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ProductGallery } from "@/components/store/product-gallery";
import { money } from "@/lib/catalog";
import { useStore } from "@/components/store/store-context";

export default function AdminProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const { catalog } = useStore();
  const product = catalog.find(item => item.slug === slug);
  return <main className="page-shell admin-product-page">
    <Link className="button outline" href="/admin/panel">← BACK TO ADMIN PANEL</Link>
    {!product ? <section className="profile-card"><h1>Product not found</h1><p>Return to the admin panel and select a product from the catalogue.</p></section> : <article className="admin-product-detail">
      <div className="admin-product-gallery"><ProductGallery key={product.id} product={product}/></div>
      <div><p className="eyebrow">{product.category} · PRODUCT CATALOGUE</p><h1>{product.name}</h1><p>{product.description}</p><dl>{product.productType && <div><dt>Clothing type</dt><dd>{product.productType}</dd></div>}<div><dt>Price</dt><dd>{money(product.price)}</dd></div><div><dt>Colour</dt><dd>{product.colorName}</dd></div><div><dt>Sizes</dt><dd>{product.sizes.join(", ")}</dd></div><div><dt>Material</dt><dd>{product.material}</dd></div><div><dt>Fit</dt><dd>{product.fit}</dd></div></dl><Link className="button dark" href="/admin/panel">BACK TO PRODUCT CATALOGUE</Link></div>
    </article>}
  </main>;
}
