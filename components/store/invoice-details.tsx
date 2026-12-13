"use client";

import { useEffect, useMemo, useState } from "react";
import { money } from "@/lib/catalog";
import { invoiceQrPayloads, invoiceStatuses, type Invoice } from "@/lib/invoices";
import styles from "./invoices.module.css";

function InvoiceQr({ invoice }: { invoice: Invoice }) {
  const payloads = useMemo(() => invoiceQrPayloads(invoice), [invoice]);
  const [generated, setGenerated] = useState<{ payloads: string[]; images: string[]; error?: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    import("qrcode").then(({ toDataURL }) => Promise.all(payloads.map(payload => toDataURL(payload, {
      errorCorrectionLevel: "M", scale: 6, margin: 4,
    })))).then(images => {
      if (active) setGenerated({ payloads, images });
    }).catch(() => {
      if (active) setGenerated({ payloads, images: [], error: true });
    });
    return () => { active = false; };
  }, [payloads]);

  if (generated?.payloads !== payloads) return <p role="status">Preparing invoice QR…</p>;
  if (generated.error) return <p role="alert">Could not render the QR. Use invoice reference {invoice.id} at the shop.</p>;
  return <div className={styles.codes}>
    {generated.images.map((url, index) => <figure key={url}>
      {/* PNG data URLs are generated locally and downloaded as-is. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={generated.images.length === 1 ? "Shop invoice QR code" : `Shop invoice QR code ${index + 1} of ${generated.images.length}`} />
      <figcaption><a className="button outline" href={url} download={`jethu-invoice-${invoice.id}-${index + 1}.png`}>
        {generated.images.length === 1 ? "Download QR" : `Download QR ${index + 1} of ${generated.images.length}`}
      </a></figcaption>
    </figure>)}
  </div>;
}

const call = (phone: string) => "tel:" + phone.replace(/[^+0-9]/g, "");

export function InvoiceDetails({ invoice }: { invoice: Invoice }) {
  const { id, shop, customer, method, status, lines, total } = invoice;
  return <section className={styles.details} aria-label="Invoice details">
    <div className={styles.invoiceHeader}>
      <div><p className="eyebrow">{invoiceStatuses[status]}</p><p>Invoice <strong>{id}</strong></p></div>
      <strong>{money(total)}</strong>
    </div>
    {status === "cart" && <p>Show this QR at the shop. It updates when your bag changes.</p>}
    {status === "awaiting_visit" && <p>Show this QR when you visit Jethu Fashion to pay for your items.</p>}
    {status === "pending_delivery" && <p>Payment is due in cash on delivery. The shop will confirm delivery charges by phone.</p>}
    {method === "in_store" && <InvoiceQr invoice={invoice}/>}
    <ul className={styles.lines} aria-label="Products">
      {lines.map(line => <li key={`${line.id}:${line.size}`}>
        <div>
          <strong>{line.name}</strong>
          <small>SKU {line.sku}{line.size ? ` · Size ${line.size}` : ""} · Qty {line.quantity}</small>
          <small>{line.discountPercent > 0 ? <><del>{money(line.regularPrice)}</del> · {line.discountPercent}% off · </> : "0% discount · "}{money(line.price)} each</small>
        </div>
        <strong>{money(line.price * line.quantity)}</strong>
      </li>)}
    </ul>
    <div className={styles.contacts}>
      <section><h2>Customer</h2><p>{customer.name}</p><a href={call(customer.phone)}>{customer.phone}</a>{customer.address && <p className={styles.address}>{customer.address}</p>}</section>
      <section><h2>Jethu Fashion</h2><p><a href={`https://maps.google.com/?q=${encodeURIComponent(shop.address)}`}>{shop.address}</a></p><a href={call(shop.phone)}>{shop.phone}</a></section>
    </div>
  </section>;
}
