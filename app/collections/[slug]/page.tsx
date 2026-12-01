import Storefront from "@/components/store/storefront";
export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Storefront collection={slug} />;
}
