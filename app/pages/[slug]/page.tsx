import { InformationContent } from "@/components/store/information-page";
import { notFound } from "next/navigation";

export default async function InformationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!["about-us", "contact-us", "faqs", "size-guide", "delivery-information", "returns-and-exchanges", "privacy-policy", "terms-and-conditions", "track-order", "order-tracking", "instagram", "facebook", "tiktok"].includes(slug)) notFound();
  return <InformationContent slug={slug} />;
}
