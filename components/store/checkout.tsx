"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, currentUser, getAccessToken, signOut, submitCheckout, type AuthUser } from "@/lib/auth";
import { money } from "@/lib/catalog";
import { checkoutLine, type Invoice, type PurchaseMethod } from "@/lib/invoices";
import { normalizeMobile } from "@/lib/store-data";
import { useStore } from "./store-context";
import { InvoiceDetails } from "./invoice-details";
import styles from "./invoices.module.css";

export function Checkout() {
  const { cart, remove, catalogLoading, catalogError, refreshCatalog, pricesCheckoutEnabled, deliveryDetailsEnabled, settingsLoaded } = useStore();
  const [account, setAccount] = useState<AuthUser | null | undefined>(undefined);
  const [method, setMethod] = useState<PurchaseMethod>("in_store");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [message, setMessage] = useState("");
  const placing = useRef(false);
  const submission = useRef<{ key: string; id: string } | null>(null);
  const lines = cart.map(checkoutLine);
  const total = lines.reduce((sum, line) => sum + line.expectedPrice * line.quantity, 0);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      if (!getAccessToken()) { setAccount(null); return; }
      try {
        const user = await currentUser();
        if (active) { setAccount(user); setPhone(user.phone ?? ""); }
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) signOut();
        setAccount(null);
        setMessage(error instanceof Error ? error.message : "Could not check your account.");
      }
    });
    return () => { active = false; };
  }, []);

  async function place(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (placing.current || !account || !lines.length || catalogLoading || catalogError || !pricesCheckoutEnabled || !deliveryDetailsEnabled) return;
    const mobile = normalizeMobile(phone);
    if (!mobile) { setMessage("Enter a valid mobile phone number."); return; }
    const deliveryAddress = method === "cash_on_delivery" ? address.trim() : undefined;
    if (deliveryAddress !== undefined && deliveryAddress.length < 8) { setMessage("Enter your full delivery address."); return; }
    const details = { lines, method, phone: mobile, address: deliveryAddress };
    const key = JSON.stringify(details);
    if (submission.current?.key !== key) submission.current = { key, id: crypto.randomUUID() };
    placing.current = true;
    setBusy(true);
    setMessage("");
    try {
      const saved = await submitCheckout({ ...details, requestId: submission.current.id });
      lines.forEach(line => remove(line.id, line.size));
      setInvoice(saved);
    } catch (error) {
      if (error instanceof ApiError && error.code === "order_price_changed") refreshCatalog();
      setMessage(error instanceof Error ? error.message : "The invoice could not be saved.");
    } finally { placing.current = false; setBusy(false); }
  }

  if (account === undefined || !settingsLoaded) return <main className="page-shell"><p role="status">Checking your account…</p></main>;
  if (invoice) return <main className="page-shell"><h1>{invoice.method === "in_store" ? "Your shop invoice" : "COD order received"}</h1><InvoiceDetails invoice={invoice}/><Link className="button outline" href="/account">View account</Link></main>;
  if (!pricesCheckoutEnabled || !deliveryDetailsEnabled) return <main className="page-shell"><h1>Checkout is currently unavailable</h1><p>Please check back later.</p><Link href="/">Continue shopping</Link></main>;
  if (!account) return <main className="checkout-gate" aria-label="Sign in required to checkout">
    <section className="checkout-gate-card" aria-labelledby="checkout-gate-title">
      <p className="eyebrow">JETHU FASHION · CHECKOUT</p><h1 id="checkout-gate-title">Sign in to continue</h1>
      <p>Sign in or create an account to save your invoice.</p>{message && <p role="alert">{message}</p>}
      <div className="checkout-gate-actions">
        <Link className="button dark" href="/login?next=%2Fcollections%2Fcheckout">SIGN IN</Link>
        <Link className="button outline" href="/signup?next=%2Fcollections%2Fcheckout">SIGN UP</Link>
        <Link className="checkout-home-link" href="/collections/bag">BACK TO BAG</Link>
      </div>
    </section>
  </main>;
  return <main className="page-shell">
    <h1>CHECKOUT</h1>
    {lines.length ? <form className={styles.checkoutForm} onSubmit={place}>
      <fieldset disabled={busy}>
        <legend>Purchase method</legend>
        <label className={styles.radio}><input type="radio" name="method" checked={method === "in_store"} onChange={() => setMethod("in_store")}/> Pay in shop</label>
        <label className={styles.radio}><input type="radio" name="method" checked={method === "cash_on_delivery"} onChange={() => setMethod("cash_on_delivery")}/> Cash on delivery (COD)</label>
      </fieldset>
      <label>Mobile phone number<input type="tel" autoComplete="tel" required maxLength={20} value={phone} disabled={busy} onChange={event => setPhone(event.target.value)}/></label>
      {method === "cash_on_delivery" ? <>
        <label>Delivery address<textarea autoComplete="street-address" required minLength={8} maxLength={400} rows={3} value={address} disabled={busy} onChange={event => setAddress(event.target.value)}/></label>
        <p>The shop will call to confirm the delivery charge. Pay in cash when your order arrives.</p>
      </> : <p>Save your invoice and show its QR code when you visit the shop.</p>}
      <p>Items subtotal <strong>{money(total)}</strong></p>
      {catalogError && <p role="alert">{catalogError} <button type="button" onClick={refreshCatalog}>Try again</button></p>}
      {message && <p role="alert">{message}</p>}
      <button className="button dark" disabled={busy || catalogLoading || !!catalogError}>{busy ? "SAVING…" : method === "in_store" ? "SAVE SHOP INVOICE" : "PLACE COD ORDER"}</button>
    </form> : <p>Your bag is empty.</p>}
    <Link className="button outline" href="/collections/bag">Back to bag</Link>
  </main>;
}
