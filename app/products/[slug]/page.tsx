import Storefront from "@/components/store/storefront";
import { decodeProductSlug } from "@/lib/catalog";
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Storefront productSlug={decodeProductSlug(slug)} />;
}
