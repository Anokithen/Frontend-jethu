import Storefront from "@/components/store/storefront";
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Storefront productSlug={slug} />;
}
