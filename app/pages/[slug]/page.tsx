import Link from "next/link";
import Storefront from "@/components/store/storefront";

const copy: Record<string, { title: string; body: string }> = {
  "about-us": { title: "ABOUT JETHU FASHION", body: "Jethu Fashion is a Sri Lankan fashion concept built around considered everyday pieces. Our story and sourcing details will be added as they are confirmed." },
  "contact-us": { title: "CONTACT US", body: "Our customer care contact details are being configured. Please check back soon for verified support channels." },
  "faqs": { title: "FREQUENTLY ASKED QUESTIONS", body: "Order, delivery, payment, sizing and exchange information will be published here once confirmed by the business." },
  "size-guide": { title: "SIZE GUIDE", body: "Garment-specific measurements are being prepared. Please use the available product size selector and contact customer care before ordering if you need fit guidance. No unverified measurements are shown." },
  "delivery-information": { title: "DELIVERY INFORMATION", body: "Island-wide delivery options and charges will be displayed at checkout once the delivery service and rates are configured." },
  "returns-and-exchanges": { title: "RETURNS & EXCHANGES", body: "The exchange and return policy is awaiting confirmation from the business. Please review the final policy before completing a live purchase." },
  "privacy-policy": { title: "PRIVACY POLICY", body: "Editable policy placeholder. The business must add its confirmed data handling, retention, and customer rights terms before launch." },
  "terms-and-conditions": { title: "TERMS & CONDITIONS", body: "Editable policy placeholder. The business must add its confirmed sale, payment, delivery, and cancellation terms before launch." },
  "track-order": { title: "TRACK YOUR ORDER", body: "Order tracking will be available when order management and delivery integrations are configured." },
};

export default async function InformationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === "order-tracking") return <Storefront collection="order-tracking" />;
  const page = copy[slug] ?? { title: "JETHU FASHION", body: "This information page is being prepared." };
  return <><header className="site-header info-header"><Link className="wordmark" href="/">JETHU <span>FASHION</span></Link><Link href="/collections/new-in">SHOP NEW IN →</Link></header><main className="page-shell info-page"><p className="eyebrow">JETHU FASHION · SRI LANKA</p><h1>{page.title}</h1><p>{page.body}</p><Link className="button dark" href="/">BACK TO HOME</Link></main></>;
}
