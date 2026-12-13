"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, getInvoice, listAdminInvoices } from "@/lib/auth";
import { money } from "@/lib/catalog";
import { INVOICE_ID, invoiceStatuses, type Invoice, type InvoiceSummary } from "@/lib/invoices";
import { InvoiceDetails } from "./invoice-details";
import styles from "./invoices.module.css";

export function InvoicePage({ id, admin = false }: { id: string; admin?: boolean }) {
  const [result, setResult] = useState<{ invoice?: Invoice; error?: string; signIn?: boolean } | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!INVOICE_ID.test(id)) return;
    let active = true;
    getInvoice(id, admin).then(invoice => {
      if (active) setResult({ invoice });
    }).catch(error => {
      if (active) setResult({
        error: error instanceof Error ? error.message : "Could not load the invoice.",
        signIn: error instanceof ApiError && error.status === 401,
      });
    });
    return () => { active = false; };
  }, [id, admin, retry]);
  const path = admin ? "/admin/invoices/" : "/account/invoices/";
  return <main className="page-shell">
    <Link className="button outline" href={admin ? "/admin/invoices" : "/account"}>{admin ? "Back to invoices" : "Back to account"}</Link>
    <h1>Invoice</h1>
    {!INVOICE_ID.test(id) ? <p role="alert">Invalid invoice reference.</p> : !result ? <p role="status">Loading invoice…</p> : result.invoice ? <InvoiceDetails invoice={result.invoice}/> : <>
      <p role="alert">{result.error}</p>
      {result.signIn ? <Link className="button dark" href={`/login?next=${encodeURIComponent(path + id)}`}>Sign in</Link> :
        <button type="button" className="button outline" onClick={() => { setResult(null); setRetry(value => value + 1); }}>Try again</button>}
    </>}
  </main>;
}

export function AdminInvoices() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ invoices: InvoiceSummary[]; pages: number } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    listAdminInvoices(page).then(data => {
      if (!active) return;
      if (page > 1 && page > data.pages) { setPage(Math.max(1, data.pages)); return; }
      setResult(data);
    }).catch(failure => {
      if (active) setError(failure instanceof Error ? failure.message : "Could not load invoices.");
    });
    return () => { active = false; };
  }, [page, retry]);
  return <main className="page-shell">
    <Link className="button outline" href="/admin/panel">Back to admin panel</Link>
    <h1>Invoices</h1>
    <div className={styles.controls}><Link className="button dark" href="/admin/qr-scanner">Scan invoice QR</Link></div>
    {error ? <>
      <p role="alert">{error}</p>
      <div className={styles.controls}>
        <Link className="button outline" href="/login?next=%2Fadmin%2Finvoices">Sign in</Link>
        <button type="button" className="button outline" onClick={() => { setError(""); setRetry(value => value + 1); }}>Try again</button>
      </div>
    </> : !result ? <p role="status">Loading invoices…</p> : result.invoices.length ? <>
      <div className={styles.invoiceGrid}>{result.invoices.map(invoice => <Link key={invoice.id} href={`/admin/invoices/${invoice.id}`} className={styles.invoiceCard}>
        <small>{invoiceStatuses[invoice.status]}</small>
        <h2>{invoice.products.join(" · ")}</h2>
        <strong>{money(invoice.total)}</strong>
        <small>{new Date(invoice.created).toLocaleDateString("en-LK")} · {invoice.id}</small>
      </Link>)}</div>
      {result.pages > 1 && <nav className={styles.controls} aria-label="Invoice pages">
        <button type="button" className="button outline" disabled={page <= 1} onClick={() => { setResult(null); setPage(page - 1); }}>Previous</button>
        <span>Page {page} of {result.pages}</span>
        <button type="button" className="button outline" disabled={page >= result.pages} onClick={() => { setResult(null); setPage(page + 1); }}>Next</button>
      </nav>}
    </> : <p>No invoices yet.</p>}
  </main>;
}
