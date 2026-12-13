import type { Product } from "./catalog";
import { effectivePrice } from "./store-data";

export type PurchaseMethod = "in_store" | "cash_on_delivery";
export type InvoiceStatus = "cart" | "awaiting_visit" | "pending_delivery";
export type CheckoutLine = { id: string; size: string; quantity: number; expectedPrice: number };
export type InvoiceLine = Omit<CheckoutLine, "expectedPrice"> & {
  name: string; sku: string; price: number; regularPrice: number; discountPercent: number;
};
export type InvoiceSummary = {
  id: string; method: PurchaseMethod; status: InvoiceStatus; total: number; created: string; products: string[];
};
export type Invoice = Omit<InvoiceSummary, "products"> & {
  lines: InvoiceLine[];
  shop: { address: string; phone: string };
  customer: { name: string; phone: string; address: string | null };
};

export const invoiceStatuses: Record<InvoiceStatus, string> = {
  cart: "Cart invoice",
  awaiting_visit: "Pay in shop",
  pending_delivery: "Cash on delivery",
};

export const INVOICE_ID = /^[A-Za-z0-9_-]{24}$/;
const QR_TYPE = "jethu-invoice";

export function checkoutLine({ product, size, quantity }: { product: Product; size: string; quantity: number }): CheckoutLine {
  return { id: product.id, size, quantity, expectedPrice: effectivePrice(product) };
}

export function invoiceQrPayloads(invoice: Invoice) {
  const encoder = new TextEncoder();
  const header = {
    type: QR_TYPE, version: 1, invoice: invoice.id, currency: "LKR",
    shop: invoice.shop.address, phone: invoice.shop.phone, total: invoice.total,
  };
  const items = invoice.lines.map(line => ({
    sku: line.sku, size: line.size, quantity: line.quantity,
    regularPrice: line.regularPrice, discountPercent: line.discountPercent, price: line.price,
  }));
  const groups: typeof items[] = [[]];
  for (const item of items) {
    const group = groups[groups.length - 1];
    const candidate = JSON.stringify({ ...header, part: 100, parts: 100, items: [...group, item] });
    if (group.length && encoder.encode(candidate).length > 650) groups.push([item]);
    else group.push(item);
  }
  return groups.map((group, index) => JSON.stringify({ ...header, part: index + 1, parts: groups.length, items: group }));
}

export function invoiceIdFromQr(text: string): string | null {
  if (text.length > 3500) return null;
  try {
    const data = JSON.parse(text);
    return data?.type === QR_TYPE && data.version === 1 && typeof data.invoice === "string" && INVOICE_ID.test(data.invoice)
      ? data.invoice : null;
  } catch { return null; }
}
