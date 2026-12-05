import Storefront from "@/components/store/storefront";
import { notFound } from "next/navigation";
export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!["women", "men", "accessories", "kids", "new-in", "best-sellers", "sale", "wishlist", "bag", "checkout", "account", "admin"].includes(slug)) notFound();
  return <Storefront key={slug} collection={slug} />;
}
