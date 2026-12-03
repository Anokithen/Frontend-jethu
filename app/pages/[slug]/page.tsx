import { InformationContent } from "@/components/store/information-page";

export default async function InformationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <InformationContent slug={slug} />;
}
