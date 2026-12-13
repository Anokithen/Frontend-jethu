"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useStore } from "./store-context";

const shopAddress = "No. 24, Kalikovil Road, Kurumankadu, Vavuniya, Sri Lanka";
const shopMapUrl = `https://maps.google.com/?q=${encodeURIComponent(shopAddress)}`;
const shopPhones = [
  { number: "077 026 8143", href: "tel:+94770268143" },
  { number: "074 282 2901", href: "tel:+94742822901" },
];

const copy: Record<string, { title: string; body: ReactNode; deliveryBody?: string; requiresDelivery?: boolean }> = {
  "instagram": { title: "INSTAGRAM", body: "Our verified Instagram page will be linked here when it is confirmed. For now, visit Contact Us for support updates." },
  "facebook": { title: "FACEBOOK", body: "Our verified Facebook page will be linked here when it is confirmed. For now, visit Contact Us for support updates." },
  "tiktok": { title: "TIKTOK", body: "Our verified TikTok page will be linked here when it is confirmed. For now, visit Contact Us for support updates." },
  "about-us": {
    title: "About Us – Jethu Fashion",
    body: <>
      <p>Welcome to <strong>Jethu Fashion</strong>, one of the best fashion and clothing stores in Vavuniya, Sri Lanka! We offer a wide collection of stylish, trendy, and high-quality clothing for everyone, regardless of age or gender. From everyday casual wear to fashionable outfits for special occasions, we aim to bring you the latest styles at affordable prices. At Jethu Fashion, customer satisfaction, quality, and style are our top priorities. Visit us and discover the perfect outfit that matches your style!</p>
      <p><strong>Our Location:</strong><br/><a className="underline underline-offset-4" href={shopMapUrl} target="_blank" rel="noopener noreferrer">{shopAddress}.</a></p>
      <p>
        <strong><Link className="underline underline-offset-4" href="/pages/contact-us">Contact Us</Link>:</strong><br/>
        {shopPhones.map(({ number, href }, index) => <span key={href}>{index > 0 && <br/>}<a className="underline underline-offset-4" href={href}>{number}</a></span>)}
      </p>
    </>,
  },
  "contact-us": {
    title: "Contact Us",
    body: <div className="contact-details">
      <section className="contact-card">
        <h2>Call us</h2>
        <ul className="contact-numbers">
          {shopPhones.map(({ number, href }) => <li key={href}><a className="button outline" href={href} aria-label={`Call ${number}`}>{number}</a></li>)}
        </ul>
      </section>
      <section className="contact-card">
        <h2>Visit our shop</h2>
        <address><strong>Jethu Fashion</strong><br/>{shopAddress}</address>
        <a className="button outline" href={shopMapUrl} target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
      </section>
    </div>,
  },
  "faqs": { title: "FREQUENTLY ASKED QUESTIONS", body: "Sizing, garment care and exchange information will be published here once confirmed by the business.", deliveryBody: "Order, delivery, payment, sizing and exchange information will be published here once confirmed by the business." },
  "size-guide": { title: "SIZE GUIDE", body: "Garment-specific measurements are being prepared. Please use the available product size selector and contact customer care before ordering if you need fit guidance. No unverified measurements are shown." },
  "delivery-information": { title: "DELIVERY INFORMATION", body: "Island-wide delivery options and charges will be displayed at checkout once the delivery service and rates are configured.", requiresDelivery: true },
  "returns-and-exchanges": { title: "RETURNS & EXCHANGES", body: "The exchange and return policy is awaiting confirmation from the business. Please review the final policy before completing a live purchase." },
  "privacy-policy": { title: "PRIVACY POLICY", body: "Editable policy placeholder. The business must add its confirmed data handling, retention, and customer rights terms before launch." },
  "terms-and-conditions": { title: "TERMS & CONDITIONS", body: "Editable policy placeholder. The business must add its confirmed terms and conditions before launch.", deliveryBody: "Editable policy placeholder. The business must add its confirmed sale, payment, delivery, and cancellation terms before launch." },
  "track-order": { title: "TRACK YOUR ORDER", body: "Order tracking will be available when order management and delivery integrations are configured.", requiresDelivery: true },
  "order-tracking": { title: "TRACK YOUR ORDER", body: "Order tracking will be available when order management and delivery integrations are configured.", requiresDelivery: true },
};

export function InformationContent({ slug }: { slug: string }) {
  const { deliveryDetailsEnabled } = useStore();
  const page = copy[slug] ?? { title: "JETHU FASHION", body: "This information page is being prepared." };
  const unavailable = page.requiresDelivery && !deliveryDetailsEnabled;
  const body = unavailable
    ? "This information is currently unavailable. Please check back later or contact customer care."
    : deliveryDetailsEnabled ? page.deliveryBody ?? page.body : page.body;
  return <>
    <header className="site-header info-header"><Link className="wordmark" href="/">JETHU <span>FASHION</span></Link><Link href="/collections/new-in">SHOP NEW IN</Link></header>
    <main className="page-shell info-page"><p className="eyebrow">JETHU FASHION · SRI LANKA</p>
      <h1>{unavailable ? "INFORMATION CURRENTLY UNAVAILABLE" : page.title}</h1>
      {typeof body === "string" ? <p>{body}</p> : body}
      <Link className="button dark" href="/">BACK TO HOME</Link>
    </main>
  </>;
}
